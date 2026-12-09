package com.example.soundazar

import com.example.soundazar.data.YoutubeAudioProvider
import android.app.Application
import android.content.ComponentName
import androidx.lifecycle.AndroidViewModel
import androidx.lifecycle.viewModelScope
import androidx.media3.common.MediaItem
import androidx.media3.common.MediaMetadata
import androidx.media3.session.MediaController
import androidx.media3.session.SessionToken
import com.example.soundazar.data.LocalAudioProvider
import com.example.soundazar.data.PixabayAudioProvider
import com.example.soundazar.domain.AudioSourceProvider
import com.example.soundazar.domain.AudioTrack
import com.example.soundazar.player.PlaybackService
import com.google.common.util.concurrent.MoreExecutors
import kotlinx.coroutines.async
import kotlinx.coroutines.awaitAll
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.launch

class AudioViewModel(application: Application) : AndroidViewModel(application) {

    // Registro de Addons activos
    val providers: List<AudioSourceProvider> = listOf(
        LocalAudioProvider(application),
        PixabayAudioProvider(),
        YoutubeAudioProvider()

    )

    private val _searchResults = MutableStateFlow<List<AudioTrack>>(emptyList())
    val searchResults = _searchResults.asStateFlow()

    private val _currentTrack = MutableStateFlow<AudioTrack?>(null)
    val currentTrack = _currentTrack.asStateFlow()

    private val _isPlaying = MutableStateFlow(false)
    val isPlaying = _isPlaying.asStateFlow()

    private var mediaController: MediaController? = null

    init {
        connectToService()
        searchAll("") // Carga inicial
    }

    private fun connectToService() {
        val context = getApplication<Application>()
        val sessionToken = SessionToken(context, ComponentName(context, PlaybackService::class.java))
        val controllerFuture = MediaController.Builder(context, sessionToken).buildAsync()
        controllerFuture.addListener({
            mediaController = controllerFuture.get()
        }, MoreExecutors.directExecutor())
    }

    fun searchAll(query: String) {
        viewModelScope.launch {
            // Consulta todas las fuentes en paralelo
            val results = providers.map { provider ->
                async { provider.search(query) }
            }.awaitAll().flatten()

            _searchResults.value = results
        }
    }

    fun playTrack(track: AudioTrack) {
        viewModelScope.launch {
            val provider = providers.find { it.name == track.sourceName } ?: return@launch
            val streamUri = provider.resolveStreamUri(track.id)
            if (streamUri.isBlank()) return@launch

            val mediaItem = MediaItem.Builder()
                .setUri(streamUri)
                .setMediaMetadata(
                    MediaMetadata.Builder()
                        .setTitle(track.title)
                        .setArtist(track.artist)
                        .build()
                )
                .build()

            mediaController?.apply {
                setMediaItem(mediaItem)
                prepare()
                play()
            }
            _currentTrack.value = track
            _isPlaying.value = true
        }
    }

    fun togglePlayPause() {
        mediaController?.let {
            if (it.isPlaying) {
                it.pause()
                _isPlaying.value = false
            } else {
                it.play()
                _isPlaying.value = true
            }
        }
    }
}