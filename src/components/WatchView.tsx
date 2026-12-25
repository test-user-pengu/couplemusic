import { useEffect, useMemo, useRef, useState } from 'react';
import { QUICK_EMOJIS } from '../fun/gestures';
import { parseVideoSource } from '../watch/mediaSource';
import type { WatchQueueItem, YouTubeSyncState } from '../watch/youtube';

interface YTPlayer {
  loadVideoById(videoId: string, startSeconds?: number): void;
  cueVideoById(videoId: string, startSeconds?: number): void;
  playVideo(): void;
  pauseVideo(): void;
  seekTo(seconds: number, allowSeekAhead?: boolean): void;
  getCurrentTime(): number;
  getPlayerState(): number;
  destroy(): void;
}

declare global {
  interface Window {
    YT?: {
      Player: new (
        el: HTMLElement | string,
        opts: {
          videoId?: string;
          playerVars?: Record<string, string | number>;
          events?: {
            onReady?: () => void;
            onStateChange?: (e: { data: number }) => void;
            onError?: (e: { data: number }) => void;
          };
        }
      ) => YTPlayer;
      PlayerState: { PLAYING: number; PAUSED: number; BUFFERING: number; ENDED: number };
    };
    onYouTubeIframeAPIReady?: () => void;
  }
}

let ytApiPromise: Promise<void> | null = null;

function loadYouTubeApi(): Promise<void> {
  if (window.YT?.Player) return Promise.resolve();
  if (ytApiPromise) return ytApiPromise;
  ytApiPromise = new Promise((resolve) => {
    const prev = window.onYouTubeIframeAPIReady;
    window.onYouTubeIframeAPIReady = () => {
      prev?.();
      resolve();
    };
    const tag = document.createElement('script');
    tag.src = 'https://www.youtube.com/iframe_api';
    tag.async = true;
    document.head.appendChild(tag);
  });
  return ytApiPromise;
}

interface WatchViewProps {
  connected: boolean;
  syncState: YouTubeSyncState | null;
  queue: WatchQueueItem[];
  sharedNow: () => number;
  onBroadcastAction: (action: YouTubeSyncState['action'], sourceKey: string, posSec: number) => void;
  onAddQueue: (item: WatchQueueItem) => void;
  onRemoveQueue: (idx: number) => void;
  onSendChat: (text: string) => void;
  onSendEmoji: (emoji: string) => void;
  onPauseMusic: () => void;
}

