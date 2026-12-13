package com.soundazar.app.data.model

import com.google.firebase.firestore.Exclude

data class User(
    val id: String = "",
    val uid: String = "",
    val username: String = "",
    val usernameLower: String = "",
    val fullName: String = "",
    val email: String = "",
    val role: String = "user",
    val favoriteMode: String = "chill",
    val bio: String = "",
    val avatarColor: String = "linear-gradient(135deg,#00e5e9,#7958ff)",
    val photoURL: String = "",
    val provider: String = "password",
    val favorites: List<String> = emptyList(),
    val createdAt: String = "",
    val lastLogin: String = ""
) {
    @get:Exclude
    val isAdmin: Boolean
        get() = role.equals("admin", ignoreCase = true)

    @get:Exclude
    val initials: String
        get() {
            val parts = fullName.trim().split(Regex("\\s+")).filter { it.isNotEmpty() }
            return when {
                parts.size >= 2 -> "${parts[0].first()}${parts[1].first()}".uppercase()
                fullName.isNotBlank() -> fullName.take(2).uppercase()
                username.isNotBlank() -> username.take(2).uppercase()
                else -> "SA"
            }
        }
}
