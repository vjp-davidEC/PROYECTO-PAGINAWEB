package com.soundazar.app.ui.home

import android.os.Bundle
import android.view.LayoutInflater
import android.view.View
import android.view.ViewGroup
import androidx.core.content.ContextCompat
import androidx.fragment.app.Fragment
import androidx.lifecycle.lifecycleScope
import com.soundazar.app.R
import com.soundazar.app.audio.SoundAzarPlayerManager
import com.soundazar.app.data.CoverLoader
import com.soundazar.app.data.model.User
import com.soundazar.app.databinding.FragmentWelcomeBinding
import com.soundazar.app.ui.MainActivity
import java.util.Locale

class WelcomeFragment : Fragment() {

    private var _binding: FragmentWelcomeBinding? = null
    private val binding get() = _binding!!

    private val userListener: (User) -> Unit = { user -> renderUser(user) }
    private val playerListener: (SoundAzarPlayerManager.State) -> Unit = { state ->
        _binding?.tvKpiTracks?.text = state.tracks.size.toString()
    }

    override fun onCreateView(
        inflater: LayoutInflater,
        container: ViewGroup?,
        savedInstanceState: Bundle?
    ): View {
        _binding = FragmentWelcomeBinding.inflate(inflater, container, false)
        return binding.root
    }

    override fun onViewCreated(view: View, savedInstanceState: Bundle?) {
        super.onViewCreated(view, savedInstanceState)

        val main = activity as? MainActivity
        main?.addUserListener(userListener)
        SoundAzarPlayerManager.addListener(playerListener)

        binding.cardOpenPlayer.setOnClickListener {
            main?.switchToTab(R.id.nav_player)
        }
        binding.cardEditProfile.setOnClickListener {
            main?.switchToTab(R.id.nav_profile)
        }
        binding.cardAdminPanel.setOnClickListener {
            main?.switchToTab(R.id.nav_admin)
        }
    }

    private fun renderUser(user: User) {
        val b = _binding ?: return
        b.tvAvatar.text = user.initials
        if (user.photoURL.isNotBlank()) {
            b.ivAvatarPhoto.visibility = View.VISIBLE
            b.tvAvatar.visibility = View.GONE
            CoverLoader.load(viewLifecycleOwner.lifecycleScope, b.ivAvatarPhoto, user.photoURL)
        } else {
            b.ivAvatarPhoto.visibility = View.GONE
            b.tvAvatar.visibility = View.VISIBLE
        }
        b.tvGreeting.text = "¡Bienvenido/a, @${user.username}!"
        b.tvModeBadge.text = user.favoriteMode.uppercase(Locale.ROOT)
        b.tvBio.text = user.bio.ifBlank { "Listo para descubrir tu próximo ritmo en SoundAzar." }
        b.tvKpiFavs.text = user.favorites.size.toString()

        if (user.isAdmin) {
            b.tvRoleBadge.text = "ADMINISTRADOR"
            b.tvRoleBadge.setBackgroundResource(R.drawable.bg_badge_admin)
            b.tvRoleBadge.setTextColor(ContextCompat.getColor(requireContext(), R.color.sa_pink))
            b.cardAdminPanel.visibility = View.VISIBLE
        } else {
            b.tvRoleBadge.text = "OYENTE"
            b.tvRoleBadge.setBackgroundResource(R.drawable.bg_badge_user)
            b.tvRoleBadge.setTextColor(ContextCompat.getColor(requireContext(), R.color.sa_green))
            b.cardAdminPanel.visibility = View.GONE
        }
    }

    override fun onDestroyView() {
        super.onDestroyView()
        (activity as? MainActivity)?.removeUserListener(userListener)
        SoundAzarPlayerManager.removeListener(playerListener)
        _binding = null
    }
}
