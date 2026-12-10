package com.soundazar.app.ui.player

import android.content.res.ColorStateList
import android.os.Bundle
import android.view.LayoutInflater
import android.view.View
import android.view.ViewGroup
import android.widget.SeekBar
import android.widget.Toast
import android.Manifest
import android.os.Build
import androidx.activity.result.contract.ActivityResultContracts
import androidx.core.content.ContextCompat
import androidx.fragment.app.Fragment
import androidx.lifecycle.lifecycleScope
import androidx.recyclerview.widget.LinearLayoutManager
import com.google.android.material.button.MaterialButton
import com.soundazar.app.R
import com.soundazar.app.audio.SoundAzarPlayerManager
import com.soundazar.app.data.CoverLoader
import com.soundazar.app.data.model.User
import com.soundazar.app.databinding.FragmentPlayerBinding
import com.soundazar.app.ui.MainActivity
import kotlinx.coroutines.launch

class PlayerFragment : Fragment() {

    private enum class AudioSource { LIBRARY, DEVICE, YOUTUBE }

    private var _binding: FragmentPlayerBinding? = null
    private val binding get() = _binding!!

    private lateinit var adapter: TrackAdapter
    private var showOnlyFavs = false
    private var isUserSeeking = false
    private var lastLoadedCoverKey: String? = null
    private var lastListFingerprint: String? = null
    private var lastErrorShown: String? = null
    private var currentFavs: Set<String> = emptySet()
    private var externalTracks: List<com.soundazar.app.data.model.Track> = emptyList()
    private var libraryTracks: List<com.soundazar.app.data.model.Track> = emptyList()
    private var selectedAudioSource = AudioSource.LIBRARY
    private val audioPermission = registerForActivityResult(ActivityResultContracts.RequestPermission()) { granted ->
        if (selectedAudioSource != AudioSource.DEVICE) return@registerForActivityResult
        if (granted) {
            searchExternalTracks()
        } else {
            _binding?.tvExternalSearchStatus?.apply {
                text = "Permite el acceso al audio para buscar música del dispositivo."
                visibility = View.VISIBLE
            }
        }
    }

    private val userListener: (User) -> Unit = { user ->
        currentFavs = user.favorites.toSet()
        renderState(SoundAzarPlayerManager.getState())
    }

    private val playerListener: (SoundAzarPlayerManager.State) -> Unit = { state ->
        renderState(state)
    }

    override fun onCreateView(
        inflater: LayoutInflater,
        container: ViewGroup?,
        savedInstanceState: Bundle?
    ): View {
        _binding = FragmentPlayerBinding.inflate(inflater, container, false)
        return binding.root
    }

    override fun onViewCreated(view: View, savedInstanceState: Bundle?) {
        super.onViewCreated(view, savedInstanceState)

        val main = activity as? MainActivity ?: return
        currentFavs = main.currentUser?.favorites?.toSet() ?: emptySet()
        libraryTracks = SoundAzarPlayerManager.getState().tracks.filter { it.sourceType != "external" }

        adapter = TrackAdapter(
            scope = viewLifecycleOwner.lifecycleScope,
            adminMode = false,
            onTrackClick = trackClick@{ track ->
                if (track.sourceType == "external") {
                    SoundAzarPlayerManager.setTracks(externalTracks)
                    val idx = externalTracks.indexOfFirst { it.id == track.id }
                    if (idx >= 0) SoundAzarPlayerManager.selectTrack(requireContext(), main.repo, idx, autoPlay = true)
                    return@trackClick
                }
                val all = SoundAzarPlayerManager.getState().tracks
                val idx = all.indexOfFirst { it.id == track.id }
                if (idx >= 0) {
                    SoundAzarPlayerManager.selectTrack(requireContext(), main.repo, idx, autoPlay = true)
                }
            },
            onFavClick = { track ->
                toggleFavorite(main, track.id)
            }
        )

        binding.rvTracks.layoutManager = LinearLayoutManager(requireContext())
        binding.rvTracks.adapter = adapter
        binding.groupAudioSource.addOnButtonCheckedListener { _, checkedId, isChecked ->
            if (!isChecked) return@addOnButtonCheckedListener
            val source = when (checkedId) {
                R.id.btnSourceDevice -> AudioSource.DEVICE
                R.id.btnSourceYoutube -> AudioSource.YOUTUBE
                else -> AudioSource.LIBRARY
            }
            selectAudioSource(source)
        }
        updateSourceUi()
        binding.btnExternalSearch.setOnClickListener {
            if (selectedAudioSource == AudioSource.YOUTUBE) {
                searchExternalTracks()
                return@setOnClickListener
            }
            if (selectedAudioSource != AudioSource.DEVICE) return@setOnClickListener
            val permission = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) Manifest.permission.READ_MEDIA_AUDIO else Manifest.permission.READ_EXTERNAL_STORAGE
            if (ContextCompat.checkSelfPermission(requireContext(), permission) == android.content.pm.PackageManager.PERMISSION_GRANTED) searchExternalTracks()
            else audioPermission.launch(permission)
        }

