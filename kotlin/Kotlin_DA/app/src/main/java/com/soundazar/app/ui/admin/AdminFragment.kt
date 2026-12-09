package com.soundazar.app.ui.admin

import android.content.res.ColorStateList
import android.net.Uri
import android.os.Bundle
import android.provider.OpenableColumns
import android.view.LayoutInflater
import android.view.View
import android.view.ViewGroup
import android.widget.ArrayAdapter
import android.widget.Toast
import androidx.activity.result.contract.ActivityResultContracts
import androidx.core.content.ContextCompat
import androidx.core.widget.doAfterTextChanged
import androidx.fragment.app.Fragment
import androidx.lifecycle.lifecycleScope
import androidx.recyclerview.widget.LinearLayoutManager
import com.google.android.material.button.MaterialButton
import com.google.android.material.dialog.MaterialAlertDialogBuilder
import com.google.firebase.firestore.ListenerRegistration
import com.soundazar.app.R
import com.soundazar.app.audio.SoundAzarPlayerManager
import com.soundazar.app.data.model.Track
import com.soundazar.app.data.model.User
import com.soundazar.app.databinding.DialogEditTrackBinding
import com.soundazar.app.databinding.FragmentAdminBinding
import com.soundazar.app.ui.MainActivity
import com.soundazar.app.ui.player.TrackAdapter
import kotlinx.coroutines.launch

class AdminFragment : Fragment() {

    private var _binding: FragmentAdminBinding? = null
    private val binding get() = _binding!!

    private var usersListener: ListenerRegistration? = null
    private var allUsers: List<User> = emptyList()
    private lateinit var usersAdapter: UsersAdminAdapter
    private lateinit var catalogAdapter: TrackAdapter

    private val trackModes = listOf("chill", "gym", "study")
    private val trackModeLabels = listOf("Modo Chill", "Modo Gym", "Modo Study")

    private var sourceMode = "youtube" // "youtube" | "mp3"
    private var selectedMp3Uri: Uri? = null
    private var selectedCoverUri: Uri? = null

    private var editPendingCoverUri: Uri? = null
    private var editCoverButtonRef: MaterialButton? = null
    private var lastCatalogFingerprint: String? = null

    private val pickMp3Launcher = registerForActivityResult(ActivityResultContracts.OpenDocument()) { uri ->
        if (uri != null) {
            selectedMp3Uri = uri
            val name = queryDisplayName(uri) ?: "Archivo MP3 seleccionado"
            _binding?.btnPickMp3?.text = "MP3: $name"
            if (_binding?.etTrackTitle?.text.isNullOrBlank()) {
                _binding?.etTrackTitle?.setText(name.substringBeforeLast("."))
            }
        }
    }

    private val pickCoverLauncher = registerForActivityResult(ActivityResultContracts.OpenDocument()) { uri ->
        if (uri != null) {
            selectedCoverUri = uri
            val name = queryDisplayName(uri) ?: "Imagen seleccionada"
            _binding?.btnPickCover?.text = "Portada: $name"
        }
    }

    private val pickEditCoverLauncher = registerForActivityResult(ActivityResultContracts.OpenDocument()) { uri ->
        if (uri != null) {
            editPendingCoverUri = uri
            val name = queryDisplayName(uri) ?: "Nueva imagen"
            editCoverButtonRef?.text = "Portada: $name"
        }
    }

    private val tracksStateListener: (SoundAzarPlayerManager.State) -> Unit = { state ->
        val customTracks = state.tracks.filter { it.isCustomTrack }
        val fp = customTracks.joinToString(";") { "${it.id}|${it.title}|${it.mode}|${it.coverUrl}" }
        if (fp != lastCatalogFingerprint) {
            lastCatalogFingerprint = fp
            _binding?.let { b ->
                b.tvCatalogCount.text = "CANCIONES PUBLICADAS (${customTracks.size})"
                b.tvCatalogEmpty.visibility = if (customTracks.isEmpty()) View.VISIBLE else View.GONE
                catalogAdapter.submit(customTracks)
            }
        }
    }

    override fun onCreateView(
        inflater: LayoutInflater,
        container: ViewGroup?,
        savedInstanceState: Bundle?
    ): View {
        _binding = FragmentAdminBinding.inflate(inflater, container, false)
        return binding.root
    }

