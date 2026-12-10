package com.soundazar.app.data.model

import com.google.firebase.firestore.Exclude

data class Track(
    val id: String = "",
    val title: String = "",
    val sub: String = "",
    val mode: String = "chill", // "chill" | "gym" | "study"
    val category: String = "CHILL",
    val sourceType: String = "synth", // "synth" | "mp3" | "youtube"
    val youtubeId: String = "",
    val audioUrl: String = "",
    val coverUrl: String = "",
    val mimeType: String = "audio/mpeg",
    val chunkCount: Int = 0,
    val custom: Boolean = false,
    val author: String = "",
    val createdAt: String = "",
    val sourceTrackId: String = "",
    val sourceName: String = ""
) {
    companion object {
        val DEFAULT_IDS = setOf("trk_chill_1", "trk_gym_1", "trk_study_1", "trk_pod_1")

        val DEFAULT_TRACKS = listOf(
            Track(
                id = "trk_chill_1",
                title = "Aurora Chillscape",
                sub = "SoundAzar Original • Ambient Synth",
                mode = "chill",
                category = "CHILL · AMBIENT",
                sourceType = "synth"
            ),
            Track(
                id = "trk_pod_1",
                title = "Podcast Kotlin #42",
                sub = "Android Dev España • Lo-Fi Intro",
                mode = "chill",
                category = "PODCAST · TECH",
                sourceType = "synth"
            ),
            Track(
                id = "trk_gym_1",
                title = "Neon Pulse Workout",
                sub = "SoundAzar Original • Electro Beat",
                mode = "gym",
                category = "GYM · ENERGY",
                sourceType = "synth"
            ),
            Track(
                id = "trk_study_1",
                title = "Deep Focus Keys",
                sub = "SoundAzar Original • Soft Keys",
                mode = "study",
                category = "STUDY · FOCUS",
                sourceType = "synth"
            )
        )
    }

    @get:Exclude
    val isCustomTrack: Boolean
        get() = custom || id !in DEFAULT_IDS
}
