package com.soundazar.app.ui.player

import android.content.res.ColorStateList
import android.os.Bundle
import android.view.LayoutInflater
import android.view.View
import android.view.ViewGroup
import android.widget.SeekBar
import android.widget.Toast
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

    private var _binding: FragmentPlayerBinding? = null
    private val binding get() = _binding!!

    private lateinit var adapter: TrackAdapter
    private var showOnlyFavs = false
    private var isUserSeeking = false
    private var lastLoadedCoverKey: String? = null
    private var lastListFingerprint: String? = null
    private var lastErrorShown: String? = null
    private var currentFavs: Set<String> = emptySet()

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

        adapter = TrackAdapter(
            scope = viewLifecycleOwner.lifecycleScope,
            adminMode = false,
            onTrackClick = { track ->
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

        val visibleTracks = if (showOnlyFavs) {
            state.tracks.filter { it.id in currentFavs }
        } else {
            state.tracks
        }
        b.tvEmptyTracks.visibility = if (visibleTracks.isEmpty()) View.VISIBLE else View.GONE

        val listFingerprint = buildString {
            append(showOnlyFavs).append('|')
            append(track?.id).append('|')
            append(currentFavs.sorted().joinToString(",")).append('|')
            visibleTracks.forEach { t ->
                append(t.id).append(':').append(t.title).append(':').append(t.mode).append(':').append(t.coverUrl).append(';')
            }
        }
        if (listFingerprint != lastListFingerprint) {
            lastListFingerprint = listFingerprint
            adapter.submit(visibleTracks, currentFavs, track?.id)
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
