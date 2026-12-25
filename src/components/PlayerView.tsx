import { useState } from 'react';
import type { TrackMeta } from '../library/db';
import type { TransferProgress } from '../transfer/transferManager';
import { GESTURES, QUICK_EMOJIS, type GestureId } from '../fun/gestures';
import { HeartVisualizer } from './HeartVisualizer';
import type { FlashChatMessage } from './ChatFlashOverlay';
import { MarqueeText } from './MarqueeText';

interface PlayerViewProps {
  track: TrackMeta | null;
  isPlaying: boolean;
  currentSec: number;
  durationSec: number;
  shuffle: boolean;
  repeat: 'off' | 'all' | 'one';
  manualDelayMs: number;
  rttMs: number | null;
  offsetMs: number;
  driftMs: number;
  rate: number;
  transfer: TransferProgress | null;
  hidePrivateMetadata: boolean;
  connected: boolean;
  calmMode: boolean;
  accentColor: string;
  analyser: AnalyserNode | null;
  chatHistory: FlashChatMessage[];
  queueCount: number;
  onOpenQueue: () => void;
  onSendChat: (text: string) => void;
  onPlayPause: () => void;
  onPrev: () => void;
  onNext: () => void;
  onSeek: (sec: number) => void;
  onToggleShuffle: () => void;
  onCycleRepeat: () => void;
  onDelayChange: (ms: number) => void;
  onSendEmoji: (emoji: string) => void;
  onSendGesture: (id: GestureId) => void;
  onSetDedication: (hash: string, text: string) => void;
}

