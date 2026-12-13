package com.soundazar.app.audio

import android.content.Context
import android.media.AudioAttributes
import android.media.AudioFocusRequest
import android.media.AudioFormat
import android.media.AudioManager
import android.media.AudioTrack
import android.media.MediaPlayer
import android.os.Build
import android.os.Handler
import android.os.Looper
import com.soundazar.app.data.FirebaseRepository
import com.soundazar.app.data.model.Track
import com.soundazar.app.audio.AudioSourceProvider
import com.soundazar.app.audio.LocalAudioProvider
import com.soundazar.app.audio.PixabayAudioProvider
import com.soundazar.app.audio.YoutubeAudioProvider
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.Job
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.delay
import kotlinx.coroutines.isActive
import kotlinx.coroutines.launch
import kotlinx.coroutines.async
import kotlinx.coroutines.coroutineScope
import kotlin.math.PI
import kotlin.math.abs
import kotlin.math.exp
import kotlin.math.sin
import kotlin.random.Random

object SoundAzarPlayerManager {
    data class State(
        val tracks: List<Track> = Track.DEFAULT_TRACKS,
        val index: Int = 0,
        val playing: Boolean = false,
        val elapsedSec: Int = 0,
        val durationSec: Int = 30,
        val loading: Boolean = false,
        val error: String? = null
    ) {
        val currentTrack: Track? get() = tracks.getOrNull(index)
    }

    sealed class YouTubeCommand {
        data class LoadAndPlay(val videoId: String) : YouTubeCommand()
        data object Resume : YouTubeCommand()
        data object Pause : YouTubeCommand()
        data class Seek(val sec: Int) : YouTubeCommand()
        data object Stop : YouTubeCommand()
    }

    private val scope = CoroutineScope(SupervisorJob() + Dispatchers.Main)
    private val mainHandler = Handler(Looper.getMainLooper())
    private val listeners = mutableSetOf<(State) -> Unit>()
    private val ytCommandListeners = mutableSetOf<(YouTubeCommand) -> Unit>()

    private var state = State()
    private var mediaPlayer: MediaPlayer? = null
    private var synthJob: Job? = null
    private var progressJob: Job? = null
    private var activeMp3TrackId: String? = null
    private var activeYtVideoId: String? = null
    private var playRequestSeq: Long = 0L

    private var appContextRef: Context? = null
    private var repoRef: FirebaseRepository? = null
    private var audioFocusRequest: AudioFocusRequest? = null
    private val externalProviders: List<AudioSourceProvider> = listOf(LocalAudioProvider(), PixabayAudioProvider(), YoutubeAudioProvider())

    suspend fun searchExternal(context: Context, query: String, sourceName: String): List<AudioSearchTrack> = coroutineScope {
        externalProviders.filter { it.name == sourceName }
            .map { provider -> async(Dispatchers.IO) { runCatching { provider.search(context, query) }.getOrDefault(emptyList()) } }
            .flatMap { it.await() }
    }

    fun getState(): State = state

    fun addListener(l: (State) -> Unit) {
        listeners.add(l)
        l(state)
    }

    fun removeListener(l: (State) -> Unit) {
        listeners.remove(l)
    }

    fun addYouTubeCommandListener(l: (YouTubeCommand) -> Unit) {
        ytCommandListeners.add(l)
    }

    fun removeYouTubeCommandListener(l: (YouTubeCommand) -> Unit) {
        ytCommandListeners.remove(l)
    }

    private fun dispatchYt(cmd: YouTubeCommand) {
        mainHandler.post {
            ytCommandListeners.toList().forEach { it(cmd) }
        }
    }

    private fun emit(newState: State = state) {
        state = newState
        mainHandler.post {
            listeners.toList().forEach { it(state) }
        }
    }