    override fun onViewCreated(view: View, savedInstanceState: Bundle?) {
        super.onViewCreated(view, savedInstanceState)

        val main = activity as? MainActivity ?: return
        val admin = main.currentUser
        if (admin == null || !admin.isAdmin) {
            Toast.makeText(requireContext(), "Acceso exclusivo para administradores.", Toast.LENGTH_SHORT).show()
            main.switchToTab(R.id.nav_home)
            return
        }

        // Sub-pestañas
        binding.btnTabUsers.setOnClickListener { showSection(users = true) }
        binding.btnTabCatalog.setOnClickListener { showSection(users = false) }
        showSection(users = true)

        // ==================== USUARIOS ====================
        usersAdapter = UsersAdminAdapter(
            scope = viewLifecycleOwner.lifecycleScope,
            currentAdminUid = admin.uid,
            onToggleRole = { target -> confirmRoleChange(main, target) },
            onDeleteUser = { target -> confirmDeleteUser(main, target) }
        )
        binding.rvUsers.layoutManager = LinearLayoutManager(requireContext())
        binding.rvUsers.adapter = usersAdapter

        binding.etSearch.doAfterTextChanged { applyUserFilter() }

        usersListener = main.repo.observeAllUsers(
            onResult = { list ->
                allUsers = list
                _binding?.let { b ->
                    b.tvTotalCount.text = list.size.toString()
                    b.tvAdminCount.text = list.count { it.isAdmin }.toString()
                    b.tvListenerCount.text = list.count { !it.isAdmin }.toString()
                }
                applyUserFilter()
            },
            onError = { err ->
                context?.let { Toast.makeText(it, err, Toast.LENGTH_LONG).show() }
            }
        )

        // ==================== CATÁLOGO MUSICAL ====================
        val modeAdapter = ArrayAdapter(requireContext(), R.layout.item_spinner_dark, trackModeLabels).apply {
            setDropDownViewResource(R.layout.item_spinner_dark)
        }
        binding.spTrackMode.adapter = modeAdapter

        binding.btnSrcYoutube.setOnClickListener { setSourceMode("youtube") }
        binding.btnSrcMp3.setOnClickListener { setSourceMode("mp3") }
        setSourceMode("youtube")

        binding.btnPickMp3.setOnClickListener {
            pickMp3Launcher.launch(arrayOf("audio/*"))
        }
        binding.btnPickCover.setOnClickListener {
            pickCoverLauncher.launch(arrayOf("image/*"))
        }
        binding.btnPublishTrack.setOnClickListener {
            publishTrack(main)
        }

        catalogAdapter = TrackAdapter(
            scope = viewLifecycleOwner.lifecycleScope,
            adminMode = true,
            onTrackClick = { track ->
                val all = SoundAzarPlayerManager.getState().tracks
                val idx = all.indexOfFirst { it.id == track.id }
                if (idx >= 0) {
                    SoundAzarPlayerManager.selectTrack(requireContext(), main.repo, idx, autoPlay = true)
                    main.switchToTab(R.id.nav_player)
                }
            },
            onEditClick = { track -> showEditTrackDialog(main, track) },
            onDeleteClick = { track -> confirmDeleteTrack(main, track) }
        )
        binding.rvCatalogTracks.layoutManager = LinearLayoutManager(requireContext())
        binding.rvCatalogTracks.adapter = catalogAdapter
        SoundAzarPlayerManager.addListener(tracksStateListener)
    }

    private fun showSection(users: Boolean) {
        val b = _binding ?: return
        b.layoutUsersSection.visibility = if (users) View.VISIBLE else View.GONE
        b.layoutCatalogSection.visibility = if (users) View.GONE else View.VISIBLE
        styleTabButton(b.btnTabUsers, users)
        styleTabButton(b.btnTabCatalog, !users)
    }

    private fun setSourceMode(mode: String) {
        sourceMode = mode
        val b = _binding ?: return
        val isYt = mode == "youtube"
        b.tilYoutubeUrl.visibility = if (isYt) View.VISIBLE else View.GONE
        b.layoutMp3Inputs.visibility = if (isYt) View.GONE else View.VISIBLE
        styleTabButton(b.btnSrcYoutube, isYt)
        styleTabButton(b.btnSrcMp3, !isYt)
    }

