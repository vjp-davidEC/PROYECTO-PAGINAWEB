package com.soundazar.app.ui

import android.Manifest
import android.annotation.SuppressLint
import android.content.Intent
import android.content.pm.PackageManager
import android.media.AudioManager
import android.os.Build
import android.os.Bundle
import android.webkit.JavascriptInterface
import android.webkit.WebChromeClient
import android.webkit.WebSettings
import android.webkit.WebViewClient
import androidx.activity.result.contract.ActivityResultContracts
import androidx.appcompat.app.AppCompatActivity
import androidx.core.content.ContextCompat
import androidx.fragment.app.Fragment
import androidx.lifecycle.lifecycleScope
import com.google.firebase.firestore.ListenerRegistration
import com.soundazar.app.R
import com.soundazar.app.audio.SoundAzarMediaNotification
import com.soundazar.app.audio.SoundAzarPlayerManager
import com.soundazar.app.data.FirebaseRepository
import com.soundazar.app.data.model.User
import com.soundazar.app.databinding.ActivityMainBinding
import com.soundazar.app.ui.admin.AdminFragment
import com.soundazar.app.ui.auth.LoginActivity
import com.soundazar.app.ui.home.WelcomeFragment
import com.soundazar.app.ui.player.PlayerFragment
import com.soundazar.app.ui.profile.ProfileFragment
import kotlinx.coroutines.launch

class MainActivity : AppCompatActivity() {

    private lateinit var binding: ActivityMainBinding
    val repo = FirebaseRepository()

    var currentUser: User? = null
        private set

    private val userListeners = mutableSetOf<(User) -> Unit>()
    private var tracksListener: ListenerRegistration? = null
    private lateinit var mediaNotification: SoundAzarMediaNotification

    private var ytShellLoaded = false
    private var ytApiReady = false
    private var pendingYtVideoId: String? = null

    private val notifPermLauncher = registerForActivityResult(
        ActivityResultContracts.RequestPermission()
    ) { _ ->
        mediaNotification.update(SoundAzarPlayerManager.getState())
    }

    private val playerNotificationListener: (SoundAzarPlayerManager.State) -> Unit = { st ->
        mediaNotification.update(st)
    }

    private val ytCommandListener: (SoundAzarPlayerManager.YouTubeCommand) -> Unit = { cmd ->
        runOnUiThread { handleYouTubeCommand(cmd) }
    }

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        volumeControlStream = AudioManager.STREAM_MUSIC
        binding = ActivityMainBinding.inflate(layoutInflater)
        setContentView(binding.root)

        mediaNotification = SoundAzarMediaNotification(this, repo)
        requestNotificationPermissionIfNeeded()

        setupHiddenYouTubeWebView()
        SoundAzarPlayerManager.addYouTubeCommandListener(ytCommandListener)
        SoundAzarPlayerManager.addListener(playerNotificationListener)

        binding.bottomNav.setOnItemSelectedListener { item ->
            when (item.itemId) {
                R.id.nav_home -> showFragment(WelcomeFragment())
                R.id.nav_player -> showFragment(PlayerFragment())
                R.id.nav_profile -> showFragment(ProfileFragment())
                R.id.nav_admin -> {
                    if (currentUser?.isAdmin == true) {
                        showFragment(AdminFragment())
                    } else {
                        return@setOnItemSelectedListener false
                    }
                }
                else -> return@setOnItemSelectedListener false
            }
            true
        }

        tracksListener = repo.observeTracks { tracks ->
            SoundAzarPlayerManager.setTracks(tracks)
        }

