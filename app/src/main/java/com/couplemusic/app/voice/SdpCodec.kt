package com.couplemusic.app.voice

import java.io.ByteArrayInputStream
import java.io.ByteArrayOutputStream
import java.nio.charset.StandardCharsets
import java.util.Base64
import java.util.zip.GZIPInputStream
import java.util.zip.GZIPOutputStream

/**
 * Compresses SDP + gathered ICE candidates into a single copy-pasteable token
 * for Stage 1 testing without any signaling server.
 */
object SdpCodec {
    private const val PREFIX_OFFER = "O:"
    private const val PREFIX_ANSWER = "A:"

    data class Payload(val isOffer: Boolean, val sdp: String)

    fun encode(isOffer: Boolean, sdp: String): String {
        val raw = (if (isOffer) PREFIX_OFFER else PREFIX_ANSWER) + sdp
        val out = ByteArrayOutputStream()
        GZIPOutputStream(out).use { it.write(raw.toByteArray(StandardCharsets.UTF_8)) }
        return Base64.getUrlEncoder().withoutPadding().encodeToString(out.toByteArray())
    }

    fun decode(token: String): Result<Payload> = runCatching {
        val cleaned = token.trim().filterNot { it.isWhitespace() }
        require(cleaned.isNotEmpty()) { "Empty code" }
        val bytes = Base64.getUrlDecoder().decode(cleaned)
        val raw = GZIPInputStream(ByteArrayInputStream(bytes)).use {
            it.readBytes().toString(StandardCharsets.UTF_8)
        }
        when {
            raw.startsWith(PREFIX_OFFER) -> Payload(true, raw.removePrefix(PREFIX_OFFER))
            raw.startsWith(PREFIX_ANSWER) -> Payload(false, raw.removePrefix(PREFIX_ANSWER))
            else -> error("Invalid SDP prefix")
        }
    }
}