export function WatchView(props: WatchViewProps) {
  const ytContainerRef = useRef<HTMLDivElement | null>(null);
  const ytPlayerRef = useRef<YTPlayer | null>(null);
  const directVideoRef = useRef<HTMLVideoElement | null>(null);
  const ytReadyRef = useRef(false);
  const applyingRemoteRef = useRef(false);
  const loadedKeyRef = useRef('');
  const latestStateRef = useRef<YouTubeSyncState | null>(null);
  const sharedNowRef = useRef(props.sharedNow);
  const onBroadcastRef = useRef(props.onBroadcastAction);

  const [urlInput, setUrlInput] = useState('');
  const [labelInput, setLabelInput] = useState('');
  const [chatInput, setChatInput] = useState('');
  const [err, setErr] = useState('');
  const [driftText, setDriftText] = useState('');

  sharedNowRef.current = props.sharedNow;
  onBroadcastRef.current = props.onBroadcastAction;
  latestStateRef.current = props.syncState;

  const activeSource = useMemo(
    () => (props.syncState?.videoId ? parseVideoSource(props.syncState.videoId) : null),
    [props.syncState?.videoId]
  );

  const applyYouTubeState = (state: YouTubeSyncState) => {
    const player = ytPlayerRef.current;
    if (!player || !ytReadyRef.current || !state.videoId) return;

    setErr('');
    applyingRemoteRef.current = true;
    const clearGuard = (ms = 600) => window.setTimeout(() => { applyingRemoteRef.current = false; }, ms);

    const changed = loadedKeyRef.current !== state.videoId;
    if (changed) {
      loadedKeyRef.current = state.videoId;
      if (state.action === 'play') {
        props.onPauseMusic();
        player.loadVideoById(state.videoId, Math.max(0, state.positionSec));
      } else {
        player.cueVideoById(state.videoId, Math.max(0, state.positionSec));
      }
      clearGuard(1200);
      return;
    }

    if (state.action === 'load') {
      player.cueVideoById(state.videoId, Math.max(0, state.positionSec));
      clearGuard();
      return;
    }
    if (state.action === 'pause') {
      player.pauseVideo();
      if (Math.abs(player.getCurrentTime() - state.positionSec) > 1) {
        player.seekTo(Math.max(0, state.positionSec), true);
      }
      clearGuard();
      return;
    }
    if (state.action === 'seek') {
      player.seekTo(Math.max(0, state.positionSec), true);
      clearGuard();
      return;
    }

    props.onPauseMusic();
    const elapsedSec = Math.max(0, (sharedNowRef.current() - state.targetSharedTimeMs) / 1000);
    const target = Math.max(0, state.positionSec + elapsedSec);
    if (Math.abs(player.getCurrentTime() - target) > 1.2) {
      player.seekTo(target, true);
    }
    player.playVideo();
    clearGuard();
  };

  const applyDirectVideoState = (state: YouTubeSyncState) => {
    const v = directVideoRef.current;
    if (!v) return;
    applyingRemoteRef.current = true;
    const clearGuard = () => window.setTimeout(() => { applyingRemoteRef.current = false; }, 500);

    if (loadedKeyRef.current !== state.videoId) {
      loadedKeyRef.current = state.videoId;
    }

    if (state.action === 'pause') {
      v.pause();
      if (v.readyState >= 1 && Math.abs(v.currentTime - state.positionSec) > 0.8) {
        v.currentTime = Math.max(0, state.positionSec);
      }
      clearGuard();
      return;
    }
    if (state.action === 'seek') {
      if (v.readyState >= 1) v.currentTime = Math.max(0, state.positionSec);
      clearGuard();
      return;
    }
    if (state.action === 'play') {
      props.onPauseMusic();
      const elapsedSec = Math.max(0, (sharedNowRef.current() - state.targetSharedTimeMs) / 1000);
      const target = Math.max(0, state.positionSec + elapsedSec);
      const start = () => {
        if (Math.abs(v.currentTime - target) > 0.8) v.currentTime = target;
        void v.play().catch(() => setErr('Tap Play once inside the video player.'));
        clearGuard();
      };
      if (v.readyState >= 1) start();
      else v.addEventListener('loadedmetadata', start, { once: true });
      return;
    }
    clearGuard();
  };

  // Mount/destroy YouTube IFrame API only while active source is YouTube.
  useEffect(() => {
    if (activeSource?.kind !== 'youtube') return;
    let cancelled = false;
    void loadYouTubeApi().then(() => {
      if (cancelled || !ytContainerRef.current || !window.YT) return;
      const host = document.createElement('div');
      ytContainerRef.current.innerHTML = '';
      ytContainerRef.current.appendChild(host);

      const player = new window.YT.Player(host, {
        playerVars: { playsinline: 1, rel: 0, modestbranding: 1 },
        events: {
          onReady: () => {
            ytReadyRef.current = true;
            if (latestStateRef.current?.videoId) {
              applyYouTubeState(latestStateRef.current);
            }
          },
          onStateChange: (e) => {
            if (applyingRemoteRef.current || !loadedKeyRef.current) return;
            const YTState = window.YT?.PlayerState;
            if (!YTState) return;
            const pos = player.getCurrentTime() || 0;
            if (e.data === YTState.PLAYING) {
              props.onPauseMusic();
              onBroadcastRef.current('play', loadedKeyRef.current, pos);
            } else if (e.data === YTState.PAUSED) {
              onBroadcastRef.current('pause', loadedKeyRef.current, pos);
            }
          },
          onError: (e) => {
            if (e.data === 101 || e.data === 150) {
              setErr('Owner blocked embedded playback on YouTube — try another upload.');
            } else {
              setErr(`YouTube player error (${e.data}).`);
            }
          }
        }
      });
      ytPlayerRef.current = player;
    });

    return () => {
      cancelled = true;
      ytReadyRef.current = false;
      loadedKeyRef.current = '';
      ytPlayerRef.current?.destroy();
      ytPlayerRef.current = null;
    };
  }, [activeSource?.kind]);

  // Apply remote/local sync state updates
  useEffect(() => {
    if (!props.syncState || !activeSource) return;
    if (activeSource.kind === 'youtube') applyYouTubeState(props.syncState);
    else if (activeSource.kind === 'direct') applyDirectVideoState(props.syncState);
    else {
      loadedKeyRef.current = props.syncState.videoId;
      props.onPauseMusic();
    }
  }, [props.syncState]);

  // Drift correction loop for YouTube & direct HTML5 video
  useEffect(() => {
    const timer = window.setInterval(() => {
      const st = latestStateRef.current;
      if (!st || st.action !== 'play' || applyingRemoteRef.current) return;
      const src = parseVideoSource(st.videoId);
      if (!src || !src.fullSync) return;

      const expected = st.positionSec + (sharedNowRef.current() - st.targetSharedTimeMs) / 1000;
      if (src.kind === 'youtube' && ytPlayerRef.current && ytReadyRef.current) {
        const actual = ytPlayerRef.current.getCurrentTime() || 0;
        const diff = expected - actual;
        setDriftText(`${Math.round(diff * 1000)} ms`);
        if (Math.abs(diff) > 1.8) {
          applyingRemoteRef.current = true;
          ytPlayerRef.current.seekTo(Math.max(0, expected), true);
          window.setTimeout(() => { applyingRemoteRef.current = false; }, 600);
        }
      } else if (src.kind === 'direct' && directVideoRef.current && !directVideoRef.current.paused) {
        const actual = directVideoRef.current.currentTime || 0;
        const diff = expected - actual;
        setDriftText(`${Math.round(diff * 1000)} ms`);
        if (Math.abs(diff) > 1.0) {
          applyingRemoteRef.current = true;
          directVideoRef.current.currentTime = Math.max(0, expected);
          window.setTimeout(() => { applyingRemoteRef.current = false; }, 500);
        }
      }
    }, 3000);
    return () => window.clearInterval(timer);
  }, []);

  const handleLoad = (autoPlay: boolean) => {
    const parsed = parseVideoSource(urlInput);
    if (!parsed) {
      setErr('Paste a valid HTTPS video link (YouTube, Vimeo, Dailymotion, .mp4/.webm, or any site).');
      return;
    }
    setErr('');
    setDriftText('');
    if (autoPlay) props.onPauseMusic();
    props.onBroadcastAction(autoPlay ? 'play' : 'load', parsed.sourceKey, parsed.startSec);
    setUrlInput('');
  };

  const handleAddQueue = () => {
    const parsed = parseVideoSource(urlInput);
    if (!parsed) {
      setErr('Paste a valid HTTPS video link first.');
      return;
    }
    setErr('');
    props.onAddQueue({
      videoId: parsed.sourceKey,
      label: labelInput.trim() || parsed.label,
      addedBy: 'you',
      addedAt: Date.now()
    });
    setUrlInput('');
    setLabelInput('');
  };

  const submitChat = () => {
    const clean = chatInput.trim();
    if (!clean) return;
    props.onSendChat(clean);
    setChatInput('');
  };

  const currentTime = () => {
    if (activeSource?.kind === 'youtube') return ytPlayerRef.current?.getCurrentTime() ?? 0;
    if (activeSource?.kind === 'direct') return directVideoRef.current?.currentTime ?? 0;
    return 0;
  };

  return (
    <>
      <section className="card">
        <h2>Watch Together (Any Link)</h2>
        <div className="yt-frame">
          {!activeSource && (
            <div style={{ display: 'flex', height: '100%', alignItems: 'center', justifyContent: 'center', padding: 14, textAlign: 'center' }}>
              <span className="muted">Paste a YouTube, Vimeo, Dailymotion, .mp4/.webm, or any HTTPS video link below.</span>
            </div>
          )}
          {activeSource?.kind === 'youtube' && <div ref={ytContainerRef} className="yt-inner" />}
          {activeSource?.kind === 'direct' && (
            <video
              ref={directVideoRef}
              src={activeSource.embedUrl}
              controls
              playsInline
              className="yt-inner"
              style={{ objectFit: 'contain', background: '#000' }}
              onPlay={() => {
                if (!applyingRemoteRef.current) {
                  props.onPauseMusic();
                  props.onBroadcastAction('play', activeSource.sourceKey, directVideoRef.current?.currentTime ?? 0);
                }
              }}
              onPause={() => {
                if (!applyingRemoteRef.current) {
                  props.onBroadcastAction('pause', activeSource.sourceKey, directVideoRef.current?.currentTime ?? 0);
                }
              }}
              onSeeked={() => {
                if (!applyingRemoteRef.current) {
                  props.onBroadcastAction('seek', activeSource.sourceKey, directVideoRef.current?.currentTime ?? 0);
                }
              }}
            />
          )}
          {(activeSource?.kind === 'vimeo' ||
            activeSource?.kind === 'dailymotion' ||
            activeSource?.kind === 'embed') && (
            <iframe
              src={activeSource.embedUrl}
              title={activeSource.label}
              className="yt-inner"
              allow="autoplay; fullscreen; picture-in-picture; encrypted-media"
              sandbox="allow-scripts allow-same-origin allow-presentation allow-popups"
              referrerPolicy="no-referrer"
            />
          )}
        </div>

        {activeSource && !activeSource.fullSync && (
          <div className="row between">
            <span className="warn-text" style={{ flex: 1 }}>
              Opened on both phones. Browser rules block auto play/pause sync inside third-party websites — press Play together. If blank, that site blocks embedding.
            </span>
            {activeSource.embedUrl && (
              <a
                href={activeSource.sourceKey}
                target="_blank"
                rel="noopener noreferrer"
                className="file-btn ghost small"
                style={{ textDecoration: 'none' }}
              >
                Open ↗
              </a>
            )}
          </div>
        )}
        {err && <p className="warn-text">{err}</p>}

        <div className="row" style={{ flexWrap: 'nowrap' }}>
          <input
            type="text"
            placeholder="Paste any video link (YouTube, Vimeo, .mp4, etc.)…"
            value={urlInput}
            onChange={(e) => setUrlInput(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') handleLoad(true);
            }}
          />
          <button className="small" onClick={() => handleLoad(true)}>
            Watch
          </button>
        </div>

        <div className="row" style={{ flexWrap: 'nowrap' }}>
          <input
            type="text"
            placeholder="Optional title for Watch Queue…"
            value={labelInput}
            onChange={(e) => setLabelInput(e.target.value)}
          />
          <button className="ghost small" onClick={handleAddQueue}>
            + Queue
          </button>
        </div>

        {activeSource?.fullSync && (
          <div className="row between">
            <div className="row">
              <button
                className="small"
                onClick={() => props.onBroadcastAction('play', activeSource.sourceKey, currentTime())}
              >
                ▶ Play
              </button>
              <button
                className="ghost small"
                onClick={() => props.onBroadcastAction('pause', activeSource.sourceKey, currentTime())}
              >
                ⏸ Pause
              </button>
              <button
                className="ghost small"
                onClick={() => props.onBroadcastAction('seek', activeSource.sourceKey, currentTime())}
              >
                Sync Now
              </button>
            </div>
            <span className="mono">{driftText ? `Drift: ${driftText}` : props.connected ? 'Full sync' : 'Offline'}</span>
          </div>
        )}

        <div className="row" style={{ flexWrap: 'nowrap' }}>
          <input
            type="text"
            placeholder="React while watching…"
            value={chatInput}
            maxLength={140}
            onChange={(e) => setChatInput(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') submitChat();
            }}
          />
          <button className="small" disabled={!chatInput.trim()} onClick={submitChat}>
            Send
          </button>
        </div>
        <div className="row">
          {QUICK_EMOJIS.slice(0, 6).map((em) => (
            <button key={em} className="ghost small" onClick={() => props.onSendEmoji(em)}>
              {em}
            </button>
          ))}
        </div>
      </section>

      <section className="card">
        <h2>Watch Queue ({props.queue.length})</h2>
        {props.queue.length === 0 ? (
          <p className="muted">
            Full auto-sync works on <strong>YouTube</strong> and direct <strong>.mp4 / .webm</strong> links. Other websites open together in a sandboxed frame (manual play/pause).
          </p>
        ) : (
          props.queue.map((item, idx) => (
            <div key={`${item.videoId}-${idx}`} className="track-item">
              <div
                className="track-meta"
                style={{ cursor: 'pointer' }}
                onClick={() => {
                  props.onPauseMusic();
                  props.onBroadcastAction('play', item.videoId, 0);
                }}
              >
                <div className="track-title">{item.label}</div>
                <div className="track-sub">{item.addedBy}</div>
              </div>
              <button className="ghost small" onClick={() => props.onRemoveQueue(idx)}>
                ✕
              </button>
            </div>
          ))
        )}
      </section>
    </>
  );
}