function fmt(sec: number): string {
  if (!Number.isFinite(sec) || sec < 0) return '0:00';
  const s = Math.floor(sec);
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

export function PlayerView(props: PlayerViewProps) {
  const { track } = props;
  const coverSrc = !props.hidePrivateMetadata ? track?.coverDataUrl : undefined;
  const [chatInput, setChatInput] = useState('');
  const [dragSec, setDragSec] = useState<number | null>(null);

  const displaySec = dragSec ?? props.currentSec;

  const commitSeek = () => {
    if (dragSec === null) return;
    const target = dragSec;
    setDragSec(null);
    props.onSeek(target);
  };

  const submitChat = () => {
    const clean = chatInput.trim();
    if (!clean) return;
    props.onSendChat(clean);
    setChatInput('');
  };

  return (
    <>
      <section className="card">
        <HeartVisualizer
          isPlaying={props.isPlaying}
          calmMode={props.calmMode}
          analyser={props.analyser}
          coverSrc={coverSrc}
          accentColor={props.accentColor}
        />
        <div style={{ textAlign: 'center' }}>
          <div style={{ fontSize: '1.12rem', fontWeight: 700 }}>
            <MarqueeText
              text={track ? (props.hidePrivateMetadata ? 'Private session track' : track.title) : 'No song selected'}
            />
          </div>
          <div className="muted">
            {track
              ? props.hidePrivateMetadata
                ? 'Metadata hidden while 18+ mode is active'
                : `${track.artist}${track.album ? ` · ${track.album}` : ''}`
              : 'Import a song in Library or pick one from Playlist'}
          </div>
          {track?.dedication && !props.hidePrivateMetadata && (
            <p style={{ color: 'var(--accent)', fontSize: '0.82rem', margin: '6px 0 0' }}>
              💌 “{track.dedication}”
            </p>
          )}
        </div>

        {props.transfer && (
          <div>
            <div className="mono">
              {props.transfer.direction === 'recv' ? 'Receiving' : 'Sending'} song… {props.transfer.percent}%
            </div>
            <div className="progress-bar">
              <div style={{ width: `${props.transfer.percent}%` }} />
            </div>
          </div>
        )}

        <div>
          <input
            type="range"
            min={0}
            max={props.durationSec || 1}
            step={0.1}
            value={Math.min(displaySec, props.durationSec || 1)}
            disabled={!track}
            onChange={(e) => setDragSec(Number(e.target.value))}
            onPointerUp={commitSeek}
            onTouchEnd={commitSeek}
            onMouseUp={commitSeek}
            onKeyUp={commitSeek}
          />
          <div className="row between mono">
            <span>{fmt(displaySec)}</span>
            <span>{fmt(props.durationSec)}</span>
          </div>
        </div>

        <div className="row between" style={{ justifyContent: 'center', gap: 6 }}>
          <button
            className={props.shuffle ? 'small tap-btn' : 'ghost small tap-btn'}
            onClick={props.onToggleShuffle}
            title="Shuffle"
          >
            🔀
          </button>
          <button className="ghost small tap-btn" onClick={props.onPrev} disabled={!track} title="Previous">
            ⏮
          </button>
          <button
            className="ghost small tap-btn"
            onClick={() => props.onSeek(Math.max(0, props.currentSec - 5))}
            disabled={!track}
            title="Back 5 seconds"
          >
            -5s
          </button>
          <button onClick={props.onPlayPause} disabled={!track} className="tap-btn" style={{ padding: '11px 18px', fontSize: '0.98rem' }}>
            {props.isPlaying ? '⏸' : '▶'}
          </button>
          <button
            className="ghost small tap-btn"
            onClick={() => props.onSeek(Math.min(props.durationSec || 0, props.currentSec + 5))}
            disabled={!track}
            title="Forward 5 seconds"
          >
            +5s
          </button>
          <button className="ghost small tap-btn" onClick={props.onNext} disabled={!track} title="Next">
            ⏭
          </button>
          <button
            className={props.repeat !== 'off' ? 'small tap-btn' : 'ghost small tap-btn'}
            onClick={props.onCycleRepeat}
            title="Repeat"
          >
            {props.repeat === 'one' ? '🔂' : '🔁'}
          </button>
        </div>

        <div>
          <div className="mono">Bluetooth delay: {props.manualDelayMs} ms</div>
          <input
            type="range"
            min={-500}
            max={500}
            step={10}
            value={props.manualDelayMs}
            onChange={(e) => props.onDelayChange(Number(e.target.value))}
          />
        </div>

        <div className="mono" style={{ textAlign: 'center' }}>
          RTT: {props.rttMs ?? '-'}ms · Offset: {props.offsetMs}ms · Drift: {props.driftMs}ms · {props.rate}x
        </div>

        {track && (
          <div className="row" style={{ flexWrap: 'nowrap' }}>
            <button
              className="ghost small tap-btn"
              style={{ flex: 1 }}
              onClick={() => {
                const note = window.prompt('Dedicate this song (short message):', track.dedication ?? '');
                if (note !== null) props.onSetDedication(track.hash, note.trim());
              }}
            >
              💌 {track.dedication ? 'Edit dedication' : 'Dedicate'}
            </button>
            <button className="ghost small tap-btn" onClick={props.onOpenQueue}>
              📜 Queue ({props.queueCount})
            </button>
          </div>
        )}
      </section>

      <section className="card">
        <h2>Love Chat {props.connected ? '' : '(offline)'}</h2>
        <div className="row" style={{ flexWrap: 'nowrap' }}>
          <input
            type="text"
            placeholder="Flash a cute message on both screens…"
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
        {props.chatHistory.length > 0 && (
          <div className="chat-history">
            {props.chatHistory.slice(0, 6).map((m) => (
              <div key={m.id} className="chat-history-line">
                <strong>{m.from === 'partner' ? 'Partner' : 'You'}:</strong> {m.text}
              </div>
            ))}
          </div>
        )}
      </section>

      <section className="card">
        <h2>Quick Reactions {props.connected ? '' : '(offline)'}</h2>
        <div className="row" style={{ justifyContent: 'space-between' }}>
          {QUICK_EMOJIS.map((em) => (
            <button
              key={em}
              className="ghost small"
              onClick={() => props.onSendEmoji(em)}
              style={{ fontSize: '1.05rem', padding: '6px 9px' }}
            >
              {em}
            </button>
          ))}
        </div>
        <div className="row">
          {GESTURES.map((g) => (
            <button key={g.id} className="ghost small" onClick={() => props.onSendGesture(g.id)}>
              {g.emoji} {g.label}
            </button>
          ))}
        </div>
      </section>
    </>
  );
}
