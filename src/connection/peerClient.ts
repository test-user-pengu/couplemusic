import { extractSdpFingerprint } from '../security/crypto';
import { decodeSdpToken, encodeSdpToken } from './sdpCodec';

export type PeerRole = 'A' | 'B';

export interface PeerCallbacks {
  onStatus: (status: string) => void;
  onChannelState: (state: RTCDataChannelState | 'closed') => void;
  onTokenReady: (token: string, rawSdp: string) => void;
  onMessage: (raw: string) => void;
  onBinary: (buf: ArrayBuffer) => void;
  onNeedReconnect?: () => void;
}

const DEFAULT_STUN: RTCIceServer[] = [
  { urls: 'stun:stun.l.google.com:19302' },
  { urls: 'stun:stun1.l.google.com:19302' },
  { urls: 'stun:stun.cloudflare.com:3478' }
];
const ICE_GATHER_TIMEOUT_MS = 4500;
const BUFFER_LOW_THRESHOLD = 256 * 1024;

export function parseIceServersPayload(data: unknown): RTCIceServer[] {
  if (Array.isArray(data)) {
    return data.filter((item): item is RTCIceServer => Boolean(item && typeof item === 'object' && 'urls' in item));
  }
  if (data && typeof data === 'object') {
    if ('iceServers' in data && Array.isArray((data as { iceServers?: unknown }).iceServers)) {
      return parseIceServersPayload((data as { iceServers: unknown[] }).iceServers);
    }
    if ('urls' in data) {
      return [data as RTCIceServer];
    }
  }
  return [];
}

const ENV_DEFAULT_TURN_URL = ((import.meta.env.VITE_TURN_URL as string | undefined) ?? '').trim();

export interface IceFetchResult {
  iceServers: RTCIceServer[];
  hasTurn: boolean;
  error: string;
}

export async function fetchIceServersDetailed(turnEndpoint?: string): Promise<IceFetchResult> {
  const servers: RTCIceServer[] = [...DEFAULT_STUN];
  const candidates = Array.from(
    new Set([turnEndpoint?.trim() ?? '', ENV_DEFAULT_TURN_URL].filter(Boolean))
  );
  let lastError = '';

  for (const url of candidates) {
    try {
      const res = await fetch(url, { method: 'GET', cache: 'no-store' });
      if (!res.ok) {
        lastError = `TURN HTTP ${res.status}`;
        continue;
      }
      const data: unknown = await res.json();
      const extra = parseIceServersPayload(data);
      const hasTurn = extra.some((s) => {
        const urls = Array.isArray(s.urls) ? s.urls : [s.urls];
        return urls.some((u) => /^turns?:/i.test(u));
      });
      if (extra.length > 0 && hasTurn) {
        return { iceServers: [...servers, ...extra], hasTurn: true, error: '' };
      }
      lastError = 'TURN JSON had no turn: URLs';
    } catch (e) {
      lastError = `TURN fetch failed: ${e instanceof Error ? e.message : String(e)}`;
    }
  }
  return { iceServers: servers, hasTurn: false, error: lastError };
}

export async function fetchIceServers(turnEndpoint?: string): Promise<RTCIceServer[]> {
  const res = await fetchIceServersDetailed(turnEndpoint);
  return res.iceServers;
}

export class PeerClient {
  private pc: RTCPeerConnection | null = null;
  private dc: RTCDataChannel | null = null;
  private gatherTimer: number | null = null;
  private pendingTokenIsOffer: boolean | null = null;
  private localFingerprint: string | null = null;
  private remoteFingerprint: string | null = null;
  private turnEndpoint = '';

  constructor(private readonly callbacks: PeerCallbacks) {}

  setTurnEndpoint(url: string): void {
    this.turnEndpoint = url.trim();
  }

  getLocalFingerprint(): string | null {
    return this.localFingerprint;
  }

  getRemoteFingerprint(): string | null {
    return this.remoteFingerprint;
  }

  async createOffer(iceRestart = false): Promise<string> {
    if (!iceRestart || !this.pc) {
      this.close();
      const pc = await this.createPeerConnection();
      const dc = pc.createDataChannel('sync', { ordered: true });
      this.attachDataChannel(dc);
    }
    const pc = this.pc!;
    this.callbacks.onStatus(iceRestart ? 'Reconnecting...' : 'Creating offer & gathering ICE...');
    const offer = await pc.createOffer(iceRestart ? { iceRestart: true } : undefined);
    await pc.setLocalDescription(offer);
    this.localFingerprint = extractSdpFingerprint(pc.localDescription?.sdp ?? '');
    return this.waitForGatheredSdp(true);
  }

