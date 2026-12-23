import { Peer, type DataConnection } from 'peerjs';
import { extractSdpFingerprint } from '../security/crypto';
import { fetchIceServers } from './peerClient';

const ID_PREFIX = 'couplemusic-v1-';
const BUFFER_LOW_THRESHOLD = 256 * 1024;
const ROOM_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const CONNECT_TIMEOUT_MS = 18_000;

export function generateShortRoomCode(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(6));
  return Array.from(bytes)
    .map((b) => ROOM_CHARS[b % ROOM_CHARS.length])
    .join('');
}

export function normalizeRoomCode(raw: string): string {
  const fromUrl = raw.match(/[?&]join=([A-Za-z0-9]+)/i)?.[1] ?? raw;
  return fromUrl
    .replace(/^CM:/i, '')
    .replace(/[^A-Za-z0-9]/g, '')
    .toUpperCase()
    .slice(0, 8);
}

export function peerIdForRoom(code: string): string {
  return `${ID_PREFIX}${normalizeRoomCode(code)}-A`;
}

export interface IceDiagnostics {
  serverCount: number;
  hasTurn: boolean;
  host: number;
  srflx: number;
  relay: number;
  lastError: string;
}

export interface RoomTransportCallbacks {
  onStatus: (status: string) => void;
  onChannelState: (state: RTCDataChannelState | 'closed') => void;
  onMessage: (raw: string) => void;
  onBinary: (buf: ArrayBuffer) => void;
  onError: (msg: string) => void;
  onDiagnostics?: (diag: IceDiagnostics) => void;
}

async function buildIceConfig(
  turnEndpoint: string,
  forceRelay: boolean
): Promise<{ config: RTCConfiguration; hasTurn: boolean; count: number }> {
  // PeerJS default TURN hosts (eu-0/us-0.turn.peerjs.com) are NXDOMAIN, so use live STUN + user TURN endpoint.
  const iceServers = await fetchIceServers(turnEndpoint);
  const hasTurn = iceServers.some((s) => {
    const urls = Array.isArray(s.urls) ? s.urls : [s.urls];
    return urls.some((u) => /^turns?:/i.test(u));
  });
  return {
    config: {
      iceServers,
      iceTransportPolicy: forceRelay && hasTurn ? 'relay' : 'all'
    },
    hasTurn,
    count: iceServers.length
  };
}

export class PeerJsTransport {
  private peer: Peer | null = null;
  private conn: DataConnection | null = null;
  private turnEndpoint = '';
  private forceRelay = false;
  private localFp: string | null = null;
  private remoteFp: string | null = null;
  private connectTimer: number | null = null;
  private diag: IceDiagnostics = {
    serverCount: 0,
    hasTurn: false,
    host: 0,
    srflx: 0,
    relay: 0,
    lastError: ''
  };

  constructor(private readonly callbacks: RoomTransportCallbacks) {}

  setTurnEndpoint(url: string): void {
    this.turnEndpoint = url.trim();
  }

  setForceRelay(force: boolean): void {
    this.forceRelay = force;
  }

  getLocalFingerprint(): string | null {
    return this.localFp;
  }

  getRemoteFingerprint(): string | null {
    return this.remoteFp;
  }

  isOpen(): boolean {
    return Boolean(this.conn?.open);
  }

