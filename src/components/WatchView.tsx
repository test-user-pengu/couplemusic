import { useEffect, useRef, useState } from 'react';
import { QUICK_EMOJIS } from '../fun/gestures';
import {
  parseYouTubeInput,
  type WatchQueueItem,
  type YouTubeSyncState
} from '../watch/youtube';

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
  onBroadcastAction: (action: YouTubeSyncState['action'], videoId: string, posSec: number) => void;
  onAddQueue: (item: WatchQueueItem) => void;
  onRemoveQueue: (idx: number) => void;
  onSendChat: (text: string) => void;
  onSendEmoji: (emoji: string) => void;
  onPauseMusic: () => void;
}

export function WatchView(props: WatchViewProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const playerRef = useRef<YTPlayer | null>(null);
  const readyRef = useRef(false);
  const applyingRemoteRef = useRef(false);
  const loadedVideoRef = useRef('');
  const latestStateRef = useRef<YouTubeSyncState | null>(null);
  const sharedNowRef = useRef(props.sharedNow);
  const onBroadcastRef = useRef(props.onBroadcastAction);

  const [urlInput, setUrlInput] = useState('');
  const [labelInput, setLabelInput] = useState('');
  const [chatInput, setChatInput] = useState('');
  const [ytErr, setYtErr] = useState('');
  const [driftText, setDriftText] = useState('');

  sharedNowRef.current = props.sharedNow;
  onBroadcastRef.current = props.onBroadcastAction;
  latestStateRef.current = props.syncState;

  const applyStateToPlayer = (state: YouTubeSyncState) => {
    const player = playerRef.current;
    if (!player || !readyRef.current || !state.videoId) return;

    setYtErr('');
    applyingRemoteRef.current = true;
    const clearGuard = (ms = 600) => window.setTimeout(() => { applyingRemoteRef.current = false; }, ms);

    const videoChanged = loadedVideoRef.current !== state.videoId;
    if (videoChanged) {
      loadedVideoRef.current = state.videoId;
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

    // Play
    props.onPauseMusic();
    const elapsedSec = Math.max(0, (sharedNowRef.current() - state.targetSharedTimeMs) / 1000);
    const target = Math.max(0, state.positionSec + elapsedSec);
    if (Math.abs(player.getCurrentTime() - target) > 1.2) {
      player.seekTo(target, true);
    }
    player.playVideo();
    clearGuard();
  };

  useEffect(() => {
    let cancelled = false;
    void loadYouTubeApi().then(() => {
      if (cancelled || !containerRef.current || !window.YT) return;
      const host = document.createElement('div');
      containerRef.current.innerHTML = '';
      containerRef.current.appendChild(host);

      const player = new window.YT.Player(host, {
        playerVars: {
          playsinline: 1,
          rel: 0,
          modestbranding: 1
        },
        events: {
          onReady: () => {
            readyRef.current = true;
            if (latestStateRef.current?.videoId) {
              applyStateToPlayer(latestStateRef.current);
            }
          },
          onStateChange: (e) => {
            if (applyingRemoteRef.current || !loadedVideoRef.current) return;
            const YTState = window.YT?.PlayerState;
            if (!YTState) return;
            const pos = player.getCurrentTime() || 0;
            if (e.data === YTState.PLAYING) {
              props.onPauseMusic();
              onBroadcastRef.current('play', loadedVideoRef.current, pos);
            } else if (e.data === YTState.PAUSED) {
              onBroadcastRef.current('pause', loadedVideoRef.current, pos);
            }
          },
          onError: (e) => {
            if (e.data === 101 || e.data === 150) {
              setYtErr('The video owner blocked embedded playback (try another upload/video).');
            } else {
              setYtErr(`YouTube player error (${e.data}).`);
            }
          }
        }
      });
      playerRef.current = player;
    });

    const driftTimer = window.setInterval(() => {
      const p = playerRef.current;
      const st = latestStateRef.current;
      if (!p || !readyRef.current || !st || st.action !== 'play' || loadedVideoRef.current !== st.videoId) {
        return;
      }
      if (applyingRemoteRef.current) return;
      const expected = st.positionSec + (sharedNowRef.current() - st.targetSharedTimeMs) / 1000;
      const actual = p.getCurrentTime() || 0;
      const diff = expected - actual;
      setDriftText(`${Math.round(diff * 1000)} ms`);
      if (Math.abs(diff) > 1.8) {
        applyingRemoteRef.current = true;
        p.seekTo(Math.max(0, expected), true);
        window.setTimeout(() => { applyingRemoteRef.current = false; }, 600);
      }
    }, 3000);

    return () => {
      cancelled = true;
      window.clearInterval(driftTimer);
      readyRef.current = false;
      playerRef.current?.destroy();
      playerRef.current = null;
    };
  }, []);

  useEffect(() => {
    if (props.syncState) {
      applyStateToPlayer(props.syncState);
    }
  }, [props.syncState]);

  const handleLoad = (autoPlay: boolean) => {
    const parsed = parseYouTubeInput(urlInput);
    if (!parsed) {
      setYtErr('Paste a valid YouTube link or 11-character video ID.');
      return;
    }
    setYtErr('');
    if (autoPlay) props.onPauseMusic();
    props.onBroadcastAction(autoPlay ? 'play' : 'load', parsed.videoId, parsed.startSec);
    setUrlInput('');
  };

  const handleAddQueue = () => {
    const parsed = parseYouTubeInput(urlInput);
    if (!parsed) {
      setYtErr('Paste a valid YouTube link first.');
      return;
    }
    setYtErr('');
    props.onAddQueue({
      videoId: parsed.videoId,
      label: labelInput.trim() || `YouTube (${parsed.videoId})`,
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

  const activeVid = props.syncState?.videoId ?? loadedVideoRef.current;

  return (
    <>
      <section className="card">
        <h2>Watch Together (YouTube)</h2>
        <div className="yt-frame">
          <div ref={containerRef} className="yt-inner" />
        </div>
        {ytErr && <p className="warn-text">{ytErr}</p>}

        <div className="row" style={{ flexWrap: 'nowrap' }}>
          <input
            type="text"
            placeholder="Paste YouTube link or video ID…"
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

        <div className="row between">
          <div className="row">
            <button
              className="small"
              disabled={!activeVid}
              onClick={() =>
                props.onBroadcastAction('play', activeVid, playerRef.current?.getCurrentTime() ?? 0)
              }
            >
              ▶ Play
            </button>
            <button
              className="ghost small"
              disabled={!activeVid}
              onClick={() =>
                props.onBroadcastAction('pause', activeVid, playerRef.current?.getCurrentTime() ?? 0)
              }
            >
              ⏸ Pause
            </button>
            <button
              className="ghost small"
              disabled={!activeVid}
              onClick={() =>
                props.onBroadcastAction('seek', activeVid, playerRef.current?.getCurrentTime() ?? 0)
              }
            >
              Sync Now
            </button>
          </div>
          <span className="mono">{driftText ? `Drift: ${driftText}` : props.connected ? 'Synced' : 'Offline'}</span>
        </div>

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
          <p className="muted">Save videos to watch together here. Note: some copyrighted videos block embedding; YouTube ads are not synced.</p>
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
                <div className="track-sub">{item.addedBy} · {item.videoId}</div>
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
