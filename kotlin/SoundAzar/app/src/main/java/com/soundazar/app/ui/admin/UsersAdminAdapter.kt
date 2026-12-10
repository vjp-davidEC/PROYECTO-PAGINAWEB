package com.soundazar.app.ui.admin

import android.view.LayoutInflater
import android.view.View
import android.view.ViewGroup
import androidx.core.content.ContextCompat
import androidx.recyclerview.widget.RecyclerView
import com.soundazar.app.R
import com.soundazar.app.data.CoverLoader
import com.soundazar.app.data.model.User
import com.soundazar.app.databinding.ItemUserAdminBinding
import kotlinx.coroutines.CoroutineScope

class UsersAdminAdapter(
    private val scope: CoroutineScope,
    private val currentAdminUid: String,
    private val onToggleRole: (User) -> Unit,
    private val onDeleteUser: (User) -> Unit
) : RecyclerView.Adapter<UsersAdminAdapter.VH>() {

    private var users: List<User> = emptyList()

    fun submit(list: List<User>) {
        users = list
        notifyDataSetChanged()
    }

    inner class VH(val b: ItemUserAdminBinding) : RecyclerView.ViewHolder(b.root)

    override fun onCreateViewHolder(parent: ViewGroup, viewType: Int): VH {
        val binding = ItemUserAdminBinding.inflate(LayoutInflater.from(parent.context), parent, false)
        return VH(binding)
    }

    override fun getItemCount(): Int = users.size

    override fun onBindViewHolder(holder: VH, position: Int) {
        val u = users[position]
        val b = holder.b
        val ctx = b.root.context
        val isSelf = u.uid == currentAdminUid

        b.tvItemAvatar.text = u.initials
        if (u.photoURL.isNotBlank()) {
            b.ivItemAvatarPhoto.visibility = View.VISIBLE
            b.tvItemAvatar.visibility = View.GONE
            CoverLoader.load(scope, b.ivItemAvatarPhoto, u.photoURL)
        } else {
            b.ivItemAvatarPhoto.visibility = View.GONE
            b.tvItemAvatar.visibility = View.VISIBLE
        }
        b.tvItemName.text = if (isSelf) "${u.fullName} (Tú)" else u.fullName
        b.tvItemSub.text = "@${u.username} • ${u.email}"

        if (u.isAdmin) {
            b.tvItemRole.text = "ADMIN"
            b.tvItemRole.setBackgroundResource(R.drawable.bg_badge_admin)
            b.tvItemRole.setTextColor(ContextCompat.getColor(ctx, R.color.sa_pink))
            b.btnToggleRole.text = "Pasar a Oyente"
        } else {
            b.tvItemRole.text = "OYENTE"
            b.tvItemRole.setBackgroundResource(R.drawable.bg_badge_user)
            b.tvItemRole.setTextColor(ContextCompat.getColor(ctx, R.color.sa_green))
            b.btnToggleRole.text = "Hacer Admin"
        }

        b.btnToggleRole.isEnabled = !isSelf
        b.btnDeleteUser.isEnabled = !isSelf
        b.btnToggleRole.alpha = if (isSelf) 0.45f else 1f
        b.btnDeleteUser.alpha = if (isSelf) 0.45f else 1f

        b.btnToggleRole.setOnClickListener { onToggleRole(u) }
        b.btnDeleteUser.setOnClickListener { onDeleteUser(u) }
    }
}