  async createRoom(code: string): Promise<void> {
    this.close();
    const { config: rtcConfig, hasTurn, count } = await buildIceConfig(this.turnEndpoint, this.forceRelay);
    this.diag = { serverCount: count, hasTurn, host: 0, srflx: 0, relay: 0, lastError: '' };
    this.callbacks.onDiagnostics?.({ ...this.diag });
    const id = peerIdForRoom(code);
    this.callbacks.onStatus('Opening room server…');

    await new Promise<void>((resolve, reject) => {
      const peer = new Peer(id, {
        secure: true,
        config: rtcConfig
      });
      this.peer = peer;
      let settled = false;

      const openTimeout = window.setTimeout(() => {
        if (!settled) {
          settled = true;
          const msg = 'Could not reach PeerJS signaling server (0.peerjs.com). Check internet or retry.';
          this.callbacks.onError(msg);
          reject(new Error(msg));
        }
      }, CONNECT_TIMEOUT_MS);

      peer.on('open', () => {
        window.clearTimeout(openTimeout);
        if (!settled) {
          settled = true;
          this.callbacks.onStatus(`Waiting for partner (${code})`);
          resolve();
        }
      });

      peer.on('connection', (incoming) => {
        // Reject any 3rd device while already connected.
        if (this.conn?.open) {
          incoming.close();
          return;
        }
        // Replace stale half-open connection if partner retried.
        if (this.conn && !this.conn.open) {
          this.conn.removeAllListeners();
          this.conn.close();
          this.conn = null;
        }
        this.callbacks.onStatus('Partner joined — linking P2P…');
        this.attachConnection(incoming);
      });

      peer.on('disconnected', () => {
        this.callbacks.onStatus('Signaling paused — reconnecting…');
        if (!peer.destroyed) peer.reconnect();
      });

      peer.on('error', (err) => {
        window.clearTimeout(openTimeout);
        const msg = err.type === 'unavailable-id'
          ? 'Room code already in use — tap New Room Code.'
          : `Signaling error: ${err.message || err.type}`;
        this.callbacks.onError(msg);
        if (!settled) {
          settled = true;
          reject(new Error(msg));
        }
      });
    });
  }

  async joinRoom(code: string): Promise<void> {
    this.close();
    const clean = normalizeRoomCode(code);
    if (clean.length < 4) throw new Error('Enter a valid room code.');
    const { config: rtcConfig, hasTurn, count } = await buildIceConfig(this.turnEndpoint, this.forceRelay);
    this.diag = { serverCount: count, hasTurn, host: 0, srflx: 0, relay: 0, lastError: '' };
    this.callbacks.onDiagnostics?.({ ...this.diag });
    this.callbacks.onStatus(`Contacting signaling for ${clean}…`);

    await new Promise<void>((resolve, reject) => {
      const peer = new Peer({
        secure: true,
        config: rtcConfig
      });
      this.peer = peer;
      let settled = false;

      const openTimeout = window.setTimeout(() => {
        if (!settled) {
          settled = true;
          const msg = 'Could not reach PeerJS signaling server (0.peerjs.com). Check internet or retry.';
          this.callbacks.onError(msg);
          reject(new Error(msg));
        }
      }, CONNECT_TIMEOUT_MS);

      peer.on('open', () => {
        window.clearTimeout(openTimeout);
        this.callbacks.onStatus(`Dialing room ${clean}…`);
        const conn = peer.connect(peerIdForRoom(clean), {
          reliable: true,
          serialization: 'raw'
        });
        this.attachConnection(conn);
        if (!settled) {
          settled = true;
          resolve();
        }
      });

      peer.on('error', (err) => {
        window.clearTimeout(openTimeout);
        const msg = err.type === 'peer-unavailable'
          ? `Room ${clean} not found — keep Phone A open on this page and check the code.`
          : `Connection error: ${err.message || err.type}`;
        this.callbacks.onError(msg);
        if (!settled) {
          settled = true;
          reject(new Error(msg));
        }
      });
    });
  }

  send(data: string): boolean {
    if (this.conn?.open) {
      this.conn.send(data);
      return true;
    }
    return false;
  }