        binding.btnModeChill.setOnClickListener {
            SoundAzarPlayerManager.selectMode(requireContext(), main.repo, "chill")
        }
        binding.btnModeGym.setOnClickListener {
            SoundAzarPlayerManager.selectMode(requireContext(), main.repo, "gym")
        }
        binding.btnModeStudy.setOnClickListener {
            SoundAzarPlayerManager.selectMode(requireContext(), main.repo, "study")
        }

        binding.btnPlayPause.setOnClickListener {
            SoundAzarPlayerManager.togglePlay(requireContext(), main.repo)
        }
        binding.btnPrev.setOnClickListener {
            SoundAzarPlayerManager.prev(requireContext(), main.repo)
        }
        binding.btnNext.setOnClickListener {
            SoundAzarPlayerManager.next(requireContext(), main.repo)
        }
        binding.btnShuffle.setOnClickListener {
            SoundAzarPlayerManager.shuffleNext(requireContext(), main.repo)
        }
        binding.btnFavorite.setOnClickListener {
            val curId = SoundAzarPlayerManager.getState().currentTrack?.id ?: return@setOnClickListener
            toggleFavorite(main, curId)
        }

        binding.btnFilterAll.setOnClickListener {
            showOnlyFavs = false
            renderState(SoundAzarPlayerManager.getState())
        }
        binding.btnFilterFavs.setOnClickListener {
            showOnlyFavs = true
            renderState(SoundAzarPlayerManager.getState())
        }

        binding.seekBar.setOnSeekBarChangeListener(object : SeekBar.OnSeekBarChangeListener {
            override fun onProgressChanged(seekBar: SeekBar?, progress: Int, fromUser: Boolean) {
                if (fromUser) {
                    _binding?.tvElapsed?.text = formatSec(progress)
                }
            }

            override fun onStartTrackingTouch(seekBar: SeekBar?) {
                isUserSeeking = true
            }

            override fun onStopTrackingTouch(seekBar: SeekBar?) {
                isUserSeeking = false
                if (seekBar != null) {
                    SoundAzarPlayerManager.seekTo(seekBar.progress)
                }
            }
        })

