package com.soundazar.app.ui.player

import android.view.LayoutInflater
import android.view.View
import android.view.ViewGroup
import androidx.core.content.ContextCompat
import androidx.recyclerview.widget.RecyclerView
import com.soundazar.app.R
import com.soundazar.app.data.CoverLoader
import com.soundazar.app.data.model.Track
import com.soundazar.app.databinding.ItemTrackBinding
import kotlinx.coroutines.CoroutineScope
import java.util.Locale

class TrackAdapter(
    private val scope: CoroutineScope,
    private val adminMode: Boolean = false,
    private val onTrackClick: ((Track) -> Unit)? = null,
    private val onFavClick: ((Track) -> Unit)? = null,
    private val onEditClick: ((Track) -> Unit)? = null,
    private val onDeleteClick: ((Track) -> Unit)? = null
) : RecyclerView.Adapter<TrackAdapter.VH>() {

    private var items: List<Track> = emptyList()
    private var favorites: Set<String> = emptySet()
    private var activeTrackId: String? = null

    fun submit(tracks: List<Track>, favIds: Set<String> = emptySet(), activeId: String? = null) {
        items = tracks
        favorites = favIds
        activeTrackId = activeId
        notifyDataSetChanged()
    }

    inner class VH(val b: ItemTrackBinding) : RecyclerView.ViewHolder(b.root)

    override fun onCreateViewHolder(parent: ViewGroup, viewType: Int): VH {
        val binding = ItemTrackBinding.inflate(LayoutInflater.from(parent.context), parent, false)
        return VH(binding)
    }

    override fun getItemCount(): Int = items.size

    override fun onBindViewHolder(holder: VH, position: Int) {
        val track = items[position]
        val b = holder.b
        val ctx = b.root.context
        val isActive = !adminMode && track.id == activeTrackId

        CoverLoader.load(scope, b.ivItemCover, track.coverUrl)

        b.tvItemTitle.text = track.title
        b.tvItemTitle.setTextColor(
            ContextCompat.getColor(ctx, if (isActive) R.color.sa_cyan else R.color.sa_text)
        )
        b.tvItemSub.text = track.sub.ifBlank { track.category }
        b.tvItemMode.text = track.mode.uppercase(Locale.ROOT)

        when (track.sourceType) {
            "external" -> {
                b.tvItemBadge.visibility = View.VISIBLE
                b.tvItemBadge.text = track.sourceName.take(5).uppercase(Locale.ROOT)
                b.tvItemBadge.setTextColor(ContextCompat.getColor(ctx, R.color.sa_cyan))
                b.tvItemBadge.setBackgroundColor(ContextCompat.getColor(ctx, R.color.sa_cyan_soft))
            }
            "youtube" -> {
                b.tvItemBadge.visibility = View.VISIBLE
                b.tvItemBadge.text = "YT"
                b.tvItemBadge.setTextColor(ContextCompat.getColor(ctx, R.color.sa_pink))
                b.tvItemBadge.setBackgroundColor(ContextCompat.getColor(ctx, R.color.sa_admin_bg))
            }
            "mp3" -> {
                b.tvItemBadge.visibility = View.VISIBLE
                b.tvItemBadge.text = "MP3"
                b.tvItemBadge.setTextColor(ContextCompat.getColor(ctx, R.color.sa_cyan))
                b.tvItemBadge.setBackgroundColor(ContextCompat.getColor(ctx, R.color.sa_cyan_soft))
            }
            else -> {
                b.tvItemBadge.visibility = View.GONE
            }
        }

        b.trackItemRoot.setBackgroundResource(
            if (isActive) R.drawable.bg_badge_user else R.drawable.bg_card
        )

        if (adminMode) {
            b.btnItemFav.visibility = View.GONE
            b.btnEditTrack.visibility = View.VISIBLE
            b.btnDeleteTrack.visibility = View.VISIBLE
            b.btnEditTrack.setOnClickListener { onEditClick?.invoke(track) }
            b.btnDeleteTrack.setOnClickListener { onDeleteClick?.invoke(track) }
            b.trackItemRoot.setOnClickListener { onTrackClick?.invoke(track) }
        } else {
            b.btnItemFav.visibility = if (track.sourceType == "external") View.GONE else View.VISIBLE
            b.btnEditTrack.visibility = View.GONE
            b.btnDeleteTrack.visibility = View.GONE
            val isFav = track.id in favorites
            b.btnItemFav.setImageResource(
                if (isFav) R.drawable.ic_star_filled else R.drawable.ic_star_outline
            )
            b.btnItemFav.setOnClickListener { if (track.sourceType != "external") onFavClick?.invoke(track) }
            b.trackItemRoot.setOnClickListener { onTrackClick?.invoke(track) }
        }
    }
}
