package com.couplemusic.app.voice

import android.content.Context
import android.media.AudioAttributes
import android.media.AudioFormat
import android.media.AudioTrack
import android.media.MediaPlayer
import android.net.Uri
import kotlin.concurrent.thread
import kotlin.math.PI
import kotlin.math.sin

/**
 * Simple Stage 1 music player using USAGE_MEDIA so Bluetooth earbuds stay on A2DP.
 * Plays either a picked local audio file or a built-in stereo ambient chord.
 */
class TestMusicPlayer(private val context: Context) {
    private val mediaAttributes = AudioAttributes.Builder()
        .setUsage(AudioAttributes.USAGE_MEDIA)
        .setContentType(AudioAttributes.CONTENT_TYPE_MUSIC)
        .build()

    private var mediaPlayer: MediaPlayer? = null
    private var synthTrack: AudioTrack? = null
    @Volatile private var synthRunning = false
    private var synthThread: Thread? = null
    private var volume: Float = 0.6f
    private var currentUri: Uri? = null

    fun setVolume(value: Float) {
        volume = value.coerceIn(0f, 1f)
        mediaPlayer?.setVolume(volume, volume)
        synthTrack?.setVolume(volume)
    }

    fun playUri(uri: Uri): Result<Unit> = runCatching {
        stop()
        currentUri = uri
        mediaPlayer = MediaPlayer().apply {
            setAudioAttributes(mediaAttributes)
            setDataSource(context, uri)
            isLooping = true
            setVolume(volume, volume)
            prepare()
            start()
        }
    }

    fun playTestTone() {
        stop()
        val sampleRate = 48_000
        val frames = sampleRate * 2 // 2s seamless stereo loop
        val buf = ShortArray(frames * 2)
        val leftFreqs = doubleArrayOf(220.0, 277.0, 330.0)
        val rightFreqs = doubleArrayOf(220.0, 330.0, 440.0)
        for (i in 0 until frames) {
            val t = i.toDouble() / sampleRate
            var l = 0.0
            var r = 0.0
            for (f in leftFreqs) l += sin(2.0 * PI * f * t)
            for (f in rightFreqs) r += sin(2.0 * PI * f * t)
            val env = 0.16 * (0.7 + 0.3 * sin(2.0 * PI * 0.5 * t))
            buf[i * 2] = (l / leftFreqs.size * env * Short.MAX_VALUE).toInt().toShort()
            buf[i * 2 + 1] = (r / rightFreqs.size * env * Short.MAX_VALUE).toInt().toShort()
        }

        val minBytes = AudioTrack.getMinBufferSize(
            sampleRate,
            AudioFormat.CHANNEL_OUT_STEREO,
            AudioFormat.ENCODING_PCM_16BIT
        )
        val track = AudioTrack.Builder()
            .setAudioAttributes(mediaAttributes)
            .setAudioFormat(
                AudioFormat.Builder()
                    .setEncoding(AudioFormat.ENCODING_PCM_16BIT)
                    .setSampleRate(sampleRate)
                    .setChannelMask(AudioFormat.CHANNEL_OUT_STEREO)
                    .build()
            )
            .setBufferSizeInBytes(maxOf(minBytes, buf.size * 2))
            .setTransferMode(AudioTrack.MODE_STREAM)
            .build()
        track.setVolume(volume)
        track.play()
        synthTrack = track
        synthRunning = true
        synthThread = thread(name = "Stage1Synth") {
            while (synthRunning) {
                track.write(buf, 0, buf.size)
            }
        }
    }

    fun stop() {
        synthRunning = false
        synthThread?.join(300)
        synthThread = null
        runCatching { synthTrack?.stop() }
        runCatching { synthTrack?.release() }
        synthTrack = null

        runCatching { mediaPlayer?.stop() }
        runCatching { mediaPlayer?.release() }
        mediaPlayer = null
    }
}