    private fun requestAudioFocus(context: Context) {
        val am = context.getSystemService(Context.AUDIO_SERVICE) as? AudioManager ?: return
        val attrs = AudioAttributes.Builder()
            .setUsage(AudioAttributes.USAGE_MEDIA)
            .setContentType(AudioAttributes.CONTENT_TYPE_MUSIC)
            .build()
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            val req = AudioFocusRequest.Builder(AudioManager.AUDIOFOCUS_GAIN)
                .setAudioAttributes(attrs)
                .setAcceptsDelayedFocusGain(false)
                .setOnAudioFocusChangeListener { change ->
                    if (change == AudioManager.AUDIOFOCUS_LOSS || change == AudioManager.AUDIOFOCUS_LOSS_TRANSIENT) {
                        pause()
                    }
                }
                .build()
            audioFocusRequest = req
            am.requestAudioFocus(req)
        } else {
            @Suppress("DEPRECATION")
            am.requestAudioFocus(null, AudioManager.STREAM_MUSIC, AudioManager.AUDIOFOCUS_GAIN)
        }
    }

    private fun abandonAudioFocus() {
        val ctx = appContextRef ?: return
        val am = ctx.getSystemService(Context.AUDIO_SERVICE) as? AudioManager ?: return
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            audioFocusRequest?.let { am.abandonAudioFocusRequest(it) }
            audioFocusRequest = null
        }
    }

    fun setTracks(newTracks: List<Track>) {
        if (newTracks.isEmpty()) return
        val curId = state.currentTrack?.id
        val newIdx = if (curId != null) newTracks.indexOfFirst { it.id == curId }.coerceAtLeast(0) else 0
        emit(state.copy(tracks = newTracks, index = newIdx))
    }

    fun selectTrack(context: Context, repo: FirebaseRepository, index: Int, autoPlay: Boolean = true) {
        if (state.tracks.isEmpty()) return
        appContextRef = context.applicationContext
        repoRef = repo
        val safeIdx = ((index % state.tracks.size) + state.tracks.size) % state.tracks.size
        playRequestSeq++
        stopInternal()
        val nextTrack = state.tracks[safeIdx]
        emit(
            state.copy(
                index = safeIdx,
                playing = false,
                loading = false,
                elapsedSec = 0,
                durationSec = if (nextTrack.sourceType == "synth") 30 else 0,
                error = null
            )
        )
        if (autoPlay) play(context, repo)
    }

    fun selectMode(context: Context, repo: FirebaseRepository, mode: String) {
        val idx = state.tracks.indexOfFirst { it.mode == mode }
        if (idx >= 0) selectTrack(context, repo, idx, autoPlay = state.playing)
    }

    fun next(context: Context, repo: FirebaseRepository) {
        selectTrack(context, repo, state.index + 1, autoPlay = true)
    }

    fun prev(context: Context, repo: FirebaseRepository) {
        selectTrack(context, repo, state.index - 1, autoPlay = true)
    }

    fun shuffleNext(context: Context, repo: FirebaseRepository) {
        val size = state.tracks.size
        if (size <= 1) {
            next(context, repo)
            return
        }
        var rnd = state.index
        while (rnd == state.index) {
            rnd = Random.nextInt(size)
        }
        selectTrack(context, repo, rnd, autoPlay = true)
    }

    fun togglePlay(context: Context, repo: FirebaseRepository) {
        if (state.playing) pause() else play(context, repo)
    }

    fun seekTo(sec: Int) {
        val t = state.currentTrack ?: return
        val maxDur = state.durationSec.coerceAtLeast(1)
        val clamped = sec.coerceIn(0, maxDur)
        when (t.sourceType) {
            "mp3", "external" -> runCatching { mediaPlayer?.seekTo(clamped * 1000) }
            "youtube" -> dispatchYt(YouTubeCommand.Seek(clamped))
        }
        emit(state.copy(elapsedSec = clamped))
    }

    /* ==================== CALLBACKS DESDE YOUTUBE BRIDGE ==================== */

    fun onYouTubeStateChanged(isPlaying: Boolean, isBuffering: Boolean) {
        val cur = state.currentTrack ?: return
        if (cur.sourceType != "youtube") return
        emit(state.copy(playing = isPlaying, loading = isBuffering, error = null))
    }

    fun onYouTubeProgress(elapsedSec: Int, durationSec: Int) {
        val cur = state.currentTrack ?: return
        if (cur.sourceType != "youtube") return
        val safeElapsed = elapsedSec.coerceAtLeast(0)
        val safeDur = if (durationSec > 0) durationSec else state.durationSec
        emit(state.copy(elapsedSec = safeElapsed, durationSec = safeDur, loading = false))
    }

    fun onYouTubeEnded() {
        val cur = state.currentTrack ?: return
        if (cur.sourceType != "youtube") return
        val ctx = appContextRef ?: return
        val repo = repoRef ?: return
        next(ctx, repo)
    }

    fun onYouTubeError(code: Int) {
        val cur = state.currentTrack ?: return
        if (cur.sourceType != "youtube") return
        val msg = when (code) {
            101, 150 -> "Este vídeo de YouTube bloquea reproducción externa. Prueba otro enlace."
            2 -> "ID de vídeo de YouTube no válido."
            else -> "No se pudo reproducir el audio de YouTube (código $code)."
        }
        emit(state.copy(playing = false, loading = false, error = msg))
    }

    /* ==================== REPRODUCCIÓN UNIFICADA ==================== */

    fun play(context: Context, repo: FirebaseRepository) {
        val track = state.currentTrack ?: return
        val appCtx = context.applicationContext
        appContextRef = appCtx
        repoRef = repo
        requestAudioFocus(appCtx)

        when (track.sourceType) {
            "youtube" -> {
                stopNonYouTube()
                val ytId = track.youtubeId.trim()
                if (ytId.isBlank()) {
                    emit(state.copy(playing = false, loading = false, error = "Enlace de YouTube no válido."))
                    return
                }
                if (activeYtVideoId == ytId && state.elapsedSec > 0) {
                    emit(state.copy(playing = true, loading = false, error = null))
                    dispatchYt(YouTubeCommand.Resume)
                } else {
                    activeYtVideoId = ytId
                    emit(state.copy(playing = true, loading = true, elapsedSec = 0, error = null))
                    dispatchYt(YouTubeCommand.LoadAndPlay(ytId))
                }
            }
            "mp3", "external" -> {
                if (activeYtVideoId != null) {
                    activeYtVideoId = null
                    dispatchYt(YouTubeCommand.Stop)
                }
                if (mediaPlayer != null && activeMp3TrackId == track.id) {
                    runCatching { mediaPlayer?.start() }
                    emit(state.copy(playing = true, loading = false, error = null))
                    startMp3ProgressPoller()
                    return
                }
                val reqToken = ++playRequestSeq
                stopNonYouTube()
                emit(state.copy(playing = false, loading = true, error = null))
                scope.launch {
                    try {
                        val dataSource: String = if (track.sourceType == "external") {
                            val provider = externalProviders.firstOrNull { it.name == track.sourceName }
                                ?: throw IllegalStateException("Fuente de audio no disponible.")
                            provider.resolve(track.sourceTrackId).takeIf { it.isNotBlank() }
                                ?: throw IllegalStateException("No se pudo obtener el audio de ${track.sourceName}.")
                        } else if (track.chunkCount > 0) {
                            val file = repo.downloadMp3ToCache(appCtx, track)
                                ?: throw IllegalStateException("No se pudo descargar el MP3 desde Firebase.")
                            file.absolutePath
                        } else if (track.audioUrl.isNotBlank()) {
                            track.audioUrl
                        } else {
                            throw IllegalStateException("Esta pista MP3 no tiene archivo en la nube.")
                        }

                        if (reqToken != playRequestSeq) return@launch

                        val mp = MediaPlayer().apply {
                            setAudioAttributes(
                                AudioAttributes.Builder()
                                    .setContentType(AudioAttributes.CONTENT_TYPE_MUSIC)
                                    .setUsage(AudioAttributes.USAGE_MEDIA)
                                    .build()
                            )
                            setDataSource(dataSource)
                            setOnPreparedListener { player ->
                                if (reqToken != playRequestSeq) {
                                    runCatching { player.release() }
                                    return@setOnPreparedListener
                                }
                                activeMp3TrackId = track.id
                                player.start()
                                val durSec = (player.duration / 1000).coerceAtLeast(1)
                                emit(state.copy(playing = true, loading = false, durationSec = durSec, error = null))
                                startMp3ProgressPoller()
                            }
                            setOnCompletionListener {
                                if (reqToken == playRequestSeq) {
                                    next(appCtx, repo)
                                }
                            }
                            setOnErrorListener { _, what, extra ->
                                if (reqToken == playRequestSeq) {
                                    emit(
                                        state.copy(
                                            playing = false,
                                            loading = false,
                                            error = "Error reproduciendo MP3 ($what/$extra)."
                                        )
                                    )
                                }
                                true
                            }
                            prepareAsync()
                        }
                        mediaPlayer = mp
                    } catch (e: Exception) {
                        if (reqToken == playRequestSeq) {
                            emit(state.copy(playing = false, loading = false, error = e.message))
                        }
                    }
                }
            }
            else -> {
                if (activeYtVideoId != null) {
                    activeYtVideoId = null
                    dispatchYt(YouTubeCommand.Stop)
                }
                stopNonYouTube()
                emit(state.copy(playing = true, loading = false, durationSec = 30, error = null))
                startSynthPlayback(appCtx, repo, track)
            }
        }
    }

    fun pause() {
        val track = state.currentTrack
        if (track?.sourceType == "youtube") {
            dispatchYt(YouTubeCommand.Pause)
        }
        runCatching {
            if (mediaPlayer?.isPlaying == true) mediaPlayer?.pause()
        }
        synthJob?.cancel()
        progressJob?.cancel()
        emit(state.copy(playing = false, loading = false))
    }

    fun stopAll() {
        playRequestSeq++
        stopInternal()
        abandonAudioFocus()
        emit(state.copy(playing = false, elapsedSec = 0, loading = false))
    }

    private fun stopNonYouTube() {
        synthJob?.cancel()
        progressJob?.cancel()
        runCatching {
            mediaPlayer?.stop()
            mediaPlayer?.release()
        }
        mediaPlayer = null
        activeMp3TrackId = null
    }

    private fun stopInternal() {
        stopNonYouTube()
        if (activeYtVideoId != null) {
            activeYtVideoId = null
            dispatchYt(YouTubeCommand.Stop)
        }
    }

    private fun startMp3ProgressPoller() {
        progressJob?.cancel()
        progressJob = scope.launch {
            while (isActive && state.playing) {
                val mp = mediaPlayer
                if (mp != null) {
                    runCatching {
                        val pos = mp.currentPosition / 1000
                        val dur = (mp.duration / 1000).coerceAtLeast(1)
                        emit(state.copy(elapsedSec = pos, durationSec = dur))
                    }
                }
                delay(500L)
            }
        }
    }

    private fun triangleWave(phase: Double): Double {
        val p = phase - kotlin.math.floor(phase)
        return 4.0 * abs(p - 0.5) - 1.0
    }

    private fun sawWave(phase: Double): Double {
        val p = phase - kotlin.math.floor(phase)
        return 2.0 * p - 1.0
    }

    private fun startSynthPlayback(context: Context, repo: FirebaseRepository, track: Track) {
        val (freqs, tempoBpm) = when (track.id) {
            "trk_pod_1" -> doubleArrayOf(196.0, 246.94, 293.66, 392.0, 293.66, 246.94) to 72.0
            "trk_gym_1" -> doubleArrayOf(110.0, 110.0, 164.81, 130.81, 146.83, 196.0, 164.81, 130.81) to 128.0
            "trk_study_1" -> doubleArrayOf(261.63, 329.63, 392.0, 493.88, 392.0, 329.63) to 68.0
            else -> when (track.mode) {
                "gym" -> doubleArrayOf(110.0, 110.0, 164.81, 130.81, 146.83, 196.0) to 128.0
                "study" -> doubleArrayOf(261.63, 329.63, 392.0, 493.88, 392.0, 329.63) to 68.0
                else -> doubleArrayOf(220.0, 261.63, 329.63, 392.0, 329.63, 261.63) to 78.0
            }
        }

        val sampleRate = 22050
        val beatSec = 60.0 / tempoBpm
        val mode = track.mode

        synthJob = scope.launch(Dispatchers.Default) {
            val minBuf = AudioTrack.getMinBufferSize(
                sampleRate,
                AudioFormat.CHANNEL_OUT_MONO,
                AudioFormat.ENCODING_PCM_16BIT
            ).coerceAtLeast(4096)

            val audioTrack = AudioTrack.Builder()
                .setAudioAttributes(
                    AudioAttributes.Builder()
                        .setUsage(AudioAttributes.USAGE_MEDIA)
                        .setContentType(AudioAttributes.CONTENT_TYPE_MUSIC)
                        .build()
                )
                .setAudioFormat(
                    AudioFormat.Builder()
                        .setEncoding(AudioFormat.ENCODING_PCM_16BIT)
                        .setSampleRate(sampleRate)
                        .setChannelMask(AudioFormat.CHANNEL_OUT_MONO)
                        .build()
                )
                .setBufferSizeInBytes(minBuf)
                .setTransferMode(AudioTrack.MODE_STREAM)
                .build()

            try {
                audioTrack.play()
                val noteSamples = (sampleRate * beatSec).toInt().coerceAtLeast(1024)
                val buffer = ShortArray(noteSamples)
                var step = 0
                while (isActive) {
                    val f = freqs[step % freqs.size]
                    val isKickStep = (mode == "gym" && step % 2 == 0)
                    for (i in 0 until noteSamples) {
                        val t = i.toDouble() / sampleRate
                        val norm = i.toDouble() / noteSamples
                        val attack = (t / 0.03).coerceAtMost(1.0)
                        val decay = exp(-2.4 * norm)
                        val env = attack * decay

                        var mix = when (mode) {
                            "gym" -> {
                                val lead = sawWave(f * t) * 0.16 * env
                                val sub = sin(2.0 * PI * (f * 0.5) * t) * 0.18 * env
                                val kick = if (isKickStep && t < 0.16) {
                                    val kFreq = 135.0 * exp(-18.0 * t) + 42.0
                                    sin(2.0 * PI * kFreq * t) * exp(-14.0 * t) * 0.36
                                } else 0.0
                                lead + sub + kick
                            }
                            "study" -> {
                                val keys = triangleWave(f * t) * 0.18 * env
                                val third = sin(2.0 * PI * (f * 1.25) * t) * 0.07 * env
                                val fifth = sin(2.0 * PI * (f * 1.5) * t) * 0.05 * env
                                keys + third + fifth
                            }
                            else -> {
                                val pad = sin(2.0 * PI * f * t) * 0.20 * sin(PI * norm)
                                val sub = triangleWave(f * 0.5 * t) * 0.11 * sin(PI * norm)
                                val shimmer = sin(2.0 * PI * (f * 1.5) * t) * 0.04 * env
                                pad + sub + shimmer
                            }
                        }
                        mix = mix.coerceIn(-0.92, 0.92)
                        buffer[i] = (mix * Short.MAX_VALUE).toInt().toShort()
                    }
                    audioTrack.write(buffer, 0, buffer.size)
                    step++
                }
            } finally {
                runCatching {
                    audioTrack.stop()
                    audioTrack.release()
                }
            }
        }

        progressJob?.cancel()
        progressJob = scope.launch {
            while (isActive && state.playing) {
                delay(1000L)
                val nextSec = state.elapsedSec + 1
                if (nextSec >= state.durationSec) {
                    next(context, repo)
                    return@launch
                }
                emit(state.copy(elapsedSec = nextSec))
            }
        }
    }
}
