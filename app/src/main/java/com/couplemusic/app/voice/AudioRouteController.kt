package com.couplemusic.app.voice

import android.content.Context
import android.media.AudioDeviceInfo
import android.media.AudioManager

data class AudioRouteStatus(
    val modeName: String,
    val scoOn: Boolean,
    val commDevice: String,
    val activeRecordDevices: String,
    val activePlayDevices: String,
    val availableOutputs: String,
    val builtInMicFound: Boolean
)

class AudioRouteController(context: Context) {
    private val audioManager = context.getSystemService(Context.AUDIO_SERVICE) as AudioManager

    fun findBuiltInMic(): AudioDeviceInfo? =
        audioManager.getDevices(AudioManager.GET_DEVICES_INPUTS)
            .firstOrNull { it.type == AudioDeviceInfo.TYPE_BUILTIN_MIC }

    /**
     * Forces MODE_NORMAL and clears any Bluetooth SCO/communication routing so
     * Bluetooth earbuds stay on high-quality A2DP media output.
     */
    @Suppress("DEPRECATION")
    fun enforceNormalMode() {
        runCatching { audioManager.clearCommunicationDevice() }
        runCatching {
            if (audioManager.isBluetoothScoOn) {
                audioManager.stopBluetoothSco()
                audioManager.isBluetoothScoOn = false
            }
        }
        runCatching { audioManager.mode = AudioManager.MODE_NORMAL }
    }

    @Suppress("DEPRECATION")
    fun snapshot(): AudioRouteStatus {
        val modeName = when (audioManager.mode) {
            AudioManager.MODE_NORMAL -> "MODE_NORMAL"
            AudioManager.MODE_RINGTONE -> "MODE_RINGTONE"
            AudioManager.MODE_IN_CALL -> "MODE_IN_CALL"
            AudioManager.MODE_IN_COMMUNICATION -> "MODE_IN_COMMUNICATION"
            AudioManager.MODE_CALL_SCREENING -> "MODE_CALL_SCREENING"
            AudioManager.MODE_CALL_REDIRECT -> "MODE_CALL_REDIRECT"
            AudioManager.MODE_COMMUNICATION_REDIRECT -> "MODE_COMM_REDIRECT"
            else -> "MODE_${audioManager.mode}"
        }

        val commDevice = audioManager.communicationDevice
            ?.let { "${deviceTypeName(it.type)} (${it.productName})" }
            ?: "none"

        val activeRec = audioManager.activeRecordingConfigurations
            .mapNotNull { it.audioDevice }
            .distinctBy { it.id }
            .joinToString(", ") { deviceTypeName(it.type) }
            .ifEmpty { "idle" }

        val activePlay = audioManager.activePlaybackConfigurations
            .mapNotNull { it.audioDeviceInfo }
            .distinctBy { it.id }
            .joinToString(", ") { deviceTypeName(it.type) }
            .ifEmpty { "idle" }

        val outputs = audioManager.getDevices(AudioManager.GET_DEVICES_OUTPUTS)
            .filter {
                it.type == AudioDeviceInfo.TYPE_BLUETOOTH_A2DP ||
                    it.type == AudioDeviceInfo.TYPE_BLE_HEADSET ||
                    it.type == AudioDeviceInfo.TYPE_BLE_SPEAKER ||
                    it.type == AudioDeviceInfo.TYPE_BLUETOOTH_SCO ||
                    it.type == AudioDeviceInfo.TYPE_WIRED_HEADSET ||
                    it.type == AudioDeviceInfo.TYPE_WIRED_HEADPHONES ||
                    it.type == AudioDeviceInfo.TYPE_USB_HEADSET ||
                    it.type == AudioDeviceInfo.TYPE_BUILTIN_SPEAKER
            }
            .joinToString(", ") { deviceTypeName(it.type) }
            .ifEmpty { "none" }

        return AudioRouteStatus(
            modeName = modeName,
            scoOn = audioManager.isBluetoothScoOn,
            commDevice = commDevice,
            activeRecordDevices = activeRec,
            activePlayDevices = activePlay,
            availableOutputs = outputs,
            builtInMicFound = findBuiltInMic() != null
        )
    }

    private fun deviceTypeName(type: Int): String = when (type) {
        AudioDeviceInfo.TYPE_BUILTIN_MIC -> "BUILTIN_MIC"
        AudioDeviceInfo.TYPE_BUILTIN_SPEAKER -> "SPEAKER"
        AudioDeviceInfo.TYPE_BUILTIN_EARPIECE -> "EARPIECE"
        AudioDeviceInfo.TYPE_BLUETOOTH_A2DP -> "BT_A2DP"
        AudioDeviceInfo.TYPE_BLUETOOTH_SCO -> "BT_SCO"
        AudioDeviceInfo.TYPE_BLE_HEADSET -> "BLE_HEADSET"
        AudioDeviceInfo.TYPE_BLE_SPEAKER -> "BLE_SPEAKER"
        AudioDeviceInfo.TYPE_WIRED_HEADSET -> "WIRED_HEADSET"
        AudioDeviceInfo.TYPE_WIRED_HEADPHONES -> "WIRED_PHONES"
        AudioDeviceInfo.TYPE_USB_HEADSET -> "USB_HEADSET"
        else -> "TYPE_$type"
    }
}