        main.addUserListener(userListener)
        SoundAzarPlayerManager.addListener(playerListener)
    }

    private fun selectAudioSource(source: AudioSource) {
        if (source == selectedAudioSource) return

        val currentTracks = SoundAzarPlayerManager.getState().tracks
        if (currentTracks.none { it.sourceType == "external" }) {
            libraryTracks = currentTracks
        }
        SoundAzarPlayerManager.stopAll()
        selectedAudioSource = source
        externalTracks = emptyList()
        lastListFingerprint = null

        if (source == AudioSource.LIBRARY && libraryTracks.isNotEmpty()) {
            SoundAzarPlayerManager.setTracks(libraryTracks)
        }
        updateSourceUi()
        renderState(SoundAzarPlayerManager.getState())

        when (source) {
            AudioSource.LIBRARY -> Unit
            AudioSource.YOUTUBE -> {
                binding.tvExternalSearchStatus.text = "Escribe un término para buscar en YouTube."
                binding.tvExternalSearchStatus.visibility = View.VISIBLE
            }
            AudioSource.DEVICE -> {
                binding.tvExternalSearchStatus.text = "Cargando canciones del dispositivo…"
                binding.tvExternalSearchStatus.visibility = View.VISIBLE
                val permission = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) Manifest.permission.READ_MEDIA_AUDIO else Manifest.permission.READ_EXTERNAL_STORAGE
                if (ContextCompat.checkSelfPermission(requireContext(), permission) == android.content.pm.PackageManager.PERMISSION_GRANTED) {
                    searchExternalTracks()
                } else {
                    audioPermission.launch(permission)
                }
            }
        }
    }

    private fun updateSourceUi() {
        val b = _binding ?: return
        val isLibrary = selectedAudioSource == AudioSource.LIBRARY
        b.searchExternalContainer.visibility = if (isLibrary) View.GONE else View.VISIBLE
        b.modeSelectorContainer.visibility = if (isLibrary) View.VISIBLE else View.GONE
        b.libraryFiltersHeader.visibility = if (isLibrary) View.VISIBLE else View.GONE
        b.etExternalSearch.hint = when (selectedAudioSource) {
            AudioSource.LIBRARY -> "Buscar música"
            AudioSource.DEVICE -> "Buscar en este dispositivo"
            AudioSource.YOUTUBE -> "Buscar en YouTube"
        }
        b.tvExternalSearchStatus.visibility = if (selectedAudioSource == AudioSource.LIBRARY) View.GONE else b.tvExternalSearchStatus.visibility
    }

    private fun toggleFavorite(main: MainActivity, trackId: String) {
        viewLifecycleOwner.lifecycleScope.launch {
            try {
                val updatedFavs = main.repo.toggleFavorite(trackId)
                currentFavs = updatedFavs.toSet()
                main.currentUser?.let { u ->
                    main.updateLocalUser(u.copy(favorites = updatedFavs))
                }
            } catch (e: Exception) {
                Toast.makeText(
                    requireContext(),
                    e.message ?: "No se pudo actualizar favoritos.",
                    Toast.LENGTH_SHORT
                ).show()
            }
        }
    }

    private fun renderState(state: SoundAzarPlayerManager.State) {
        val b = _binding ?: return
        val ctx = context ?: return
        if (state.tracks.isNotEmpty() && state.tracks.none { it.sourceType == "external" }) {
            libraryTracks = state.tracks
        }
        val track = state.currentTrack

        if (track != null) {
            b.tvCategory.text = track.category
            b.tvTrackTitle.text = track.title
            b.tvTrackSub.text = track.sub.ifBlank { track.category }

            val coverKey = "${track.id}|${track.coverUrl}"
            if (coverKey != lastLoadedCoverKey) {
                lastLoadedCoverKey = coverKey
                CoverLoader.load(viewLifecycleOwner.lifecycleScope, b.ivCover, track.coverUrl)
            }

            val isFav = track.id in currentFavs
            b.btnFavorite.setImageResource(
                if (isFav) R.drawable.ic_star_filled else R.drawable.ic_star_outline
            )

            styleModeButton(b.btnModeChill, track.mode == "chill")
            styleModeButton(b.btnModeGym, track.mode == "gym")
            styleModeButton(b.btnModeStudy, track.mode == "study")
        }

        when {
            state.loading -> {
                b.tvPlaybackStatus.text = "CARGANDO..."
                b.tvPlaybackStatus.setTextColor(ContextCompat.getColor(ctx, R.color.sa_cyan))
            }
            state.playing -> {
                b.tvPlaybackStatus.text = "♪ SONANDO"
                b.tvPlaybackStatus.setTextColor(ContextCompat.getColor(ctx, R.color.sa_green))
            }
            else -> {
                b.tvPlaybackStatus.text = "EN PAUSA"
                b.tvPlaybackStatus.setTextColor(ContextCompat.getColor(ctx, R.color.sa_muted))
            }
        }

        b.progressAudio.visibility = if (state.loading) View.VISIBLE else View.GONE
        b.btnPlayPause.setImageResource(if (state.playing) R.drawable.ic_pause else R.drawable.ic_play)

        val dur = state.durationSec.coerceAtLeast(1)
        b.seekBar.max = dur
        if (!isUserSeeking) {
            b.seekBar.progress = state.elapsedSec.coerceIn(0, dur)
            b.tvElapsed.text = formatSec(state.elapsedSec)
        }
        b.tvDuration.text = if (state.durationSec > 0) formatSec(state.durationSec) else "--:--"

        if (!state.error.isNullOrBlank() && state.error != lastErrorShown) {
            lastErrorShown = state.error
            Toast.makeText(ctx, state.error, Toast.LENGTH_LONG).show()
        } else if (state.error == null) {
            lastErrorShown = null
        }

        // Lista filtrada (manteniendo orden CHILL -> GYM -> STUDY, sin re-pintar cada 500ms)
        val favCount = state.tracks.count { it.id in currentFavs }
        b.btnFilterAll.text = "Todas (${state.tracks.size})"
        b.btnFilterFavs.text = "★ Favs ($favCount)"
        styleFilterButton(b.btnFilterAll, !showOnlyFavs)
        styleFilterButton(b.btnFilterFavs, showOnlyFavs)

        val visibleTracks = when (selectedAudioSource) {
            AudioSource.LIBRARY -> if (showOnlyFavs) state.tracks.filter { it.id in currentFavs } else state.tracks
            AudioSource.DEVICE, AudioSource.YOUTUBE -> externalTracks
        }
        b.tvEmptyTracks.visibility = if (selectedAudioSource == AudioSource.LIBRARY && visibleTracks.isEmpty()) View.VISIBLE else View.GONE

        val listFingerprint = buildString {
            append(selectedAudioSource).append('|').append(showOnlyFavs).append('|')
            append(track?.id).append('|')
            append(currentFavs.sorted().joinToString(",")).append('|')
            visibleTracks.forEach { t ->
                append(t.id).append(':').append(t.title).append(':').append(t.mode).append(':').append(t.coverUrl).append(';')
            }
        }
        if (listFingerprint != lastListFingerprint) {
            lastListFingerprint = listFingerprint
            adapter.submit(visibleTracks, if (selectedAudioSource == AudioSource.LIBRARY) currentFavs else emptySet(), track?.id)
        }
    }

    private fun searchExternalTracks() {
        val b = _binding ?: return
        if (selectedAudioSource == AudioSource.LIBRARY) return
        val query = b.etExternalSearch.text?.toString()?.trim().orEmpty()
        val sourceName = if (selectedAudioSource == AudioSource.DEVICE) "Dispositivo" else "YouTube"
        b.tvExternalSearchStatus.text = if (sourceName == "Dispositivo") "Buscando en el dispositivo…" else "Buscando en YouTube…"
        b.tvExternalSearchStatus.visibility = View.VISIBLE
        viewLifecycleOwner.lifecycleScope.launch {
            try {
                val results = SoundAzarPlayerManager.searchExternal(requireContext(), query, sourceName)
                externalTracks = results.mapIndexed { index, item ->
                    com.soundazar.app.data.model.Track(
                        id = "external_${item.source}_${item.id.hashCode()}_$index",
                        title = item.title,
                        sub = "${item.artist} · ${item.source}",
                        mode = "chill",
                        category = item.source.uppercase(),
                        sourceType = "external",
                        coverUrl = item.artworkUrl.orEmpty(),
                        sourceTrackId = item.id,
                        sourceName = item.source
                    )
                }
                b.tvExternalSearchStatus.text = if (externalTracks.isEmpty()) {
                    if (sourceName == "YouTube" && query.isBlank()) "Escribe un término para buscar en YouTube."
                    else "No se encontraron pistas en $sourceName."
                } else "${externalTracks.size} resultados · toca una pista para reproducirla"
                renderState(SoundAzarPlayerManager.getState())
            } catch (e: Exception) {
                b.tvExternalSearchStatus.text = e.message ?: "No se pudieron consultar las fuentes."
            }
        }
    }

    private fun styleModeButton(btn: MaterialButton, active: Boolean) {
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

    private fun styleFilterButton(btn: MaterialButton, active: Boolean) {
        val ctx = context ?: return
        if (active) {
            btn.backgroundTintList = ColorStateList.valueOf(ContextCompat.getColor(ctx, R.color.sa_cyan))
            btn.setTextColor(ContextCompat.getColor(ctx, R.color.sa_bg))
        } else {
            btn.backgroundTintList = ColorStateList.valueOf(ContextCompat.getColor(ctx, R.color.sa_panel))
            btn.setTextColor(ContextCompat.getColor(ctx, R.color.sa_muted))
        }
    }

    private fun formatSec(sec: Int): String {
        val safe = sec.coerceAtLeast(0)
        return "%d:%02d".format(safe / 60, safe % 60)
    }

    override fun onDestroyView() {
        super.onDestroyView()
        (activity as? MainActivity)?.removeUserListener(userListener)
        SoundAzarPlayerManager.removeListener(playerListener)
        lastLoadedCoverKey = null
        lastListFingerprint = null
        _binding = null
    }
}
