package com.couplemusic.app.voice

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

class SdpCodecTest {
    @Test
    fun roundTripOfferAndAnswer() {
        val sampleSdp = "v=0\r\no=- 123 2 IN IP4 127.0.0.1\r\ns=-\r\nt=0 0\r\n"
        val offerToken = SdpCodec.encode(isOffer = true, sdp = sampleSdp)
        val decodedOffer = SdpCodec.decode(offerToken).getOrThrow()
        assertTrue(decodedOffer.isOffer)
        assertEquals(sampleSdp, decodedOffer.sdp)

        val answerToken = SdpCodec.encode(isOffer = false, sdp = sampleSdp)
        val decodedAnswer = SdpCodec.decode("\n  $answerToken \n").getOrThrow()
        assertFalse(decodedAnswer.isOffer)
        assertEquals(sampleSdp, decodedAnswer.sdp)
    }

    @Test
    fun rejectsEmptyOrCorruptToken() {
        assertTrue(SdpCodec.decode("").isFailure)
        assertTrue(SdpCodec.decode("not-gzip-base64!!!").isFailure)
    }
}
