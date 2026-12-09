package com.example.soundazar

import android.Manifest
import android.os.Build
import android.os.Bundle
import androidx.activity.ComponentActivity
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.compose.setContent
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.Extension
import androidx.compose.material.icons.filled.Pause
import androidx.compose.material.icons.filled.PlayArrow
import androidx.compose.material.icons.filled.Search
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.lifecycle.viewmodel.compose.viewModel
import com.example.soundazar.domain.AudioTrack
import com.example.soundazar.AudioViewModel

class MainActivity : ComponentActivity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        setContent {
            MaterialTheme(colorScheme = darkColorScheme()) {
                StremioAudioApp()
            }
        }
    }
}

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun StremioAudioApp(viewModel: AudioViewModel = viewModel()) {
    var query by remember { mutableStateOf("") }
    var showAddonsSheet by remember { mutableStateOf(false) }

    val tracks by viewModel.searchResults.collectAsState()
    val currentTrack by viewModel.currentTrack.collectAsState()
    val isPlaying by viewModel.isPlaying.collectAsState()

    // Solicitar permiso de audio local al iniciar
    val permissionLauncher = rememberLauncherForActivityResult(
        ActivityResultContracts.RequestPermission()
    ) { isGranted ->
        if (isGranted) viewModel.searchAll(query)
    }

    LaunchedEffect(Unit) {
        val permission = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
            Manifest.permission.READ_MEDIA_AUDIO
        } else {
            Manifest.permission.READ_EXTERNAL_STORAGE
        }
        permissionLauncher.launch(permission)
    }

    Scaffold(
        topBar = {
            TopAppBar(
                title = { Text("SoundAzar") },
                actions = {
                    IconButton(onClick = { showAddonsSheet = true }) {
                        Icon(Icons.Default.Extension, contentDescription = "Addons")
                    }
                }
            )
        },
        bottomBar = {
            currentTrack?.let { track ->
                MiniPlayer(
                    track = track,
                    isPlaying = isPlaying,
                    onTogglePlay = { viewModel.togglePlayPause() }
                )
            }
        }
    ) { padding ->
        Column(
            modifier = Modifier
                .fillMaxSize()
                .padding(padding)
                .padding(horizontal = 16.dp)
        ) {
            OutlinedTextField(
                value = query,
                onValueChange = {
                    query = it
                    viewModel.searchAll(it)
                },
                modifier = Modifier.fillMaxWidth(),
                placeholder = { Text("Buscar en Local, Pixabay, YouTube...") },
                leadingIcon = { Icon(Icons.Default.Search, contentDescription = null) },
                singleLine = true
            )

            Spacer(modifier = Modifier.height(12.dp))

            LazyColumn(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                items(tracks) { track ->
                    TrackItem(track = track, onClick = { viewModel.playTrack(track) })
                }
            }
        }

        // Panel de Complementos (Addons)
        if (showAddonsSheet) {
            ModalBottomSheet(onDismissRequest = { showAddonsSheet = false }) {
                Column(modifier = Modifier.padding(16.dp)) {
                    Text("Fuentes Activas (Addons)", style = MaterialTheme.typography.titleLarge)
                    Spacer(modifier = Modifier.height(12.dp))
                    viewModel.providers.forEach { provider ->
                        var enabled by remember { mutableStateOf(provider.isEnabled) }
                        Row(
                            modifier = Modifier
                                .fillMaxWidth()
                                .padding(vertical = 8.dp),
                            verticalAlignment = Alignment.CenterVertically,
                            horizontalArrangement = Arrangement.SpaceBetween
                        ) {
                            Text(provider.name, style = MaterialTheme.typography.bodyLarge)
                            Switch(
                                checked = enabled,
                                onCheckedChange = {
                                    enabled = it
                                    provider.isEnabled = it
                                    viewModel.searchAll(query)
                                }
                            )
                        }
                    }
                    Spacer(modifier = Modifier.height(24.dp))
                }
            }
        }
    }
}

@Composable
fun TrackItem(track: AudioTrack, onClick: () -> Unit) {
    Card(
        modifier = Modifier
            .fillMaxWidth()
            .clickable(onClick = onClick)
    ) {
        Row(
            modifier = Modifier
                .padding(12.dp)
                .fillMaxWidth(),
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.SpaceBetween
        ) {
            Column(modifier = Modifier.weight(1f)) {
                Text(track.title, fontWeight = FontWeight.Bold)
                Text(track.artist, style = MaterialTheme.typography.bodySmall)
            }
            AssistChip(
                onClick = onClick,
                label = { Text(track.sourceName) }
            )
        }
    }
}

@Composable
fun MiniPlayer(track: AudioTrack, isPlaying: Boolean, onTogglePlay: () -> Unit) {
    Surface(
        color = MaterialTheme.colorScheme.secondaryContainer,
        tonalElevation = 40.dp
    ) {
        Row(
            modifier = Modifier
                .fillMaxWidth()
                .padding(horizontal = 16.dp, vertical = 10.dp),
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.SpaceBetween
        ) {
            Column(modifier = Modifier.weight(1f)) {
                Text(track.title, fontWeight = FontWeight.Bold, maxLines = 1)
                Text("${track.artist} • ${track.sourceName}", style = MaterialTheme.typography.bodySmall)
            }
            IconButton(onClick = onTogglePlay) {
                Icon(
                    imageVector = if (isPlaying) Icons.Default.Pause else Icons.Default.PlayArrow,
                    contentDescription = "Play/Pause"
                )
            }
        }
    }
}