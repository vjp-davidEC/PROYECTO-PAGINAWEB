package com.soundazar.app.audio

import android.content.ContentUris
import android.content.Context
import android.provider.MediaStore
import com.soundazar.app.data.OkHttpAudioDownloader
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import org.schabi.newpipe.extractor.NewPipe
import org.schabi.newpipe.extractor.ServiceList
import org.schabi.newpipe.extractor.localization.Localization
import org.schabi.newpipe.extractor.stream.StreamInfoItem
import org.schabi.newpipe.extractor.stream.StreamExtractor

data class AudioSearchTrack(
    val id: String,
    val title: String,
    val artist: String,
    val source: String,
    val durationMs: Long = 0,
    val artworkUrl: String? = null
)

interface AudioSourceProvider {
    val name: String
    suspend fun search(context: Context, query: String): List<AudioSearchTrack>
    suspend fun resolve(trackId: String): String
}

class LocalAudioProvider : AudioSourceProvider {
    override val name = "Dispositivo"
    override suspend fun search(context: Context, query: String): List<AudioSearchTrack> = withContext(Dispatchers.IO) {
        val uri = MediaStore.Audio.Media.EXTERNAL_CONTENT_URI
        val columns = arrayOf(MediaStore.Audio.Media._ID, MediaStore.Audio.Media.TITLE, MediaStore.Audio.Media.ARTIST, MediaStore.Audio.Media.DURATION)
        val selection = "${MediaStore.Audio.Media.IS_MUSIC} != 0 AND ${MediaStore.Audio.Media.TITLE} LIKE ?"
        val result = mutableListOf<AudioSearchTrack>()
        context.contentResolver.query(uri, columns, selection, arrayOf("%$query%"), "${MediaStore.Audio.Media.TITLE} ASC")?.use { c ->
            val idCol = c.getColumnIndexOrThrow(MediaStore.Audio.Media._ID)
            val titleCol = c.getColumnIndexOrThrow(MediaStore.Audio.Media.TITLE)
            val artistCol = c.getColumnIndexOrThrow(MediaStore.Audio.Media.ARTIST)
            val durationCol = c.getColumnIndexOrThrow(MediaStore.Audio.Media.DURATION)
            while (c.moveToNext()) {
                val itemUri = ContentUris.withAppendedId(uri, c.getLong(idCol)).toString()
                result += AudioSearchTrack(itemUri, c.getString(titleCol) ?: "Sin título", c.getString(artistCol) ?: "Artista desconocido", name, c.getLong(durationCol))
            }
        }
        result
    }
    override suspend fun resolve(trackId: String) = trackId
}

class PixabayAudioProvider : AudioSourceProvider {
    override val name = "Pixabay"
    private val catalog = listOf(
        Triple("pb_1", "Lofi Study Beat", "https://www.soundhelix.com/examples/mp3/SoundHelix-Song-1.mp3"),
        Triple("pb_2", "Ambient Chill", "https://www.soundhelix.com/examples/mp3/SoundHelix-Song-2.mp3"),
        Triple("pb_3", "Synthwave Night", "https://www.soundhelix.com/examples/mp3/SoundHelix-Song-3.mp3")
    )
    override suspend fun search(context: Context, query: String) = catalog.filter { query.isBlank() || it.second.contains(query, true) }.map { AudioSearchTrack(it.first, it.second, "Pixabay Creator", name) }
    override suspend fun resolve(trackId: String) = catalog.firstOrNull { it.first == trackId }?.third.orEmpty()
}

class YoutubeAudioProvider : AudioSourceProvider {
    override val name = "YouTube"
    init { if (NewPipe.getDownloader() == null) NewPipe.init(OkHttpAudioDownloader(), Localization("es", "ES")) }
    override suspend fun search(context: Context, query: String): List<AudioSearchTrack> = withContext(Dispatchers.IO) {
        if (query.isBlank()) return@withContext emptyList()
        runCatching {
            val extractor = ServiceList.YouTube.getSearchExtractor(query)
            extractor.fetchPage()
            extractor.initialPage.items.filterIsInstance<StreamInfoItem>().map { item ->
                AudioSearchTrack(item.url, item.name ?: "Sin título", item.uploaderName ?: "YouTube", name, item.duration.coerceAtLeast(0) * 1000L, item.thumbnails.maxByOrNull { it.width }?.url)
            }
        }.getOrElse { emptyList() }
    }
    override suspend fun resolve(trackId: String): String = withContext(Dispatchers.IO) {
        runCatching {
            val extractor: StreamExtractor = ServiceList.YouTube.getStreamExtractor(trackId)
            extractor.fetchPage()
            extractor.audioStreams.maxByOrNull { it.averageBitrate }?.content.orEmpty()
        }.getOrElse { "" }
    }
}
