package com.example.soundazar.data

import com.example.soundazar.domain.AudioSourceProvider
import com.example.soundazar.domain.AudioTrack
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import org.schabi.newpipe.extractor.NewPipe
import org.schabi.newpipe.extractor.ServiceList
import org.schabi.newpipe.extractor.localization.Localization
import org.schabi.newpipe.extractor.stream.StreamExtractor
import org.schabi.newpipe.extractor.stream.StreamInfoItem

class YoutubeAudioProvider : AudioSourceProvider {
    override val id = "youtube"
    override val name = "YouTube"
    override var isEnabled = true

    init {
        if (NewPipe.getDownloader() == null) {
            NewPipe.init(OkHttpDownloader(), Localization("es", "ES"))
        }
    }

    override suspend fun search(query: String): List<AudioTrack> = withContext(Dispatchers.IO) {
        if (!isEnabled || query.isBlank()) return@withContext emptyList()

        try {
            val searchExtractor = ServiceList.YouTube.getSearchExtractor(query)
            searchExtractor.fetchPage()

            searchExtractor.initialPage.items
                .filterIsInstance<StreamInfoItem>()
                .map { item ->
                    AudioTrack(
                        id = item.url,
                        title = item.name ?: "Sin título",
                        artist = item.uploaderName ?: "YouTube",
                        sourceName = name,
                        durationMs = if (item.duration > 0) item.duration * 1000L else 0L,
                        artworkUrl = item.thumbnails.maxByOrNull { it.width }?.url
                    )
                }
        } catch (e: Exception) {
            e.printStackTrace()
            emptyList()
        }
    }

    override suspend fun resolveStreamUri(trackId: String): String = withContext(Dispatchers.IO) {
        try {
            val streamExtractor: StreamExtractor = ServiceList.YouTube.getStreamExtractor(trackId)
            streamExtractor.fetchPage()

            val bestAudio = streamExtractor.audioStreams
                .maxByOrNull { it.averageBitrate }

            bestAudio?.content ?: ""
        } catch (e: Exception) {
            e.printStackTrace()
            ""
        }
    }
}