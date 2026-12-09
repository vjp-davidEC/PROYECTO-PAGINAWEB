package com.example.soundazar.data

import com.example.soundazar.domain.AudioSourceProvider
import com.example.soundazar.domain.AudioTrack
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import okhttp3.OkHttpClient
import okhttp3.Request
import org.json.JSONObject
import java.net.URLEncoder

class AudiusAudioProvider : AudioSourceProvider {
    override val id = "audius"
    override val name = "Audius"
    override var isEnabled = true

    private val client = OkHttpClient()
    private val host = "https://discoveryprovider.audius.co"

    override suspend fun search(query: String): List<AudioTrack> = withContext(Dispatchers.IO) {
        if (!isEnabled) return@withContext emptyList()

        try {
            val url = if (query.isBlank()) {
                "$host/v1/tracks/trending?app_name=SoundAzar"
            } else {
                val encoded = URLEncoder.encode(query, "UTF-8")
                "$host/v1/tracks/search?query=$encoded&app_name=SoundAzar"
            }

            val request = Request.Builder().url(url).build()
            val response = client.newCall(request).execute()
            val body = response.body?.string() ?: return@withContext emptyList()

            val dataArray = JSONObject(body).getJSONArray("data")
            val results = mutableListOf<AudioTrack>()

            for (i in 0 until dataArray.length()) {
                val item = dataArray.getJSONObject(i)
                val user = item.getJSONObject("user")
                val trackId = item.getString("id")

                results.add(
                    AudioTrack(
                        id = trackId,
                        title = item.getString("title"),
                        artist = user.getString("name"),
                        sourceName = name,
                        durationMs = item.optLong("duration", 0L) * 1000L
                    )
                )
            }
            results
        } catch (e: Exception) {
            e.printStackTrace()
            emptyList()
        }
    }

    override suspend fun resolveStreamUri(trackId: String): String {
        return "$host/v1/tracks/$trackId/stream?app_name=SoundAzar"
    }
}