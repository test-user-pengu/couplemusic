import { useEffect, useMemo, useRef, useState } from 'react';
import { PeerClient, type PeerRole } from './connection/peerClient';
import {
  generateShortRoomCode,
  normalizeRoomCode,
  PeerJsTransport,
  type IceDiagnostics
} from './connection/peerJsTransport';
import { parseP2PMessage, type P2PMessage, type TrackSummary } from './connection/protocol';
import { ChatFlashOverlay, type FlashChatMessage } from './components/ChatFlashOverlay';
import { FunView, type DecryptedMemory, type DecryptedSecret, type ViewSticker } from './components/FunView';
import { LibraryView } from './components/LibraryView';
import { PlayerView } from './components/PlayerView';
import { PlaylistView } from './components/PlaylistView';
import { SettingsView } from './components/SettingsView';
import { WatchView } from './components/WatchView';
import type { ActivePunishment, CustomTodPrompt, TodCard } from './components/GamesPanel';
import type { DoodleSegment } from './components/DoodleGame';
import {
  applyTttMove,
  dropC4Disc,
  initialC4State,
  initialMemoryGame,
  initialTttState,
  resolveRps,
  type C4State,
  type LoveDiceRoll,
  type MemoryGameState,
  type RpsChoice,
  type TttState
} from './games/gameLogic';
import {
  shouldApplyYouTubeState,
  type WatchQueueItem,
  type YouTubeSyncState
} from './watch/youtube';
import { playMessageChime, unlockMessageChime } from './fun/chime';
import { triggerGestureVibration, type GestureId } from './fun/gestures';
import { getEnvGiphyKey } from './fun/giphy';
import { getThemePreset, pickRandomChatAnim, type ThemeId } from './fun/themes';
import { unpackStickerArchive } from './fun/wastickers';
import {
  checkStorageAvailable,
  idbClear,
  idbDelete,
  idbGet,
  idbGetAll,
  idbPut,
  requestPersistentStorage,
  type MemoryRecord,
  type PlaylistState,
  type SecretMessageRecord,
  type StickerRecord,
  type TrackMeta
} from './library/db';
import { findSafeDuplicates, isStrictDuplicate } from './library/dedupe';
import { parseId3v2, probeAudioDuration } from './library/metadata';
import {
  addToPlaylist,
  emptyPlaylist,
  moveInPlaylist,
  nextPlaylistIndex,
  playNextInPlaylist,
  prevPlaylistIndex,
  removeFromPlaylist
} from './library/playlist';
import {
  FirebaseSignaling,
  generateRoomCode,
  getEnvFirebaseConfig,
  isValidFirebaseConfig,
  type FirebaseClientConfig
} from './pairing/firebaseSignaling';
import { PairingPanel } from './pairing/PairingPanel';
import { enablePushPing, sendPushPing } from './pairing/pushClient';
import {
  isBiometricSupported,
  registerBiometric,
  shouldAutoLock,
  verifyBiometric
} from './security/biometric';
import {
  computeSafetyCode,
  decryptBytes,
  decryptText,
  deriveSharedAesKey,
  encryptBytes,
  encryptText,
  generateIdentityKeyPair,
  generateLocalStorageKey,
  hashPinWithSalt,
  hashSha256Hex,
  stripImageMetadata,
  verifyPin,
  type SafetyIdentity
} from './security/crypto';
import {
  addClockSample,
  computeDriftDecision,
  computeExpectedPositionSec,
  SCHEDULE_LEAD_MS,
  shouldApplyIncomingState,
  type ClockSample,
  type SyncAction,
  type SyncState
} from './sync/syncEngine';
import { TransferManager, type TransferProgress } from './transfer/transferManager';

type Tab = 'player' | 'library' | 'playlist' | 'watch' | 'fun' | 'pair' | 'settings';

interface FloatingFx {
  id: number;
  emoji: string;
  leftPct: number;
}

interface StoredPrefs {
  dateNight: boolean;
  calmMode: boolean;
  themeId: ThemeId;
  bgDim: number;
  liveFreqViz: boolean;
  liveFreqVizSetByUser?: boolean;
  msgChime: boolean;
  hideAdultSection: boolean;
  manualDelayMs: number;
  firebaseConfig: FirebaseClientConfig;
  turnEndpoint: string;
  pushWorkerUrl: string;
  giphyKey: string;
  pinHash?: string;
  pinSalt?: string;
  lockEnabled?: boolean;
  autoLockSec?: number;
  biometricCredId?: string;
}

const ENV_TURN_URL = (import.meta.env.VITE_TURN_URL as string | undefined) ?? '';

const DEFAULT_PREFS: StoredPrefs = {
  dateNight: false,
  calmMode: false,
  themeId: 'velvet-rose',
  bgDim: 0.62,
  liveFreqViz: true,
  msgChime: true,
  hideAdultSection: false,
  manualDelayMs: 0,
  firebaseConfig: getEnvFirebaseConfig() ?? { apiKey: '', authDomain: '', projectId: '', appId: '' },
  turnEndpoint: ENV_TURN_URL,
  pushWorkerUrl: '',
  giphyKey: getEnvGiphyKey()
};

const PING_INTERVAL_MS = 3000;

function bytesToBase64(bytes: Uint8Array): string {
  let bin = '';
  for (let i = 0; i < bytes.length; i += 1) bin += String.fromCharCode(bytes[i]);
  return btoa(bin);
}

function base64ToBytes(b64: string): Uint8Array {
  const bin = atob(b64);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i += 1) out[i] = bin.charCodeAt(i);
  return out;
}

