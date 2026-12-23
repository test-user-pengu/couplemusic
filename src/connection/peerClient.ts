import { decodeSdpToken, encodeSdpToken } from './sdpCodec';

export type PeerRole = 'A' | 'B';

export interface PeerCallbacks {
  onStatus: (status: string) => void;
  onChannelState: (state: RTCDataChannelState | 'closed') => void;
  onTokenReady: (token: string) => void;
  onMessage: (raw: string) => void;
}

const ICE_SERVERS: RTCIceServer[] = [{ urls: 'stun:stun.l.google.com:19302' }];
const ICE_GATHER_TIMEOUT_MS = 4000;

export class PeerClient {
  private pc: RTCPeerConnection | null = null;
  private dc: RTCDataChannel | null = null;
  private gatherTimer: number | null = null;
  private pendingTokenIsOffer: boolean | null = null;

  constructor(private readonly callbacks: PeerCallbacks) {}

  async createOffer(): Promise<void> {
    this.close();
    const pc = this.createPeerConnection();
    const dc = pc.createDataChannel('sync', { ordered: true });
    this.attachDataChannel(dc);

    this.callbacks.onStatus('Creating offer & gathering ICE...');
    const offer = await pc.createOffer();
    await pc.setLocalDescription(offer);
    this.beginIceWait(true);
  }

  async acceptOffer(offerToken: string): Promise<void> {
    const payload = decodeSdpToken(offerToken);
    if (!payload.isOffer) {
      throw new Error('Expected an Offer code, got an Answer code.');
    }
    this.close();
    const pc = this.createPeerConnection();
    pc.ondatachannel = (event) => {
      this.attachDataChannel(event.channel);
    };

    this.callbacks.onStatus('Applying offer & gathering ICE...');
    await pc.setRemoteDescription({ type: 'offer', sdp: payload.sdp });
    const answer = await pc.createAnswer();
    await pc.setLocalDescription(answer);
    this.beginIceWait(false);
  }

  async applyAnswer(answerToken: string): Promise<void> {
    if (!this.pc) {
      throw new Error('Create an offer first.');
    }
    const payload = decodeSdpToken(answerToken);
    if (payload.isOffer) {
      throw new Error('Expected an Answer code, got an Offer code.');
    }
    this.callbacks.onStatus('Applying answer...');
    await this.pc.setRemoteDescription({ type: 'answer', sdp: payload.sdp });
  }

  send(data: string): boolean {
    if (this.dc && this.dc.readyState === 'open') {
      this.dc.send(data);
      return true;
    }
    return false;
  }

  close(): void {
    this.clearGatherTimer();
    this.pendingTokenIsOffer = null;
    if (this.dc) {
      this.dc.onopen = null;
      this.dc.onclose = null;
      this.dc.onmessage = null;
      this.dc.onerror = null;
      this.dc.close();
      this.dc = null;
    }
    if (this.pc) {
      this.pc.onicegatheringstatechange = null;
      this.pc.oniceconnectionstatechange = null;
      this.pc.ondatachannel = null;
      this.pc.close();
      this.pc = null;
    }
    this.callbacks.onChannelState('closed');
  }

  private createPeerConnection(): RTCPeerConnection {
    const pc = new RTCPeerConnection({ iceServers: ICE_SERVERS });
    this.pc = pc;

    pc.onicegatheringstatechange = () => {
      if (pc.iceGatheringState === 'complete') {
        this.finishIceWait();
      }
    };

    pc.oniceconnectionstatechange = () => {
      this.callbacks.onStatus(`ICE: ${pc.iceConnectionState}`);
    };

    return pc;
  }

  private attachDataChannel(channel: RTCDataChannel): void {
    this.dc = channel;
    this.callbacks.onChannelState(channel.readyState);
    channel.onopen = () => {
      this.callbacks.onChannelState('open');
      this.callbacks.onStatus('Connected (DataChannel open)');
    };
    channel.onclose = () => {
      this.callbacks.onChannelState('closed');
      this.callbacks.onStatus('DataChannel closed');
    };
    channel.onerror = () => {
      this.callbacks.onStatus('DataChannel error');
    };
    channel.onmessage = (event) => {
      if (typeof event.data === 'string') {
        this.callbacks.onMessage(event.data);
      }
    };
  }

  private beginIceWait(isOffer: boolean): void {
    this.pendingTokenIsOffer = isOffer;
    this.clearGatherTimer();
    if (this.pc?.iceGatheringState === 'complete') {
      this.finishIceWait();
      return;
    }
    this.gatherTimer = window.setTimeout(() => this.finishIceWait(), ICE_GATHER_TIMEOUT_MS);
  }

  private finishIceWait(): void {
    if (this.pendingTokenIsOffer === null) return;
    const isOffer = this.pendingTokenIsOffer;
    this.pendingTokenIsOffer = null;
    this.clearGatherTimer();
    const sdp = this.pc?.localDescription?.sdp;
    if (!sdp) {
      this.callbacks.onStatus('Missing local SDP');
      return;
    }
    this.callbacks.onTokenReady(encodeSdpToken(isOffer, sdp));
    this.callbacks.onStatus(
      isOffer ? 'Offer ready — copy & send to Phone B' : 'Answer ready — copy & send to Phone A'
    );
  }

  private clearGatherTimer(): void {
    if (this.gatherTimer !== null) {
      window.clearTimeout(this.gatherTimer);
      this.gatherTimer = null;
    }
  }
}
