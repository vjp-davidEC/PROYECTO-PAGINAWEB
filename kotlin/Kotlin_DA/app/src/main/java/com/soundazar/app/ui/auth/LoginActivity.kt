package com.soundazar.app.ui.auth

import android.content.Intent
import android.os.Bundle
import android.view.View
import android.widget.Toast
import androidx.activity.result.contract.ActivityResultContracts
import androidx.appcompat.app.AppCompatActivity
import androidx.lifecycle.lifecycleScope
import com.google.android.gms.auth.api.signin.GoogleSignIn
import com.google.android.gms.auth.api.signin.GoogleSignInOptions
import com.google.android.gms.common.api.ApiException
import com.soundazar.app.data.FirebaseRepository
import com.soundazar.app.databinding.ActivityLoginBinding
import com.soundazar.app.ui.MainActivity
import kotlinx.coroutines.launch

class LoginActivity : AppCompatActivity() {

    private lateinit var binding: ActivityLoginBinding
    private val repo = FirebaseRepository()

    private val googleLauncher = registerForActivityResult(
        ActivityResultContracts.StartActivityForResult()
    ) { result ->
        val task = GoogleSignIn.getSignedInAccountFromIntent(result.data)
        try {
            val account = task.getResult(ApiException::class.java)
            val idToken = account.idToken
            if (idToken.isNullOrBlank()) {
                toast("No se obtuvo token de Google. Revisa google-services.json y SHA-1.")
                return@registerForActivityResult
            }
            setLoading(true)
            lifecycleScope.launch {
                try {
                    repo.loginWithGoogleIdToken(idToken)
                    openMain()
                } catch (e: Exception) {
                    toast(e.message ?: "Error al iniciar sesión con Google.")
                } finally {
                    setLoading(false)
                }
            }
        } catch (e: ApiException) {
            toast("Acceso con Google cancelado o no configurado (código ${e.statusCode}).")
        }
    }

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        binding = ActivityLoginBinding.inflate(layoutInflater)
        setContentView(binding.root)

        binding.btnLogin.setOnClickListener { doLogin() }
        binding.btnGoogle.setOnClickListener { launchGoogleSignIn() }
        binding.btnGoRegister.setOnClickListener {
            startActivity(Intent(this, RegisterActivity::class.java))
        }
    }

    private fun doLogin() {
        val identifier = binding.etIdentifier.text?.toString().orEmpty()
        val password = binding.etPassword.text?.toString().orEmpty()
        setLoading(true)
        lifecycleScope.launch {
            try {
                repo.login(identifier, password)
                openMain()
            } catch (e: Exception) {
                toast(e.message ?: "Error al iniciar sesión.")
            } finally {
                setLoading(false)
            }
        }
    }

    private fun launchGoogleSignIn() {
        val clientIdRes = resources.getIdentifier("default_web_client_id", "string", packageName)
        if (clientIdRes == 0) {
            toast("Añade google-services.json con SHA-1 en app/ para usar Google Sign-In.")
            return
        }
        val webClientId = getString(clientIdRes)
        val gso = GoogleSignInOptions.Builder(GoogleSignInOptions.DEFAULT_SIGN_IN)
            .requestIdToken(webClientId)
            .requestEmail()
            .build()
        val client = GoogleSignIn.getClient(this, gso)
        client.signOut().addOnCompleteListener {
            googleLauncher.launch(client.signInIntent)
        }
    }

    private fun openMain() {
        startActivity(Intent(this, MainActivity::class.java).apply {
            flags = Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_CLEAR_TASK
        })
        finish()
    }

    private fun setLoading(loading: Boolean) {
        binding.progressLogin.visibility = if (loading) View.VISIBLE else View.GONE
        binding.btnLogin.isEnabled = !loading
        binding.btnGoogle.isEnabled = !loading
        binding.btnGoRegister.isEnabled = !loading
    }

    private fun toast(msg: String) {
        Toast.makeText(this, msg, Toast.LENGTH_LONG).show()
    }
}