    private fun styleTabButton(btn: MaterialButton, active: Boolean) {
        val ctx = context ?: return
        if (active) {
            btn.backgroundTintList = ColorStateList.valueOf(ContextCompat.getColor(ctx, R.color.sa_cyan_soft))
            btn.strokeColor = ColorStateList.valueOf(ContextCompat.getColor(ctx, R.color.sa_cyan))
            btn.setTextColor(ContextCompat.getColor(ctx, R.color.sa_cyan))
        } else {
            btn.backgroundTintList = ColorStateList.valueOf(ContextCompat.getColor(ctx, R.color.sa_panel))
            btn.strokeColor = ColorStateList.valueOf(ContextCompat.getColor(ctx, R.color.sa_border))
            btn.setTextColor(ContextCompat.getColor(ctx, R.color.sa_muted))
        }
    }

    private fun applyUserFilter() {
        val q = _binding?.etSearch?.text?.toString()?.trim()?.lowercase().orEmpty()
        val filtered = if (q.isEmpty()) {
            allUsers
        } else {
            allUsers.filter {
                it.fullName.lowercase().contains(q) ||
                    it.username.lowercase().contains(q) ||
                    it.email.lowercase().contains(q)
            }
        }
        usersAdapter.submit(filtered)
    }

    private fun confirmRoleChange(main: MainActivity, user: User) {
        val nextRole = if (user.isAdmin) "user" else "admin"
        val nextLabel = if (nextRole == "admin") "Administrador" else "Oyente"
        MaterialAlertDialogBuilder(requireContext())
            .setTitle("Cambiar rol")
            .setMessage("¿Cambiar a @${user.username} al rol $nextLabel?")
            .setNegativeButton("Cancelar", null)
            .setPositiveButton("Confirmar") { _, _ ->
                viewLifecycleOwner.lifecycleScope.launch {
                    try {
                        main.repo.updateUserRole(user.uid, nextRole)
                        Toast.makeText(requireContext(), "Rol actualizado a $nextLabel.", Toast.LENGTH_SHORT).show()
                    } catch (e: Exception) {
                        Toast.makeText(requireContext(), e.message ?: "Error al cambiar rol.", Toast.LENGTH_LONG).show()
                    }
                }
            }
            .show()
    }

    private fun confirmDeleteUser(main: MainActivity, user: User) {
        MaterialAlertDialogBuilder(requireContext())
            .setTitle("Eliminar usuario")
            .setMessage("¿Seguro que deseas eliminar la cuenta @${user.username} de Firestore?")
            .setNegativeButton("Cancelar", null)
            .setPositiveButton("Eliminar") { _, _ ->
                viewLifecycleOwner.lifecycleScope.launch {
                    try {
                        main.repo.deleteUser(user.uid)
                        Toast.makeText(requireContext(), "Usuario @${user.username} eliminado.", Toast.LENGTH_SHORT).show()
                    } catch (e: Exception) {
                        Toast.makeText(requireContext(), e.message ?: "Error al eliminar usuario.", Toast.LENGTH_LONG).show()
                    }
                }
            }
            .show()
    }

    private fun publishTrack(main: MainActivity) {
        val title = binding.etTrackTitle.text?.toString().orEmpty()
        val mode = trackModes.getOrElse(binding.spTrackMode.selectedItemPosition) { "chill" }

        setUploadLoading(true)
        viewLifecycleOwner.lifecycleScope.launch {
            try {
                if (sourceMode == "youtube") {
                    val ytUrl = binding.etYoutubeUrl.text?.toString().orEmpty()
                    main.repo.addYouTubeTrack(requireContext(), title, ytUrl, mode, selectedCoverUri)
                } else {
                    val mp3Url = binding.etMp3Url.text?.toString().orEmpty()
                    main.repo.addMp3Track(requireContext(), title, selectedMp3Uri, mp3Url, mode, selectedCoverUri)
                }
                resetUploadForm()
                Toast.makeText(requireContext(), "Canción publicada en Firebase.", Toast.LENGTH_SHORT).show()
            } catch (e: Exception) {
                Toast.makeText(requireContext(), e.message ?: "Error al publicar canción.", Toast.LENGTH_LONG).show()
            } finally {
                setUploadLoading(false)
            }
        }
    }

    private fun resetUploadForm() {
        val b = _binding ?: return
        b.etYoutubeUrl.setText("")
        b.etMp3Url.setText("")
        b.etTrackTitle.setText("")
        selectedMp3Uri = null
        selectedCoverUri = null
        b.btnPickMp3.text = "Elegir archivo MP3 local (máx. 10 MB)"
        b.btnPickCover.text = "Portada / imagen (opcional)..."
    }