function randomId(): string {
  return Array.from(crypto.getRandomValues(new Uint8Array(8)))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

export function App() {
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const peerRef = useRef<PeerClient | null>(null);
  const peerJsRef = useRef<PeerJsTransport | null>(null);
  const activeModeRef = useRef<'peerjs' | 'raw'>('peerjs');
  const signalingRef = useRef<FirebaseSignaling | null>(null);
  const transferRef = useRef<TransferManager | null>(null);
  const identityRef = useRef<SafetyIdentity | null>(null);
  const localAesRef = useRef<CryptoKey | null>(null);
  const sharedAesRef = useRef<CryptoKey | null>(null);
  const peerPubJwkRef = useRef<JsonWebKey | null>(null);
  const roomCodeRef = useRef('');
  const unsubRoomRef = useRef<(() => void) | null>(null);

  const roleRef = useRef<PeerRole>('A');
  const samplesRef = useRef<ClockSample[]>([]);
  const offsetMsRef = useRef(0);
  const pingIdRef = useRef(0);
  const syncStateRef = useRef<SyncState | null>(null);
  const manualDelayRef = useRef(0);
  const applyingRemoteRef = useRef(false);
  const scheduleTimerRef = useRef<number | null>(null);
  const audioUrlRef = useRef<string | null>(null);
  const pendingPlayHashRef = useRef<string | null>(null);
  const downloadQueueRef = useRef<string[]>([]);
  const fxCounterRef = useRef(0);
  const stickerUrlsRef = useRef<string[]>([]);
  const tracksRef = useRef<TrackMeta[]>([]);
  const playlistRef = useRef<PlaylistState>(emptyPlaylist());
  const calmRef = useRef(false);
  const adultLocalRef = useRef(false);
  const adultPartnerRef = useRef(false);
  const prefsRef = useRef<StoredPrefs>(DEFAULT_PREFS);
  const onlineRef = useRef(navigator.onLine);
  const reconnectTimerRef = useRef<number | null>(null);
  const reconnectAttemptRef = useRef(0);
  const manuallyUnpairedRef = useRef(false);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const mediaSourceRef = useRef<MediaElementAudioSourceNode | null>(null);
  const customBgUrlRef = useRef<string | null>(null);

  const [tab, setTab] = useState<Tab>('player');
  const [role, setRole] = useState<PeerRole>('A');
  const [status, setStatus] = useState('Offline — open Pair to connect');
  const [bannerErr, setBannerErr] = useState('');
  const [channelState, setChannelState] = useState<RTCDataChannelState | 'closed'>('closed');
  const [localToken, setLocalToken] = useState('');
  const [roomCode, setRoomCode] = useState('');
  const [safetyCode, setSafetyCode] = useState('');
  const [safetyConfirmed, setSafetyConfirmed] = useState(false);
  const [partnerConfirmed, setPartnerConfirmed] = useState(false);
  const [paired, setPaired] = useState(false);
  const [dtlsLocal, setDtlsLocal] = useState<string | null>(null);
  const [dtlsRemote, setDtlsRemote] = useState<string | null>(null);
  const [iceDiag, setIceDiag] = useState<IceDiagnostics | null>(null);
  const [forceRelay, setForceRelay] = useState(false);
  const [pushEnabled, setPushEnabled] = useState(false);

  const [tracks, setTracks] = useState<TrackMeta[]>([]);
  const [playlist, setPlaylist] = useState<PlaylistState>(emptyPlaylist());
  const currentHashRef = useRef<string | null>(null);
  const bufferingTimerRef = useRef<number | null>(null);
  const lastPlayStartTsRef = useRef(0);
  const lastDriftCheckTsRef = useRef(0);
  const lastPosStateTsRef = useRef(0);
  const [currentHash, setCurrentHash] = useState<string | null>(null);
  const [isPlaying, setIsPlaying] = useState(false);
  const [currentSec, setCurrentSec] = useState(0);
  const [durationSec, setDurationSec] = useState(0);
  const [rttMs, setRttMs] = useState<number | null>(null);
  const [offsetMs, setOffsetMs] = useState(0);
  const [driftMs, setDriftMs] = useState(0);
  const [rate, setRate] = useState(1);
  const [transfer, setTransfer] = useState<TransferProgress | null>(null);

  const [prefs, setPrefs] = useState<StoredPrefs>(DEFAULT_PREFS);
  const [pinLocked, setPinLocked] = useState(false);
  const [pinAttempt, setPinAttempt] = useState('');
  const [pinErr, setPinErr] = useState('');
  const [biometricSupported, setBiometricSupported] = useState(false);
  const pinLockedRef = useRef(false);
  const hiddenAtRef = useRef<number | null>(null);
  pinLockedRef.current = pinLocked;
  const [exitToast, setExitToast] = useState(false);

  const [fxList, setFxList] = useState<FloatingFx[]>([]);
  const [secrets, setSecrets] = useState<DecryptedSecret[]>([]);
  const [memories, setMemories] = useState<DecryptedMemory[]>([]);
  const [stickers, setStickers] = useState<ViewSticker[]>([]);
  const [adultLocalOn, setAdultLocalOn] = useState(false);
  const [adultPartnerOn, setAdultPartnerOn] = useState(false);
  const [lastReceivedGif, setLastReceivedGif] = useState<{ url: string; title: string } | null>(null);
  const [flashChats, setFlashChats] = useState<FlashChatMessage[]>([]);
  const [chatHistory, setChatHistory] = useState<FlashChatMessage[]>([]);
  const [customBgUrl, setCustomBgUrl] = useState<string | null>(null);
  const [analyser, setAnalyser] = useState<AnalyserNode | null>(null);
  const [ytState, setYtState] = useState<YouTubeSyncState | null>(null);
  const [ytQueue, setYtQueue] = useState<WatchQueueItem[]>([]);
  const ytStateRef = useRef<YouTubeSyncState | null>(null);
  const ytQueueRef = useRef<WatchQueueItem[]>([]);
  const [tttState, setTttState] = useState<TttState>(initialTttState);
  const [rpsMyPick, setRpsMyPick] = useState<RpsChoice | null>(null);
  const [rpsPartnerPick, setRpsPartnerPick] = useState<RpsChoice | null>(null);
  const [rpsScore, setRpsScore] = useState({ a: 0, b: 0 });
  const rpsMyRef = useRef<RpsChoice | null>(null);
  const rpsPartnerRef = useRef<RpsChoice | null>(null);
  const [todCard, setTodCard] = useState<TodCard | null>(null);
  const [todTurn, setTodTurn] = useState<'A' | 'B'>('A');
  const [todScore, setTodScore] = useState({ a: 0, b: 0 });
  const [customTod, setCustomTod] = useState<CustomTodPrompt[]>([]);
  const customTodRef = useRef<CustomTodPrompt[]>([]);
  const [totIdx, setTotIdx] = useState(0);
  const [totMyPick, setTotMyPick] = useState<'a' | 'b' | null>(null);
  const [totPartnerPick, setTotPartnerPick] = useState<'a' | 'b' | null>(null);
  const [totMatches, setTotMatches] = useState(0);
  const totMyRef = useRef<'a' | 'b' | null>(null);
  const totPartnerRef = useRef<'a' | 'b' | null>(null);
  const totIdxRef = useRef(0);
  const [c4State, setC4State] = useState<C4State>(initialC4State);
  const [memState, setMemState] = useState<MemoryGameState>(() => initialMemoryGame());
  const memStateRef = useRef<MemoryGameState>(memState);
  const [likelyIdx, setLikelyIdx] = useState(0);
  const likelyIdxRef = useRef(0);
  const [likelyMyPick, setLikelyMyPick] = useState<'A' | 'B' | null>(null);
  const [likelyPartnerPick, setLikelyPartnerPick] = useState<'A' | 'B' | null>(null);
  const [doodleWord, setDoodleWord] = useState('');
  const doodleWordRef = useRef('');
  const [doodleIsDrawer, setDoodleIsDrawer] = useState(false);
  const [doodleLastGuess, setDoodleLastGuess] = useState<{ text: string; correct: boolean } | null>(null);
  const [doodleIncomingSeg, setDoodleIncomingSeg] = useState<DoodleSegment | null>(null);
  const [doodleClearTick, setDoodleClearTick] = useState(0);
  const [diceRoll, setDiceRoll] = useState<LoveDiceRoll | null>(null);
  const [activePunishment, setActivePunishment] = useState<ActivePunishment | null>(null);

  const tracksByHash = useMemo(() => {
    const map = new Map<string, TrackMeta>();
    tracks.forEach((t) => map.set(t.hash, t));
    return map;
  }, [tracks]);

  const currentTrack = currentHash ? tracksByHash.get(currentHash) ?? null : null;
  const connected = channelState === 'open';
  const firebaseEnabled = isValidFirebaseConfig(prefs.firebaseConfig);
  const hidePrivateMetadata = false;
  const adultUnlocked = !prefs.hideAdultSection;

  useEffect(() => {
    tracksRef.current = tracks;
  }, [tracks]);

  useEffect(() => {
    playlistRef.current = playlist;
  }, [playlist]);

  useEffect(() => {
    calmRef.current = prefs.calmMode;
    manualDelayRef.current = prefs.manualDelayMs;
    prefsRef.current = prefs;
    peerRef.current?.setTurnEndpoint(prefs.turnEndpoint);
    peerJsRef.current?.setTurnEndpoint(prefs.turnEndpoint);
  }, [prefs]);

  useEffect(() => {
    adultLocalRef.current = adultLocalOn;
    adultPartnerRef.current = adultPartnerOn;
    updateMediaSession(currentTrack, false);
  }, [adultLocalOn, adultPartnerOn, currentTrack]);

  const activeTheme = useMemo(() => getThemePreset(prefs.themeId), [prefs.themeId]);

  useEffect(() => {
    const root = document.documentElement;
    root.style.setProperty('--bg', activeTheme.bg);
    root.style.setProperty('--glow-a', activeTheme.glowA);
    root.style.setProperty('--glow-b', activeTheme.glowB);
    root.style.setProperty('--accent', activeTheme.accent);
    root.style.setProperty('--card', activeTheme.card);
  }, [activeTheme]);

  const ensureAudioGraph = () => {
    const audio = audioRef.current;
    if (!audio) return;
    if (!prefsRef.current.liveFreqViz) {
      // If previously attached during this session, bypass analyser and keep audio flowing.
      if (mediaSourceRef.current && audioCtxRef.current) {
        try {
          mediaSourceRef.current.disconnect();
          mediaSourceRef.current.connect(audioCtxRef.current.destination);
          if (audioCtxRef.current.state === 'suspended') {
            void audioCtxRef.current.resume().catch(() => undefined);
          }
        } catch {
          // Ignore reconnect errors.
        }
      }
      setAnalyser(null);
      return;
    }
    try {
      const AudioCtx =
        window.AudioContext ||
        (window as Window & { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return;
      const ctx = audioCtxRef.current ?? new AudioCtx();
      audioCtxRef.current = ctx;
      if (ctx.state === 'suspended') {
        void ctx.resume().catch(() => undefined);
      }
      if (!mediaSourceRef.current) {
        mediaSourceRef.current = ctx.createMediaElementSource(audio);
      }
      const node = ctx.createAnalyser();
      node.fftSize = 256;
      node.smoothingTimeConstant = 0.78;
      mediaSourceRef.current.disconnect();
      mediaSourceRef.current.connect(node);
      node.connect(ctx.destination);
      setAnalyser(node);
    } catch {
      // Ensure audio never stays muted if analyser setup fails.
      if (mediaSourceRef.current && audioCtxRef.current) {
        try {
          mediaSourceRef.current.disconnect();
          mediaSourceRef.current.connect(audioCtxRef.current.destination);
        } catch {
          // Ignore.
        }
      }
      setAnalyser(null);
    }
  };

  useEffect(() => {
    // Only reconfigure if user already interacted and created AudioContext, never hijack <audio> before first tap.
    if (audioCtxRef.current) {
      ensureAudioGraph();
    } else if (!prefs.liveFreqViz) {
      setAnalyser(null);
    }
  }, [prefs.liveFreqViz]);

  const showFlashChat = (item: FlashChatMessage) => {
    setChatHistory((prev) => [item, ...prev].slice(0, 20));
    if (pinLockedRef.current) return;
    setFlashChats((prev) => [item, ...prev].slice(0, 3));
    window.setTimeout(() => {
      setFlashChats((prev) => prev.filter((x) => x.id !== item.id));
    }, 4700);
  };

  const lockAppNow = () => {
    setFlashChats([]);
    setPinAttempt('');
    setPinErr('');
    setPinLocked(true);
  };

  const handleSendChat = async (text: string) => {
    const item: FlashChatMessage = {
      id: randomId(),
      from: 'you',
      text,
      anim: pickRandomChatAnim()
    };
    showFlashChat(item);
    if (sharedAesRef.current && isTransportOpen()) {
      const box = await encryptText(sharedAesRef.current, text);
      sendJson({ type: 'chat', id: item.id, anim: item.anim, box, createdAt: Date.now() });
    } else if (isTransportOpen()) {
      sendJson({ type: 'chat', id: item.id, anim: item.anim, text, createdAt: Date.now() });
    }
  };

  const activeTransport = () =>
    activeModeRef.current === 'peerjs' ? peerJsRef.current : peerRef.current;

  const isTransportOpen = () => Boolean(activeTransport()?.isOpen());

  const sendJson = (msg: P2PMessage) => {
    const tr = activeTransport();
    if (!tr || !tr.isOpen()) return false;
    try {
      const payload = JSON.stringify(msg);
      // Chrome WebRTC SCTP DataChannel closes immediately if a single message exceeds 256 KB.
      if (payload.length > 200_000) {
        return false;
      }
      return tr.send(payload);
    } catch {
      return false;
    }
  };
  const sharedNow = () => Date.now() + (roleRef.current === 'B' ? offsetMsRef.current : 0);

  const activeEncKey = () => sharedAesRef.current ?? localAesRef.current;

  const spawnFx = (emoji: string, count = 4) => {
    if (calmRef.current) return;
    const batch: FloatingFx[] = Array.from({ length: count }, () => ({
      id: ++fxCounterRef.current,
      emoji,
      leftPct: 10 + Math.random() * 75
    }));
    setFxList((prev) => [...prev, ...batch].slice(-24));
    window.setTimeout(() => {
      const ids = new Set(batch.map((b) => b.id));
      setFxList((prev) => prev.filter((item) => !ids.has(item.id)));
    }, 2800);
  };

  const updateMediaSession = (track: TrackMeta | null, hidePrivate: boolean) => {
    if (!('mediaSession' in navigator)) return;
    if (!track) {
      navigator.mediaSession.metadata = null;
      return;
    }
    navigator.mediaSession.metadata = new MediaMetadata({
      title: hidePrivate ? 'Private Session' : track.title,
      artist: hidePrivate ? 'CoupleMusic' : track.artist,
      album: hidePrivate ? '' : track.album,
      artwork:
        !hidePrivate && track.coverDataUrl
          ? [{ src: track.coverDataUrl, sizes: '512x512' }]
          : []
    });
  };

  const refreshTracks = async () => {
    const all = await idbGetAll<TrackMeta>('tracks');
    all.sort((a, b) => b.addedAt - a.addedAt);
    tracksRef.current = all;
    setTracks(all);
  };

  const refreshPrivateItems = async () => {
    const key = localAesRef.current;
    if (!key) return;
    const rawSecrets = await idbGetAll<SecretMessageRecord>('secrets');
    const decSecrets: DecryptedSecret[] = [];
    for (const r of rawSecrets.sort((a, b) => b.createdAt - a.createdAt)) {
      const text = await decryptText(key, r.box).catch(() => '[Encrypted]');
      decSecrets.push({ id: r.id, from: r.from, text, createdAt: r.createdAt });
    }
    setSecrets(decSecrets);

    const rawMems = await idbGetAll<MemoryRecord>('memories');
    const decMems: DecryptedMemory[] = [];
    for (const m of rawMems.sort((a, b) => b.date.localeCompare(a.date))) {
      const text = await decryptText(key, m.box).catch(() => '[Encrypted]');
      decMems.push({ id: m.id, date: m.date, text, createdAt: m.createdAt });
    }
    setMemories(decMems);

    stickerUrlsRef.current.forEach((u) => URL.revokeObjectURL(u));
    stickerUrlsRef.current = [];
    const rawStickers = await idbGetAll<StickerRecord>('stickers');
    const viewStickers: ViewSticker[] = [];
    for (const s of rawStickers.sort((a, b) => b.createdAt - a.createdAt)) {
      const url = URL.createObjectURL(s.blob);
      stickerUrlsRef.current.push(url);
      viewStickers.push({
        id: s.id,
        name: s.name,
        pack: s.pack || (s.adult ? 'Private' : 'Custom'),
        mime: s.mime,
        url,
        adult: s.adult,
        from: s.from
      });
    }
    setStickers(viewStickers);
  };

  const loadAudioBlobForTrack = async (hash: string): Promise<boolean> => {
    const blob = await idbGet<Blob>('audioBlobs', hash);
    if (!blob || !audioRef.current) return false;
    if (audioUrlRef.current) URL.revokeObjectURL(audioUrlRef.current);
    const url = URL.createObjectURL(blob);
    audioUrlRef.current = url;
    audioRef.current.src = url;
    currentHashRef.current = hash;
    setCurrentHash(hash);
    const meta = tracksRef.current.find((t) => t.hash === hash) ?? null;
    updateMediaSession(meta, false);
    return true;
  };

  const clearScheduledStart = () => {
    if (scheduleTimerRef.current !== null) {
      window.clearTimeout(scheduleTimerRef.current);
      scheduleTimerRef.current = null;
    }
  };

  const sendCatalog = () => {
    // Strip coverDataUrl (can be up to 512 KB per song!) and batch 25 tracks per message
    // so large libraries never overflow WebRTC's 256 KB DataChannel limit or waste TURN quota.
    const summaries: TrackSummary[] = tracksRef.current
      .filter((t) => t.hasLocalBlob)
      .map(({ hasLocalBlob: _h, partnerHas: _p, addedBy: _a, coverDataUrl: _c, ...rest }) => rest);
    const BATCH = 25;
    for (let i = 0; i < summaries.length; i += BATCH) {
      sendJson({ type: 'catalog', tracks: summaries.slice(i, i + BATCH) });
    }
  };

  const sendPing = () => {
    if (roleRef.current !== 'B') return;
    const id = ++pingIdRef.current;
    sendJson({ type: 'ping', id, t1: Date.now() });
  };

  const applySyncState = async (state: SyncState) => {
    const audio = audioRef.current;
    if (!audio) return;
    clearScheduledStart();
    if (bufferingTimerRef.current !== null) {
      window.clearTimeout(bufferingTimerRef.current);
      bufferingTimerRef.current = null;
    }
    syncStateRef.current = state;

    if (state.trackHash && state.trackHash !== currentHashRef.current) {
      const loaded = await loadAudioBlobForTrack(state.trackHash);
      if (!loaded) {
        pendingPlayHashRef.current = state.trackHash;
        if (isTransportOpen()) {
          setStatus('Downloading song from partner…');
          void transferRef.current?.requestTrack(state.trackHash);
        } else {
          setBannerErr('Song unavailable locally while partner is offline.');
        }
        return;
      }
    }

    applyingRemoteRef.current = true;
    const finishFlag = () => window.setTimeout(() => { applyingRemoteRef.current = false; }, 350);

    if (state.action === 'pause') {
      audio.playbackRate = 1;
      setRate(1);
      audio.pause();
      if (Number.isFinite(state.positionSec) && audio.readyState >= 1) {
        audio.currentTime = Math.max(0, state.positionSec);
      }
      setIsPlaying(false);
      finishFlag();
      return;
    }

    if (state.action === 'seek') {
      if (audio.readyState >= 1) audio.currentTime = Math.max(0, state.positionSec);
      finishFlag();
      return;
    }

    const waitMs = state.targetSharedTimeMs - sharedNow();
    const startNow = () => {
      const targetSec = computeExpectedPositionSec(state, sharedNow(), manualDelayRef.current);
      if (audio.playbackRate !== 1) {
        audio.playbackRate = 1;
        setRate(1);
      }
      const runPlay = () => {
        if (syncStateRef.current?.seq !== state.seq || syncStateRef.current.action !== 'play') {
          finishFlag();
          return;
        }
        // Avoid flushing Chrome's audio buffer when starting near 0s or already close.
        const needsSeek =
          !(targetSec <= 0.6 && audio.currentTime <= 0.6) &&
          Math.abs(audio.currentTime - targetSec) > 0.35;
        if (needsSeek) {
          audio.currentTime = targetSec;
        }
        if (audioCtxRef.current?.state === 'suspended') {
          void audioCtxRef.current.resume().catch(() => undefined);
        }
        audio
          .play()
          .then(() => {
            lastPlayStartTsRef.current = Date.now();
            setIsPlaying(true);
          })
          .catch(() => setBannerErr('Tap Play once so Chrome allows audio playback.'))
          .finally(finishFlag);
      };
      if (audio.readyState >= 1) {
        runPlay();
      } else {
        audio.addEventListener('loadedmetadata', runPlay, { once: true });
      }
    };

    if (waitMs > 15) {
      scheduleTimerRef.current = window.setTimeout(startNow, waitMs);
    } else {
      startNow();
    }
  };

  const broadcastAction = (action: SyncAction, posSec?: number, trackHashOverride?: string) => {
    if (action === 'play') {
      ensureAudioGraph();
      if (audioCtxRef.current?.state === 'suspended') {
        void audioCtxRef.current.resume().catch(() => undefined);
      }
    }
    const audio = audioRef.current;
    const hash = trackHashOverride ?? currentHashRef.current ?? '';
    const nextSeq = (syncStateRef.current?.seq ?? 0) + 1;
    const wasPlaying = syncStateRef.current?.action === 'play';
    const effectiveAction: SyncAction = action === 'seek' && wasPlaying ? 'play' : action;
    const positionSec = posSec ?? audio?.currentTime ?? 0;
    const targetSharedTimeMs =
      action === 'play' ? sharedNow() + SCHEDULE_LEAD_MS : sharedNow();
    const state: SyncState = {
      seq: nextSeq,
      sender: roleRef.current,
      action: effectiveAction,
      positionSec,
      targetSharedTimeMs,
      trackHash: hash
    };
    void applySyncState(state);
    sendJson({ type: 'state', state });
  };

  const checkDrift = () => {
    const audio = audioRef.current;
    const state = syncStateRef.current;
    if (!audio || !state || state.action !== 'play' || audio.paused) return;
    if (scheduleTimerRef.current !== null) return;
    const now = Date.now();
    // Let audio decoder & Bluetooth buffer settle on song start/seek (prevents "kit kit" stutter).
    if (now - lastPlayStartTsRef.current < 1600) return;
    if (now - lastDriftCheckTsRef.current < 2500) return;
    lastDriftCheckTsRef.current = now;

    const expected = computeExpectedPositionSec(state, sharedNow(), manualDelayRef.current);
    const decision = computeDriftDecision(expected, audio.currentTime);
    setDriftMs(Math.round(decision.driftMs));
    if (decision.kind === 'seek' && Math.abs(decision.driftMs) > 1000) {
      // Only correct genuinely large drift (>=1s) with a 10s cooldown; never warp playbackRate
      // mid-song (Android Chrome's time-stretcher causes audible "kit kit" clicks).
      if (now - lastPlayStartTsRef.current < 10_000) return;
      lastPlayStartTsRef.current = now;
      audio.currentTime = decision.targetSec;
    }
    if (audio.playbackRate !== 1) {
      audio.playbackRate = 1;
      setRate(1);
    }
  };

  const commitPlaylist = async (next: PlaylistState, broadcast = true) => {
    playlistRef.current = next;
    setPlaylist(next);
    await idbPut('playlist', 'shared', next);
    if (broadcast) sendJson({ type: 'playlist', playlist: next });
  };

  const selectAndPlayHash = async (hash: string) => {
    setBannerErr('');
    const idx = playlistRef.current.trackHashes.indexOf(hash);
    if (idx >= 0) {
      await commitPlaylist({ ...playlistRef.current, currentIndex: idx, seq: playlistRef.current.seq + 1 });
    }
    const ok = await loadAudioBlobForTrack(hash);
    if (!ok) {
      if (isTransportOpen()) {
        pendingPlayHashRef.current = hash;
        setStatus('Requesting song from partner…');
        void transferRef.current?.requestTrack(hash);
      } else {
        setBannerErr('Partner is offline — this song is unavailable until reconnected.');
      }
      return;
    }
    broadcastAction('play', 0, hash);
  };

  const stepPlaylist = (direction: 'next' | 'prev') => {
    const pl = playlistRef.current;
    const idx = direction === 'next' ? nextPlaylistIndex(pl) : prevPlaylistIndex(pl);
    if (idx < 0 || idx >= pl.trackHashes.length) return;
    void commitPlaylist({ ...pl, currentIndex: idx, seq: pl.seq + 1 });
    void selectAndPlayHash(pl.trackHashes[idx]);
  };

  const savePrefs = async (next: StoredPrefs) => {
    prefsRef.current = next;
    setPrefs(next);
    await idbPut('kv', 'prefs', next);
  };

  const handleCompletePairingKey = async (peerJwk: JsonWebKey, remoteDtls: string | null) => {
    const identity = identityRef.current;
    if (!identity) return;
    const canon = (j: JsonWebKey) => `${j.kty ?? ''}:${j.crv ?? ''}:${j.x ?? ''}:${j.y ?? ''}`;
    // Strict 2-device lock: once paired, reject any 3rd device whose key does not match!
    if (peerPubJwkRef.current && canon(peerPubJwkRef.current) !== canon(peerJwk)) {
      setBannerErr('Blocked unknown device — only your paired phone is allowed to connect.');
      peerRef.current?.close();
      peerJsRef.current?.close();
      return;
    }
    peerPubJwkRef.current = peerJwk;
    const aes = await deriveSharedAesKey(identity.privateKey, peerJwk);
    sharedAesRef.current = aes;
    const code = await computeSafetyCode(identity.publicKeyJwk, peerJwk);
    setSafetyCode(code);
    setPaired(true);
    setDtlsLocal(activeTransport()?.getLocalFingerprint() ?? null);
    setDtlsRemote(remoteDtls ?? activeTransport()?.getRemoteFingerprint() ?? null);
    await idbPut('kv', 'peerPubKeyJwk', peerJwk);
  };

  const handleIncomingMessage = async (msg: P2PMessage) => {
    switch (msg.type) {
      case 'hello':
        await handleCompletePairingKey(msg.pubKeyJwk, msg.dtlsFingerprint);
        return;
      case 'safety-confirm':
        setPartnerConfirmed(msg.ok);
        return;
      case 'unpair':
        await performLocalUnpair(false);
        setStatus('Partner unpaired');
        return;
      case 'ping': {
        const t2 = Date.now();
        sendJson({ type: 'pong', id: msg.id, t1: msg.t1, t2, t3: Date.now() });
        return;
      }
      case 'pong': {
        const res = addClockSample(samplesRef.current, msg.t1, msg.t2, msg.t3, Date.now());
        samplesRef.current = res.samples;
        offsetMsRef.current = res.best.offsetMs;
        setRttMs(Math.round(res.best.rttMs));
        setOffsetMs(Math.round(res.best.offsetMs));
        return;
      }
      case 'state':
        if (shouldApplyIncomingState(syncStateRef.current, msg.state)) {
          await applySyncState(msg.state);
        }
        return;
      case 'buffering':
        if (msg.buffering && syncStateRef.current?.action === 'play') {
          applyingRemoteRef.current = true;
          audioRef.current?.pause();
          setIsPlaying(false);
          setStatus('Paused — partner buffering');
          window.setTimeout(() => { applyingRemoteRef.current = false; }, 300);
        } else if (!msg.buffering && syncStateRef.current?.action === 'play' && audioRef.current?.paused) {
          applyingRemoteRef.current = true;
          void audioRef.current.play().then(() => {
            setIsPlaying(true);
            setStatus('Connected');
          }).finally(() => {
            window.setTimeout(() => { applyingRemoteRef.current = false; }, 300);
          });
        }
        return;
      case 'playlist':
        if (msg.playlist.seq >= playlistRef.current.seq) {
          await commitPlaylist(msg.playlist, false);
        }
        return;
      case 'catalog': {
        for (const incoming of msg.tracks) {
          const existing = await idbGet<TrackMeta>('tracks', incoming.hash);
          if (existing) {
            await idbPut('tracks', incoming.hash, {
              ...existing,
              partnerHas: true,
              addedBy: existing.hasLocalBlob && existing.addedBy === 'you' ? 'both' : existing.addedBy,
              coverDataUrl: existing.coverDataUrl ?? incoming.coverDataUrl,
              dedication: existing.dedication || incoming.dedication
            });
          } else {
            await idbPut('tracks', incoming.hash, {
              ...incoming,
              addedBy: 'partner',
              hasLocalBlob: false,
              partnerHas: true
            });
          }
        }
        await refreshTracks();
        return;
      }
      case 'dedication': {
        const existing = await idbGet<TrackMeta>('tracks', msg.hash);
        if (existing) {
          await idbPut('tracks', msg.hash, { ...existing, dedication: msg.text });
          await refreshTracks();
        }
        return;
      }
      case 'xfer-req':
        void transferRef.current?.handleRequest(msg.hash, msg.startChunk, msg.chunkSize);
        return;
      case 'xfer-meta':
        void transferRef.current?.handleMeta(msg.hash, msg.totalSize, msg.chunkSize, msg.mime);
        return;
      case 'xfer-done':
        void transferRef.current?.handleDone(msg.hash);
        return;
      case 'xfer-err':
        setBannerErr(msg.reason);
        setTransfer(null);
        return;
      case 'chat': {
        let plain = msg.text ?? '';
        if (msg.box && sharedAesRef.current) {
          plain = (await decryptText(sharedAesRef.current, msg.box).catch(() => '')) || '';
        }
        if (!plain) return;
        showFlashChat({
          id: msg.id,
          from: 'partner',
          text: plain,
          anim: msg.anim ?? pickRandomChatAnim()
        });
        playMessageChime(prefsRef.current.msgChime, calmRef.current);
        spawnFx('💌', 2);
        return;
      }
      case 'emoji':
        spawnFx(msg.emoji, 5);
        return;
      case 'gesture': {
        triggerGestureVibration(msg.id, calmRef.current);
        playMessageChime(prefsRef.current.msgChime, calmRef.current);
        const map: Record<GestureId, string> = {
          kiss: '💋',
          hug: '🫂',
          wink: '😉',
          'miss-you': '🥺',
          thinking: '💭'
        };
        spawnFx(map[msg.id], 6);
        return;
      }
      case 'secret': {
        const shared = sharedAesRef.current;
        const local = localAesRef.current;
        if (!shared || !local) return;
        const plain = await decryptText(shared, msg.box).catch(() => null);
        if (!plain) return;
        const reEnc = await encryptText(local, plain);
        await idbPut<SecretMessageRecord>('secrets', msg.id, {
          id: msg.id,
          from: 'partner',
          box: reEnc,
          createdAt: msg.createdAt
        });
        await refreshPrivateItems();
        playMessageChime(prefsRef.current.msgChime, calmRef.current);
        spawnFx('💌', 3);
        return;
      }
      case 'memory': {
        const shared = sharedAesRef.current;
        const local = localAesRef.current;
        if (!shared || !local) return;
        const plain = await decryptText(shared, msg.box).catch(() => null);
        if (!plain) return;
        const reEnc = await encryptText(local, plain);
        await idbPut<MemoryRecord>('memories', msg.id, {
          id: msg.id,
          date: msg.date,
          box: reEnc,
          createdAt: msg.createdAt
        });
        await refreshPrivateItems();
        return;
      }
      case 'sticker': {
        const shared = sharedAesRef.current;
        if (!shared) return;
        const bytes = await decryptBytes(shared, msg.box).catch(() => null);
        if (!bytes) return;
        const blob = new Blob(
          [bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer],
          { type: msg.mime }
        );
        await idbPut<StickerRecord>('stickers', msg.id, {
          id: msg.id,
          name: msg.name,
          pack: msg.pack,
          mime: msg.mime,
          blob,
          adult: msg.adult,
          from: 'partner',
          createdAt: msg.createdAt
        });
        await refreshPrivateItems();
        spawnFx(msg.adult ? '🔥' : '✨', 3);
        return;
      }
      case 'sticker-flash': {
        const rec = await idbGet<StickerRecord>('stickers', msg.id);
        if (!rec) return;
        const url = URL.createObjectURL(rec.blob);
        showFlashChat({
          id: randomId(),
          from: 'partner',
          text: '',
          imageUrl: url,
          anim: pickRandomChatAnim()
        });
        window.setTimeout(() => URL.revokeObjectURL(url), 5200);
        playMessageChime(prefsRef.current.msgChime, calmRef.current);
        return;
      }
      case 'giphy':
        setLastReceivedGif({ url: msg.url, title: msg.title });
        showFlashChat({
          id: randomId(),
          from: 'partner',
          text: '',
          imageUrl: msg.url,
          anim: pickRandomChatAnim()
        });
        playMessageChime(prefsRef.current.msgChime, calmRef.current);
        spawnFx('🎁', 3);
        return;
      case 'adult-toggle':
        setAdultPartnerOn(msg.enabled);
        if (!msg.enabled) setAdultLocalOn(false);
        return;
      case 'delete-item':
        if (msg.scope === 'secret') await idbDelete('secrets', msg.id);
        else if (msg.scope === 'memory') await idbDelete('memories', msg.id);
        else await idbDelete('stickers', msg.id);
        await refreshPrivateItems();
        return;
      case 'yt-state':
        if (shouldApplyYouTubeState(ytStateRef.current, msg.state)) {
          ytStateRef.current = msg.state;
          setYtState(msg.state);
          if (msg.state.action === 'play' || msg.state.action === 'load') {
            setTab('watch');
          }
        }
        return;
      case 'yt-queue':
        ytQueueRef.current = msg.items;
        setYtQueue(msg.items);
        await idbPut('kv', 'ytQueue', msg.items);
        return;
      case 'game-ttt':
        setTttState(msg.state);
        if (msg.state.turn === roleRef.current && !msg.state.winner) {
          playMessageChime(prefsRef.current.msgChime, calmRef.current);
        }
        return;
      case 'game-rps-pick':
        rpsPartnerRef.current = msg.choice;
        setRpsPartnerPick(msg.choice);
        if (rpsMyRef.current) {
          const w = resolveRps(
            roleRef.current === 'A' ? rpsMyRef.current : msg.choice,
            roleRef.current === 'A' ? msg.choice : rpsMyRef.current
          );
          if (w !== 'draw') {
            setRpsScore((s) => ({ a: s.a + (w === 'A' ? 1 : 0), b: s.b + (w === 'B' ? 1 : 0) }));
          }
          playMessageChime(prefsRef.current.msgChime, calmRef.current);
        }
        return;
      case 'game-rps-reset':
        rpsMyRef.current = null;
        rpsPartnerRef.current = null;
        setRpsMyPick(null);
        setRpsPartnerPick(null);
        return;
      case 'game-tod':
        setTodCard({
          kind: msg.kind,
          text: msg.text,
          spicy: msg.spicy,
          forPlayer: msg.forPlayer,
          custom: msg.custom
        });
        playMessageChime(prefsRef.current.msgChime, calmRef.current);
        return;
      case 'game-tod-result':
        setTodCard(null);
        setTodTurn(msg.nextTurn);
        setTodScore(msg.score);
        if (msg.completed) spawnFx('🔥', 4);
        playMessageChime(prefsRef.current.msgChime, calmRef.current);
        return;
      case 'game-tod-custom':
        customTodRef.current = msg.items;
        setCustomTod(msg.items);
        await idbPut('kv', 'customTod', msg.items);
        return;
      case 'game-tot-pick':
        if (msg.idx !== totIdxRef.current) return;
        totPartnerRef.current = msg.pick;
        setTotPartnerPick(msg.pick);
        if (totMyRef.current && totMyRef.current === msg.pick) {
          setTotMatches((n) => n + 1);
          spawnFx('💞', 5);
        }
        playMessageChime(prefsRef.current.msgChime, calmRef.current);
        return;
      case 'game-tot-next':
        totIdxRef.current = msg.idx;
        totMyRef.current = null;
        totPartnerRef.current = null;
        setTotIdx(msg.idx);
        setTotMyPick(null);
        setTotPartnerPick(null);
        return;
      case 'game-c4':
        setC4State(msg.state);
        if (msg.state.turn === roleRef.current && !msg.state.winner) {
          playMessageChime(prefsRef.current.msgChime, calmRef.current);
        }
        return;
      case 'game-mem':
        memStateRef.current = msg.state;
        setMemState(msg.state);
        return;
      case 'game-likely-pick':
        if (msg.idx !== likelyIdxRef.current) return;
        setLikelyPartnerPick(msg.pick);
        playMessageChime(prefsRef.current.msgChime, calmRef.current);
        return;
      case 'game-likely-next':
        likelyIdxRef.current = msg.idx;
        setLikelyIdx(msg.idx);
        setLikelyMyPick(null);
        setLikelyPartnerPick(null);
        return;
      case 'game-doodle-start':
        doodleWordRef.current = msg.word;
        setDoodleWord(msg.word);
        setDoodleIsDrawer(false);
        setDoodleLastGuess(null);
        setDoodleClearTick((n) => n + 1);
        return;
      case 'game-doodle-seg':
        setDoodleIncomingSeg({ ...msg.seg });
        return;
      case 'game-doodle-clear':
        setDoodleClearTick((n) => n + 1);
        return;
      case 'game-doodle-guess': {
        const correct =
          Boolean(doodleWordRef.current) &&
          msg.guess.trim().toLowerCase() === doodleWordRef.current.trim().toLowerCase();
        setDoodleLastGuess({ text: msg.guess, correct });
        if (correct) spawnFx('🎉', 6);
        playMessageChime(prefsRef.current.msgChime, calmRef.current);
        return;
      }
      case 'game-dice':
        setDiceRoll(msg.roll);
        spawnFx('🔥', 4);
        playMessageChime(prefsRef.current.msgChime, calmRef.current);
        return;
      case 'game-punish': {
        let plain = msg.text ?? '';
        if (msg.box && sharedAesRef.current) {
          plain = (await decryptText(sharedAesRef.current, msg.box).catch(() => '')) || '';
        }
        if (!plain) return;
        setActivePunishment({ from: 'partner', game: msg.game, text: plain });
        showFlashChat({
          id: randomId(),
          from: 'partner',
          text: `🏆 ${msg.game} punishment: ${plain}`,
          anim: pickRandomChatAnim()
        });
        playMessageChime(prefsRef.current.msgChime, calmRef.current);
        spawnFx('😈', 5);
        return;
      }
      case 'game-punish-done':
        setActivePunishment(null);
        spawnFx('✅', 3);
        return;
    }
  };

  const performLocalUnpair = async (notify: boolean) => {
    manuallyUnpairedRef.current = true;
    if (reconnectTimerRef.current !== null) {
      window.clearTimeout(reconnectTimerRef.current);
      reconnectTimerRef.current = null;
    }
    reconnectAttemptRef.current = 0;
    if (notify) sendJson({ type: 'unpair' });
    unsubRoomRef.current?.();
    unsubRoomRef.current = null;
    if (roomCodeRef.current && signalingRef.current) {
      await signalingRef.current.deleteRoom(roomCodeRef.current).catch(() => undefined);
    }
    roomCodeRef.current = '';
    setRoomCode('');
    setPaired(false);
    setSafetyCode('');
    setSafetyConfirmed(false);
    setPartnerConfirmed(false);
    setAdultLocalOn(false);
    setAdultPartnerOn(false);
    sharedAesRef.current = null;
    peerPubJwkRef.current = null;
    await idbDelete('kv', 'peerPubKeyJwk');
    await idbDelete('kv', 'roomCode');
    await idbDelete('kv', 'roomRole');
    peerRef.current?.close();
    peerJsRef.current?.close();
  };

  const scheduleAutoReconnect = () => {
    if (manuallyUnpairedRef.current) return;
    if (!onlineRef.current || !roomCodeRef.current) return;
    if (isTransportOpen()) return;
    if (reconnectTimerRef.current !== null) return;

    const attempt = reconnectAttemptRef.current;
    if (attempt >= 12) {
      setStatus('Disconnected — tap Join/Create to reconnect');
      return;
    }
    const delayMs = Math.min(15_000, 3_000 * Math.pow(1.4, attempt));
    reconnectAttemptRef.current = attempt + 1;
    setStatus(`Reconnecting in ${Math.round(delayMs / 1000)}s…`);

    reconnectTimerRef.current = window.setTimeout(() => {
      reconnectTimerRef.current = null;
      if (manuallyUnpairedRef.current || !onlineRef.current || isTransportOpen() || !roomCodeRef.current) {
        return;
      }
      if (activeModeRef.current === 'peerjs' && peerJsRef.current) {
        const code = roomCodeRef.current;
        const op =
          roleRef.current === 'A'
            ? peerJsRef.current.createRoom(code)
            : peerJsRef.current.joinRoom(code);
        void op.catch(() => {
          scheduleAutoReconnect();
        });
      } else if (signalingRef.current && roleRef.current === 'A') {
        void peerRef.current
          ?.createOffer(true)
          .then((sdp) => signalingRef.current?.publishSignal(roomCodeRef.current, 'restart', sdp))
          .catch(() => scheduleAutoReconnect());
      }
    }, delayMs);
  };

  const initFirebase = (cfg: FirebaseClientConfig): FirebaseSignaling | null => {
    if (!isValidFirebaseConfig(cfg)) return null;
    const sig = new FirebaseSignaling(cfg);
    signalingRef.current = sig;
    return sig;
  };

  const createSimpleRoom = async () => {
    try {
      manuallyUnpairedRef.current = false;
      reconnectAttemptRef.current = 0;
      setBannerErr('');
      peerRef.current?.close();
      activeModeRef.current = 'peerjs';
      roleRef.current = 'A';
      setRole('A');
      offsetMsRef.current = 0;
      setOffsetMs(0);
      const code = generateShortRoomCode();
      roomCodeRef.current = code;
      setRoomCode(code);
      await idbPut('kv', 'roomCode', code);
      await idbPut('kv', 'roomRole', 'A');
      await peerJsRef.current?.createRoom(code);
    } catch (e) {
      setBannerErr(String(e));
    }
  };

  const joinSimpleRoom = async (code: string) => {
    try {
      const clean = normalizeRoomCode(code);
      manuallyUnpairedRef.current = false;
      reconnectAttemptRef.current = 0;
      setBannerErr('');
      peerRef.current?.close();
      activeModeRef.current = 'peerjs';
      roleRef.current = 'B';
      setRole('B');
      samplesRef.current = [];
      roomCodeRef.current = clean;
      setRoomCode(clean);
      await idbPut('kv', 'roomCode', clean);
      await idbPut('kv', 'roomRole', 'B');
      await peerJsRef.current?.joinRoom(clean);
    } catch (e) {
      setBannerErr(String(e));
    }
  };

  const createFirebaseRoom = async () => {
    const sig = initFirebase(prefsRef.current.firebaseConfig);
    const id = identityRef.current;
    if (!sig || !id) return;
    try {
      setBannerErr('');
      peerJsRef.current?.close();
      activeModeRef.current = 'raw';
      roleRef.current = 'A';
      setRole('A');
      const code = generateRoomCode();
      roomCodeRef.current = code;
      setRoomCode(code);
      await idbPut('kv', 'roomCode', code);
      const myUid = await sig.ensureSignedIn();
      await sig.createRoom(code, id.publicKeyJwk);
      setStatus(`Room ${code} created (waiting for partner, 10m expiry)`);

      unsubRoomRef.current?.();
      unsubRoomRef.current = sig.watchRoom(code, (room) => {
        if (room?.pubKeyB && !peerRef.current?.isOpen()) {
          void handleCompletePairingKey(room.pubKeyB, null);
          void peerRef.current
            ?.createOffer(false)
            .then((sdp) => sig.publishSignal(code, 'offer', sdp))
            .catch((e) => setBannerErr(String(e)));
        }
      });

      sig.watchSignals(code, myUid, (signal) => {
        if (signal.kind === 'answer') {
          void peerRef.current?.applyAnswer(signal.sdp, true).catch((e) => setBannerErr(String(e)));
        }
      });
    } catch (e) {
      setBannerErr(String(e));
    }
  };

  const joinFirebaseRoom = async (code: string) => {
    const sig = initFirebase(prefsRef.current.firebaseConfig);
    const id = identityRef.current;
    if (!sig || !id) return;
    try {
      setBannerErr('');
      peerJsRef.current?.close();
      activeModeRef.current = 'raw';
      roleRef.current = 'B';
      setRole('B');
      roomCodeRef.current = code;
      setRoomCode(code);
      await idbPut('kv', 'roomCode', code);
      const myUid = await sig.ensureSignedIn();
      const room = await sig.joinRoom(code, id.publicKeyJwk);
      await handleCompletePairingKey(room.pubKeyA, null);
      setStatus('Joined room — connecting…');

      sig.watchSignals(code, myUid, (signal) => {
        if (signal.kind === 'offer' || signal.kind === 'restart') {
          void peerRef.current
            ?.acceptOffer(signal.sdp, true)
            .then((sdp) => sig.publishSignal(code, 'answer', sdp))
            .catch((e) => setBannerErr(String(e)));
        }
      });
    } catch (e) {
      setBannerErr(String(e));
    }
  };

  // Boot once
  useEffect(() => {
    const onChannelOpen = (localFp: string | null, remoteFp: string | null) => {
      reconnectAttemptRef.current = 0;
      if (reconnectTimerRef.current !== null) {
        window.clearTimeout(reconnectTimerRef.current);
        reconnectTimerRef.current = null;
      }
      setBannerErr('');
      setDtlsLocal(localFp);
      setDtlsRemote(remoteFp);
      if (identityRef.current) {
        sendJson({
          type: 'hello',
          pubKeyJwk: identityRef.current.publicKeyJwk,
          dtlsFingerprint: localFp
        });
      }
      sendCatalog();
      sendJson({ type: 'playlist', playlist: playlistRef.current });
      if (ytQueueRef.current.length > 0) {
        sendJson({ type: 'yt-queue', items: ytQueueRef.current });
      }
      if (roleRef.current === 'B') sendPing();
      if (activeModeRef.current === 'raw' && roomCodeRef.current && signalingRef.current) {
        void signalingRef.current.deleteSignals(roomCodeRef.current).catch(() => undefined);
      }
    };

    const onChannelClosed = () => {
      if (syncStateRef.current?.action === 'play') {
        audioRef.current?.pause();
        setIsPlaying(false);
        setAdultLocalOn(false);
        setAdultPartnerOn(false);
        setStatus('Disconnected — playback paused');
      }
      if (!manuallyUnpairedRef.current && roomCodeRef.current) {
        scheduleAutoReconnect();
      }
    };

    const peerJs = new PeerJsTransport({
      onStatus: (s) => setStatus(s),
      onChannelState: (st) => {
        if (activeModeRef.current !== 'peerjs') return;
        setChannelState(st);
        if (st === 'open') {
          onChannelOpen(peerJs.getLocalFingerprint(), peerJs.getRemoteFingerprint());
        } else if (st === 'closed') {
          onChannelClosed();
        }
      },
      onMessage: (raw) => {
        const msg = parseP2PMessage(raw);
        if (msg) void handleIncomingMessage(msg);
      },
      onBinary: (buf) => {
        void transferRef.current?.handleChunk(buf);
      },
      onError: (msg) => setBannerErr(msg),
      onDiagnostics: (diag) => setIceDiag(diag)
    });
    peerJsRef.current = peerJs;

    const client = new PeerClient({
      onStatus: (s) => setStatus(s),
      onChannelState: (st) => {
        if (activeModeRef.current !== 'raw') return;
        setChannelState(st);
        if (st === 'open') {
          onChannelOpen(client.getLocalFingerprint(), client.getRemoteFingerprint());
        } else if (st === 'closed') {
          onChannelClosed();
        }
      },
      onTokenReady: (token) => setLocalToken(token),
      onMessage: (raw) => {
        const msg = parseP2PMessage(raw);
        if (msg) void handleIncomingMessage(msg);
      },
      onBinary: (buf) => {
        void transferRef.current?.handleChunk(buf);
      },
      onNeedReconnect: () => scheduleAutoReconnect()
    });
    peerRef.current = client;

    transferRef.current = new TransferManager(
      () => activeTransport(),
      sendJson,
      (p) => setTransfer(p),
      (hash, _blob, _mime) => {
        void (async () => {
          const meta = await idbGet<TrackMeta>('tracks', hash);
          if (meta) {
            await idbPut('tracks', hash, { ...meta, hasLocalBlob: true });
            await refreshTracks();
          }
          if (pendingPlayHashRef.current === hash) {
            pendingPlayHashRef.current = null;
            await loadAudioBlobForTrack(hash);
            if (syncStateRef.current?.trackHash === hash && syncStateRef.current.action === 'play') {
              await applySyncState(syncStateRef.current);
            } else {
              broadcastAction('play', 0, hash);
            }
          }
          const nextQueued = downloadQueueRef.current.shift();
          if (nextQueued) {
            void transferRef.current?.requestTrack(nextQueued);
          }
        })();
      },
      (_hash, reason) => {
        setBannerErr(reason);
        setTransfer(null);
      }
    );

    void (async () => {
      const savedPrefs = await idbGet<StoredPrefs>('kv', 'prefs');
      if (savedPrefs) {
        const merged = {
          ...DEFAULT_PREFS,
          ...savedPrefs,
          turnEndpoint: savedPrefs.turnEndpoint || DEFAULT_PREFS.turnEndpoint,
          giphyKey: savedPrefs.giphyKey || DEFAULT_PREFS.giphyKey,
          msgChime: savedPrefs.msgChime ?? true,
          liveFreqViz: savedPrefs.liveFreqVizSetByUser ? savedPrefs.liveFreqViz : true,
          hideAdultSection: savedPrefs.hideAdultSection ?? false,
          firebaseConfig: savedPrefs.firebaseConfig ?? DEFAULT_PREFS.firebaseConfig
        };
        setPrefs(merged);
        prefsRef.current = merged;
        peerRef.current?.setTurnEndpoint(merged.turnEndpoint);
        peerJsRef.current?.setTurnEndpoint(merged.turnEndpoint);
        const hasPin = Boolean(merged.pinHash && merged.pinSalt);
        const enabled = merged.lockEnabled ?? hasPin;
        if (enabled && hasPin) setPinLocked(true);
      }
      void isBiometricSupported().then(setBiometricSupported);

      let id = await idbGet<SafetyIdentity>('cryptoKeys', 'identity');
      if (!id) {
        id = await generateIdentityKeyPair();
        await idbPut('cryptoKeys', 'identity', id);
      }
      identityRef.current = id;

      let localKey = await idbGet<CryptoKey>('cryptoKeys', 'localAes');
      if (!localKey) {
        localKey = await generateLocalStorageKey();
        await idbPut('cryptoKeys', 'localAes', localKey);
      }
      localAesRef.current = localKey;

      const savedPeer = await idbGet<JsonWebKey>('kv', 'peerPubKeyJwk');
      if (savedPeer) {
        peerPubJwkRef.current = savedPeer;
        sharedAesRef.current = await deriveSharedAesKey(id.privateKey, savedPeer);
        setSafetyCode(await computeSafetyCode(id.publicKeyJwk, savedPeer));
        setPaired(true);
      }

      const savedRoom = await idbGet<string>('kv', 'roomCode');
      const savedRole = await idbGet<PeerRole>('kv', 'roomRole');
      if (savedRole === 'A' || savedRole === 'B') {
        roleRef.current = savedRole;
        setRole(savedRole);
      }
      if (savedRoom) {
        roomCodeRef.current = savedRoom;
        setRoomCode(savedRoom);
      }

      const savedPl = await idbGet<PlaylistState>('playlist', 'shared');
      if (savedPl) {
        playlistRef.current = savedPl;
        setPlaylist(savedPl);
      }

      const savedYtQueue = await idbGet<WatchQueueItem[]>('kv', 'ytQueue');
      if (Array.isArray(savedYtQueue)) {
        ytQueueRef.current = savedYtQueue;
        setYtQueue(savedYtQueue);
      }

      const savedCustomTod = await idbGet<CustomTodPrompt[]>('kv', 'customTod');
      if (Array.isArray(savedCustomTod)) {
        customTodRef.current = savedCustomTod;
        setCustomTod(savedCustomTod);
      }

      await refreshTracks();
      await refreshPrivateItems();
      void requestPersistentStorage();

      const savedBg = await idbGet<Blob>('kv', 'customBgBlob');
      if (savedBg) {
        const bgUrl = URL.createObjectURL(savedBg);
        customBgUrlRef.current = bgUrl;
        setCustomBgUrl(bgUrl);
      }

      // Auto-select saved active track (or first local track) so Player isn't empty on reload.
      const plHash =
        savedPl && savedPl.currentIndex >= 0 ? savedPl.trackHashes[savedPl.currentIndex] : undefined;
      const candidateHash =
        plHash && tracksRef.current.some((t) => t.hash === plHash && t.hasLocalBlob)
          ? plHash
          : tracksRef.current.find((t) => t.hasLocalBlob)?.hash;
      if (candidateHash) {
        await loadAudioBlobForTrack(candidateHash);
      }

      // Auto-join when opening a shared invite link (?join=XXXXXX)
      const params = new URLSearchParams(window.location.search);
      const joinParam = params.get('join');
      const autoConnect = params.get('autoConnect');
      if (joinParam) {
        const clean = normalizeRoomCode(joinParam);
        window.history.replaceState({}, '', window.location.pathname);
        if (clean.length >= 4) {
          setTab('pair');
          if (isValidFirebaseConfig(prefsRef.current.firebaseConfig)) {
            void joinFirebaseRoom(clean);
          } else {
            void joinSimpleRoom(clean);
          }
        }
      } else if (autoConnect === '1' && roomCodeRef.current) {
        window.history.replaceState({}, '', window.location.pathname);
        manuallyUnpairedRef.current = false;
        reconnectAttemptRef.current = 0;
        scheduleAutoReconnect();
      }
    })();

    const onOnline = () => {
      onlineRef.current = true;
      reconnectAttemptRef.current = 0;
      scheduleAutoReconnect();
    };
    const onOffline = () => {
      onlineRef.current = false;
      setStatus('Offline — waiting for network');
    };
    const onVisible = () => {
      const p = prefsRef.current;
      const hasPin = Boolean(p.pinHash && p.pinSalt);
      const lockEnabled = p.lockEnabled ?? hasPin;
      const autoLockSec = p.autoLockSec ?? 30;
      const now = Date.now();
      if (document.visibilityState === 'hidden') {
        hiddenAtRef.current = now;
        if (autoLockSec === 0 && shouldAutoLock({ lockEnabled, hasPin, autoLockSec, hiddenAtMs: now, nowMs: now })) {
          lockAppNow();
        }
        return;
      }
      if (document.visibilityState === 'visible') {
        if (shouldAutoLock({ lockEnabled, hasPin, autoLockSec, hiddenAtMs: hiddenAtRef.current, nowMs: now })) {
          lockAppNow();
        }
        hiddenAtRef.current = null;
        if (audioCtxRef.current?.state === 'suspended') {
          void audioCtxRef.current.resume().catch(() => undefined);
        }
        if (!isTransportOpen() && roomCodeRef.current) {
          reconnectAttemptRef.current = 0;
          scheduleAutoReconnect();
        }
      }
    };
    const onFirstTouch = () => {
      unlockMessageChime();
      if (audioCtxRef.current?.state === 'suspended') {
        void audioCtxRef.current.resume().catch(() => undefined);
      }
    };
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    window.addEventListener('pointerdown', onFirstTouch, { passive: true, once: true });
    document.addEventListener('visibilitychange', onVisible);

    // Double-back / double-swipe-back guard so accidental Android Back presses don't kill playback/connection.
    let guardArmed = Boolean((window.history.state as { coupleGuard?: boolean } | null)?.coupleGuard);
    let hideToastTimer: number | null = null;
    let rearmTimer: number | null = null;
    const armBackGuard = () => {
      if (guardArmed) return;
      try {
        window.history.pushState({ coupleGuard: true }, '');
        guardArmed = true;
      } catch {
        // Ignore restricted history contexts.
      }
    };
    const onPointerArm = () => {
      if (!guardArmed) armBackGuard();
    };
    const onPopState = () => {
      guardArmed = false;
      setExitToast(true);
      if (hideToastTimer !== null) window.clearTimeout(hideToastTimer);
      if (rearmTimer !== null) window.clearTimeout(rearmTimer);
      hideToastTimer = window.setTimeout(() => {
        setExitToast(false);
        hideToastTimer = null;
      }, 2000);
      rearmTimer = window.setTimeout(() => {
        armBackGuard();
        rearmTimer = null;
      }, 2200);
    };
    window.addEventListener('pointerdown', onPointerArm, { passive: true });
    window.addEventListener('popstate', onPopState);

    const interval = window.setInterval(() => {
      if (roleRef.current === 'B' && isTransportOpen()) sendPing();
      checkDrift();
    }, PING_INTERVAL_MS);

    return () => {
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
      window.removeEventListener('pointerdown', onFirstTouch);
      window.removeEventListener('pointerdown', onPointerArm);
      window.removeEventListener('popstate', onPopState);
      if (hideToastTimer !== null) window.clearTimeout(hideToastTimer);
      if (rearmTimer !== null) window.clearTimeout(rearmTimer);
      document.removeEventListener('visibilitychange', onVisible);
      window.clearInterval(interval);
      clearScheduledStart();
      unsubRoomRef.current?.();
      signalingRef.current?.stopWatchingSignals();
      if (audioUrlRef.current) URL.revokeObjectURL(audioUrlRef.current);
      if (customBgUrlRef.current) URL.revokeObjectURL(customBgUrlRef.current);
      stickerUrlsRef.current.forEach((u) => URL.revokeObjectURL(u));
      client.close();
      peerJs.close();
    };
  }, []);

  // Media Session handlers (lock screen + earbud buttons)
  useEffect(() => {
    if (!('mediaSession' in navigator)) return;
    navigator.mediaSession.setActionHandler('play', () => broadcastAction('play'));
    navigator.mediaSession.setActionHandler('pause', () => broadcastAction('pause'));
    navigator.mediaSession.setActionHandler('previoustrack', () => stepPlaylist('prev'));
    navigator.mediaSession.setActionHandler('nexttrack', () => stepPlaylist('next'));
    navigator.mediaSession.setActionHandler('seekbackward', (d) => {
      broadcastAction('seek', Math.max(0, (audioRef.current?.currentTime ?? 0) - (d.seekOffset ?? 10)));
    });
    navigator.mediaSession.setActionHandler('seekforward', (d) => {
      broadcastAction('seek', (audioRef.current?.currentTime ?? 0) + (d.seekOffset ?? 10));
    });
    navigator.mediaSession.setActionHandler('seekto', (d) => {
      if (typeof d.seekTime === 'number') broadcastAction('seek', d.seekTime);
    });
  }, [currentHash, isPlaying]);

  useEffect(() => {
    if (!('mediaSession' in navigator)) return;
    navigator.mediaSession.playbackState = isPlaying ? 'playing' : 'paused';
  }, [isPlaying]);

  const handleImportFiles = async (files: File[]) => {
    if (files.length === 0) return;
    const list = [...files];
    setBannerErr('');
    setStatus(`Importing ${list.length} file(s)…`);
    try {
      await requestPersistentStorage();
      let imported = 0;
      let skipped = 0;
      let failed = 0;
      for (let i = 0; i < list.length; i += 1) {
        const file = list[i];
        setStatus(`Importing ${i + 1}/${list.length}: ${file.name.slice(0, 22)}…`);
        try {
          const space = await checkStorageAvailable(file.size);
          if (!space.ok) {
            setBannerErr(`Low browser storage — could not save "${file.name}". Free space and retry.`);
            failed += 1;
            continue;
          }
          const buf = await file.arrayBuffer();
          const hash = await hashSha256Hex(buf);
          const existing = await idbGet<TrackMeta>('tracks', hash);
          if (existing?.hasLocalBlob) {
            skipped += 1;
            continue; // SHA-256 duplicate merge
          }
          const tags = parseId3v2(buf, file.name);
          const duration = await probeAudioDuration(file);
          // Skip exact same song even if re-encoded (matching title + artist + ±2s duration).
          const isDup = tracksRef.current.some(
            (t) =>
              t.hasLocalBlob &&
              isStrictDuplicate(
                { title: t.title, artist: t.artist, durationSec: t.durationSec },
                { title: tags.title, artist: tags.artist, durationSec: duration }
              )
          );
          if (isDup) {
            skipped += 1;
            continue;
          }
          const mime = file.type || 'audio/mpeg';
          await idbPut('audioBlobs', hash, new Blob([buf], { type: mime }));
          await idbPut<TrackMeta>('tracks', hash, {
            hash,
            title: tags.title,
            artist: tags.artist,
            album: tags.album,
            durationSec: duration,
            size: file.size,
            mime,
            coverDataUrl: tags.coverDataUrl,
            addedBy: existing ? 'both' : 'you',
            hasLocalBlob: true,
            partnerHas: existing?.partnerHas ?? false,
            dedication: existing?.dedication,
            addedAt: Date.now()
          });
          imported += 1;
          if (imported === 1 || imported % 5 === 0 || i === list.length - 1) {
            await refreshTracks();
          }
        } catch {
          failed += 1;
        }
      }
      await refreshTracks();
      if (!currentHashRef.current) {
        const firstLocal = tracksRef.current.find((t) => t.hasLocalBlob);
        if (firstLocal) await loadAudioBlobForTrack(firstLocal.hash);
      }
      sendCatalog();
      const summary = `Saved ${imported}${skipped ? ` · ${skipped} duplicate` : ''}${failed ? ` · ${failed} failed` : ''}`;
      setStatus(connected ? `Connected · ${summary}` : summary);
    } catch (e) {
      setBannerErr(`Import failed: ${e instanceof Error ? e.message : String(e)}`);
    }
  };

  const handleDownloadAll = (missingHashes: string[], totalBytes: number) => {
    const conn = (navigator as Navigator & { connection?: { type?: string } }).connection;
    const isWifi = !conn?.type || conn.type === 'wifi';
    const mb = (totalBytes / 1024 / 1024).toFixed(1);
    const msg = isWifi
      ? `Download ${missingHashes.length} song(s) (${mb} MB) from your partner?`
      : `Not on Wi-Fi (${conn?.type ?? 'cellular'}). Download ${missingHashes.length} song(s) (${mb} MB) anyway?`;
    if (!window.confirm(msg)) return;
    downloadQueueRef.current = missingHashes.slice(1);
    if (missingHashes[0]) void transferRef.current?.requestTrack(missingHashes[0]);
  };

  const handleSendSecret = async (text: string) => {
    const localKey = localAesRef.current;
    if (!localKey) return;
    const id = randomId();
    const createdAt = Date.now();
    const localBox = await encryptText(localKey, text);
    await idbPut<SecretMessageRecord>('secrets', id, { id, from: 'you', box: localBox, createdAt });
    await refreshPrivateItems();
    if (sharedAesRef.current && connected) {
      const wireBox = await encryptText(sharedAesRef.current, text);
      sendJson({ type: 'secret', id, box: wireBox, createdAt });
    }
  };

  const handleAddMemory = async (date: string, text: string) => {
    const localKey = localAesRef.current;
    if (!localKey) return;
    const id = randomId();
    const createdAt = Date.now();
    const localBox = await encryptText(localKey, text);
    await idbPut<MemoryRecord>('memories', id, { id, date, box: localBox, createdAt });
    await refreshPrivateItems();
    if (sharedAesRef.current && connected) {
      const wireBox = await encryptText(sharedAesRef.current, text);
      sendJson({ type: 'memory', id, date, box: wireBox, createdAt });
    }
  };

  const saveAndSendSticker = async (
    name: string,
    pack: string,
    mime: string,
    blob: Blob,
    adult: boolean,
    syncNow: boolean
  ) => {
    const id = randomId();
    const createdAt = Date.now();
    await idbPut<StickerRecord>('stickers', id, {
      id,
      name,
      pack,
      mime,
      blob,
      adult,
      from: 'you',
      createdAt
    });
    if (syncNow && isTransportOpen() && sharedAesRef.current) {
      const bytes = new Uint8Array(await blob.arrayBuffer());
      const wireBox = await encryptBytes(sharedAesRef.current, bytes);
      sendJson({
        type: 'sticker',
        id,
        name,
        pack,
        mime,
        adult,
        box: wireBox,
        createdAt
      });
    }
  };

  const handleImportStickers = async (files: File[], adult: boolean) => {
    try {
      const arr = [...files];
      for (const file of arr) {
        const isRawWebp = file.type === 'image/webp' || /\.webp$/i.test(file.name);
        const stripped = isRawWebp ? { blob: file, mime: 'image/webp' } : await stripImageMetadata(file);
        await saveAndSendSticker(
          file.name.replace(/\.[^.]+$/, ''),
          adult ? 'Private' : 'Custom',
          stripped.mime,
          stripped.blob,
          adult,
          arr.length <= 5
        );
      }
      await refreshPrivateItems();
      setStatus(`Imported ${arr.length} sticker(s)`);
    } catch (e) {
      setBannerErr(`Sticker import failed: ${String(e)}`);
    }
  };

  const handleImportPack = async (file: File, adult: boolean) => {
    try {
      setStatus('Unpacking sticker pack locally…');
      const unpacked = await unpackStickerArchive(file, file.name);
      if (unpacked.items.length === 0) {
        setBannerErr('No sticker images (.webp/.png/.gif/.jpg) found inside that pack.');
        return;
      }
      for (const item of unpacked.items) {
        await saveAndSendSticker(item.name, unpacked.packName, item.mime, item.blob, adult, false);
      }
      await refreshPrivateItems();
      setStatus(`Imported pack “${unpacked.packName}” (${unpacked.items.length} stickers)`);
    } catch (e) {
      setBannerErr(`Pack import failed: ${e instanceof Error ? e.message : String(e)}`);
    }
  };

  const handleTapSticker = async (sticker: ViewSticker) => {
    showFlashChat({
      id: randomId(),
      from: 'you',
      text: '',
      imageUrl: sticker.url,
      anim: pickRandomChatAnim()
    });
    if (!isTransportOpen() || !sharedAesRef.current) return;

    try {
      const rec = await idbGet<StickerRecord>('stickers', sticker.id);
      if (!rec) return;
      if (rec.blob.size <= 120 * 1024) {
        const bytes = new Uint8Array(await rec.blob.arrayBuffer());
        const wireBox = await encryptBytes(sharedAesRef.current, bytes);
        sendJson({
          type: 'sticker',
          id: rec.id,
          name: rec.name,
          pack: rec.pack,
          mime: rec.mime,
          adult: rec.adult,
          box: wireBox,
          createdAt: rec.createdAt
        });
      }
      sendJson({ type: 'sticker-flash', id: rec.id, adult: rec.adult });
    } catch (e) {
      setBannerErr(`Could not send sticker: ${e instanceof Error ? e.message : String(e)}`);
    }
  };

  const deleteForBoth = async (scope: 'secret' | 'memory' | 'sticker', id: string) => {
    if (scope === 'secret') await idbDelete('secrets', id);
    else if (scope === 'memory') await idbDelete('memories', id);
    else await idbDelete('stickers', id);
    await refreshPrivateItems();
    sendJson({ type: 'delete-item', scope, id });
  };

  const rootClass = `app${prefs.dateNight ? ' date-night' : ''}${prefs.calmMode ? ' calm' : ''}`;
  const badgeClass = connected ? 'ok' : status.toLowerCase().includes('connect') ? 'warn' : 'err';

  void activeEncKey;
  void bytesToBase64;
  void base64ToBytes;
  void idbClear;

  return (
    <>
      <div className={`ambient-bg${prefs.calmMode ? ' calm' : ''}`} aria-hidden="true">
        {customBgUrl && (
          <>
            <div className="ambient-photo" style={{ backgroundImage: `url(${customBgUrl})` }} />
            <div className="ambient-dim" style={{ opacity: prefs.bgDim }} />
          </>
        )}
        <div className="ambient-wash" />
        <div className="ambient-ring r1" />
        <div className="ambient-ring r2" />
        <div className="ambient-ring r3" />
      </div>

      {!pinLocked && <ChatFlashOverlay messages={flashChats} calmMode={prefs.calmMode} />}

      <div className={rootClass}>
      {pinLocked && (
        <div className="pin-gate">
          <div className="card" style={{ width: '100%', maxWidth: 320, textAlign: 'center' }}>
            <h2 style={{ marginBottom: 12 }}>Locked</h2>
            {prefs.biometricCredId && (
              <button
                style={{ width: '100%', marginBottom: 12 }}
                onClick={async () => {
                  try {
                    const ok = prefs.biometricCredId ? await verifyBiometric(prefs.biometricCredId) : false;
                    if (ok) {
                      setPinLocked(false);
                      setPinAttempt('');
                      setPinErr('');
                    } else {
                      setPinErr('Biometric not verified — enter PIN');
                    }
                  } catch {
                    setPinErr('Cancelled — enter PIN to unlock');
                  }
                }}
              >
                Unlock with Fingerprint / Face
              </button>
            )}
            <input
              type="password"
              inputMode="numeric"
              placeholder="Enter PIN"
              value={pinAttempt}
              onChange={(e) => setPinAttempt(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && pinAttempt) {
                  void (async () => {
                    if (prefs.pinHash && prefs.pinSalt && (await verifyPin(pinAttempt, prefs.pinHash, prefs.pinSalt))) {
                      setPinLocked(false);
                      setPinAttempt('');
                      setPinErr('');
                    } else {
                      setPinErr('Wrong PIN');
                    }
                  })();
                }
              }}
            />
            {pinErr && <p className="warn-text">{pinErr}</p>}
            <button
              className={prefs.biometricCredId ? 'ghost' : ''}
              style={{ width: '100%', marginTop: 8 }}
              onClick={async () => {
                if (prefs.pinHash && prefs.pinSalt && (await verifyPin(pinAttempt, prefs.pinHash, prefs.pinSalt))) {
                  setPinLocked(false);
                  setPinAttempt('');
                  setPinErr('');
                } else {
                  setPinErr('Wrong PIN');
                }
              }}
            >
              Unlock with PIN
            </button>
          </div>
        </div>
      )}

      <div className="fx-layer" aria-hidden="true">
        {!prefs.calmMode &&
          fxList.map((f) => (
            <span key={f.id} className="fx-float" style={{ left: `${f.leftPct}%` }}>
              {f.emoji}
            </span>
          ))}
      </div>

      <audio
        ref={audioRef}
        preload="auto"
        onLoadedMetadata={(e) => setDurationSec(e.currentTarget.duration || 0)}
        onTimeUpdate={(e) => {
          const cur = e.currentTarget.currentTime;
          const dur = e.currentTarget.duration;
          setCurrentSec(cur);
          const now = Date.now();
          if (
            now - lastPosStateTsRef.current >= 3000 &&
            'mediaSession' in navigator &&
            Number.isFinite(dur) &&
            dur > 0 &&
            cur <= dur
          ) {
            lastPosStateTsRef.current = now;
            try {
              navigator.mediaSession.setPositionState({
                duration: dur,
                playbackRate: 1,
                position: cur
              });
            } catch {
              // Ignore unsupported state updates.
            }
          }
        }}
        onPlaying={() => {
          if (bufferingTimerRef.current !== null) {
            window.clearTimeout(bufferingTimerRef.current);
            bufferingTimerRef.current = null;
          }
          if (connected && status === 'Paused — partner buffering') {
            sendJson({ type: 'buffering', buffering: false });
          }
        }}
        onWaiting={() => {
          if (!connected || syncStateRef.current?.action !== 'play' || applyingRemoteRef.current) return;
          if (bufferingTimerRef.current !== null) return;
          bufferingTimerRef.current = window.setTimeout(() => {
            bufferingTimerRef.current = null;
            if (audioRef.current && audioRef.current.readyState < 3 && syncStateRef.current?.action === 'play') {
              sendJson({ type: 'buffering', buffering: true });
            }
          }, 4000);
        }}
        onEnded={() => stepPlaylist('next')}
        onPlay={() => {
          if (audioCtxRef.current?.state === 'suspended') {
            void audioCtxRef.current.resume().catch(() => undefined);
          }
          setIsPlaying(true);
          if (!applyingRemoteRef.current && connected && syncStateRef.current?.action !== 'play') {
            broadcastAction('play');
          }
        }}
        onPause={() => {
          setIsPlaying(false);
          if (
            !applyingRemoteRef.current &&
            scheduleTimerRef.current === null &&
            connected &&
            syncStateRef.current?.action === 'play'
          ) {
            broadcastAction('pause');
          }
        }}
      />

      <header className="topbar">
        <span className="brand">💗 CoupleMusic</span>
        <div className="row" style={{ gap: 6 }}>
          {(prefs.lockEnabled ?? Boolean(prefs.pinHash && prefs.pinSalt)) && Boolean(prefs.pinHash && prefs.pinSalt) && (
            <button className="ghost small" title="Lock app" aria-label="Lock app" onClick={lockAppNow}>
              🔒
            </button>
          )}
          {!connected && roomCode && (
            <button
              className="ghost small"
              onClick={() => {
                manuallyUnpairedRef.current = false;
                reconnectAttemptRef.current = 0;
                scheduleAutoReconnect();
              }}
            >
              ↻ Reconnect
            </button>
          )}
          <span className={`badge ${badgeClass}`} onClick={() => setTab('pair')} style={{ cursor: 'pointer' }}>
            <span className="dot" />
            {connected ? 'Connected' : status.slice(0, 16)}
          </span>
        </div>
      </header>

      {bannerErr && (
        <div className="banner error row between">
          <span>{bannerErr}</span>
          <button className="ghost small" onClick={() => setBannerErr('')}>
            Dismiss
          </button>
        </div>
      )}

      {tab === 'player' && (
        <PlayerView
          track={currentTrack}
          isPlaying={isPlaying}
          currentSec={currentSec}
          durationSec={durationSec}
          shuffle={playlist.shuffle}
          repeat={playlist.repeat}
          manualDelayMs={prefs.manualDelayMs}
          rttMs={rttMs}
          offsetMs={offsetMs}
          driftMs={driftMs}
          rate={rate}
          transfer={transfer}
          hidePrivateMetadata={hidePrivateMetadata}
          connected={connected}
          calmMode={prefs.calmMode}
          accentColor={activeTheme.accent}
          analyser={analyser}
          chatHistory={chatHistory}
          queueCount={playlist.trackHashes.length}
          onOpenQueue={() => setTab('playlist')}
          onSendChat={(t) => void handleSendChat(t)}
          onPlayPause={() => broadcastAction(isPlaying ? 'pause' : 'play')}
          onPrev={() => stepPlaylist('prev')}
          onNext={() => stepPlaylist('next')}
          onSeek={(s) => broadcastAction('seek', s)}
          onToggleShuffle={() =>
            void commitPlaylist({ ...playlist, shuffle: !playlist.shuffle, seq: playlist.seq + 1 })
          }
          onCycleRepeat={() => {
            const next = playlist.repeat === 'off' ? 'all' : playlist.repeat === 'all' ? 'one' : 'off';
            void commitPlaylist({ ...playlist, repeat: next, seq: playlist.seq + 1 });
          }}
          onDelayChange={(ms) => void savePrefs({ ...prefs, manualDelayMs: ms })}
          onSendEmoji={(emoji) => {
            spawnFx(emoji, 5);
            sendJson({ type: 'emoji', emoji });
          }}
          onSendGesture={(id) => {
            triggerGestureVibration(id, prefs.calmMode);
            spawnFx(
              { kiss: '💋', hug: '🫂', wink: '😉', 'miss-you': '🥺', thinking: '💭' }[id],
              6
            );
            sendJson({ type: 'gesture', id });
          }}
          onSetDedication={(hash, text) => {
            void (async () => {
              const meta = await idbGet<TrackMeta>('tracks', hash);
              if (meta) {
                await idbPut('tracks', hash, { ...meta, dedication: text });
                await refreshTracks();
              }
              sendJson({ type: 'dedication', hash, text });
            })();
          }}
        />
      )}

      {tab === 'library' && (
        <LibraryView
          tracks={tracks}
          currentHash={currentHash}
          connected={connected}
          statusText={status}
          transfer={transfer}
          onImportFiles={(f) => void handleImportFiles(f)}
          onPlayTrack={(hash) => {
            setTab('player');
            void selectAndPlayHash(hash);
          }}
          onPlayNext={(hash) => {
            void commitPlaylist(playNextInPlaylist(playlistRef.current, hash));
            setStatus('Playing next');
          }}
          onAddToPlaylist={(hash) => {
            void commitPlaylist(addToPlaylist(playlistRef.current, hash));
            setStatus('Added to queue');
          }}
          onDeleteTrack={(hash) => {
            void (async () => {
              await idbDelete('audioBlobs', hash);
              await idbDelete('tracks', hash);
              const pl = playlistRef.current;
              const filtered = pl.trackHashes.filter((h) => h !== hash);
              if (filtered.length !== pl.trackHashes.length) {
                const nextIdx = filtered.length === 0 ? -1 : Math.min(pl.currentIndex, filtered.length - 1);
                await commitPlaylist({ ...pl, trackHashes: filtered, currentIndex: nextIdx, seq: pl.seq + 1 });
              }
              if (currentHashRef.current === hash) {
                audioRef.current?.pause();
                if (audioUrlRef.current) URL.revokeObjectURL(audioUrlRef.current);
                audioUrlRef.current = null;
                if (audioRef.current) audioRef.current.src = '';
                currentHashRef.current = null;
                setCurrentHash(null);
                setIsPlaying(false);
                setCurrentSec(0);
                setDurationSec(0);
              }
              await refreshTracks();
              setStatus('Deleted song from library');
            })();
          }}
          onCleanDuplicates={() => {
            const groups = findSafeDuplicates(tracksRef.current);
            const totalRemove = groups.reduce((s, g) => s + g.remove.length, 0);
            if (totalRemove === 0) {
              setStatus('No exact duplicates found');
              return;
            }
            const preview = groups
              .slice(0, 6)
              .map((g) => `• ${g.keep.title} (${g.keep.artist}) — remove ${g.remove.length}`)
              .join('\n');
            const more = groups.length > 6 ? `\n…and ${groups.length - 6} more group(s)` : '';
            if (
              !window.confirm(
                `Remove ${totalRemove} exact duplicate copy/copies? (Keeps the best copy of each song — never deletes different songs by the same artist.)\n\n${preview}${more}`
              )
            ) {
              return;
            }
            void (async () => {
              const replaceMap = new Map<string, string>();
              for (const g of groups) {
                let keepDedication = g.keep.dedication;
                for (const dup of g.remove) {
                  if (!keepDedication && dup.dedication) keepDedication = dup.dedication;
                  replaceMap.set(dup.hash, g.keep.hash);
                  await idbDelete('audioBlobs', dup.hash);
                  await idbDelete('tracks', dup.hash);
                }
                if (keepDedication && keepDedication !== g.keep.dedication) {
                  await idbPut('tracks', g.keep.hash, { ...g.keep, dedication: keepDedication });
                }
              }
              // Remap any removed duplicate hash in the active queue to the kept hash.
              const pl = playlistRef.current;
              let changed = false;
              const remapped = pl.trackHashes.map((h) => {
                const target = replaceMap.get(h);
                if (target) {
                  changed = true;
                  return target;
                }
                return h;
              });
              if (changed) {
                await commitPlaylist({ ...pl, trackHashes: remapped, seq: pl.seq + 1 });
              }
              if (currentHashRef.current && replaceMap.has(currentHashRef.current)) {
                await loadAudioBlobForTrack(replaceMap.get(currentHashRef.current)!);
              }
              await refreshTracks();
              setStatus(`Removed ${totalRemove} duplicate(s)`);
            })();
          }}
          onDownloadTrack={(hash) => void transferRef.current?.requestTrack(hash)}
          onDownloadAll={handleDownloadAll}
        />
      )}

      {tab === 'playlist' && (
        <PlaylistView
          playlist={playlist}
          tracksByHash={tracksByHash}
          onSelectIndex={(idx) => {
            const hash = playlist.trackHashes[idx];
            if (hash) {
              setTab('player');
              void selectAndPlayHash(hash);
            }
          }}
          onMove={(from, to) => void commitPlaylist(moveInPlaylist(playlist, from, to))}
          onRemove={(idx) => void commitPlaylist(removeFromPlaylist(playlist, idx))}
          onClearAll={() => void commitPlaylist({ ...emptyPlaylist(), seq: playlist.seq + 1 })}
          onToggleShuffle={() =>
            void commitPlaylist({ ...playlist, shuffle: !playlist.shuffle, seq: playlist.seq + 1 })
          }
          onCycleRepeat={() => {
            const next = playlist.repeat === 'off' ? 'all' : playlist.repeat === 'all' ? 'one' : 'off';
            void commitPlaylist({ ...playlist, repeat: next, seq: playlist.seq + 1 });
          }}
        />
      )}

      {tab === 'watch' && (
        <WatchView
          connected={connected}
          syncState={ytState}
          queue={ytQueue}
          sharedNow={sharedNow}
          onPauseMusic={() => {
            if (isPlaying || syncStateRef.current?.action === 'play') {
              broadcastAction('pause');
            }
          }}
          onBroadcastAction={(action, videoId, posSec) => {
            const nextSeq = (ytStateRef.current?.seq ?? 0) + 1;
            const next: YouTubeSyncState = {
              seq: nextSeq,
              sender: roleRef.current,
              videoId,
              action,
              positionSec: posSec,
              targetSharedTimeMs: action === 'play' ? sharedNow() + 450 : sharedNow()
            };
            ytStateRef.current = next;
            setYtState(next);
            sendJson({ type: 'yt-state', state: next });
          }}
          onAddQueue={(item) => {
            const next = [item, ...ytQueueRef.current.filter((x) => x.videoId !== item.videoId)];
            ytQueueRef.current = next;
            setYtQueue(next);
            void idbPut('kv', 'ytQueue', next);
            sendJson({ type: 'yt-queue', items: next });
          }}
          onRemoveQueue={(idx) => {
            const next = ytQueueRef.current.filter((_, i) => i !== idx);
            ytQueueRef.current = next;
            setYtQueue(next);
            void idbPut('kv', 'ytQueue', next);
            sendJson({ type: 'yt-queue', items: next });
          }}
          onSendChat={(t) => void handleSendChat(t)}
          onSendEmoji={(emoji) => {
            spawnFx(emoji, 5);
            sendJson({ type: 'emoji', emoji });
          }}
        />
      )}

      {tab === 'fun' && (
        <FunView
          connected={connected}
          paired={paired}
          giphyKey={prefs.giphyKey}
          adultLocalOn={adultUnlocked}
          adultPartnerOn={adultUnlocked}
          secrets={secrets}
          memories={memories}
          stickers={stickers}
          onSendEmoji={(emoji) => {
            spawnFx(emoji, 5);
            sendJson({ type: 'emoji', emoji });
          }}
          onSendGesture={(id) => {
            triggerGestureVibration(id, prefs.calmMode);
            spawnFx(
              { kiss: '💋', hug: '🫂', wink: '😉', 'miss-you': '🥺', thinking: '💭' }[id],
              6
            );
            sendJson({ type: 'gesture', id });
          }}
          onSendSecret={(t) => void handleSendSecret(t)}
          onDeleteSecret={(id) => void deleteForBoth('secret', id)}
          onAddMemory={(d, t) => void handleAddMemory(d, t)}
          onDeleteMemory={(id) => void deleteForBoth('memory', id)}
          onImportStickers={(files, adult) => void handleImportStickers(files, adult)}
          onImportPack={(file, adult) => void handleImportPack(file, adult)}
          onTapSticker={(st) => void handleTapSticker(st)}
          onDeleteSticker={(id) => void deleteForBoth('sticker', id)}
          onToggleAdult={(enabled) => {
            setAdultLocalOn(enabled);
            sendJson({ type: 'adult-toggle', enabled });
          }}
          onSendGiphy={(url, title) => {
            setLastReceivedGif({ url, title });
            showFlashChat({
              id: randomId(),
              from: 'you',
              text: '',
              imageUrl: url,
              anim: pickRandomChatAnim()
            });
            sendJson({ type: 'giphy', url, title });
          }}
          lastReceivedGif={lastReceivedGif}
          gamesProps={{
            role,
            connected,
            adultUnlocked,
            activePunishment,
            chatHistory,
            onSendChat: (t) => void handleSendChat(t),
            onSendPunishment: (game, text) => {
              setActivePunishment({ from: 'you', game, text });
              void (async () => {
                if (sharedAesRef.current && isTransportOpen()) {
                  const box = await encryptText(sharedAesRef.current, text);
                  sendJson({ type: 'game-punish', game, box });
                } else {
                  sendJson({ type: 'game-punish', game, text });
                }
              })();
            },
            onPunishmentDone: () => {
              setActivePunishment(null);
              sendJson({ type: 'game-punish-done' });
            },
            ttt: tttState,
            rpsMyPick,
            rpsPartnerPick,
            rpsScore,
            todCard,
            totIdx,
            totMyPick,
            totPartnerPick,
            totMatches,
            c4: c4State,
            memory: memState,
            likelyIdx,
            likelyMyPick,
            likelyPartnerPick,
            doodleWord,
            doodleIsDrawer,
            doodleLastGuess,
            doodleIncomingSeg,
            doodleClearTick,
            diceRoll,
            todTurn,
            todScore,
            customTod,
            onDiceRoll: (roll) => {
              setDiceRoll(roll);
              spawnFx('🔥', 4);
              sendJson({ type: 'game-dice', roll });
            },
            onTodResult: (completed) => {
              const targetPlayer = todCard?.forPlayer ?? todTurn;
              const nextScore = completed
                ? {
                    a: todScore.a + (targetPlayer === 'A' ? 1 : 0),
                    b: todScore.b + (targetPlayer === 'B' ? 1 : 0)
                  }
                : todScore;
              const nextTurn: 'A' | 'B' = targetPlayer === 'A' ? 'B' : 'A';
              setTodCard(null);
              setTodTurn(nextTurn);
              setTodScore(nextScore);
              if (completed) spawnFx('🔥', 4);
              sendJson({ type: 'game-tod-result', completed, nextTurn, score: nextScore });
            },
            onAddCustomTod: (items) => {
              const additions = items.map((item) => ({
                id: randomId(),
                kind: item.kind,
                text: item.text
              }));
              const next = [...additions, ...customTodRef.current];
              customTodRef.current = next;
              setCustomTod(next);
              void idbPut('kv', 'customTod', next);
              sendJson({ type: 'game-tod-custom', items: next });
              setStatus(`Added ${additions.length} private prompt(s)`);
            },
            onRemoveCustomTod: (id) => {
              const next = customTodRef.current.filter((x) => x.id !== id);
              customTodRef.current = next;
              setCustomTod(next);
              void idbPut('kv', 'customTod', next);
              sendJson({ type: 'game-tod-custom', items: next });
            },
            onTttMove: (idx) => {
              const next = applyTttMove(tttState, idx, roleRef.current);
              setTttState(next);
              sendJson({ type: 'game-ttt', state: next });
            },
            onTttReset: () => {
              const next: TttState = {
                ...initialTttState(),
                scoreA: tttState.scoreA,
                scoreB: tttState.scoreB,
                turn: tttState.turn === 'A' ? 'B' : 'A'
              };
              setTttState(next);
              sendJson({ type: 'game-ttt', state: next });
            },
            onRpsPick: (choice) => {
              rpsMyRef.current = choice;
              setRpsMyPick(choice);
              sendJson({ type: 'game-rps-pick', choice });
              if (rpsPartnerRef.current) {
                const w = resolveRps(
                  roleRef.current === 'A' ? choice : rpsPartnerRef.current,
                  roleRef.current === 'A' ? rpsPartnerRef.current : choice
                );
                if (w !== 'draw') {
                  setRpsScore((s) => ({ a: s.a + (w === 'A' ? 1 : 0), b: s.b + (w === 'B' ? 1 : 0) }));
                }
              }
            },
            onRpsReset: () => {
              rpsMyRef.current = null;
              rpsPartnerRef.current = null;
              setRpsMyPick(null);
              setRpsPartnerPick(null);
              sendJson({ type: 'game-rps-reset' });
            },
            onTodDraw: (card) => {
              setTodCard(card);
              sendJson({
                type: 'game-tod',
                kind: card.kind,
                text: card.text,
                spicy: card.spicy,
                forPlayer: card.forPlayer,
                custom: card.custom
              });
            },
            onTotPick: (pick) => {
              const alreadyMatched = Boolean(totMyRef.current && totPartnerRef.current);
              totMyRef.current = pick;
              setTotMyPick(pick);
              sendJson({ type: 'game-tot-pick', idx: totIdxRef.current, pick });
              if (!alreadyMatched && totPartnerRef.current === pick) {
                setTotMatches((n) => n + 1);
                spawnFx('💞', 5);
              }
            },
            onTotNext: () => {
              const nextIdx = totIdxRef.current + 1;
              totIdxRef.current = nextIdx;
              totMyRef.current = null;
              totPartnerRef.current = null;
              setTotIdx(nextIdx);
              setTotMyPick(null);
              setTotPartnerPick(null);
              sendJson({ type: 'game-tot-next', idx: nextIdx });
            },
            onC4Drop: (col) => {
              const next = dropC4Disc(c4State, col, roleRef.current);
              setC4State(next);
              sendJson({ type: 'game-c4', state: next });
            },
            onC4Reset: () => {
              const next: C4State = {
                ...initialC4State(),
                scoreA: c4State.scoreA,
                scoreB: c4State.scoreB,
                turn: c4State.turn === 'A' ? 'B' : 'A'
              };
              setC4State(next);
              sendJson({ type: 'game-c4', state: next });
            },
            onMemoryFlip: (idx) => {
              const cur = memStateRef.current;
              if (cur.turn !== roleRef.current || cur.flipped.length >= 2 || cur.flipped.includes(idx) || cur.matched.includes(idx)) return;
              const flipped = [...cur.flipped, idx];
              const next: MemoryGameState = { ...cur, flipped };
              memStateRef.current = next;
              setMemState(next);
              sendJson({ type: 'game-mem', state: next });
              if (flipped.length === 2) {
                const [i1, i2] = flipped;
                const isMatch = cur.cards[i1] === cur.cards[i2];
                window.setTimeout(() => {
                  const settled: MemoryGameState = isMatch
                    ? {
                        ...cur,
                        matched: [...cur.matched, i1, i2],
                        flipped: [],
                        scoreA: cur.scoreA + (cur.turn === 'A' ? 1 : 0),
                        scoreB: cur.scoreB + (cur.turn === 'B' ? 1 : 0)
                      }
                    : {
                        ...cur,
                        flipped: [],
                        turn: cur.turn === 'A' ? 'B' : 'A'
                      };
                  memStateRef.current = settled;
                  setMemState(settled);
                  sendJson({ type: 'game-mem', state: settled });
                  if (isMatch) spawnFx('💗', 4);
                }, 700);
              }
            },
            onMemoryReset: () => {
              const next = initialMemoryGame();
              memStateRef.current = next;
              setMemState(next);
              sendJson({ type: 'game-mem', state: next });
            },
            onLikelyPick: (pick) => {
              setLikelyMyPick(pick);
              sendJson({ type: 'game-likely-pick', idx: likelyIdxRef.current, pick });
            },
            onLikelyNext: () => {
              const nextIdx = likelyIdxRef.current + 1;
              likelyIdxRef.current = nextIdx;
              setLikelyIdx(nextIdx);
              setLikelyMyPick(null);
              setLikelyPartnerPick(null);
              sendJson({ type: 'game-likely-next', idx: nextIdx });
            },
            onDoodleSeg: (seg) => sendJson({ type: 'game-doodle-seg', seg }),
            onDoodleClear: () => {
              setDoodleClearTick((n) => n + 1);
              sendJson({ type: 'game-doodle-clear' });
            },
            onDoodleStart: (word) => {
              doodleWordRef.current = word;
              setDoodleWord(word);
              setDoodleIsDrawer(true);
              setDoodleLastGuess(null);
              setDoodleClearTick((n) => n + 1);
              sendJson({ type: 'game-doodle-start', word });
            },
            onDoodleGuess: (guess) => {
              const correct =
                Boolean(doodleWordRef.current) &&
                guess.trim().toLowerCase() === doodleWordRef.current.trim().toLowerCase();
              setDoodleLastGuess({ text: guess, correct });
              if (correct) spawnFx('🎉', 6);
              sendJson({ type: 'game-doodle-guess', guess });
            }
          }}
        />
      )}

      {tab === 'pair' && (
        <PairingPanel
          role={role}
          status={status}
          channelState={channelState}
          firebaseEnabled={firebaseEnabled}
          roomCode={roomCode}
          shareUrl={roomCode ? `${window.location.origin}${window.location.pathname}?join=${roomCode}` : ''}
          localToken={localToken}
          safetyCode={safetyCode}
          safetyConfirmed={safetyConfirmed}
          partnerConfirmed={partnerConfirmed}
          dtlsLocal={dtlsLocal}
          dtlsRemote={dtlsRemote}
          paired={paired}
          pushWorkerUrl={prefs.pushWorkerUrl}
          pushEnabled={pushEnabled}
          iceDiag={iceDiag}
          forceRelay={forceRelay}
          onToggleForceRelay={(v) => {
            setForceRelay(v);
            peerJsRef.current?.setForceRelay(v);
          }}
          onQuickConnect={() => {
            if (!roomCodeRef.current) return;
            manuallyUnpairedRef.current = false;
            reconnectAttemptRef.current = 0;
            activeModeRef.current = 'peerjs';
            const op =
              roleRef.current === 'A'
                ? peerJsRef.current?.createRoom(roomCodeRef.current)
                : peerJsRef.current?.joinRoom(roomCodeRef.current);
            void op?.catch((e) => setBannerErr(String(e)));
          }}
          onPingPartner={() => {
            void (async () => {
              const code = roomCodeRef.current;
              if (!code || !safetyCode) {
                setBannerErr('Pair once first before pinging.');
                return;
              }
              const res = await sendPushPing(prefsRef.current.pushWorkerUrl, code, roleRef.current, safetyCode);
              if (res.ok) setStatus(res.message);
              else setBannerErr(res.message);
            })();
          }}
          onEnablePush={() => {
            void (async () => {
              const code = roomCodeRef.current;
              if (!code || !safetyCode) {
                setBannerErr('Pair once first before enabling notifications.');
                return;
              }
              try {
                await enablePushPing(prefsRef.current.pushWorkerUrl, code, roleRef.current, safetyCode);
                setPushEnabled(true);
                setStatus('Wakeup alerts enabled (shows “Music · Tap to open”)');
              } catch (e) {
                setBannerErr(e instanceof Error ? e.message : String(e));
              }
            })();
          }}
          onCreateSimpleRoom={() => void createSimpleRoom()}
          onJoinSimpleRoom={(code) => void joinSimpleRoom(code)}
          onCreateFirebaseRoom={() => void createFirebaseRoom()}
          onJoinFirebaseRoom={(code) => void joinFirebaseRoom(code)}
          onCreateManualOffer={() => {
            peerJsRef.current?.close();
            activeModeRef.current = 'raw';
            roleRef.current = 'A';
            setRole('A');
            offsetMsRef.current = 0;
            setOffsetMs(0);
            void peerRef.current?.createOffer(false).catch((e) => setBannerErr(String(e)));
          }}
          onAcceptManualOffer={(token) => {
            peerJsRef.current?.close();
            activeModeRef.current = 'raw';
            roleRef.current = 'B';
            setRole('B');
            samplesRef.current = [];
            void peerRef.current?.acceptOffer(token, false).catch((e) => setBannerErr(String(e)));
          }}
          onApplyManualAnswer={(token) => {
            void peerRef.current?.applyAnswer(token, false).catch((e) => setBannerErr(String(e)));
          }}
          onConfirmSafety={() => {
            setSafetyConfirmed(true);
            sendJson({ type: 'safety-confirm', ok: true });
          }}
          onUnpair={() => void performLocalUnpair(true)}
          onCopy={(text, label = 'Copied') => {
            void navigator.clipboard.writeText(text).then(() => setStatus(label));
          }}
          onShareLink={(url, code) => {
            if (navigator.share) {
              void navigator.share({
                title: 'CoupleMusic',
                text: `Join my CoupleMusic room (code: ${code})`,
                url
              }).catch(() => undefined);
            } else {
              void navigator.clipboard.writeText(url).then(() => setStatus('Link copied'));
            }
          }}
          onPaste={() => navigator.clipboard.readText().catch(() => '')}
        />
      )}

      {tab === 'settings' && (
        <SettingsView
          dateNight={prefs.dateNight}
          calmMode={prefs.calmMode}
          themeId={prefs.themeId}
          hasCustomBg={Boolean(customBgUrl)}
          bgDim={prefs.bgDim}
          liveFreqViz={prefs.liveFreqViz}
          msgChime={prefs.msgChime}
          hideAdultSection={prefs.hideAdultSection}
          lockEnabled={prefs.lockEnabled ?? Boolean(prefs.pinHash && prefs.pinSalt)}
          hasPin={Boolean(prefs.pinHash && prefs.pinSalt)}
          biometricSupported={biometricSupported}
          biometricEnabled={Boolean(prefs.biometricCredId)}
          autoLockSec={prefs.autoLockSec ?? 30}
          manualDelayMs={prefs.manualDelayMs}
          firebaseConfig={prefs.firebaseConfig}
          turnEndpoint={prefs.turnEndpoint}
          pushWorkerUrl={prefs.pushWorkerUrl}
          giphyKey={prefs.giphyKey}
          onDateNight={(dateNight) => void savePrefs({ ...prefs, dateNight })}
          onCalmMode={(calmMode) => void savePrefs({ ...prefs, calmMode })}
          onThemeChange={(themeId) => void savePrefs({ ...prefs, themeId })}
          onPickCustomBg={(file) => {
            void stripImageMetadata(file)
              .then(async ({ blob }) => {
                await idbPut('kv', 'customBgBlob', blob);
                if (customBgUrlRef.current) URL.revokeObjectURL(customBgUrlRef.current);
                const nextUrl = URL.createObjectURL(blob);
                customBgUrlRef.current = nextUrl;
                setCustomBgUrl(nextUrl);
              })
              .catch((e) => setBannerErr(`Background image failed: ${String(e)}`));
          }}
          onClearCustomBg={() => {
            void idbDelete('kv', 'customBgBlob');
            if (customBgUrlRef.current) URL.revokeObjectURL(customBgUrlRef.current);
            customBgUrlRef.current = null;
            setCustomBgUrl(null);
          }}
          onBgDimChange={(bgDim) => void savePrefs({ ...prefs, bgDim })}
          onLiveFreqVizChange={(liveFreqViz) => {
            void savePrefs({ ...prefs, liveFreqViz, liveFreqVizSetByUser: true }).then(() => {
              if (!liveFreqViz && mediaSourceRef.current) {
                setStatus('Refresh once to fully detach Web Audio');
              }
            });
          }}
          onMsgChimeChange={(msgChime) => void savePrefs({ ...prefs, msgChime })}
          onHideAdultChange={(hideAdultSection) => void savePrefs({ ...prefs, hideAdultSection })}
          onTestChime={() => {
            unlockMessageChime();
            playMessageChime(true, false, true);
          }}
          onDelayChange={(manualDelayMs) => void savePrefs({ ...prefs, manualDelayMs })}
          onToggleLock={(lockEnabled) => {
            if (lockEnabled && !(prefs.pinHash && prefs.pinSalt)) {
              setBannerErr('Set a PIN first to enable App Lock.');
              return;
            }
            void savePrefs({ ...prefs, lockEnabled });
            setStatus(lockEnabled ? 'App Lock turned ON' : 'App Lock turned OFF');
          }}
          onSetPin={(pin) => {
            void hashPinWithSalt(pin).then(({ hash, salt }) => {
              void savePrefs({
                ...prefs,
                pinHash: hash,
                pinSalt: salt,
                lockEnabled: true,
                autoLockSec: prefs.autoLockSec ?? 30
              });
              setStatus('PIN saved & App Lock turned ON');
            });
          }}
          onClearPin={() => {
            void savePrefs({
              ...prefs,
              pinHash: undefined,
              pinSalt: undefined,
              lockEnabled: false,
              biometricCredId: undefined
            });
            setStatus('App Lock & PIN removed');
          }}
          onToggleBiometric={(enable) => {
            if (!enable) {
              void savePrefs({ ...prefs, biometricCredId: undefined });
              setStatus('Fingerprint / Face unlock turned OFF');
              return;
            }
            void (async () => {
              try {
                const credId = await registerBiometric();
                await savePrefs({ ...prefs, biometricCredId: credId });
                setStatus('Fingerprint / Face unlock enabled');
              } catch (e) {
                setBannerErr(e instanceof Error ? e.message : 'Could not enable fingerprint unlock.');
              }
            })();
          }}
          onAutoLockChange={(autoLockSec) => void savePrefs({ ...prefs, autoLockSec })}
          onSaveIntegrations={(firebaseConfig, turnEndpoint, pushWorkerUrl, giphyKey) => {
            void savePrefs({ ...prefs, firebaseConfig, turnEndpoint, pushWorkerUrl, giphyKey });
            setStatus('Settings saved');
          }}
          onLockNow={lockAppNow}
        />
      )}

      <nav className="bottom-nav">
        {(
          [
            ['player', '🎧', 'Player'],
            ['library', '🎵', 'Library'],
            ['playlist', '📜', 'Queue'],
            ['watch', '📺', 'Watch'],
            ['fun', '💗', 'Fun'],
            ['pair', '🔗', 'Pair'],
            ['settings', '⚙️', 'More']
          ] as Array<[Tab, string, string]>
        ).map(([id, ico, label]) => (
          <button
            key={id}
            className={`nav-btn ${tab === id ? 'active' : ''}`}
            onClick={() => setTab(id)}
          >
            <span className="ico">{ico}</span>
            <span>{label}</span>
          </button>
        ))}
      </nav>
      {exitToast && (
        <div className="mini-toast" style={{ zIndex: 10000 }}>
          Press or swipe back again to exit
        </div>
      )}
      </div>
    </>
  );
}
