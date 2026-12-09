package com.example.soundazar.data



import android.content.ContentUris
import android.content.Context
import android.provider.MediaStore
import com.example.soundazar.domain.AudioSourceProvider
import com.example.soundazar.domain.AudioTrack
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext

//FUENTE LOCAL

class LocalAudioProvider(private val context: Context) : AudioSourceProvider {
    override val id = "local"
    override val name = "Dispositivo"
    override var isEnabled = true

    override suspend fun search(query: String): List<AudioTrack> = withContext(Dispatchers.IO) {
        if (!isEnabled) return@withContext emptyList()

        val tracks = mutableListOf<AudioTrack>()
        val collection = MediaStore.Audio.Media.EXTERNAL_CONTENT_URI
        val projection = arrayOf(
            MediaStore.Audio.Media._ID,
            MediaStore.Audio.Media.TITLE,
            MediaStore.Audio.Media.ARTIST,
            MediaStore.Audio.Media.DURATION
        )

        val selection = "${MediaStore.Audio.Media.IS_MUSIC} != 0 AND ${MediaStore.Audio.Media.TITLE} LIKE ?"
        val selectionArgs = arrayOf("%$query%")

        context.contentResolver.query(collection, projection, selection, selectionArgs, null)?.use { cursor ->
            val idCol = cursor.getColumnIndexOrThrow(MediaStore.Audio.Media._ID)
            val titleCol = cursor.getColumnIndexOrThrow(MediaStore.Audio.Media.TITLE)
            val artistCol = cursor.getColumnIndexOrThrow(MediaStore.Audio.Media.ARTIST)
            val durCol = cursor.getColumnIndexOrThrow(MediaStore.Audio.Media.DURATION)

            while (cursor.moveToNext()) {
                val id = cursor.getLong(idCol)
                val uri = ContentUris.withAppendedId(collection, id).toString()
                tracks.add(
                    AudioTrack(
                        id = uri, // En local, el ID ya es su URI de reproducción
                        title = cursor.getString(titleCol) ?: "Desconocido",
                        artist = cursor.getString(artistCol) ?: "Artista desconocido",
                        sourceName = name,
                        durationMs = cursor.getLong(durCol)
                    )
                )
            }
        }
        tracks
    }

    override suspend fun resolveStreamUri(trackId: String): String = trackId
}

//FUENTE PIXABAY
class PixabayAudioProvider(private val apiKey: String = "") : AudioSourceProvider {
    override val id = "pixabay"
    override val name = "Pixabay"
    override var isEnabled = true

    // Mapeo temporal de ID -> URL directa de audio
    private val catalog = listOf(
        Triple("pb_1", "Lofi Study Beat", "https://www.soundhelix.com/examples/mp3/SoundHelix-Song-1.mp3"),
        Triple("pb_2", "Ambient Chill", "https://www.soundhelix.com/examples/mp3/SoundHelix-Song-2.mp3"),
        Triple("pb_3", "Synthwave Night", "https://www.soundhelix.com/examples/mp3/SoundHelix-Song-3.mp3")
    )

    override suspend fun search(query: String): List<AudioTrack> {
        if (!isEnabled) return emptyList()
        // Aquí conectarías Ktor: https://pixabay.com/api/?key=$apiKey&q=$query
        return catalog.filter { it.second.contains(query, ignoreCase = true) || query.isBlank() }
            .map { (id, title, _) ->
                AudioTrack(
                    id = id,
                    title = title,
                    artist = "Pixabay Creator",
                    sourceName = name
                )
            }
    }

    override suspend fun resolveStreamUri(trackId: String): String {
        return catalog.firstOrNull { it.first == trackId }?.third ?: ""
    }
}

