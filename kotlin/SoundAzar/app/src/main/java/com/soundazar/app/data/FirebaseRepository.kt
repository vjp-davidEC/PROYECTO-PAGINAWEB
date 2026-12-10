package com.soundazar.app.data

import android.content.Context
import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.net.Uri
import android.util.Base64
import com.google.firebase.FirebaseNetworkException
import com.google.firebase.auth.FirebaseAuth
import com.google.firebase.auth.FirebaseAuthException
import com.google.firebase.auth.GoogleAuthProvider
import com.google.firebase.auth.UserProfileChangeRequest
import com.google.firebase.firestore.DocumentSnapshot
import com.google.firebase.firestore.FirebaseFirestore
import com.google.firebase.firestore.ListenerRegistration
import com.google.firebase.firestore.SetOptions
import com.soundazar.app.data.model.Track
import com.soundazar.app.data.model.User
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.tasks.await
import kotlinx.coroutines.withContext
import java.io.ByteArrayOutputStream
import java.io.File
import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale
import java.util.TimeZone

class FirebaseRepository(
    private val auth: FirebaseAuth = FirebaseAuth.getInstance(),
    private val db: FirebaseFirestore = FirebaseFirestore.getInstance()
) {
    companion object {
        val ADMIN_EMAILS = setOf(
            "descuderoc03@informatica.iesvalledeljerteplasencia.es",
            "jatarrerom01@informatica.iesvalledeljerteplasencia.es"
        )
        private val MODE_VALUES = setOf("chill", "gym", "study", "podcast")
        private val TRACK_MODES = setOf("chill", "gym", "study")

        fun extractYouTubeId(input: String): String? {
            val raw = input.trim()
            if (raw.isEmpty()) return null
            if (Regex("^[a-zA-Z0-9_-]{11}$").matches(raw)) return raw
            val m = Regex("(?:v=|youtu\\.be/|shorts/|embed/|live/)([a-zA-Z0-9_-]{11})").find(raw)
            return m?.groupValues?.getOrNull(1)
        }
    }

    private fun nowIso(): String {
        val sdf = SimpleDateFormat("yyyy-MM-dd'T'HH:mm:ss.SSS'Z'", Locale.US)
        sdf.timeZone = TimeZone.getTimeZone("UTC")
        return sdf.format(Date())
    }

    private fun isAdminEmail(email: String?): Boolean =
        email?.trim()?.lowercase(Locale.ROOT) in ADMIN_EMAILS

    private fun DocumentSnapshot.stringValue(field: String): String? = get(field) as? String

    private fun normalizeUser(doc: DocumentSnapshot): User {
        val id = doc.id
        val email = (doc.stringValue("email") ?: "").trim().lowercase(Locale.ROOT)
        val rawUser = doc.stringValue("username")
            ?: email.substringBefore("@").replace(Regex("[^a-zA-Z0-9._-]"), "")
                .ifBlank { "user_${id.take(5)}" }
        val fullName = (doc.stringValue("fullName") ?: rawUser).trim()
        val rawRole = doc.stringValue("role") ?: "user"
        val role = if (rawRole == "admin" || isAdminEmail(email)) "admin" else "user"
        val mode = doc.stringValue("favoriteMode")?.takeIf { it in MODE_VALUES } ?: "chill"
        val favorites = (doc.get("favorites") as? List<*>)?.filterIsInstance<String>() ?: emptyList()

        return User(
            id = id,
            uid = doc.stringValue("uid") ?: id,
            username = rawUser,
            usernameLower = rawUser.lowercase(Locale.ROOT),
            fullName = fullName,
            email = email,
            role = role,
            favoriteMode = mode,
            bio = doc.stringValue("bio") ?: "",
            avatarColor = doc.stringValue("avatarColor") ?: "linear-gradient(135deg,#00e5e9,#7958ff)",
            photoURL = doc.stringValue("photoURL") ?: "",
            provider = doc.stringValue("provider") ?: "password",
            favorites = favorites,
            createdAt = doc.stringValue("createdAt") ?: nowIso(),
            lastLogin = doc.stringValue("lastLogin") ?: ""
        )
    }

    private fun normalizeTrack(doc: DocumentSnapshot): Track {
        val mode = doc.getString("mode")?.lowercase(Locale.ROOT)?.takeIf { it in TRACK_MODES } ?: "chill"
        val sourceType = doc.getString("sourceType") ?: "synth"
        val ytId = doc.getString("youtubeId") ?: ""
        val cover = doc.getString("coverUrl")?.takeIf { it.isNotBlank() }
            ?: if (sourceType == "youtube" && ytId.isNotBlank()) "https://i.ytimg.com/vi/$ytId/hqdefault.jpg" else ""
        return Track(
            id = doc.id,
            title = doc.getString("title") ?: "Sin título",
            sub = doc.getString("sub") ?: "",
            mode = mode,
            category = doc.getString("category") ?: mode.uppercase(Locale.ROOT),
            sourceType = sourceType,
            youtubeId = ytId,
            audioUrl = doc.getString("audioUrl") ?: "",
            coverUrl = cover,
            mimeType = doc.getString("mimeType") ?: "audio/mpeg",
            chunkCount = (doc.getLong("chunkCount") ?: 0L).toInt(),
            custom = doc.getBoolean("custom") ?: true,
            author = doc.getString("author") ?: "",
            createdAt = doc.getString("createdAt") ?: ""
        )
    }

    private fun sortTracks(tracks: List<Track>): List<Track> {
        val order = mapOf("chill" to 0, "gym" to 1, "study" to 2)
        return tracks.sortedWith(
            compareBy<Track> { order[it.mode] ?: 9 }
                .thenBy { if (it.isCustomTrack) 0 else 1 }
                .thenByDescending { it.createdAt }
        )
    }

    private fun mapError(e: Throwable): String {
        if (e is FirebaseNetworkException) {
            return "Sin conexión a internet para conectar con Firebase."
        }
        val code = (e as? FirebaseAuthException)?.errorCode ?: ""
        return when (code) {
            "ERROR_EMAIL_ALREADY_IN_USE" -> "Ese correo electrónico ya está registrado."
            "ERROR_INVALID_EMAIL" -> "El formato del correo electrónico no es válido."
            "ERROR_WEAK_PASSWORD" -> "La contraseña debe tener al menos 6 caracteres."
            "ERROR_USER_NOT_FOUND", "ERROR_WRONG_PASSWORD", "ERROR_INVALID_CREDENTIAL" ->
                "Correo/usuario o contraseña incorrectos."
            "ERROR_REQUIRES_RECENT_LOGIN" ->
                "Por seguridad, cierra sesión y vuelve a entrar para cambiar tu contraseña."
            else -> e.message ?: "Error al comunicar con Firebase."
        }
    }

    /* ==================== USUARIOS & AUTH ==================== */

    suspend fun getCurrentUser(): User? {
        val fbUser = auth.currentUser ?: return null
        val docRef = db.collection("users").document(fbUser.uid)
        val snap = docRef.get().await()
        if (!snap.exists()) {
            auth.signOut()
            return null
        }
        val user = normalizeUser(snap)
        val fbEmail = (fbUser.email ?: user.email).trim().lowercase(Locale.ROOT)
        if (isAdminEmail(fbEmail) && snap.getString("role") != "admin") {
            docRef.set(mapOf("role" to "admin", "email" to fbEmail), SetOptions.merge()).await()
        }
        return user
    }

    suspend fun register(
        fullName: String,
        username: String,
        email: String,
        password: String,
        confirmPassword: String,
        favoriteMode: String,
        bio: String
    ): User {
        val cleanName = fullName.trim()
        val cleanUser = username.trim().removePrefix("@")
        val cleanEmail = email.trim().lowercase(Locale.ROOT)
        val cleanBio = bio.trim().take(140).ifBlank { "Nuevo miembro de SoundAzar." }
        val cleanMode = favoriteMode.lowercase(Locale.ROOT).takeIf { it in MODE_VALUES } ?: "chill"

        require(cleanName.length >= 2) { "Introduce tu nombre completo (mín. 2 caracteres)." }
        require(Regex("^[a-zA-Z0-9._-]{3,24}$").matches(cleanUser)) {
            "El usuario debe tener 3-24 caracteres (letras, números, . _ -)."
        }
        require(android.util.Patterns.EMAIL_ADDRESS.matcher(cleanEmail).matches()) {
            "Introduce un correo electrónico válido."
        }
        require(password.length >= 6) { "La contraseña debe tener al menos 6 caracteres." }
        require(password == confirmPassword) { "Las contraseñas no coinciden." }

        try {
            val cred = auth.createUserWithEmailAndPassword(cleanEmail, password).await()
            val fbUser = cred.user ?: error("Error creando usuario.")
            val uid = fbUser.uid

            val dup = db.collection("users")
                .whereEqualTo("usernameLower", cleanUser.lowercase(Locale.ROOT))
                .limit(1)
                .get()
                .await()
            if (!dup.isEmpty) {
                fbUser.delete().await()
                throw IllegalArgumentException("El usuario @$cleanUser ya está registrado.")
            }

            fbUser.updateProfile(
                UserProfileChangeRequest.Builder().setDisplayName(cleanUser).build()
            ).await()

            val role = if (isAdminEmail(cleanEmail)) "admin" else "user"
            val now = nowIso()
            val user = User(
                id = uid,
                uid = uid,
                username = cleanUser,
                usernameLower = cleanUser.lowercase(Locale.ROOT),
                fullName = cleanName,
                email = cleanEmail,
                role = role,
                favoriteMode = cleanMode,
                bio = cleanBio,
                provider = "password",
                createdAt = now,
                lastLogin = now
            )
            db.collection("users").document(uid).set(user).await()
            return user
        } catch (e: Exception) {
            throw Exception(mapError(e))
        }
    }

    suspend fun login(identifier: String, password: String): User {
        val idTrim = identifier.trim().removePrefix("@").lowercase(Locale.ROOT)
        require(idTrim.isNotEmpty() && password.isNotEmpty()) {
            "Introduce tu correo/usuario y tu contraseña."
        }
        try {
            val emailToUse = if (idTrim.contains("@")) {
                idTrim
            } else {
                val snap = db.collection("users")
                    .whereEqualTo("usernameLower", idTrim)
                    .limit(1)
                    .get()
                    .await()
                if (snap.isEmpty) throw IllegalArgumentException("No existe ningún usuario @$idTrim.")
                snap.documents[0].getString("email")
                    ?: throw IllegalArgumentException("Cuenta sin correo asociado.")
            }

            val cred = auth.signInWithEmailAndPassword(emailToUse, password).await()
            val fbUser = cred.user ?: error("Error iniciando sesión.")
            val docRef = db.collection("users").document(fbUser.uid)
            val snap = docRef.get().await()
            if (!snap.exists()) {
                auth.signOut()
                throw IllegalStateException("Esta cuenta ha sido eliminada por un administrador.")
            }

            val patch = mutableMapOf<String, Any>("lastLogin" to nowIso())
            if (isAdminEmail(fbUser.email) && snap.getString("role") != "admin") {
                patch["role"] = "admin"
            }
            docRef.set(patch, SetOptions.merge()).await()
            return getCurrentUser() ?: normalizeUser(snap)
        } catch (e: Exception) {
            throw Exception(mapError(e))
        }
    }

    suspend fun loginWithGoogleIdToken(idToken: String): User {
        try {
            val credential = GoogleAuthProvider.getCredential(idToken, null)
            val cred = auth.signInWithCredential(credential).await()
            val fbUser = cred.user ?: error("Error al autenticar con Google.")
            val uid = fbUser.uid
            val email = (fbUser.email ?: "").trim().lowercase(Locale.ROOT)
            val docRef = db.collection("users").document(uid)
            val snap = docRef.get().await()

            if (snap.exists()) {
                val existingPhoto = snap.getString("photoURL").orEmpty()
                val patch = mutableMapOf<String, Any>(
                    "lastLogin" to nowIso(),
                    "photoURL" to existingPhoto.ifBlank { fbUser.photoUrl?.toString() ?: "" }
                )
                if (isAdminEmail(email) && snap.getString("role") != "admin") {
                    patch["role"] = "admin"
                }
                docRef.set(patch, SetOptions.merge()).await()
                return getCurrentUser() ?: normalizeUser(snap)
            }

            val base = email.substringBefore("@")
                .lowercase(Locale.ROOT)
                .replace(Regex("[^a-z0-9._-]"), "")
                .take(18)
            var candidate = if (base.length >= 3) base else "user_${uid.take(5)}"
            val dup = db.collection("users")
                .whereEqualTo("usernameLower", candidate)
                .limit(1)
                .get()
                .await()
            if (!dup.isEmpty) {
                candidate = "${candidate.take(16)}_${uid.take(4).lowercase(Locale.ROOT)}"
            }

            val now = nowIso()
            val user = User(
                id = uid,
                uid = uid,
                username = candidate,
                usernameLower = candidate.lowercase(Locale.ROOT),
                fullName = fbUser.displayName?.takeIf { it.isNotBlank() } ?: candidate,
                email = email,
                role = if (isAdminEmail(email)) "admin" else "user",
                favoriteMode = "chill",
                bio = "Conectado con Google en SoundAzar.",
                photoURL = fbUser.photoUrl?.toString() ?: "",
                provider = "google",
                createdAt = now,
                lastLogin = now
            )
            docRef.set(user).await()
            return user
        } catch (e: Exception) {
            throw Exception(mapError(e))
        }
    }

    suspend fun updateProfile(
        fullName: String,
        username: String,
        email: String,
        favoriteMode: String,
        bio: String,
        newPassword: String
    ): User {
        val fbUser = auth.currentUser ?: error("No hay sesión activa.")
        val current = getCurrentUser() ?: error("Perfil no encontrado.")

        val cleanName = fullName.trim()
        val cleanUser = username.trim().removePrefix("@")
        val cleanEmail = email.trim().lowercase(Locale.ROOT)
        val cleanBio = bio.trim().take(140)
        val cleanMode = favoriteMode.lowercase(Locale.ROOT).takeIf { it in MODE_VALUES } ?: current.favoriteMode

        require(cleanName.length >= 2) { "El nombre completo debe tener al menos 2 caracteres." }
        require(Regex("^[a-zA-Z0-9._-]{3,24}$").matches(cleanUser)) {
            "El usuario debe tener 3-24 caracteres (letras, números, . _ -)."
        }
        require(android.util.Patterns.EMAIL_ADDRESS.matcher(cleanEmail).matches()) {
            "Correo electrónico no válido."
        }
        if (newPassword.isNotEmpty()) {
            require(newPassword.length >= 6) { "La nueva contraseña debe tener al menos 6 caracteres." }
        }

        try {
            if (cleanUser.lowercase(Locale.ROOT) != current.username.lowercase(Locale.ROOT)) {
                val dup = db.collection("users")
                    .whereEqualTo("usernameLower", cleanUser.lowercase(Locale.ROOT))
                    .limit(1)
                    .get()
                    .await()
                if (!dup.isEmpty && dup.documents[0].id != fbUser.uid) {
                    throw IllegalArgumentException("El usuario @$cleanUser ya está en uso.")
                }
            }
            if (newPassword.isNotEmpty()) {
                fbUser.updatePassword(newPassword).await()
            }
            fbUser.updateProfile(
                UserProfileChangeRequest.Builder().setDisplayName(cleanUser).build()
            ).await()

            val patch = mapOf(
                "fullName" to cleanName,
                "username" to cleanUser,
                "usernameLower" to cleanUser.lowercase(Locale.ROOT),
                "email" to cleanEmail,
                "favoriteMode" to cleanMode,
                "bio" to cleanBio,
                "avatarColor" to current.avatarColor,
                "role" to current.role
            )
            db.collection("users").document(fbUser.uid).set(patch, SetOptions.merge()).await()
            return current.copy(
                fullName = cleanName,
                username = cleanUser,
                usernameLower = cleanUser.lowercase(Locale.ROOT),
                email = cleanEmail,
                favoriteMode = cleanMode,
                bio = cleanBio
            )
        } catch (e: Exception) {
            throw Exception(mapError(e))
        }
    }

    suspend fun updateProfilePhoto(
        context: Context,
        photoUri: Uri?,
        removePhoto: Boolean
    ): User {
        val fbUser = auth.currentUser ?: error("No hay sesión activa.")
        val current = getCurrentUser() ?: error("Perfil no encontrado.")
        val newPhotoUrl = when {
            removePhoto -> ""
            photoUri != null -> {
                val compressed = compressCoverUri(context, photoUri)
                if (compressed.isBlank()) throw IllegalArgumentException("No se pudo procesar la imagen seleccionada.")
                compressed
            }
            else -> current.photoURL
        }
        db.collection("users").document(fbUser.uid)
            .set(mapOf("photoURL" to newPhotoUrl), SetOptions.merge())
            .await()
        return current.copy(photoURL = newPhotoUrl)
    }

    suspend fun toggleFavorite(trackId: String): List<String> {
        val current = getCurrentUser() ?: return emptyList()
        val favs = current.favorites.toMutableList()
        if (trackId in favs) favs.remove(trackId) else favs.add(trackId)
        db.collection("users").document(current.uid)
            .set(mapOf("favorites" to favs), SetOptions.merge())
            .await()
        return favs
    }

    fun observeAllUsers(
        onResult: (List<User>) -> Unit,
        onError: (String) -> Unit
    ): ListenerRegistration {
        return db.collection("users").addSnapshotListener { snap, err ->
            if (err != null) {
                onError(mapError(err))
                return@addSnapshotListener
            }
            val list = snap?.documents?.mapNotNull { doc ->
                runCatching { normalizeUser(doc) }.getOrNull()
            } ?: emptyList()
            val sorted = list.sortedWith(
                compareBy<User> { if (it.isAdmin) 0 else 1 }
                    .thenByDescending { it.createdAt }
            )
            onResult(sorted)
        }
    }

    suspend fun updateUserRole(targetUid: String, newRole: String) {
        val current = getCurrentUser() ?: error("Sin sesión.")
        require(current.isAdmin) { "Solo administradores pueden cambiar roles." }
        require(targetUid != current.uid) { "No puedes cambiar tu propio rol." }
        require(newRole == "admin" || newRole == "user") { "Rol no válido." }
        db.collection("users").document(targetUid)
            .set(mapOf("role" to newRole), SetOptions.merge())
            .await()
    }

    suspend fun deleteUser(targetUid: String) {
        val current = getCurrentUser() ?: error("Sin sesión.")
        require(current.isAdmin) { "Solo administradores pueden eliminar usuarios." }
        require(targetUid != current.uid) { "No puedes eliminar tu propia cuenta activa." }
        db.collection("users").document(targetUid).delete().await()
    }

    fun logout() {
        auth.signOut()
    }

    /* ==================== CATÁLOGO MUSICAL (FIRESTORE) ==================== */

    fun observeTracks(onResult: (List<Track>) -> Unit): ListenerRegistration {
        return db.collection("tracks").addSnapshotListener { snap, _ ->
            val custom = snap?.documents?.mapNotNull { doc ->
                if (doc.getString("title").isNullOrBlank()) null else normalizeTrack(doc)
            } ?: emptyList()
            val combined = (custom + Track.DEFAULT_TRACKS).distinctBy { it.id }
            onResult(sortTracks(combined))
        }
    }

    private suspend fun compressCoverUri(context: Context, uri: Uri?): String = withContext(Dispatchers.IO) {
        if (uri == null) return@withContext ""
        try {
            val raw = context.contentResolver.openInputStream(uri)?.use { BitmapFactory.decodeStream(it) }
                ?: return@withContext ""
            val maxDim = 320f
            val scale = minOf(1f, maxDim / maxOf(raw.width, raw.height).coerceAtLeast(1))
            val w = (raw.width * scale).toInt().coerceAtLeast(1)
            val h = (raw.height * scale).toInt().coerceAtLeast(1)
            val scaled = Bitmap.createScaledBitmap(raw, w, h, true)
            val out = ByteArrayOutputStream()
            scaled.compress(Bitmap.CompressFormat.JPEG, 82, out)
            val b64 = Base64.encodeToString(out.toByteArray(), Base64.NO_WRAP)
            "data:image/jpeg;base64,$b64"
        } catch (_: Exception) {
            ""
        }
    }

    suspend fun addYouTubeTrack(
        context: Context,
        title: String,
        youtubeUrl: String,
        mode: String,
        coverUri: Uri?
    ): Track {
        val current = getCurrentUser() ?: error("Sin sesión.")
        require(current.isAdmin) { "Solo administradores pueden subir canciones." }
        val ytId = extractYouTubeId(youtubeUrl)
            ?: throw IllegalArgumentException("Introduce un enlace de YouTube válido.")
        val cleanMode = mode.lowercase(Locale.ROOT).takeIf { it in TRACK_MODES } ?: "chill"
        val cleanTitle = title.trim().ifBlank { "YouTube Audio · $ytId" }
        val customCover = compressCoverUri(context, coverUri)
        val coverUrl = customCover.ifBlank { "https://i.ytimg.com/vi/$ytId/hqdefault.jpg" }
        val id = "trk_youtube_${System.currentTimeMillis()}"

        val track = Track(
            id = id,
            title = cleanTitle,
            sub = "YouTube Stream · Solo audio • @${current.username}",
            mode = cleanMode,
            category = "${cleanMode.uppercase(Locale.ROOT)} · YOUTUBE",
            sourceType = "youtube",
            youtubeId = ytId,
            coverUrl = coverUrl,
            custom = true,
            author = "@${current.username}",
            createdAt = nowIso()
        )
        db.collection("tracks").document(id).set(track).await()
        return track
    }

    suspend fun addMp3Track(
        context: Context,
        title: String,
        mp3Uri: Uri?,
        mp3Url: String,
        mode: String,
        coverUri: Uri?
    ): Track {
        val current = getCurrentUser() ?: error("Sin sesión.")
        require(current.isAdmin) { "Solo administradores pueden subir canciones." }
        val cleanMode = mode.lowercase(Locale.ROOT).takeIf { it in TRACK_MODES } ?: "chill"
        val coverUrl = compressCoverUri(context, coverUri)
        val id = "trk_mp3_${System.currentTimeMillis()}"

        if (mp3Uri != null) {
            val bytes = withContext(Dispatchers.IO) {
                context.contentResolver.openInputStream(mp3Uri)?.use { it.readBytes() }
            } ?: throw IllegalArgumentException("No se pudo leer el archivo MP3.")
            require(bytes.size <= 10 * 1024 * 1024) { "El archivo MP3 supera el límite de 10 MB." }

            val base64 = withContext(Dispatchers.Default) {
                Base64.encodeToString(bytes, Base64.NO_WRAP)
            }
            val chunkSize = 450_000
            val totalChunks = (base64.length + chunkSize - 1) / chunkSize
            val mb = String.format(Locale.US, "%.1f MB", bytes.size / (1024.0 * 1024.0))
            val cleanTitle = title.trim().ifBlank { "Pista MP3" }

            val track = Track(
                id = id,
                title = cleanTitle,
                sub = "MP3 en Firebase • $mb",
                mode = cleanMode,
                category = "${cleanMode.uppercase(Locale.ROOT)} · MP3 CLOUD",
                sourceType = "mp3",
                coverUrl = coverUrl,
                mimeType = context.contentResolver.getType(mp3Uri) ?: "audio/mpeg",
                chunkCount = totalChunks,
                custom = true,
                author = "@${current.username}",
                createdAt = nowIso()
            )
            val trackRef = db.collection("tracks").document(id)
            trackRef.set(track).await()
            for (i in 0 until totalChunks) {
                val end = minOf((i + 1) * chunkSize, base64.length)
                val slice = base64.substring(i * chunkSize, end)
                trackRef.collection("chunks").document(i.toString())
                    .set(mapOf("index" to i, "data" to slice))
                    .await()
            }
            // Cachear localmente para reproducción instantánea
            withContext(Dispatchers.IO) {
                File(context.cacheDir, "$id.mp3").writeBytes(bytes)
            }
            return track
        }

        val cleanUrl = mp3Url.trim()
        require(cleanUrl.startsWith("http://", true) || cleanUrl.startsWith("https://", true)) {
            "Selecciona un archivo MP3 o pega una URL directa .mp3."
        }
        val track = Track(
            id = id,
            title = title.trim().ifBlank { "Pista MP3 Online" },
            sub = "MP3 Stream • @${current.username}",
            mode = cleanMode,
            category = "${cleanMode.uppercase(Locale.ROOT)} · MP3",
            sourceType = "mp3",
            audioUrl = cleanUrl,
            coverUrl = coverUrl,
            custom = true,
            author = "@${current.username}",
            createdAt = nowIso()
        )
        db.collection("tracks").document(id).set(track).await()
        return track
    }

    suspend fun downloadMp3ToCache(context: Context, track: Track): File? = withContext(Dispatchers.IO) {
        val cached = File(context.cacheDir, "${track.id}.mp3")
        if (cached.exists() && cached.length() > 0) return@withContext cached
        if (track.chunkCount <= 0) return@withContext null

        val snap = db.collection("tracks").document(track.id).collection("chunks").get().await()
        val parts = snap.documents.mapNotNull { d ->
            val data = d.getString("data") ?: return@mapNotNull null
            val idx = (d.getLong("index") ?: 0L).toInt()
            idx to data
        }.sortedBy { it.first }
        if (parts.isEmpty()) return@withContext null

        val fullBase64 = parts.joinToString("") { it.second }.substringAfter("base64,")
        val bytes = Base64.decode(fullBase64, Base64.DEFAULT)
        cached.writeBytes(bytes)
        cached
    }

    suspend fun updateTrack(
        context: Context,
        track: Track,
        newTitle: String,
        newMode: String,
        newYoutubeUrl: String?,
        newCoverUri: Uri?,
        removeCover: Boolean
    ) {
        val current = getCurrentUser() ?: error("Sin sesión.")
        require(current.isAdmin) { "Solo administradores pueden modificar canciones." }
        val cleanTitle = newTitle.trim()
        require(cleanTitle.length >= 2) { "El título debe tener al menos 2 caracteres." }
        val cleanMode = newMode.lowercase(Locale.ROOT).takeIf { it in TRACK_MODES } ?: track.mode
        val suffix = when (track.sourceType) {
            "youtube" -> "YOUTUBE"
            "mp3" -> "MP3 CLOUD"
            else -> "CUSTOM"
        }
        val patch = mutableMapOf<String, Any>(
            "title" to cleanTitle,
            "mode" to cleanMode,
            "category" to "${cleanMode.uppercase(Locale.ROOT)} · $suffix"
        )
        if (track.sourceType == "youtube" && !newYoutubeUrl.isNullOrBlank()) {
            val ytId = extractYouTubeId(newYoutubeUrl)
                ?: throw IllegalArgumentException("Enlace de YouTube no válido.")
            patch["youtubeId"] = ytId
        }
        if (removeCover) {
            patch["coverUrl"] = ""
        } else if (newCoverUri != null) {
            val b64 = compressCoverUri(context, newCoverUri)
            if (b64.isNotBlank()) patch["coverUrl"] = b64
        }
        db.collection("tracks").document(track.id).set(patch, SetOptions.merge()).await()
    }

    suspend fun deleteTrack(context: Context, track: Track) {
        val current = getCurrentUser() ?: error("Sin sesión.")
        require(current.isAdmin) { "Solo administradores pueden eliminar canciones." }
        val ref = db.collection("tracks").document(track.id)
        runCatching {
            val chunks = ref.collection("chunks").get().await()
            chunks.documents.forEach { it.reference.delete().await() }
        }
        ref.delete().await()
        File(context.cacheDir, "${track.id}.mp3").delete()
    }
}
