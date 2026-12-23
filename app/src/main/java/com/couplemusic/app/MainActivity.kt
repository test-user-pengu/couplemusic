package com.couplemusic.app

import android.Manifest
import android.content.ClipData
import android.content.ClipboardManager
import android.content.Context
import android.content.pm.PackageManager
import android.os.Bundle
import android.view.WindowManager
import androidx.activity.ComponentActivity
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.compose.setContent
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.Button
import androidx.compose.material3.Card
import androidx.compose.material3.LinearProgressIndicator
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Slider
import androidx.compose.material3.Surface
import androidx.compose.material3.Switch
import androidx.compose.material3.Text
import androidx.compose.material3.darkColorScheme
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableFloatStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.unit.dp
import androidx.core.content.ContextCompat
import com.couplemusic.app.voice.AudioRouteController
import com.couplemusic.app.voice.AudioRouteStatus
import com.couplemusic.app.voice.TestMusicPlayer
import com.couplemusic.app.voice.VoiceConfig
import com.couplemusic.app.voice.WebRtcVoiceClient
import kotlinx.coroutines.delay

class MainActivity : ComponentActivity() {
    private lateinit var audioRoute: AudioRouteController
    private lateinit var musicPlayer: TestMusicPlayer
    private lateinit var voiceClient: WebRtcVoiceClient

    private var statusText by mutableStateOf("Idle")
    private var localToken by mutableStateOf("")
    private var micLevel by mutableFloatStateOf(0f)

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        window.addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON)

        audioRoute = AudioRouteController(this)
        musicPlayer = TestMusicPlayer(this)
        voiceClient = WebRtcVoiceClient(
            context = this,
            audioRoute = audioRoute,
            onStatus = { runOnUiThread { statusText = it } },
            onTokenReady = { runOnUiThread { localToken = it } },
            onMicLevel = { runOnUiThread { micLevel = it } }
        )

        val colors = darkColorScheme(
            primary = Color(0xFFFF7AA2),
            background = Color(0xFF120C14),
            surface = Color(0xFF1E1622)
        )

        setContent {
            MaterialTheme(colorScheme = colors) {
                Surface(modifier = Modifier.fillMaxSize(), color = MaterialTheme.colorScheme.background) {
                    Stage1Screen(
                        context = this,
                        audioRoute = audioRoute,
                        musicPlayer = musicPlayer,
                        voiceClient = voiceClient,
                        status = statusText,
                        localToken = localToken,
                        micLevel = micLevel,
                        onCopy = { text -> copyToClipboard(text) },
                        onPaste = { readFromClipboard() }
                    )
                }
            }
        }
    }

    override fun onDestroy() {
        musicPlayer.stop()
        voiceClient.close()
        super.onDestroy()
    }

    private fun copyToClipboard(text: String) {
        val cb = getSystemService(Context.CLIPBOARD_SERVICE) as ClipboardManager
        cb.setPrimaryClip(ClipData.newPlainText("CoupleMusic SDP", text))
        statusText = "Copied code to clipboard"
    }

    private fun readFromClipboard(): String {
        val cb = getSystemService(Context.CLIPBOARD_SERVICE) as ClipboardManager
        return cb.primaryClip?.getItemAt(0)?.text?.toString().orEmpty()
    }
}