  async acceptOffer(offerTokenOrRaw: string, isRawSdp = false): Promise<string> {
    const sdp = isRawSdp
      ? offerTokenOrRaw
      : (() => {
          const payload = decodeSdpToken(offerTokenOrRaw);
          if (!payload.isOffer) throw new Error('Expected an Offer code, got an Answer code.');
          return payload.sdp;
        })();

    this.close();
    const pc = await this.createPeerConnection();
    pc.ondatachannel = (event) => this.attachDataChannel(event.channel);

    this.callbacks.onStatus('Applying offer & gathering ICE...');
    this.remoteFingerprint = extractSdpFingerprint(sdp);
    await pc.setRemoteDescription({ type: 'offer', sdp });
    const answer = await pc.createAnswer();
    await pc.setLocalDescription(answer);
    this.localFingerprint = extractSdpFingerprint(pc.localDescription?.sdp ?? '');
    return this.waitForGatheredSdp(false);
  }

  async applyAnswer(answerTokenOrRaw: string, isRawSdp = false): Promise<void> {
    if (!this.pc) throw new Error('Create an offer first.');
    const sdp = isRawSdp
      ? answerTokenOrRaw
      : (() => {
          const payload = decodeSdpToken(answerTokenOrRaw);
          if (payload.isOffer) throw new Error('Expected an Answer code, got an Offer code.');
          return payload.sdp;
        })();

    this.callbacks.onStatus('Applying answer...');
    this.remoteFingerprint = extractSdpFingerprint(sdp);
    await this.pc.setRemoteDescription({ type: 'answer', sdp });
  }

  send(data: string): boolean {
    if (this.dc && this.dc.readyState === 'open') {
      this.dc.send(data);
      return true;
    }
    return false;
  }

  async sendBinaryWithBackpressure(data: ArrayBuffer): Promise<boolean> {
    const dc = this.dc;
    if (!dc || dc.readyState !== 'open') return false;
    if (dc.bufferedAmount > BUFFER_LOW_THRESHOLD * 2) {
      await new Promise<void>((resolve) => {
        const done = () => {
          dc.removeEventListener('bufferedamountlow', done);
          dc.removeEventListener('close', done);
          resolve();
        };
        dc.bufferedAmountLowThreshold = BUFFER_LOW_THRESHOLD;
        dc.addEventListener('bufferedamountlow', done, { once: true });
        dc.addEventListener('close', done, { once: true });
      });
    }
    if (dc.readyState !== 'open') return false;
    dc.send(data);
    return true;
  }

  isOpen(): boolean {
    return this.dc?.readyState === 'open';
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

  private async createPeerConnection(): Promise<RTCPeerConnection> {
    const iceServers = await fetchIceServers(this.turnEndpoint);
    const pc = new RTCPeerConnection({ iceServers });
    this.pc = pc;

    pc.oniceconnectionstatechange = () => {
      const state = pc.iceConnectionState;
      this.callbacks.onStatus(`Connection: ${state}`);
      if (state === 'failed' || state === 'disconnected') {
        this.callbacks.onNeedReconnect?.();
      }
    };

    return pc;
  }

  private attachDataChannel(channel: RTCDataChannel): void {
    channel.binaryType = 'arraybuffer';
    channel.bufferedAmountLowThreshold = BUFFER_LOW_THRESHOLD;
    this.dc = channel;
    this.callbacks.onChannelState(channel.readyState);

    channel.onopen = () => {
      this.callbacks.onChannelState('open');
      this.callbacks.onStatus('Connected');
    };
    channel.onclose = () => {
      this.callbacks.onChannelState('closed');
      this.callbacks.onStatus('Disconnected');
    };
    channel.onerror = () => {
      this.callbacks.onStatus('Connection error');
    };
    channel.onmessage = (event) => {
      if (typeof event.data === 'string') {
        this.callbacks.onMessage(event.data);
      } else if (event.data instanceof ArrayBuffer) {
        this.callbacks.onBinary(event.data);
      }
    };
  }

  private waitForGatheredSdp(isOffer: boolean): Promise<string> {
    this.pendingTokenIsOffer = isOffer;
    this.clearGatherTimer();
    const pc = this.pc!;

    return new Promise((resolve, reject) => {
      const finish = () => {
        if (this.pendingTokenIsOffer === null) return;
        this.pendingTokenIsOffer = null;
        this.clearGatherTimer();
        pc.onicegatheringstatechange = null;
        const sdp = pc.localDescription?.sdp;
        if (!sdp) {
          reject(new Error('Missing local SDP'));
          return;
        }
        this.localFingerprint = extractSdpFingerprint(sdp);
        const token = encodeSdpToken(isOffer, sdp);
        this.callbacks.onTokenReady(token, sdp);
        this.callbacks.onStatus(
          isOffer ? 'Offer ready — send to Phone B' : 'Answer ready — send back to Phone A'
        );
        resolve(sdp);
      };

      if (pc.iceGatheringState === 'complete') {
        finish();
        return;
      }
      pc.onicegatheringstatechange = () => {
        if (pc.iceGatheringState === 'complete') finish();
      };
      this.gatherTimer = window.setTimeout(finish, ICE_GATHER_TIMEOUT_MS);
    });
  }

  private clearGatherTimer(): void {
    if (this.gatherTimer !== null) {
      window.clearTimeout(this.gatherTimer);
      this.gatherTimer = null;
    }
  }
}
