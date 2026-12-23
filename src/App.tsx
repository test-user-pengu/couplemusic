import { useEffect, useRef, useState } from 'react';
import { PeerClient, type PeerRole } from './connection/peerClient';
import {
  hashBlobSha256,
  loadStage1Track,
  saveStage1Track,
  type StoredTrack
} from './library/audioStore';
import {
  addClockSample,
  computeDriftDecision,
  computeExpectedPositionSec,
  parseSyncMessage,
  SCHEDULE_LEAD_MS,
  shouldApplyIncomingState,
  type ClockSample,
  type SyncAction,
  type SyncMessage,
  type SyncState
} from './sync/syncEngine';

const PING_INTERVAL_MS = 3000;

function formatTime(sec: number): string {
  if (!Number.isFinite(sec) || sec < 0) return '0:00';
  const s = Math.floor(sec);
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

export function App() {
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const peerRef = useRef<PeerClient | null>(null);
  const roleRef = useRef<PeerRole>('A');
  const samplesRef = useRef<ClockSample[]>([]);
  const offsetMsRef = useRef(0);
  const pingIdRef = useRef(0);
  const syncStateRef = useRef<SyncState | null>(null);
  const trackRef = useRef<StoredTrack | null>(null);
  const manualDelayRef = useRef(0);
  const applyingRemoteRef = useRef(false);
  const lastPingTsRef = useRef(0);
  const lastTimeUpdateTsRef = useRef(0);
  const scheduleTimerRef = useRef<number | null>(null);
  const objectUrlRef = useRef<string | null>(null);

  const [role, setRole] = useState<PeerRole>('A');
  const [status, setStatus] = useState('Idle');
  const [channelState, setChannelState] = useState<RTCDataChannelState | 'closed'>('closed');
  const [localToken, setLocalToken] = useState('');
  const [remoteToken, setRemoteToken] = useState('');
  const [track, setTrack] = useState<StoredTrack | null>(null);
  const [partnerTrackHash, setPartnerTrackHash] = useState('');
  const [partnerTrackName, setPartnerTrackName] = useState('');
  const [isPlaying, setIsPlaying] = useState(false);
  const [currentSec, setCurrentSec] = useState(0);
  const [durationSec, setDurationSec] = useState(0);
  const [manualDelayMs, setManualDelayMs] = useState(0);
  const [rttMs, setRttMs] = useState<number | null>(null);
  const [offsetMs, setOffsetMs] = useState(0);
  const [driftMs, setDriftMs] = useState(0);
  const [rate, setRate] = useState(1);
  const [seq, setSeq] = useState(0);
  const [visibility, setVisibility] = useState(document.visibilityState);
  const [logs, setLogs] = useState<string[]>([]);

  const pushLog = (msg: string) => {
    const stamp = new Date().toLocaleTimeString();
    setLogs((prev) => [`${stamp} ${msg}`, ...prev].slice(0, 30));
  };

  const sharedNow = () => Date.now() + (roleRef.current === 'B' ? offsetMsRef.current : 0);

  const sendMsg = (msg: SyncMessage) => peerRef.current?.send(JSON.stringify(msg)) ?? false;

  const setAudioSrcFromTrack = (next: StoredTrack) => {
    if (objectUrlRef.current) {
      URL.revokeObjectURL(objectUrlRef.current);
    }
    const url = URL.createObjectURL(next.blob);
    objectUrlRef.current = url;
    trackRef.current = next;
    setTrack(next);
    if (audioRef.current) {
      audioRef.current.src = url;
    }
    updateMediaSession(next);
  };

  const updateMediaSession = (t: StoredTrack | null) => {
    if (!('mediaSession' in navigator) || !t) return;
    navigator.mediaSession.metadata = new MediaMetadata({
      title: t.name,
      artist: 'CoupleMusic'
    });
  };

  const clearScheduledStart = () => {
    if (scheduleTimerRef.current !== null) {
      window.clearTimeout(scheduleTimerRef.current);
      scheduleTimerRef.current = null;
    }
  };

  const applySyncState = (state: SyncState) => {
    const audio = audioRef.current;
    if (!audio) return;
    clearScheduledStart();
    syncStateRef.current = state;
    setSeq(state.seq);

    applyingRemoteRef.current = true;
    const finishFlag = () => {
      window.setTimeout(() => {
        applyingRemoteRef.current = false;
      }, 150);
    };

    if (state.action === 'pause') {
      audio.playbackRate = 1;
      setRate(1);
      audio.pause();
      if (Number.isFinite(state.positionSec)) {
        audio.currentTime = Math.max(0, state.positionSec);
      }
      setIsPlaying(false);
      pushLog(`pause @ ${state.positionSec.toFixed(2)}s (seq ${state.seq})`);
      finishFlag();
      return;
    }

    if (state.action === 'seek') {
      audio.currentTime = Math.max(0, state.positionSec);
      pushLog(`seek -> ${state.positionSec.toFixed(2)}s (seq ${state.seq})`);
      finishFlag();
      return;
    }

    // Play scheduled slightly in the future in shared clock time.
    const waitMs = state.targetSharedTimeMs - sharedNow();
    const startPlayback = () => {
      const targetSec = computeExpectedPositionSec(state, sharedNow(), manualDelayRef.current);
      audio.playbackRate = 1;
      setRate(1);
      audio.currentTime = targetSec;
      audio
        .play()
        .then(() => {
          setIsPlaying(true);
          pushLog(`play @ ${targetSec.toFixed(2)}s (seq ${state.seq}, wait ${Math.round(waitMs)}ms)`);
        })
        .catch((err) => {
          setStatus(`Tap Play once to allow audio: ${String(err)}`);
          pushLog(`play blocked: ${String(err)}`);
        })
        .finally(finishFlag);
    };

    if (waitMs > 15) {
      scheduleTimerRef.current = window.setTimeout(startPlayback, waitMs);
    } else {
      startPlayback();
    }
  };

  const broadcastAction = (action: SyncAction, posSec?: number) => {
    const audio = audioRef.current;
    const nextSeq = (syncStateRef.current?.seq ?? 0) + 1;
    const positionSec = posSec ?? audio?.currentTime ?? 0;
    const wasPlaying = syncStateRef.current?.action === 'play';
    const effectiveAction: SyncAction = action === 'seek' && wasPlaying ? 'play' : action;
    const targetSharedTimeMs =
      action === 'play' ? sharedNow() + SCHEDULE_LEAD_MS : sharedNow();
    const nextState: SyncState = {
      seq: nextSeq,
      sender: roleRef.current,
      action: effectiveAction,
      positionSec,
      targetSharedTimeMs,
      trackHash: trackRef.current?.hash ?? ''
    };
    applySyncState(nextState);
    sendMsg({ type: 'state', state: nextState });
  };

  const checkDrift = () => {
    const audio = audioRef.current;
    const state = syncStateRef.current;
    if (!audio || !state || state.action !== 'play' || audio.paused) return;
    if (scheduleTimerRef.current !== null) return;

    const expected = computeExpectedPositionSec(state, sharedNow(), manualDelayRef.current);
    const decision = computeDriftDecision(expected, audio.currentTime);
    setDriftMs(Math.round(decision.driftMs));

    if (decision.kind === 'none') {
      if (audio.playbackRate !== 1) {
        audio.playbackRate = 1;
        setRate(1);
      }
    } else if (decision.kind === 'rate') {
      if (audio.playbackRate !== decision.rate) {
        audio.playbackRate = decision.rate;
        setRate(decision.rate);
      }
    } else {
      audio.playbackRate = 1;
      setRate(1);
      audio.currentTime = decision.targetSec;
      pushLog(`hard seek (drift ${Math.round(decision.driftMs)}ms)`);
    }
  };

  const sendPing = () => {
    if (roleRef.current !== 'B') return;
    const id = ++pingIdRef.current;
    lastPingTsRef.current = Date.now();
    sendMsg({ type: 'ping', id, t1: lastPingTsRef.current });
  };

  useEffect(() => {
    const client = new PeerClient({
      onStatus: (s) => setStatus(s),
      onChannelState: (st) => {
        setChannelState(st);
        if (st === 'open') {
          pushLog(`DC open as Phone ${roleRef.current}`);
          if (trackRef.current) {
            sendMsg({
              type: 'track',
              name: trackRef.current.name,
              hash: trackRef.current.hash,
              durationSec: audioRef.current?.duration || 0
            });
          }
          if (roleRef.current === 'B') sendPing();
        }
      },
      onTokenReady: (t) => setLocalToken(t),
      onMessage: (raw) => {
        const msg = parseSyncMessage(raw);
        if (!msg) return;
        if (msg.type === 'ping') {
          const t2 = Date.now();
          sendMsg({ type: 'pong', id: msg.id, t1: msg.t1, t2, t3: Date.now() });
        } else if (msg.type === 'pong') {
          const t4 = Date.now();
          const result = addClockSample(samplesRef.current, msg.t1, msg.t2, msg.t3, t4);
          samplesRef.current = result.samples;
          offsetMsRef.current = result.best.offsetMs;
          setRttMs(Math.round(result.best.rttMs));
          setOffsetMs(Math.round(result.best.offsetMs));
        } else if (msg.type === 'track') {
          setPartnerTrackHash(msg.hash);
          setPartnerTrackName(msg.name);
        } else if (msg.type === 'state') {
          if (shouldApplyIncomingState(syncStateRef.current, msg.state)) {
            applySyncState(msg.state);
          } else {
            pushLog(`ignored stale/tie seq ${msg.state.seq}`);
          }
        }
      }
    });
    peerRef.current = client;

    loadStage1Track()
      .then((saved) => {
        if (saved) setAudioSrcFromTrack(saved);
      })
      .catch(() => setStatus('Could not read IndexedDB'));

    const onVis = () => {
      setVisibility(document.visibilityState);
      pushLog(`visibility: ${document.visibilityState}`);
    };
    document.addEventListener('visibilitychange', onVis);

    const timer = window.setInterval(() => {
      if (roleRef.current === 'B') sendPing();
      checkDrift();
    }, PING_INTERVAL_MS);

    return () => {
      document.removeEventListener('visibilitychange', onVis);
      window.clearInterval(timer);
      clearScheduledStart();
      if (objectUrlRef.current) URL.revokeObjectURL(objectUrlRef.current);
      client.close();
    };
  }, []);

  useEffect(() => {
    if (!('mediaSession' in navigator)) return;
    navigator.mediaSession.setActionHandler('play', () => broadcastAction('play'));
    navigator.mediaSession.setActionHandler('pause', () => broadcastAction('pause'));
    navigator.mediaSession.setActionHandler('seekto', (details) => {
      if (typeof details.seekTime === 'number') {
        broadcastAction('seek', details.seekTime);
        if (isPlaying) broadcastAction('play', details.seekTime);
      }
    });
  }, [isPlaying]);

  const handlePickFile = async (file: File | undefined) => {
    if (!file) return;
    setStatus('Hashing & saving song to IndexedDB...');
    const hash = await hashBlobSha256(file);
    const stored: StoredTrack = {
      name: file.name,
      type: file.type || 'audio/mpeg',
      blob: file,
      hash,
      size: file.size
    };
    await saveStage1Track(stored);
    setAudioSrcFromTrack(stored);
    setStatus('Song saved locally');
    sendMsg({ type: 'track', name: stored.name, hash: stored.hash, durationSec });
  };

  const hashMismatch =
    Boolean(track?.hash) && Boolean(partnerTrackHash) && track?.hash !== partnerTrackHash;

  return (
    <main className="app">
      <h1>CoupleMusic — Stage 1 Sync</h1>
      <p className="status">Status: {status} | DC: {channelState} | Role: Phone {role}</p>

      <audio
        ref={audioRef}
        preload="auto"
        onLoadedMetadata={(e) => {
          const dur = e.currentTarget.duration || 0;
          setDurationSec(dur);
          if (trackRef.current) {
            sendMsg({ type: 'track', name: trackRef.current.name, hash: trackRef.current.hash, durationSec: dur });
          }
        }}
        onTimeUpdate={(e) => {
          const now = Date.now();
          const gap = lastTimeUpdateTsRef.current ? now - lastTimeUpdateTsRef.current : 0;
          lastTimeUpdateTsRef.current = now;
          if (gap > 2500) pushLog(`timeupdate gap ${Math.round(gap)}ms (${document.visibilityState})`);
          setCurrentSec(e.currentTarget.currentTime);
          checkDrift();
        }}
        onPlay={() => {
          setIsPlaying(true);
          if (!applyingRemoteRef.current && channelState === 'open' && syncStateRef.current?.action !== 'play') {
            broadcastAction('play');
          }
        }}
        onPause={() => {
          setIsPlaying(false);
          if (!applyingRemoteRef.current && channelState === 'open' && syncStateRef.current?.action === 'play') {
            broadcastAction('pause');
          }
        }}
      />

      <section className="card">
        <h2>1. Pick the Same Song on Both Phones</h2>
        <div className="row">
          <label className="file-btn">
            Pick MP3 / M4A / FLAC
            <input
              type="file"
              accept="audio/*,.mp3,.m4a,.flac"
              onChange={(e) => void handlePickFile(e.target.files?.[0])}
            />
          </label>
        </div>
        {track && (
          <div className="mono">
            Local: {track.name} ({(track.size / 1024 / 1024).toFixed(1)} MB)
            <br />
            SHA-256: {track.hash.slice(0, 16)}…
          </div>
        )}
        {partnerTrackHash && (
          <div className="mono">
            Partner: {partnerTrackName} | {partnerTrackHash.slice(0, 16)}…
          </div>
        )}
        {hashMismatch && <p className="warn">Song mismatch — pick the exact same file on both phones.</p>}
      </section>

      <section className="card">
        <h2>2. Connect Two Phones (copy-paste)</h2>
        <div className="row">
          <button
            onClick={() => {
              roleRef.current = 'A';
              setRole('A');
              offsetMsRef.current = 0;
              setOffsetMs(0);
              void peerRef.current?.createOffer().catch((e) => setStatus(String(e)));
            }}
          >
            Phone A: Create Offer
          </button>
          <button
            className="ghost"
            onClick={() => {
              peerRef.current?.close();
              setStatus('Disconnected');
            }}
          >
            Disconnect
          </button>
        </div>

        {localToken && (
          <>
            <textarea readOnly value={localToken} />
            <div className="row">
              <button
                onClick={() => {
                  void navigator.clipboard.writeText(localToken).then(() => setStatus('Copied code'));
                }}
              >
                Copy My Code
              </button>
              <span className="mono">{localToken.length} chars</span>
            </div>
          </>
        )}

        <textarea
          value={remoteToken}
          onChange={(e) => setRemoteToken(e.target.value)}
          placeholder="Paste partner code here"
        />
        <div className="row">
          <button
            className="ghost"
            onClick={() => {
              void navigator.clipboard.readText().then((t) => setRemoteToken(t));
            }}
          >
            Paste
          </button>
          <button
            disabled={!remoteToken.trim()}
            onClick={() => {
              roleRef.current = 'B';
              setRole('B');
              samplesRef.current = [];
              void peerRef.current?.acceptOffer(remoteToken).catch((e) => setStatus(String(e)));
            }}
          >
            Phone B: Accept
          </button>
          <button
            disabled={!remoteToken.trim()}
            onClick={() => {
              void peerRef.current?.applyAnswer(remoteToken).catch((e) => setStatus(String(e)));
            }}
          >
            Phone A: Connect
          </button>
        </div>
      </section>

      <section className="card">
        <h2>3. Synced Player</h2>
        <div className="row">
          <button disabled={!track} onClick={() => broadcastAction('play')}>
            Play
          </button>
          <button disabled={!track} className="ghost" onClick={() => broadcastAction('pause')}>
            Pause
          </button>
          <button
            disabled={!track}
            className="ghost"
            onClick={() => {
              if (roleRef.current === 'B') sendPing();
              checkDrift();
              pushLog('manual sync check');
            }}
          >
            Sync Now
          </button>
        </div>
        <div className="mono">
          {formatTime(currentSec)} / {formatTime(durationSec)}
        </div>
        <input
          type="range"
          min={0}
          max={durationSec || 1}
          step={0.1}
          value={Math.min(currentSec, durationSec || 1)}
          onChange={(e) => broadcastAction('seek', Number(e.target.value))}
        />
        <div className="mono">Bluetooth delay: {manualDelayMs} ms</div>
        <input
          type="range"
          min={-500}
          max={500}
          step={10}
          value={manualDelayMs}
          onChange={(e) => {
            const v = Number(e.target.value);
            manualDelayRef.current = v;
            setManualDelayMs(v);
          }}
        />
      </section>

      <section className="card">
        <h2>Live Telemetry (lock screen test)</h2>
        <div className="mono">
          RTT: {rttMs ?? '-'} ms | Offset: {offsetMs} ms | Drift: {driftMs} ms
          <br />
          Rate: {rate}x | Seq: {seq} | Playing: {String(isPlaying)} | Tab: {visibility}
        </div>
        <ul className="log">
          {logs.map((line, i) => (
            <li key={`${i}-${line}`}>{line}</li>
          ))}
        </ul>
      </section>
    </main>
  );
}
