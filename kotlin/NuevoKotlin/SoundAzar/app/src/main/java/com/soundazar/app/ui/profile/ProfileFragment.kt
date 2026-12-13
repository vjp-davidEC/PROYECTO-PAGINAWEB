package com.soundazar.app.ui.profile

import android.net.Uri
import android.os.Bundle
import android.view.LayoutInflater
import android.view.View
import android.view.ViewGroup
import android.widget.ArrayAdapter
import android.widget.Toast
import androidx.activity.result.contract.ActivityResultContracts
import androidx.fragment.app.Fragment
import androidx.lifecycle.lifecycleScope
import com.soundazar.app.R
import com.soundazar.app.data.CoverLoader
import com.soundazar.app.data.model.User
import com.soundazar.app.databinding.FragmentProfileBinding
import com.soundazar.app.ui.MainActivity
import kotlinx.coroutines.launch

class ProfileFragment : Fragment() {

    private var _binding: FragmentProfileBinding? = null
    private val binding get() = _binding!!

    private val modeValues = listOf("chill", "gym", "study", "podcast")
    private val modeLabels = listOf("Modo Chill", "Modo Gym", "Modo Study", "Modo Podcast")

    private val userListener: (User) -> Unit = { user -> populate(user) }

    private val pickPhotoLauncher = registerForActivityResult(ActivityResultContracts.OpenDocument()) { uri: Uri? ->
        val main = activity as? MainActivity ?: return@registerForActivityResult
        if (uri != null) {
            uploadProfilePhoto(main, uri, remove = false)
        }
    }

    override fun onCreateView(
        inflater: LayoutInflater,
        container: ViewGroup?,
        savedInstanceState: Bundle?
    ): View {
        _binding = FragmentProfileBinding.inflate(inflater, container, false)
        return binding.root
    }

    override fun onViewCreated(view: View, savedInstanceState: Bundle?) {
        super.onViewCreated(view, savedInstanceState)

        val main = activity as? MainActivity ?: return
        val adapter = ArrayAdapter(requireContext(), R.layout.item_spinner_dark, modeLabels).apply {
            setDropDownViewResource(R.layout.item_spinner_dark)
        }
        binding.spFavoriteMode.adapter = adapter

        main.addUserListener(userListener)

        binding.avatarPickerBox.setOnClickListener {
            pickPhotoLauncher.launch(arrayOf("image/*"))
        }
        binding.btnRemovePhoto.setOnClickListener {
            uploadProfilePhoto(main, null, remove = true)
        }
        binding.btnSave.setOnClickListener { saveChanges(main) }
        binding.btnLogout.setOnClickListener { main.logoutAndExit() }
    }

    private fun populate(user: User) {
        val b = _binding ?: return
        b.tvProfileHeaderUser.text = "@${user.username}"
        b.tvProfileInitials.text = user.initials
        if (user.photoURL.isNotBlank()) {
            b.ivProfilePhoto.visibility = View.VISIBLE
            b.tvProfileInitials.visibility = View.GONE
            b.btnRemovePhoto.visibility = View.VISIBLE
            CoverLoader.load(viewLifecycleOwner.lifecycleScope, b.ivProfilePhoto, user.photoURL)
        } else {
            b.ivProfilePhoto.visibility = View.GONE
            b.tvProfileInitials.visibility = View.VISIBLE
            b.btnRemovePhoto.visibility = View.GONE
        }

        if (b.etFullName.text.isNullOrBlank()) b.etFullName.setText(user.fullName)
        if (b.etUsername.text.isNullOrBlank()) b.etUsername.setText(user.username)
        if (b.etEmail.text.isNullOrBlank()) b.etEmail.setText(user.email)
        if (b.etBio.text.isNullOrBlank()) b.etBio.setText(user.bio)
        b.etRoleReadOnly.setText(if (user.isAdmin) "Administrador" else "Oyente")
        val modeIdx = modeValues.indexOf(user.favoriteMode).coerceAtLeast(0)
        b.spFavoriteMode.setSelection(modeIdx)
    }

    private fun uploadProfilePhoto(main: MainActivity, uri: Uri?, remove: Boolean) {
        setLoading(true)
        viewLifecycleOwner.lifecycleScope.launch {
            try {
                val updated = main.repo.updateProfilePhoto(requireContext(), uri, remove)
                main.updateLocalUser(updated)
                Toast.makeText(
                    requireContext(),
                    if (remove) "Foto de perfil eliminada." else "Foto de perfil actualizada.",
                    Toast.LENGTH_SHORT
                ).show()
            } catch (e: Exception) {
                Toast.makeText(
                    requireContext(),
                    e.message ?: "No se pudo actualizar la foto de perfil.",
                    Toast.LENGTH_LONG
                ).show()
            } finally {
                setLoading(false)
            }
        }
    }

    private fun saveChanges(main: MainActivity) {
        val fullName = binding.etFullName.text?.toString().orEmpty()
        val username = binding.etUsername.text?.toString().orEmpty()
        val email = binding.etEmail.text?.toString().orEmpty()
        val bio = binding.etBio.text?.toString().orEmpty()
        val newPassword = binding.etNewPassword.text?.toString().orEmpty()
        val mode = modeValues.getOrElse(binding.spFavoriteMode.selectedItemPosition) { "chill" }

        setLoading(true)
        viewLifecycleOwner.lifecycleScope.launch {
            try {
                val updated = main.repo.updateProfile(fullName, username, email, mode, bio, newPassword)
                main.updateLocalUser(updated)
                binding.etNewPassword.setText("")
                Toast.makeText(requireContext(), "Perfil actualizado en Firebase.", Toast.LENGTH_SHORT).show()
            } catch (e: Exception) {
                Toast.makeText(
                    requireContext(),
                    e.message ?: "Error al guardar cambios.",
                    Toast.LENGTH_LONG
                ).show()
            } finally {
                setLoading(false)
            }
        }
    }

    private fun setLoading(loading: Boolean) {
        val b = _binding ?: return
        b.progressProfile.visibility = if (loading) View.VISIBLE else View.GONE
        b.btnSave.isEnabled = !loading
        b.btnRemovePhoto.isEnabled = !loading
    }

    override fun onDestroyView() {
        super.onDestroyView()
        (activity as? MainActivity)?.removeUserListener(userListener)
        _binding = null
    }
}