  async sendBinaryWithBackpressure(data: ArrayBuffer): Promise<boolean> {
    const conn = this.conn;
    if (!conn?.open) return false;
    const dc = conn.dataChannel;
    if (dc && dc.bufferedAmount > BUFFER_LOW_THRESHOLD * 2) {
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
    if (!conn.open) return false;
    conn.send(data);
    return true;
  }

  close(): void {
    this.clearConnectTimer();
    if (this.conn) {
      this.conn.removeAllListeners();
      this.conn.close();
      this.conn = null;
    }
    if (this.peer) {
      this.peer.removeAllListeners();
      this.peer.destroy();
      this.peer = null;
    }
    this.localFp = null;
    this.remoteFp = null;
    this.callbacks.onChannelState('closed');
  }

  private clearConnectTimer(): void {
    if (this.connectTimer !== null) {
      window.clearTimeout(this.connectTimer);
      this.connectTimer = null;
    }
  }

  private attachConnection(conn: DataConnection): void {
    this.conn = conn;
    this.clearConnectTimer();
    this.callbacks.onChannelState('connecting');

    this.connectTimer = window.setTimeout(() => {
      if (this.conn === conn && !conn.open) {
        const ice = conn.peerConnection?.iceConnectionState ?? 'unknown';
        this.callbacks.onError(
          `Connection timed out (ICE: ${ice}, TURN: ${this.diag.hasTurn ? 'yes' : 'no'}, relay cands: ${this.diag.relay}). ${this.diag.lastError || 'Try Force Relay below or check network.'}`
        );
      }
    }, CONNECT_TIMEOUT_MS);

    const attachPcDiag = () => {
      const pc = conn.peerConnection;
      if (!pc) return;
      pc.addEventListener('icecandidate', (ev) => {
        const cand = ev.candidate?.candidate ?? '';
        if (cand.includes(' typ host')) this.diag.host += 1;
        else if (cand.includes(' typ srflx')) this.diag.srflx += 1;
        else if (cand.includes(' typ relay')) this.diag.relay += 1;
        this.callbacks.onDiagnostics?.({ ...this.diag });
      });
      pc.addEventListener('icecandidateerror', (ev) => {
        this.diag.lastError = `ICE err ${ev.errorCode}: ${ev.errorText || ev.url}`;
        this.callbacks.onDiagnostics?.({ ...this.diag });
      });
    };
    attachPcDiag();
    window.setTimeout(attachPcDiag, 150);

    conn.on('iceStateChanged', (state) => {
      this.callbacks.onStatus(`Connecting (ICE: ${state})…`);
      if (state === 'failed') {
        this.callbacks.onError(
          'WebRTC ICE failed across your networks. Add a free no-card Metered TURN URL in Settings (docs/SETUP.md).'
        );
      }
    });

    conn.on('open', () => {
      this.clearConnectTimer();
      const pc = conn.peerConnection;
      this.localFp = extractSdpFingerprint(pc?.localDescription?.sdp ?? '');
      this.remoteFp = extractSdpFingerprint(pc?.remoteDescription?.sdp ?? '');
      if (conn.dataChannel) {
        conn.dataChannel.binaryType = 'arraybuffer';
        conn.dataChannel.bufferedAmountLowThreshold = BUFFER_LOW_THRESHOLD;
      }
      this.callbacks.onChannelState('open');
      this.callbacks.onStatus('Connected');
    });

    conn.on('data', (raw: unknown) => {
      if (typeof raw === 'string') {
        this.callbacks.onMessage(raw);
      } else if (raw instanceof ArrayBuffer) {
        this.callbacks.onBinary(raw);
      } else if (ArrayBuffer.isView(raw)) {
        const ab = raw.buffer.slice(raw.byteOffset, raw.byteOffset + raw.byteLength) as ArrayBuffer;
        this.callbacks.onBinary(ab);
      } else if (raw instanceof Blob) {
        void raw.arrayBuffer().then((ab) => this.callbacks.onBinary(ab));
      }
    });

    conn.on('close', () => {
      this.clearConnectTimer();
      this.conn = null;
      this.callbacks.onChannelState('closed');
      this.callbacks.onStatus('Disconnected');
    });

    conn.on('error', (err) => {
      this.clearConnectTimer();
      this.callbacks.onError(`Data error: ${err.message || err.type}`);
    });
  }
}