        refreshCurrentUser { user ->
            if (savedInstanceState == null) {
                binding.bottomNav.selectedItemId = R.id.nav_home
            }
            updateAdminTabVisibility(user)
        }
    }

    private fun requestNotificationPermissionIfNeeded() {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
            val granted = ContextCompat.checkSelfPermission(
                this,
                Manifest.permission.POST_NOTIFICATIONS
            ) == PackageManager.PERMISSION_GRANTED
            if (!granted) {
                notifPermLauncher.launch(Manifest.permission.POST_NOTIFICATIONS)
            }
        }
    }

    @SuppressLint("SetJavaScriptEnabled", "AddJavascriptInterface")
    private fun setupHiddenYouTubeWebView() {
        binding.ytHiddenWebView.apply {
            settings.javaScriptEnabled = true
            settings.domStorageEnabled = true
            settings.mediaPlaybackRequiresUserGesture = false
            settings.mixedContentMode = WebSettings.MIXED_CONTENT_ALWAYS_ALLOW
            settings.userAgentString =
                "Mozilla/5.0 (Linux; Android 14; Pixel 8 Pro) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/128.0.0.0 Mobile Safari/537.36"
            webViewClient = WebViewClient()
            webChromeClient = WebChromeClient()
            addJavascriptInterface(YouTubeJsBridge(), "AndroidYT")
        }
    }

    private fun ensureYouTubeShellLoaded() {
        if (ytShellLoaded) return
        ytShellLoaded = true
        val html = """
            <!DOCTYPE html>
            <html>
            <head><meta name="viewport" content="width=device-width,initial-scale=1"></head>
            <body style="margin:0;background:#000;overflow:hidden;">
            <div id="player"></div>
            <script src="https://www.youtube.com/iframe_api"></script>
            <script>
              var ytPlayer = null;
              var ytReady = false;
              var pollId = null;

              function startPoll() {
                stopPoll();
                pollId = setInterval(function() {
                  if (!ytPlayer || !ytReady) return;
                  try {
                    var cur = Math.floor(ytPlayer.getCurrentTime() || 0);
                    var dur = Math.floor(ytPlayer.getDuration() || 0);
                    AndroidYT.onProgress(cur, dur);
                  } catch (e) {}
                }, 500);
              }

              function stopPoll() {
                if (pollId) { clearInterval(pollId); pollId = null; }
              }

              function onYouTubeIframeAPIReady() {
                ytPlayer = new YT.Player('player', {
                  height: '240',
                  width: '240',
                  playerVars: {
                    autoplay: 0,
                    controls: 0,
                    playsinline: 1,
                    rel: 0,
                    modestbranding: 1,
                    origin: 'https://www.youtube.com'
                  },
                  events: {
                    onReady: function() {
                      ytReady = true;
                      try { ytPlayer.setVolume(100); } catch (e) {}
                      AndroidYT.onApiReady();
                    },
                    onStateChange: function(ev) {
                      if (ev.data === YT.PlayerState.PLAYING) {
                        startPoll();
                        AndroidYT.onStateChange(1);
                      } else if (ev.data === YT.PlayerState.PAUSED) {
                        stopPoll();
                        AndroidYT.onStateChange(2);
                      } else if (ev.data === YT.PlayerState.BUFFERING) {
                        AndroidYT.onStateChange(3);
                      } else if (ev.data === YT.PlayerState.ENDED) {
                        stopPoll();
                        AndroidYT.onEnded();
                      }
                    },
                    onError: function(ev) {
                      stopPoll();
                      AndroidYT.onError(ev && ev.data ? ev.data : -1);
                    }
                  }
                });
              }

              window.saLoad = function(videoId) {
                if (!ytReady || !ytPlayer) return;
                try {
                  ytPlayer.unMute();
                  ytPlayer.setVolume(100);
                  ytPlayer.loadVideoById(videoId);
                } catch (e) {}
              };
              window.saPlay = function() {
                if (ytReady && ytPlayer) {
                  try { ytPlayer.playVideo(); } catch (e) {}
                }
              };
              window.saPause = function() {
                stopPoll();
                if (ytReady && ytPlayer) {
                  try { ytPlayer.pauseVideo(); } catch (e) {}
                }
              };
              window.saSeek = function(sec) {
                if (ytReady && ytPlayer) {
                  try { ytPlayer.seekTo(sec, true); } catch (e) {}
                }
              };
              window.saStop = function() {
                stopPoll();
                if (ytReady && ytPlayer) {
                  try { ytPlayer.stopVideo(); } catch (e) {}
                }
              };
            </script>
            </body>
            </html>
        """.trimIndent()
        binding.ytHiddenWebView.loadDataWithBaseURL(
            "https://www.youtube.com",
            html,
            "text/html",
            "utf-8",
            null
        )
    }

    private fun handleYouTubeCommand(cmd: SoundAzarPlayerManager.YouTubeCommand) {
        when (cmd) {
            is SoundAzarPlayerManager.YouTubeCommand.LoadAndPlay -> {
                val safeId = cmd.videoId.replace(Regex("[^a-zA-Z0-9_-]"), "")
                if (safeId.isBlank()) return
                ensureYouTubeShellLoaded()
                if (ytApiReady) {
                    binding.ytHiddenWebView.evaluateJavascript("window.saLoad('$safeId');", null)
                } else {
                    pendingYtVideoId = safeId
                }
            }
            SoundAzarPlayerManager.YouTubeCommand.Resume -> {
                if (ytApiReady) {
                    binding.ytHiddenWebView.evaluateJavascript("window.saPlay();", null)
                }
            }
            SoundAzarPlayerManager.YouTubeCommand.Pause -> {
                if (ytApiReady) {
                    binding.ytHiddenWebView.evaluateJavascript("window.saPause();", null)
                }
            }
            is SoundAzarPlayerManager.YouTubeCommand.Seek -> {
                if (ytApiReady) {
                    binding.ytHiddenWebView.evaluateJavascript("window.saSeek(${cmd.sec});", null)
                }
            }
            SoundAzarPlayerManager.YouTubeCommand.Stop -> {
                pendingYtVideoId = null
                if (ytApiReady) {
                    binding.ytHiddenWebView.evaluateJavascript("window.saStop();", null)
                }
            }
        }
    }

    private inner class YouTubeJsBridge {
        @JavascriptInterface
        fun onApiReady() {
            runOnUiThread {
                ytApiReady = true
                val pending = pendingYtVideoId
                pendingYtVideoId = null
                if (!pending.isNullOrBlank()) {
                    binding.ytHiddenWebView.evaluateJavascript("window.saLoad('$pending');", null)
                }
            }
        }

        @JavascriptInterface
        fun onStateChange(stateCode: Int) {
            when (stateCode) {
                1 -> SoundAzarPlayerManager.onYouTubeStateChanged(isPlaying = true, isBuffering = false)
                2 -> SoundAzarPlayerManager.onYouTubeStateChanged(isPlaying = false, isBuffering = false)
                3 -> SoundAzarPlayerManager.onYouTubeStateChanged(isPlaying = true, isBuffering = true)
            }
        }

        @JavascriptInterface
        fun onProgress(elapsedSec: Int, durationSec: Int) {
            SoundAzarPlayerManager.onYouTubeProgress(elapsedSec, durationSec)
        }

        @JavascriptInterface
        fun onEnded() {
            SoundAzarPlayerManager.onYouTubeEnded()
        }

        @JavascriptInterface
        fun onError(code: Int) {
            SoundAzarPlayerManager.onYouTubeError(code)
        }
    }

    private fun showFragment(fragment: Fragment) {
        supportFragmentManager.beginTransaction()
            .replace(R.id.fragmentContainer, fragment)
            .commit()
    }

    private fun updateAdminTabVisibility(user: User?) {
        binding.bottomNav.menu.findItem(R.id.nav_admin)?.isVisible = (user?.isAdmin == true)
    }

    fun switchToTab(menuId: Int) {
        if (menuId == R.id.nav_admin && currentUser?.isAdmin != true) return
        binding.bottomNav.selectedItemId = menuId
    }

    fun addUserListener(listener: (User) -> Unit) {
        userListeners.add(listener)
        currentUser?.let(listener)
    }

    fun removeUserListener(listener: (User) -> Unit) {
        userListeners.remove(listener)
    }

    fun updateLocalUser(user: User) {
        currentUser = user
        updateAdminTabVisibility(user)
        userListeners.toList().forEach { it(user) }
    }

    fun refreshCurrentUser(onLoaded: ((User) -> Unit)? = null) {
        lifecycleScope.launch {
            val user = runCatching { repo.getCurrentUser() }.getOrNull()
            if (user == null) {
                logoutAndExit()
                return@launch
            }
            updateLocalUser(user)
            onLoaded?.invoke(user)
        }
    }

    fun logoutAndExit() {
        SoundAzarPlayerManager.stopAll()
        repo.logout()
        startActivity(Intent(this, LoginActivity::class.java).apply {
            flags = Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_CLEAR_TASK
        })
        finish()
    }

    override fun onDestroy() {
        super.onDestroy()
        tracksListener?.remove()
        SoundAzarPlayerManager.removeYouTubeCommandListener(ytCommandListener)
        SoundAzarPlayerManager.removeListener(playerNotificationListener)
        mediaNotification.release()
        binding.ytHiddenWebView.loadUrl("about:blank")
        binding.ytHiddenWebView.destroy()
    }
}
