import { describe, expect, it } from 'vitest';
import { decodeSdpToken, encodeSdpToken } from './sdpCodec';

describe('sdpCodec', () => {
  it('round-trips offer and answer tokens with whitespace stripped', () => {
    const sdp = 'v=0\r\no=- 42 2 IN IP4 127.0.0.1\r\ns=-\r\nt=0 0\r\n';
    const offerToken = encodeSdpToken(true, sdp);
    expect(decodeSdpToken(offerToken)).toEqual({ isOffer: true, sdp });

    const answerToken = encodeSdpToken(false, sdp);
    expect(decodeSdpToken(`\n  ${answerToken} \r\n`)).toEqual({ isOffer: false, sdp });
  });

  it('rejects empty or invalid tokens', () => {
    expect(() => decodeSdpToken('')).toThrow();
    expect(() => decodeSdpToken('%%%')).toThrow();
    expect(() => decodeSdpToken(btoa('X:bad'))).toThrow();
  });
});
