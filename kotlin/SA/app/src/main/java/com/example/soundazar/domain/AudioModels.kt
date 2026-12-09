package com.example.soundazar.domain
//Definimos la estructura universal de una pista
data class AudioTrack(
    val id: String,
    val title: String,
    val artist: String,
    val sourceName: String, // Ej: "Local", "Pixabay", "YouTube"...
    val durationMs: Long = 0L,
    val artworkUrl: String? = null
)

interface AudioSourceProvider {
    val id: String
    val name: String
    var isEnabled: Boolean

    suspend fun search(query: String): List<AudioTrack>
    suspend fun resolveStreamUri(trackId: String): String
}