@Composable
private fun Stage1Screen(
    context: Context,
    audioRoute: AudioRouteController,
    musicPlayer: TestMusicPlayer,
    voiceClient: WebRtcVoiceClient,
    status: String,
    localToken: String,
    micLevel: Float,
    onCopy: (String) -> Unit,
    onPaste: () -> String
) {
    var hasAudioPerm by remember {
        mutableStateOf(
            ContextCompat.checkSelfPermission(context, Manifest.permission.RECORD_AUDIO) ==
                PackageManager.PERMISSION_GRANTED
        )
    }
    var hasBtPerm by remember {
        mutableStateOf(
            ContextCompat.checkSelfPermission(context, Manifest.permission.BLUETOOTH_CONNECT) ==
                PackageManager.PERMISSION_GRANTED
        )
    }

    val permLauncher = rememberLauncherForActivityResult(
        ActivityResultContracts.RequestMultiplePermissions()
    ) { result ->
        hasAudioPerm = result[Manifest.permission.RECORD_AUDIO] ?: hasAudioPerm
        hasBtPerm = result[Manifest.permission.BLUETOOTH_CONNECT] ?: hasBtPerm
    }

    val songPicker = rememberLauncherForActivityResult(
        ActivityResultContracts.OpenDocument()
    ) { uri ->
        if (uri != null) {
            musicPlayer.playUri(uri)
        }
    }

    var remoteToken by remember { mutableStateOf("") }
    var useBuiltInMic by remember { mutableStateOf(true) }
    var useRawMicSource by remember { mutableStateOf(true) }
    var aecEnabled by remember { mutableStateOf(true) }
    var nsEnabled by remember { mutableStateOf(true) }
    var muted by remember { mutableStateOf(false) }
    var musicVolume by remember { mutableFloatStateOf(0.55f) }
    var voiceVolume by remember { mutableFloatStateOf(1.0f) }
    var routeStatus by remember { mutableStateOf(audioRoute.snapshot()) }

    LaunchedEffect(Unit) {
        while (true) {
            routeStatus = audioRoute.snapshot()
            delay(1_000L)
        }
    }

    val config = VoiceConfig(
        useBuiltInMic = useBuiltInMic,
        useRawMicSource = useRawMicSource,
        aecEnabled = aecEnabled,
        nsEnabled = nsEnabled
    )

    Column(
        modifier = Modifier
            .fillMaxSize()
            .verticalScroll(rememberScrollState())
            .padding(16.dp),
        verticalArrangement = Arrangement.spacedBy(12.dp)
    ) {
        Text("CoupleMusic — Stage 1 Audio Test", style = MaterialTheme.typography.titleLarge)
        Text("Status: $status", color = MaterialTheme.colorScheme.primary)

        if (!hasAudioPerm || !hasBtPerm) {
            Button(
                onClick = {
                    permLauncher.launch(
                        arrayOf(
                            Manifest.permission.RECORD_AUDIO,
                            Manifest.permission.BLUETOOTH_CONNECT
                        )
                    )
                },
                modifier = Modifier.fillMaxWidth()
            ) {
                Text("Grant Mic & Bluetooth Permissions")
            }
        }

        Card(modifier = Modifier.fillMaxWidth()) {
            Column(Modifier.padding(12.dp), verticalArrangement = Arrangement.spacedBy(4.dp)) {
                Text("Live Audio Routing", style = MaterialTheme.typography.titleSmall)
                Text("Mode: ${routeStatus.modeName} | SCO: ${routeStatus.scoOn}")
                Text("Comm device: ${routeStatus.commDevice}")
                Text("Recording from: ${routeStatus.activeRecordDevices}")
                Text("Playing on: ${routeStatus.activePlayDevices}")
                Text("Available out: ${routeStatus.availableOutputs}")
                Text("Built-in mic found: ${routeStatus.builtInMicFound}")
                Spacer(Modifier.height(4.dp))
                OutlinedButton(
                    onClick = {
                        voiceClient.applyPreferredMic(useBuiltInMic)
                        routeStatus = audioRoute.snapshot()
                    },
                    modifier = Modifier.fillMaxWidth()
                ) {
                    Text("Force MODE_NORMAL + Preferred Mic")
                }
            }
        }

        Card(modifier = Modifier.fillMaxWidth()) {
            Column(Modifier.padding(12.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                Text("1. Music Test (A2DP)", style = MaterialTheme.typography.titleSmall)
                Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    Button(onClick = { musicPlayer.playTestTone() }) { Text("Test Tone") }
                    Button(onClick = { songPicker.launch(arrayOf("audio/*")) }) { Text("Pick Song") }
                    OutlinedButton(onClick = { musicPlayer.stop() }) { Text("Stop") }
                }
                Text("Music volume: ${(musicVolume * 100).toInt()}%")
                Slider(
                    value = musicVolume,
                    onValueChange = {
                        musicVolume = it
                        musicPlayer.setVolume(it)
                    }
                )
            }
        }

        Card(modifier = Modifier.fillMaxWidth()) {
            Column(Modifier.padding(12.dp), verticalArrangement = Arrangement.spacedBy(6.dp)) {
                Text("2. Voice Routing Options (applies on connect)", style = MaterialTheme.typography.titleSmall)
                ToggleRow("Use phone built-in mic (off = earbuds/auto)", useBuiltInMic) {
                    useBuiltInMic = it
                    voiceClient.applyPreferredMic(it)
                }
                if (!useBuiltInMic) {
                    Text(
                        "Warning: earbud mic may drop music to low-quality HFP/SCO.",
                        color = Color(0xFFFFB74D),
                        style = MaterialTheme.typography.bodySmall
                    )
                }
                ToggleRow("AudioSource.MIC (off = VOICE_COMMUNICATION)", useRawMicSource) {
                    useRawMicSource = it
                }
                ToggleRow("Echo cancellation (AEC)", aecEnabled) { aecEnabled = it }
                ToggleRow("Noise suppression (NS)", nsEnabled) { nsEnabled = it }
                Text("Voice volume: ${(voiceVolume * 100).toInt()}%")
                Slider(
                    value = voiceVolume,
                    valueRange = 0f..1.5f,
                    onValueChange = {
                        voiceVolume = it
                        voiceClient.setVoiceVolume(it)
                    }
                )
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.SpaceBetween,
                    verticalAlignment = Alignment.CenterVertically
                ) {
                    Text("Mic level")
                    OutlinedButton(onClick = {
                        muted = !muted
                        voiceClient.setMuted(muted)
                    }) {
                        Text(if (muted) "Unmute" else "Mute")
                    }
                }
                LinearProgressIndicator(
                    progress = { micLevel.coerceIn(0f, 1f) },
                    modifier = Modifier.fillMaxWidth()
                )
            }
        }

        Card(modifier = Modifier.fillMaxWidth()) {
            Column(Modifier.padding(12.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                Text("3. Connect Two Phones (copy-paste)", style = MaterialTheme.typography.titleSmall)
                Button(
                    onClick = { voiceClient.startOffer(config) },
                    enabled = hasAudioPerm,
                    modifier = Modifier.fillMaxWidth()
                ) {
                    Text("Phone A: Create Offer")
                }
                if (localToken.isNotEmpty()) {
                    Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                        Button(onClick = { onCopy(localToken) }) { Text("Copy My Code") }
                        Text("${localToken.length} chars", modifier = Modifier.align(Alignment.CenterVertically))
                    }
                }
                OutlinedTextField(
                    value = remoteToken,
                    onValueChange = { remoteToken = it },
                    label = { Text("Paste Partner Code") },
                    modifier = Modifier.fillMaxWidth(),
                    maxLines = 3
                )
                Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    OutlinedButton(onClick = { remoteToken = onPaste() }) { Text("Paste") }
                    Button(
                        onClick = { voiceClient.acceptOfferAndCreateAnswer(remoteToken, config) },
                        enabled = hasAudioPerm && remoteToken.isNotBlank()
                    ) { Text("Phone B: Accept") }
                    Button(
                        onClick = { voiceClient.applyAnswer(remoteToken) },
                        enabled = hasAudioPerm && remoteToken.isNotBlank()
                    ) { Text("Phone A: Connect") }
                }
                OutlinedButton(
                    onClick = { voiceClient.close() },
                    modifier = Modifier.fillMaxWidth()
                ) {
                    Text("Hang Up")
                }
            }
        }
    }
}

@Composable
private fun ToggleRow(label: String, checked: Boolean, onChange: (Boolean) -> Unit) {
    Row(
        modifier = Modifier.fillMaxWidth(),
        horizontalArrangement = Arrangement.SpaceBetween,
        verticalAlignment = Alignment.CenterVertically
    ) {
        Text(label, modifier = Modifier.weight(1f), style = MaterialTheme.typography.bodyMedium)
        Switch(checked = checked, onCheckedChange = onChange)
    }
}
