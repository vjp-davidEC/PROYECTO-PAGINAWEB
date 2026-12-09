package com.soundazar.app.data

import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.util.Base64
import android.util.LruCache
import android.widget.ImageView
import com.soundazar.app.R
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext
import java.net.HttpURLConnection
import java.net.URL

object CoverLoader {
    private val cache = LruCache<String, Bitmap>(32)

    fun load(scope: CoroutineScope, imageView: ImageView, coverUrl: String?) {
        val url = coverUrl?.trim().orEmpty()
        if (url.isEmpty()) {
            imageView.setImageResource(R.drawable.soundazar_logo)
            return
        }

        cache.get(url)?.let {
            imageView.setImageBitmap(it)
            return
        }

        imageView.setImageResource(R.drawable.soundazar_logo)
        imageView.tag = url

        scope.launch {
            val bmp = withContext(Dispatchers.IO) { decodeCover(url) }
            if (bmp != null) {
                cache.put(url, bmp)
                if (imageView.tag == url) {
                    imageView.setImageBitmap(bmp)
                }
            }
        }
    }

    suspend fun loadBitmap(coverUrl: String?): Bitmap? {
        val url = coverUrl?.trim().orEmpty()
        if (url.isEmpty()) return null
        cache.get(url)?.let { return it }
        val bmp = withContext(Dispatchers.IO) { decodeCover(url) }
        if (bmp != null) cache.put(url, bmp)
        return bmp
    }

    private fun decodeCover(url: String): Bitmap? {
        return try {
            if (url.startsWith("data:image", ignoreCase = true)) {
                val base64Part = url.substringAfter(",", "")
                if (base64Part.isBlank()) return null
                val bytes = Base64.decode(base64Part, Base64.DEFAULT)
                BitmapFactory.decodeByteArray(bytes, 0, bytes.size)
            } else if (url.startsWith("http://", true) || url.startsWith("https://", true)) {
                val conn = (URL(url).openConnection() as HttpURLConnection).apply {
                    connectTimeout = 6000
                    readTimeout = 6000
                    doInput = true
                }
                conn.inputStream.use { BitmapFactory.decodeStream(it) }
            } else {
                null
            }
        } catch (_: Exception) {
            null
        }
    }
}