    private fun setUploadLoading(loading: Boolean) {
        val b = _binding ?: return
        b.progressUpload.visibility = if (loading) View.VISIBLE else View.GONE
        b.btnPublishTrack.isEnabled = !loading
    }

    private fun showEditTrackDialog(main: MainActivity, track: Track) {
        val dlgBinding = DialogEditTrackBinding.inflate(layoutInflater)
        dlgBinding.etEditTitle.setText(track.title)

        val modeAdapter = ArrayAdapter(requireContext(), R.layout.item_spinner_dark, trackModeLabels).apply {
            setDropDownViewResource(R.layout.item_spinner_dark)
        }
        dlgBinding.spEditMode.adapter = modeAdapter
        dlgBinding.spEditMode.setSelection(trackModes.indexOf(track.mode).coerceAtLeast(0))

        if (track.sourceType == "youtube") {
            dlgBinding.tilEditYoutube.visibility = View.VISIBLE
            dlgBinding.etEditYoutube.setText(track.youtubeId)
        } else {
            dlgBinding.tilEditYoutube.visibility = View.GONE
        }

        editPendingCoverUri = null
        editCoverButtonRef = dlgBinding.btnEditPickCover
        dlgBinding.btnEditPickCover.setOnClickListener {
            pickEditCoverLauncher.launch(arrayOf("image/*"))
        }

        MaterialAlertDialogBuilder(requireContext())
            .setTitle("Modificar canción")
            .setView(dlgBinding.root)
            .setNegativeButton("Cancelar") { _, _ ->
                editCoverButtonRef = null
                editPendingCoverUri = null
            }
            .setPositiveButton("Guardar") { _, _ ->
                val newTitle = dlgBinding.etEditTitle.text?.toString().orEmpty()
                val newMode = trackModes.getOrElse(dlgBinding.spEditMode.selectedItemPosition) { track.mode }
                val newYt = if (track.sourceType == "youtube") dlgBinding.etEditYoutube.text?.toString() else null
                val removeCover = dlgBinding.cbRemoveCover.isChecked
                val coverUri = editPendingCoverUri
                editCoverButtonRef = null
                editPendingCoverUri = null

                viewLifecycleOwner.lifecycleScope.launch {
                    try {
                        main.repo.updateTrack(
                            requireContext(),
                            track,
                            newTitle,
                            newMode,
                            newYt,
                            coverUri,
                            removeCover
                        )
                        Toast.makeText(requireContext(), "Canción actualizada.", Toast.LENGTH_SHORT).show()
                    } catch (e: Exception) {
                        Toast.makeText(requireContext(), e.message ?: "Error al actualizar.", Toast.LENGTH_LONG).show()
                    }
                }
            }
            .show()
    }

    private fun confirmDeleteTrack(main: MainActivity, track: Track) {
        MaterialAlertDialogBuilder(requireContext())
            .setTitle("Eliminar canción")
            .setMessage("¿Seguro que deseas eliminar \"${track.title}\" del catálogo de SoundAzar?")
            .setNegativeButton("Cancelar", null)
            .setPositiveButton("Eliminar") { _, _ ->
                viewLifecycleOwner.lifecycleScope.launch {
                    try {
                        main.repo.deleteTrack(requireContext(), track)
                        Toast.makeText(requireContext(), "Canción eliminada.", Toast.LENGTH_SHORT).show()
                    } catch (e: Exception) {
                        Toast.makeText(requireContext(), e.message ?: "Error al eliminar canción.", Toast.LENGTH_LONG).show()
                    }
                }
            }
            .show()
    }

    private fun queryDisplayName(uri: Uri): String? {
        return runCatching {
            requireContext().contentResolver.query(uri, arrayOf(OpenableColumns.DISPLAY_NAME), null, null, null)
                ?.use { c ->
                    if (c.moveToFirst()) c.getString(0) else null
                }
        }.getOrNull()
    }

    override fun onDestroyView() {
        super.onDestroyView()
        usersListener?.remove()
        SoundAzarPlayerManager.removeListener(tracksStateListener)
        editCoverButtonRef = null
        lastCatalogFingerprint = null
        _binding = null
    }
}
