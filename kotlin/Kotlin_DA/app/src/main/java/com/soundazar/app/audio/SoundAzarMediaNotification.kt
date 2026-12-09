package com.soundazar.app.audio

import android.Manifest
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.content.IntentFilter
import android.content.pm.PackageManager
import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.os.Build
import android.support.v4.media.MediaMetadataCompat
import android.support.v4.media.session.MediaSessionCompat
import android.support.v4.media.session.PlaybackStateCompat
import androidx.core.app.NotificationCompat
import androidx.core.app.NotificationManagerCompat
import androidx.core.content.ContextCompat
import androidx.media.app.NotificationCompat.MediaStyle
import com.soundazar.app.R
import com.soundazar.app.data.CoverLoader
import com.soundazar.app.data.FirebaseRepository
import com.soundazar.app.ui.MainActivity
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.launch

class SoundAzarMediaNotification(
    private val context: Context,
    private val repo: FirebaseRepository
) {
    companion object {
        private const val CHANNEL_ID = "soundazar_media_channel"
        private const val NOTIF_ID = 4201
        private const val ACTION_PREV = "com.soundazar.app.MEDIA_PREV"
        private const val ACTION_TOGGLE = "com.soundazar.app.MEDIA_TOGGLE"
        private const val ACTION_NEXT = "com.soundazar.app.MEDIA_NEXT"
    }

    private val scope = CoroutineScope(SupervisorJob() + Dispatchers.Main)
    private val mediaSession: MediaSessionCompat
    private val defaultArt: Bitmap by lazy {
        BitmapFactory.decodeResource(context.resources, R.drawable.soundazar_logo)
    }

    private var currentArtKey: String? = null
    private var currentArtBitmap: Bitmap? = null
    private var lastNotifSignature: String? = null

    private val actionReceiver = object : BroadcastReceiver() {
        override fun onReceive(ctx: Context?, intent: Intent?) {
            when (intent?.action) {
                ACTION_PREV -> SoundAzarPlayerManager.prev(context, repo)
                ACTION_TOGGLE -> SoundAzarPlayerManager.togglePlay(context, repo)
                ACTION_NEXT -> SoundAzarPlayerManager.next(context, repo)
            }
        }
    }

    init {
        ensureChannel()
        mediaSession = MediaSessionCompat(context, "SoundAzarMediaSession").apply {
            setCallback(object : MediaSessionCompat.Callback() {
                override fun onPlay() {
                    SoundAzarPlayerManager.play(context, repo)
                }

                override fun onPause() {
                    SoundAzarPlayerManager.pause()
                }

                override fun onSkipToNext() {
                    SoundAzarPlayerManager.next(context, repo)
                }

                override fun onSkipToPrevious() {
                    SoundAzarPlayerManager.prev(context, repo)
                }

                override fun onSeekTo(pos: Long) {
                    SoundAzarPlayerManager.seekTo((pos / 1000L).toInt())
                }

                override fun onStop() {
                    SoundAzarPlayerManager.pause()
                }
            })
            isActive = true
        }

        val filter = IntentFilter().apply {
            addAction(ACTION_PREV)
            addAction(ACTION_TOGGLE)
            addAction(ACTION_NEXT)
        }
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
            context.registerReceiver(actionReceiver, filter, Context.RECEIVER_NOT_EXPORTED)
        } else {
            @Suppress("UnspecifiedRegisterReceiverFlag")
            context.registerReceiver(actionReceiver, filter)
        }
    }

    private fun ensureChannel() {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            val nm = context.getSystemService(Context.NOTIFICATION_SERVICE) as? NotificationManager ?: return
            val channel = NotificationChannel(
                CHANNEL_ID,
                "Reproductor SoundAzar",
                NotificationManager.IMPORTANCE_LOW
            ).apply {
                description = "Controles multimedia en pantalla de bloqueo y notificaciones"
                setShowBadge(false)
            }
            nm.createNotificationChannel(channel)
        }
    }

    fun update(state: SoundAzarPlayerManager.State) {
        val track = state.currentTrack ?: return
        if (!state.playing && state.elapsedSec == 0 && lastNotifSignature == null) {
            return
        }

        val artKey = "${track.id}|${track.coverUrl}"
        if (artKey != currentArtKey) {
            currentArtKey = artKey
            currentArtBitmap = defaultArt
            if (track.coverUrl.isNotBlank()) {
                scope.launch {
                    val loaded = CoverLoader.loadBitmap(track.coverUrl)
                    if (loaded != null && currentArtKey == artKey) {
                        currentArtBitmap = loaded
                        publishSessionAndNotification(state, forceNotif = true)
                    }
                }
            }
        }
        publishSessionAndNotification(state, forceNotif = false)
    }

    private fun publishSessionAndNotification(state: SoundAzarPlayerManager.State, forceNotif: Boolean) {
        val track = state.currentTrack ?: return
        val art = currentArtBitmap ?: defaultArt
        val durationMs = state.durationSec.coerceAtLeast(1) * 1000L
        val posMs = state.elapsedSec.coerceAtLeast(0) * 1000L

        val actions = PlaybackStateCompat.ACTION_PLAY or
            PlaybackStateCompat.ACTION_PAUSE or
            PlaybackStateCompat.ACTION_PLAY_PAUSE or
            PlaybackStateCompat.ACTION_SKIP_TO_NEXT or
            PlaybackStateCompat.ACTION_SKIP_TO_PREVIOUS or
            PlaybackStateCompat.ACTION_SEEK_TO

        val pbState = when {
            state.loading -> PlaybackStateCompat.STATE_BUFFERING
            state.playing -> PlaybackStateCompat.STATE_PLAYING
            else -> PlaybackStateCompat.STATE_PAUSED
        }

        mediaSession.setPlaybackState(
            PlaybackStateCompat.Builder()
                .setActions(actions)
                .setState(pbState, posMs, if (state.playing) 1f else 0f)
                .build()
        )

        val artist = track.sub.substringBefore("•").trim().ifBlank { "SoundAzar" }
        mediaSession.setMetadata(
            MediaMetadataCompat.Builder()
                .putString(MediaMetadataCompat.METADATA_KEY_TITLE, track.title)
                .putString(MediaMetadataCompat.METADATA_KEY_ARTIST, artist)
                .putString(MediaMetadataCompat.METADATA_KEY_ALBUM, track.category)
                .putLong(MediaMetadataCompat.METADATA_KEY_DURATION, durationMs)
                .putBitmap(MediaMetadataCompat.METADATA_KEY_ALBUM_ART, art)
                .build()
        )

        val sig = "${track.id}|${state.playing}|${state.durationSec}"
        if (!forceNotif && sig == lastNotifSignature) return
        lastNotifSignature = sig

        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
            val granted = ContextCompat.checkSelfPermission(
                context,
                Manifest.permission.POST_NOTIFICATIONS
            ) == PackageManager.PERMISSION_GRANTED
            if (!granted) return
        }

        val contentIntent = PendingIntent.getActivity(
            context,
            0,
            Intent(context, MainActivity::class.java).apply {
                flags = Intent.FLAG_ACTIVITY_SINGLE_TOP or Intent.FLAG_ACTIVITY_CLEAR_TOP
            },
            PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
        )

        val prevPi = actionPendingIntent(ACTION_PREV, 1)
        val togglePi = actionPendingIntent(ACTION_TOGGLE, 2)
        val nextPi = actionPendingIntent(ACTION_NEXT, 3)

        val playPauseIcon = if (state.playing) R.drawable.ic_pause else R.drawable.ic_play
        val playPauseTitle = if (state.playing) "Pausar" else "Reproducir"

        val notif = NotificationCompat.Builder(context, CHANNEL_ID)
            .setSmallIcon(R.drawable.ic_music)
            .setLargeIcon(art)
            .setContentTitle(track.title)
            .setContentText(artist)
            .setSubText(track.category)
            .setContentIntent(contentIntent)
            .setVisibility(NotificationCompat.VISIBILITY_PUBLIC)
            .setOngoing(state.playing)
            .setOnlyAlertOnce(true)
            .addAction(R.drawable.ic_prev, "Anterior", prevPi)
            .addAction(playPauseIcon, playPauseTitle, togglePi)
            .addAction(R.drawable.ic_next, "Siguiente", nextPi)
            .setStyle(
                MediaStyle()
                    .setMediaSession(mediaSession.sessionToken)
                    .setShowActionsInCompactView(0, 1, 2)
            )
            .build()

        runCatching {
            NotificationManagerCompat.from(context).notify(NOTIF_ID, notif)
        }
    }

    private fun actionPendingIntent(action: String, reqCode: Int): PendingIntent {
        val intent = Intent(action).setPackage(context.packageName)
        return PendingIntent.getBroadcast(
            context,
            reqCode,
            intent,
            PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
        )
    }

    fun release() {
        runCatching { context.unregisterReceiver(actionReceiver) }
        runCatching { NotificationManagerCompat.from(context).cancel(NOTIF_ID) }
        mediaSession.isActive = false
        mediaSession.release()
    }
}
