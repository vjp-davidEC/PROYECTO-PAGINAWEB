/* ==========================================================================
   kotlin-files.js — Visor de código de referencia en el panel de aplicacion.html
   Contiene los archivos de arquitectura de ejemplo que se muestran en el editor
   lateral y se sincronizan según la pantalla abierta en el móvil.
   ========================================================================== */

(function (global) {
  'use strict';

  const KOTLIN_FILES = [
    {
      id: 'SplashActivity.kt',
      folder: 'ui/auth',
      screen: 'splash',
      code: `package com.soundazar.app.ui.auth

import android.content.Intent
import android.os.Bundle
import androidx.appcompat.app.AppCompatActivity
import androidx.lifecycle.lifecycleScope
import com.google.firebase.auth.FirebaseAuth
import com.soundazar.app.databinding.ActivitySplashBinding
import com.soundazar.app.ui.home.WelcomeActivity
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch

class SplashActivity : AppCompatActivity() {

    private lateinit var binding: ActivitySplashBinding
    private val auth: FirebaseAuth by lazy { FirebaseAuth.getInstance() }

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        binding = ActivitySplashBinding.inflate(layoutInflater)
        setContentView(binding.root)

        // Muestra el icono oficial y la imagen de bienvenida de SoundAzar
        lifecycleScope.launch {
            delay(950L)
            val destination = if (auth.currentUser != null) {
                WelcomeActivity::class.java
            } else {
                LoginActivity::class.java
            }
            startActivity(Intent(this@SplashActivity, destination))
            finish()
        }
    }
}`
    },
    {
      id: 'LoginActivity.kt',
      folder: 'ui/auth',
      screen: 'login',
      code: `package com.soundazar.app.ui.auth

import android.content.Intent
import android.os.Bundle
import android.widget.Toast
import androidx.appcompat.app.AppCompatActivity
import androidx.lifecycle.lifecycleScope
import com.google.firebase.auth.GoogleAuthProvider
import com.soundazar.app.data.FirebaseRepository
import com.soundazar.app.databinding.ActivityLoginBinding
import com.soundazar.app.ui.home.WelcomeActivity
import kotlinx.coroutines.launch

class LoginActivity : AppCompatActivity() {

    private lateinit var binding: ActivityLoginBinding
    private val repo = FirebaseRepository()

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        binding = ActivityLoginBinding.inflate(layoutInflater)
        setContentView(binding.root)

        binding.btnLogin.setOnClickListener {
            val identifier = binding.etIdentifier.text.toString().trim()
            val password = binding.etPassword.text.toString()
            signInWithEmailOrUsername(identifier, password)
        }

        binding.btnGoogleSignIn.setOnClickListener {
            launchGoogleCredentialFlow()
        }

        binding.btnGoRegister.setOnClickListener {
            startActivity(Intent(this, RegisterActivity::class.java))
        }
    }

    private fun signInWithEmailOrUsername(identifier: String, pass: String) {
        lifecycleScope.launch {
            runCatching { repo.login(identifier, pass) }
                .onSuccess { user ->
                    val intent = Intent(this@LoginActivity, WelcomeActivity::class.java)
                    intent.putExtra("EXTRA_USERNAME", user.username)
                    startActivity(intent)
                    finish()
                }
                .onFailure { err ->
                    Toast.makeText(this@LoginActivity, err.message, Toast.LENGTH_LONG).show()
                }
        }
    }

    private fun launchGoogleCredentialFlow() {
        // Inicia sesión con GoogleAuthProvider y sincroniza el rol en Firestore
        lifecycleScope.launch {
            runCatching { repo.loginWithGoogle(this@LoginActivity) }
                .onSuccess {
                    startActivity(Intent(this@LoginActivity, WelcomeActivity::class.java))
                    finish()
                }
                .onFailure { err ->
                    Toast.makeText(this@LoginActivity, err.message, Toast.LENGTH_SHORT).show()
                }
        }
    }
}`
    },
    {
      id: 'RegisterActivity.kt',
      folder: 'ui/auth',
      screen: 'register',
      code: `package com.soundazar.app.ui.auth

import android.content.Intent
import android.os.Bundle
import android.widget.Toast
import androidx.appcompat.app.AppCompatActivity
import androidx.lifecycle.lifecycleScope
import com.soundazar.app.data.FirebaseRepository
import com.soundazar.app.databinding.ActivityRegisterBinding
import com.soundazar.app.ui.home.WelcomeActivity
import kotlinx.coroutines.launch

class RegisterActivity : AppCompatActivity() {

    private lateinit var binding: ActivityRegisterBinding
    private val repo = FirebaseRepository()

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        binding = ActivityRegisterBinding.inflate(layoutInflater)
        setContentView(binding.root)

        binding.toolbar.setNavigationOnClickListener { finish() }

        binding.btnRegister.setOnClickListener {
            val fullName = binding.etFullName.text.toString().trim()
            val username = binding.etUsername.text.toString().trim()
            val email = binding.etEmail.text.toString().trim().lowercase()
            val password = binding.etPassword.text.toString()
            val confirm = binding.etConfirmPassword.text.toString()
            val favoriteMode = binding.spFavoriteMode.selectedItem.toString()
            val bio = binding.etBio.text.toString().trim()

            if (password != confirm) {
                binding.etConfirmPassword.error = "Las contraseñas no coinciden"
                return@setOnClickListener
            }

            lifecycleScope.launch {
                runCatching {
                    repo.registerUser(
                        fullName = fullName,
                        username = username,
                        email = email,
                        password = password,
                        favoriteMode = favoriteMode,
                        bio = bio
                    )
                }.onSuccess {
                    startActivity(Intent(this@RegisterActivity, WelcomeActivity::class.java))
                    finishAffinity()
                }.onFailure { err ->
                    Toast.makeText(this@RegisterActivity, err.message, Toast.LENGTH_LONG).show()
                }
            }
        }
    }
}`
    },
    {
      id: 'WelcomeActivity.kt',
      folder: 'ui/home',
      screen: 'welcome',
      code: `package com.soundazar.app.ui.home

import android.content.Intent
import android.os.Bundle
import android.view.View
import androidx.appcompat.app.AppCompatActivity
import androidx.lifecycle.lifecycleScope
import com.soundazar.app.data.FirebaseRepository
import com.soundazar.app.data.model.UserRole
import com.soundazar.app.databinding.ActivityWelcomeBinding
import com.soundazar.app.ui.admin.AdminUsersActivity
import com.soundazar.app.ui.player.PlayerActivity
import com.soundazar.app.ui.profile.ProfileEditActivity
import kotlinx.coroutines.launch

class WelcomeActivity : AppCompatActivity() {

    private lateinit var binding: ActivityWelcomeBinding
    private val repo = FirebaseRepository()

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        binding = ActivityWelcomeBinding.inflate(layoutInflater)
        setContentView(binding.root)

        lifecycleScope.launch {
            val user = repo.getCurrentUser() ?: return@launch

            // Saludo personalizado con el nombre de usuario
            binding.tvGreeting.text = "¡Bienvenido/a, @\${user.username}!"
            binding.tvBio.text = user.bio
            binding.chipRole.text = if (user.role == UserRole.ADMIN) "Administrador" else "Oyente"

            // Control de roles: solo los administradores ven el Panel Admin
            val isAdmin = user.role == UserRole.ADMIN
            binding.cardAdminPanel.visibility = if (isAdmin) View.VISIBLE else View.GONE
            binding.bottomNav.menu.findItem(R.id.nav_admin).isVisible = isAdmin
        }

        binding.cardPlayer.setOnClickListener {
            startActivity(Intent(this, PlayerActivity::class.java))
        }
        binding.cardProfile.setOnClickListener {
            startActivity(Intent(this, ProfileEditActivity::class.java))
        }
        binding.cardAdminPanel.setOnClickListener {
            startActivity(Intent(this, AdminUsersActivity::class.java))
        }
    }
}`
    },
    {
      id: 'PlayerActivity.kt',
      folder: 'ui/player',
      screen: 'player',
      code: `package com.soundazar.app.ui.player

import android.content.Intent
import android.os.Bundle
import androidx.appcompat.app.AppCompatActivity
import androidx.core.content.ContextCompat
import androidx.lifecycle.lifecycleScope
import com.soundazar.app.data.FirebaseRepository
import com.soundazar.app.databinding.ActivityPlayerBinding
import com.soundazar.app.service.AudioForegroundService
import kotlinx.coroutines.launch

class PlayerActivity : AppCompatActivity() {

    private lateinit var binding: ActivityPlayerBinding
    private val repo = FirebaseRepository()
    private var isPlaying = false
    private var currentTrackId = "trk_chill_1"

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        binding = ActivityPlayerBinding.inflate(layoutInflater)
        setContentView(binding.root)

        binding.btnPlayPause.setOnClickListener {
            isPlaying = !isPlaying
            val serviceIntent = Intent(this, AudioForegroundService::class.java).apply {
                action = if (isPlaying) "ACTION_PLAY" else "ACTION_PAUSE"
                putExtra("TRACK_ID", currentTrackId)
            }
            ContextCompat.startForegroundService(this, serviceIntent)
        }

        binding.btnFavorite.setOnClickListener {
            lifecycleScope.launch {
                val favs = repo.toggleFavorite(currentTrackId)
                binding.btnFavorite.isSelected = favs.contains(currentTrackId)
            }
        }
    }
}`
    },
    {
      id: 'ProfileEditActivity.kt',
      folder: 'ui/profile',
      screen: 'profile',
      code: `package com.soundazar.app.ui.profile

import android.content.Intent
import android.os.Bundle
import android.widget.Toast
import androidx.appcompat.app.AppCompatActivity
import androidx.lifecycle.lifecycleScope
import com.soundazar.app.data.FirebaseRepository
import com.soundazar.app.databinding.ActivityProfileEditBinding
import com.soundazar.app.ui.auth.LoginActivity
import kotlinx.coroutines.launch

class ProfileEditActivity : AppCompatActivity() {

    private lateinit var binding: ActivityProfileEditBinding
    private val repo = FirebaseRepository()

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        binding = ActivityProfileEditBinding.inflate(layoutInflater)
        setContentView(binding.root)

        loadUserData()

        binding.btnSaveChanges.setOnClickListener {
            lifecycleScope.launch {
                runCatching {
                    repo.updateProfile(
                        fullName = binding.etFullName.text.toString().trim(),
                        username = binding.etUsername.text.toString().trim(),
                        email = binding.etEmail.text.toString().trim(),
                        favoriteMode = binding.spFavoriteMode.selectedItem.toString(),
                        bio = binding.etBio.text.toString().trim(),
                        newPassword = binding.etNewPassword.text.toString()
                    )
                }.onSuccess {
                    Toast.makeText(this@ProfileEditActivity, "Datos guardados", Toast.LENGTH_SHORT).show()
                }.onFailure { err ->
                    Toast.makeText(this@ProfileEditActivity, err.message, Toast.LENGTH_LONG).show()
                }
            }
        }

        binding.btnLogout.setOnClickListener {
            repo.logout()
            startActivity(Intent(this, LoginActivity::class.java))
            finishAffinity()
        }
    }

    private fun loadUserData() = lifecycleScope.launch {
        val user = repo.getCurrentUser() ?: return@launch
        binding.etFullName.setText(user.fullName)
        binding.etUsername.setText(user.username)
        binding.etEmail.setText(user.email)
        binding.etBio.setText(user.bio)
    }
}`
    },
    {
      id: 'AdminUsersActivity.kt',
      folder: 'ui/admin',
      screen: 'admin',
      code: `package com.soundazar.app.ui.admin

import android.os.Bundle
import android.widget.Toast
import androidx.appcompat.app.AppCompatActivity
import androidx.lifecycle.lifecycleScope
import com.google.android.material.dialog.MaterialAlertDialogBuilder
import com.soundazar.app.data.FirebaseRepository
import com.soundazar.app.data.model.User
import com.soundazar.app.data.model.UserRole
import com.soundazar.app.databinding.ActivityAdminUsersBinding
import kotlinx.coroutines.launch

class AdminUsersActivity : AppCompatActivity() {

    private lateinit var binding: ActivityAdminUsersBinding
    private val repo = FirebaseRepository()
    private lateinit var adapter: UsersAdminAdapter

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        binding = ActivityAdminUsersBinding.inflate(layoutInflater)
        setContentView(binding.root)

        lifecycleScope.launch {
            val current = repo.getCurrentUser()
            if (current == null || current.role != UserRole.ADMIN) {
                Toast.makeText(this@AdminUsersActivity, "Solo Administradores", Toast.LENGTH_SHORT).show()
                finish()
                return@launch
            }
            observeUsersFromFirestore()
        }
    }

    private fun observeUsersFromFirestore() {
        repo.observeAllUsers { users ->
            adapter.submitList(users)
            binding.tvTotalUsers.text = users.size.toString()
            binding.tvAdminCount.text = users.count { it.role == UserRole.ADMIN }.toString()
            binding.tvListenerCount.text = users.count { it.role == UserRole.USER }.toString()
        }
    }

    private fun confirmDeleteUser(target: User) {
        MaterialAlertDialogBuilder(this)
            .setTitle("Eliminar usuario")
            .setMessage("¿Seguro que deseas eliminar a @\${target.username}?")
            .setNegativeButton("Cancelar", null)
            .setPositiveButton("Eliminar") { _, _ ->
                lifecycleScope.launch {
                    runCatching { repo.deleteUser(target.uid) }
                        .onSuccess {
                            Toast.makeText(this@AdminUsersActivity, "Usuario eliminado", Toast.LENGTH_SHORT).show()
                        }
                        .onFailure { err ->
                            Toast.makeText(this@AdminUsersActivity, err.message, Toast.LENGTH_LONG).show()
                        }
                }
            }
            .show()
    }
}`
    },
    {
      id: 'FirebaseRepository.kt',
      folder: 'data',
      screen: null,
      code: `package com.soundazar.app.data

import com.google.firebase.auth.FirebaseAuth
import com.google.firebase.firestore.FirebaseFirestore
import com.google.firebase.firestore.SetOptions
import com.soundazar.app.data.model.User
import com.soundazar.app.data.model.UserRole
import kotlinx.coroutines.tasks.await

class FirebaseRepository(
    private val auth: FirebaseAuth = FirebaseAuth.getInstance(),
    private val db: FirebaseFirestore = FirebaseFirestore.getInstance()
) {
    companion object {
        val ADMIN_EMAILS = setOf(
            "descuderoc03@informatica.iesvalledeljerteplasencia.es",
            "jatarrerom01@informatica.iesvalledeljerteplasencia.es"
        )
    }

    suspend fun registerUser(
        fullName: String,
        username: String,
        email: String,
        password: String,
        favoriteMode: String,
        bio: String
    ): User {
        val cred = auth.createUserWithEmailAndPassword(email, password).await()
        val uid = cred.user?.uid ?: error("UID nulo en FirebaseAuth")
        val role = if (email.lowercase() in ADMIN_EMAILS) UserRole.ADMIN else UserRole.USER

        val user = User(
            uid = uid,
            username = username,
            fullName = fullName,
            email = email.lowercase(),
            role = role,
            favoriteMode = favoriteMode,
            bio = bio
        )
        db.collection("users").document(uid).set(user).await()
        return user
    }

    suspend fun updateProfile(
        fullName: String,
        username: String,
        email: String,
        favoriteMode: String,
        bio: String,
        newPassword: String
    ) {
        val fbUser = auth.currentUser ?: error("Sin sesión activa")
        if (newPassword.length >= 6) {
            fbUser.updatePassword(newPassword).await()
        }
        val patch = mapOf(
            "fullName" to fullName,
            "username" to username,
            "usernameLower" to username.lowercase(),
            "email" to email.lowercase(),
            "favoriteMode" to favoriteMode,
            "bio" to bio
        )
        db.collection("users").document(fbUser.uid)
            .set(patch, SetOptions.merge()).await()
    }

    suspend fun deleteUser(targetUid: String) {
        val currentUid = auth.currentUser?.uid
        require(targetUid != currentUid) { "No puedes eliminar tu propia cuenta" }
        db.collection("users").document(targetUid).delete().await()
    }

    fun observeAllUsers(onUpdate: (List<User>) -> Unit) {
        db.collection("users").addSnapshotListener { snap, _ ->
            val users = snap?.documents?.mapNotNull { it.toObject(User::class.java) } ?: emptyList()
            onUpdate(users)
        }
    }

    fun logout() = auth.signOut()
}`
    },
    {
      id: 'UserModel.kt',
      folder: 'data/model',
      screen: null,
      code: `package com.soundazar.app.data.model

enum class UserRole {
    ADMIN,
    USER
}

data class User(
    val uid: String = "",
    val username: String = "",
    val fullName: String = "",
    val email: String = "",
    val role: UserRole = UserRole.USER,
    val favoriteMode: String = "chill",
    val bio: String = "",
    val avatarColor: String = "#00e5e9",
    val photoURL: String = "",
    val favorites: List<String> = emptyList(),
    val createdAt: String = ""
)`
    },
    {
      id: 'build.gradle.kts',
      folder: 'gradle',
      screen: null,
      code: `plugins {
    id("com.android.application")
    id("org.jetbrains.kotlin.android")
    id("com.google.gms.google-services")
}

android {
    namespace = "com.soundazar.app"
    compileSdk = 35

    defaultConfig {
        applicationId = "com.soundazar.app"
        minSdk = 26
        targetSdk = 35
        versionCode = 1
        versionName = "1.0.0"
    }

    buildFeatures {
        viewBinding = true
    }
}

dependencies {
    implementation(platform("com.google.firebase:firebase-bom:33.5.1"))
    implementation("com.google.firebase:firebase-auth-ktx")
    implementation("com.google.firebase:firebase-firestore-ktx")
    implementation("com.google.android.gms:play-services-auth:21.2.0")
    implementation("com.google.android.material:material:1.12.0")
}`
    }
  ];

  global.SOUNDAZAR_KOTLIN_FILES = KOTLIN_FILES;
})(window);
