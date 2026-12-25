import { useRef, useState, type PointerEvent } from 'react';
import type { PlaylistState, TrackMeta } from '../library/db';
import { MarqueeText } from './MarqueeText';

interface PlaylistViewProps {
  playlist: PlaylistState;
  tracksByHash: Map<string, TrackMeta>;
  onSelectIndex: (idx: number) => void;
  onMove: (from: number, to: number) => void;
  onRemove: (idx: number) => void;
  onClearAll: () => void;
  onToggleShuffle: () => void;
  onCycleRepeat: () => void;
}

export function PlaylistView(props: PlaylistViewProps) {
  const { playlist } = props;
  const listRef = useRef<HTMLDivElement | null>(null);
  const [dragFrom, setDragFrom] = useState<number | null>(null);
  const [dragOver, setDragOver] = useState<number | null>(null);

  const findIndexAtY = (clientY: number): number | null => {
    const container = listRef.current;
    if (!container) return null;
    const rows = Array.from(container.querySelectorAll<HTMLElement>('[data-queue-idx]'));
    for (const row of rows) {
      const rect = row.getBoundingClientRect();
      if (clientY >= rect.top && clientY <= rect.bottom) {
        return Number(row.dataset.queueIdx);
      }
    }
    if (rows.length === 0) return null;
    const first = rows[0].getBoundingClientRect();
    if (clientY < first.top) return 0;
    return rows.length - 1;
  };

  const onHandleDown = (e: PointerEvent<HTMLButtonElement>, idx: number) => {
    e.preventDefault();
    e.stopPropagation();
    e.currentTarget.setPointerCapture(e.pointerId);
    setDragFrom(idx);
    setDragOver(idx);
    if (typeof navigator.vibrate === 'function') navigator.vibrate(15);
  };

  const onHandleMove = (e: PointerEvent<HTMLButtonElement>) => {
    if (dragFrom === null) return;
    const hit = findIndexAtY(e.clientY);
    if (hit !== null && hit !== dragOver) {
      setDragOver(hit);
    }
  };

  const finishDrag = () => {
    if (dragFrom !== null && dragOver !== null && dragFrom !== dragOver) {
      props.onMove(dragFrom, dragOver);
    }
    setDragFrom(null);
    setDragOver(null);
  };

  return (
    <section className="card">
      <div className="row between">
        <h2>Queue ({playlist.trackHashes.length})</h2>
        <div className="row" style={{ gap: 6 }}>
          <button
            className={playlist.shuffle ? 'small tap-btn' : 'ghost small tap-btn'}
            onClick={props.onToggleShuffle}
          >
            Shuffle {playlist.shuffle ? 'ON' : 'OFF'}
          </button>
          <button
            className={playlist.repeat !== 'off' ? 'small tap-btn' : 'ghost small tap-btn'}
            onClick={props.onCycleRepeat}
          >
            Repeat: {playlist.repeat}
          </button>
          {playlist.trackHashes.length > 0 && (
            <button
              className="ghost small tap-btn"
              onClick={() => {
                if (window.confirm('Clear all songs from the queue?')) props.onClearAll();
              }}
            >
              Clear
            </button>
          )}
        </div>
      </div>

      {playlist.trackHashes.length === 0 ? (
        <p className="muted">Queue is empty. Tap ＋ or ⏭ on any song in Library.</p>
      ) : (
        <>
          <span className="mono">Drag the ☰ handle on the left to reorder · tap song to play</span>
          <div ref={listRef} className="queue-list">
            {playlist.trackHashes.map((hash, idx) => {
              const track = props.tracksByHash.get(hash);
              const active = idx === playlist.currentIndex;
              const isDragging = dragFrom === idx;
              const isTarget = dragOver === idx && dragFrom !== null && dragFrom !== idx;
              return (
                <div
                  key={`${hash}-${idx}`}
                  data-queue-idx={idx}
                  className={`track-item ${active ? 'active' : ''} ${isDragging ? 'dragging' : ''} ${
                    isTarget ? 'drop-target' : ''
                  }`}
                >
                  <button
                    type="button"
                    className="drag-handle"
                    aria-label="Drag to reorder"
                    onPointerDown={(e) => onHandleDown(e, idx)}
                    onPointerMove={onHandleMove}
                    onPointerUp={finishDrag}
                    onPointerCancel={finishDrag}
                  >
                    <span />
                    <span />
                    <span />
                  </button>
                  <div
                    className="track-meta"
                    onClick={() => props.onSelectIndex(idx)}
                    style={{ cursor: 'pointer' }}
                  >
                    <MarqueeText
                      text={`${idx + 1}. ${track?.title ?? `Missing track (${hash.slice(0, 8)})`}`}
                      className="track-title"
                    />
                    <MarqueeText
                      text={
                        track
                          ? `${track.artist} · ${track.hasLocalBlob ? 'Ready' : 'Partner copy'}`
                          : 'Unavailable'
                      }
                      className="track-sub"
                    />
                  </div>
                  <button
                    className="ghost small tap-btn"
                    onClick={() => props.onRemove(idx)}
                    title="Remove from queue"
                  >
                    ✕
                  </button>
                </div>
              );
            })}
          </div>
        </>
      )}
    </section>
  );
}
