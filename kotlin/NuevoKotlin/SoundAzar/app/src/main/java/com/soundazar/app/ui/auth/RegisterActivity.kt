package com.soundazar.app.ui.auth

import android.content.Intent
import android.os.Bundle
import android.view.View
import android.widget.ArrayAdapter
import android.widget.Toast
import androidx.appcompat.app.AppCompatActivity
import androidx.lifecycle.lifecycleScope
import com.soundazar.app.R
import com.soundazar.app.data.FirebaseRepository
import com.soundazar.app.databinding.ActivityRegisterBinding
import com.soundazar.app.ui.MainActivity
import kotlinx.coroutines.launch

class RegisterActivity : AppCompatActivity() {

    private lateinit var binding: ActivityRegisterBinding
    private val repo = FirebaseRepository()
    private val modeValues = listOf("chill", "gym", "study", "podcast")
    private val modeLabels = listOf("Modo Chill", "Modo Gym", "Modo Study", "Modo Podcast")

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        binding = ActivityRegisterBinding.inflate(layoutInflater)
        setContentView(binding.root)

        binding.toolbar.setNavigationOnClickListener { finish() }

        val adapter = ArrayAdapter(this, R.layout.item_spinner_dark, modeLabels).apply {
            setDropDownViewResource(R.layout.item_spinner_dark)
        }
        binding.spFavoriteMode.adapter = adapter

        binding.btnRegister.setOnClickListener { doRegister() }
    }

    private fun doRegister() {
        val fullName = binding.etFullName.text?.toString().orEmpty()
        val username = binding.etUsername.text?.toString().orEmpty()
        val email = binding.etEmail.text?.toString().orEmpty()
        val password = binding.etPassword.text?.toString().orEmpty()
        val confirm = binding.etConfirmPassword.text?.toString().orEmpty()
        val bio = binding.etBio.text?.toString().orEmpty()
        val mode = modeValues.getOrElse(binding.spFavoriteMode.selectedItemPosition) { "chill" }

        setLoading(true)
        lifecycleScope.launch {
            try {
                repo.register(fullName, username, email, password, confirm, mode, bio)
                Toast.makeText(this@RegisterActivity, "¡Cuenta creada en SoundAzar!", Toast.LENGTH_SHORT).show()
                startActivity(Intent(this@RegisterActivity, MainActivity::class.java).apply {
                    flags = Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_CLEAR_TASK
                })
                finish()
            } catch (e: Exception) {
                Toast.makeText(
                    this@RegisterActivity,
                    e.message ?: "Error al registrar usuario.",
                    Toast.LENGTH_LONG
                ).show()
            } finally {
                setLoading(false)
            }
        }
    }

    private fun setLoading(loading: Boolean) {
        binding.progressRegister.visibility = if (loading) View.VISIBLE else View.GONE
        binding.btnRegister.isEnabled = !loading
    }
}
