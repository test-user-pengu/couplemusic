package com.couplemusic.app.voice

import android.content.Context
import android.media.AudioAttributes
import android.media.MediaRecorder
import android.os.Handler
import android.os.Looper
import org.webrtc.AudioSource
import org.webrtc.AudioTrack
import org.webrtc.DataChannel
import org.webrtc.IceCandidate
import org.webrtc.MediaConstraints
import org.webrtc.MediaStream
import org.webrtc.PeerConnection
import org.webrtc.PeerConnectionFactory
import org.webrtc.RtpReceiver
import org.webrtc.SdpObserver
import org.webrtc.SessionDescription
import org.webrtc.audio.JavaAudioDeviceModule
import java.nio.ByteBuffer
import java.nio.ByteOrder
import kotlin.math.sqrt

data class VoiceConfig(
    val useBuiltInMic: Boolean = true,
    val useRawMicSource: Boolean = true,
    val aecEnabled: Boolean = true,
    val nsEnabled: Boolean = true
)

class WebRtcVoiceClient(
    private val context: Context,
    private val audioRoute: AudioRouteController,
    private val onStatus: (String) -> Unit,
    private val onTokenReady: (String) -> Unit,
    private val onMicLevel: (Float) -> Unit
) {
    private val mainHandler = Handler(Looper.getMainLooper())
    private var factory: PeerConnectionFactory? = null
    private var audioModule: JavaAudioDeviceModule? = null
    private var peerConnection: PeerConnection? = null
    private var localAudioSource: AudioSource? = null
    private var localAudioTrack: AudioTrack? = null
    private var remoteAudioTrack: AudioTrack? = null

    private var pendingGatherIsOffer: Boolean? = null
    private var gatherTimeoutRunnable: Runnable? = null
    private var muted = false
    private var voiceVolume = 1.0

    init {
        PeerConnectionFactory.initialize(
            PeerConnectionFactory.InitializationOptions.builder(context.applicationContext)
                .createInitializationOptions()
        )
    }

    fun startOffer(config: VoiceConfig) {
        if (!prepareSession(config)) return
        val pc = peerConnection ?: return
        onStatus("Creating offer + gathering ICE...")
        val constraints = MediaConstraints().apply {
            mandatory.add(MediaConstraints.KeyValuePair("OfferToReceiveAudio", "true"))
            mandatory.add(MediaConstraints.KeyValuePair("OfferToReceiveVideo", "false"))
        }
        pc.createOffer(object : SimpleSdpObserver() {
            override fun onCreateSuccess(desc: SessionDescription) {
                pc.setLocalDescription(object : SimpleSdpObserver() {
                    override fun onSetSuccess() {
                        beginIceWait(isOffer = true)
                    }
                    override fun onSetFailure(error: String?) = onStatus("Local SDP failed: $error")
                }, desc)
            }
            override fun onCreateFailure(error: String?) = onStatus("Offer failed: $error")
        }, constraints)
    }

    fun acceptOfferAndCreateAnswer(offerToken: String, config: VoiceConfig) {
        val payload = SdpCodec.decode(offerToken).getOrElse {
            onStatus("Invalid offer code: ${it.message}")
            return
        }
        if (!payload.isOffer) {
            onStatus("Expected an Offer code, got an Answer code.")
            return
        }
        if (!prepareSession(config)) return
        val pc = peerConnection ?: return
        onStatus("Applying offer + gathering ICE...")
        val remote = SessionDescription(SessionDescription.Type.OFFER, payload.sdp)
        pc.setRemoteDescription(object : SimpleSdpObserver() {
            override fun onSetSuccess() {
                audioRoute.enforceNormalMode()
                val constraints = MediaConstraints().apply {
                    mandatory.add(MediaConstraints.KeyValuePair("OfferToReceiveAudio", "true"))
                    mandatory.add(MediaConstraints.KeyValuePair("OfferToReceiveVideo", "false"))
                }
                pc.createAnswer(object : SimpleSdpObserver() {
                    override fun onCreateSuccess(answer: SessionDescription) {
                        pc.setLocalDescription(object : SimpleSdpObserver() {
                            override fun onSetSuccess() {
                                beginIceWait(isOffer = false)
                            }
                            override fun onSetFailure(error: String?) = onStatus("Local answer SDP failed: $error")
                        }, answer)
                    }
                    override fun onCreateFailure(error: String?) = onStatus("Answer failed: $error")
                }, constraints)
            }
            override fun onSetFailure(error: String?) = onStatus("Remote offer failed: $error")
        }, remote)
    }

    fun applyAnswer(answerToken: String) {
        val pc = peerConnection ?: run {
            onStatus("Create an offer first.")
            return
        }
        val payload = SdpCodec.decode(answerToken).getOrElse {
            onStatus("Invalid answer code: ${it.message}")
            return
        }
        if (payload.isOffer) {
            onStatus("Expected an Answer code, got an Offer code.")
            return
        }
        onStatus("Applying answer...")
        val remote = SessionDescription(SessionDescription.Type.ANSWER, payload.sdp)
        pc.setRemoteDescription(object : SimpleSdpObserver() {
            override fun onSetSuccess() {
                audioRoute.enforceNormalMode()
                onStatus("Answer applied. Connecting...")
            }
            override fun onSetFailure(error: String?) = onStatus("Remote answer failed: $error")
        }, remote)
    }

    fun setMuted(value: Boolean) {
        muted = value
        localAudioTrack?.setEnabled(!muted)
    }

    fun setVoiceVolume(volume: Float) {
        voiceVolume = volume.coerceIn(0f, 1.5f).toDouble()
        remoteAudioTrack?.setVolume(voiceVolume)
    }

    fun applyPreferredMic(useBuiltInMic: Boolean) {
        val device = if (useBuiltInMic) audioRoute.findBuiltInMic() else null
        runCatching { audioModule?.setPreferredInputDevice(device) }
        audioRoute.enforceNormalMode()
    }

    fun close() {
        cancelIceWait()
        runCatching { localAudioTrack?.dispose() }
        localAudioTrack = null
        remoteAudioTrack = null
        runCatching { localAudioSource?.dispose() }
        localAudioSource = null
        runCatching { peerConnection?.close() }
        runCatching { peerConnection?.dispose() }
        peerConnection = null
        runCatching { factory?.dispose() }
        factory = null
        runCatching { audioModule?.release() }
        audioModule = null
        audioRoute.enforceNormalMode()
        onMicLevel(0f)
        onStatus("Disconnected")
    }

    private fun prepareSession(config: VoiceConfig): Boolean {
        close()
        audioRoute.enforceNormalMode()

        val mediaAudioAttributes = AudioAttributes.Builder()
            .setUsage(AudioAttributes.USAGE_MEDIA)
            .setContentType(AudioAttributes.CONTENT_TYPE_MUSIC)
            .build()

        val audioSourceId = if (config.useRawMicSource) {
            MediaRecorder.AudioSource.MIC
        } else {
            MediaRecorder.AudioSource.VOICE_COMMUNICATION
        }

        val adm = JavaAudioDeviceModule.builder(context.applicationContext)
            .setAudioSource(audioSourceId)
            .setAudioAttributes(mediaAudioAttributes)
            .setUseHardwareAcousticEchoCanceler(config.aecEnabled)
            .setUseHardwareNoiseSuppressor(config.nsEnabled)
            .setSamplesReadyCallback { samples ->
                val shortBuf = ByteBuffer.wrap(samples.data)
                    .order(ByteOrder.LITTLE_ENDIAN)
                    .asShortBuffer()
                if (shortBuf.remaining() == 0) return@setSamplesReadyCallback
                var sum = 0.0
                val n = shortBuf.remaining()
                for (i in 0 until n) {
                    val v = shortBuf.get(i) / 32768.0
                    sum += v * v
                }
                val rms = sqrt(sum / n).toFloat().coerceIn(0f, 1f)
                onMicLevel(rms)
            }
            .createAudioDeviceModule()

        if (config.useBuiltInMic) {
            audioRoute.findBuiltInMic()?.let { adm.setPreferredInputDevice(it) }
        }
        audioModule = adm

        val pcf = PeerConnectionFactory.builder()
            .setAudioDeviceModule(adm)
            .createPeerConnectionFactory()
        factory = pcf

        val iceServers = listOf(
            PeerConnection.IceServer.builder("stun:stun.l.google.com:19302").createIceServer()
        )
        val rtcConfig = PeerConnection.RTCConfiguration(iceServers).apply {
            sdpSemantics = PeerConnection.SdpSemantics.UNIFIED_PLAN
        }

        val pc = pcf.createPeerConnection(rtcConfig, object : PeerConnection.Observer {
            override fun onSignalingChange(newState: PeerConnection.SignalingState) = Unit
            override fun onIceConnectionChange(newState: PeerConnection.IceConnectionState) {
                mainHandler.post {
                    if (newState == PeerConnection.IceConnectionState.CONNECTED ||
                        newState == PeerConnection.IceConnectionState.COMPLETED
                    ) {
                        audioRoute.enforceNormalMode()
                    }
                    onStatus("ICE: $newState")
                }
            }
            override fun onIceConnectionReceivingChange(receiving: Boolean) = Unit
            override fun onIceGatheringChange(newState: PeerConnection.IceGatheringState) {
                if (newState == PeerConnection.IceGatheringState.COMPLETE) {
                    mainHandler.post { finishIceWait() }
                }
            }
            override fun onIceCandidate(candidate: IceCandidate) = Unit
            override fun onIceCandidatesRemoved(candidates: Array<out IceCandidate>) = Unit
            override fun onAddStream(stream: MediaStream) = Unit
            override fun onRemoveStream(stream: MediaStream) = Unit
            override fun onDataChannel(dataChannel: DataChannel) = Unit
            override fun onRenegotiationNeeded() = Unit
            override fun onAddTrack(receiver: RtpReceiver, mediaStreams: Array<out MediaStream>) {
                val track = receiver.track()
                if (track is AudioTrack) {
                    remoteAudioTrack = track
                    track.setVolume(voiceVolume)
                    mainHandler.post { audioRoute.enforceNormalMode() }
                }
            }
        })

        if (pc == null) {
            onStatus("Failed to create PeerConnection")
            return false
        }
        peerConnection = pc

        val audioConstraints = MediaConstraints().apply {
            mandatory.add(MediaConstraints.KeyValuePair("googEchoCancellation", config.aecEnabled.toString()))
            mandatory.add(MediaConstraints.KeyValuePair("googNoiseSuppression", config.nsEnabled.toString()))
            mandatory.add(MediaConstraints.KeyValuePair("googAutoGainControl", "false"))
        }
        val source = pcf.createAudioSource(audioConstraints)
        val track = pcf.createAudioTrack("voice0", source)
        track.setEnabled(!muted)
        localAudioSource = source
        localAudioTrack = track
        pc.addTrack(track, listOf("voiceStream"))

        audioRoute.enforceNormalMode()
        return true
    }

    private fun beginIceWait(isOffer: Boolean) {
        pendingGatherIsOffer = isOffer
        cancelIceWait()
        val pc = peerConnection ?: return
        if (pc.iceGatheringState() == PeerConnection.IceGatheringState.COMPLETE) {
            finishIceWait()
            return
        }
        val r = Runnable { finishIceWait() }
        gatherTimeoutRunnable = r
        mainHandler.postDelayed(r, 4_000L)
    }

    private fun finishIceWait() {
        val isOffer = pendingGatherIsOffer ?: return
        pendingGatherIsOffer = null
        cancelIceWait()
        val sdp = peerConnection?.localDescription?.description ?: run {
            onStatus("Missing local SDP")
            return
        }
        val token = SdpCodec.encode(isOffer, sdp)
        onTokenReady(token)
        onStatus(if (isOffer) "Offer ready — copy & send to partner" else "Answer ready — copy & send back")
    }

    private fun cancelIceWait() {
        gatherTimeoutRunnable?.let { mainHandler.removeCallbacks(it) }
        gatherTimeoutRunnable = null
    }

    private open class SimpleSdpObserver : SdpObserver {
        override fun onCreateSuccess(desc: SessionDescription) = Unit
        override fun onSetSuccess() = Unit
        override fun onCreateFailure(error: String?) = Unit
        override fun onSetFailure(error: String?) = Unit
    }
}
