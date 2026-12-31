import { useMemo, useState } from 'react';
import type { TrackMeta } from '../library/db';
import { fuzzySearchTracks } from '../library/search';
import type { TransferProgress } from '../transfer/transferManager';
import { MarqueeText } from './MarqueeText';

const PAGE_SIZE = 120;

interface LibraryViewProps {
  tracks: TrackMeta[];
  currentHash: string | null;
  connected: boolean;
  statusText: string;
  transfer: TransferProgress | null;
  onImportFiles: (files: File[]) => void;
  onPlayTrack: (hash: string) => void;
  onPlayNext: (hash: string) => void;
  onAddToPlaylist: (hash: string) => void;
  onDeleteTrack: (hash: string) => void;
  onCleanDuplicates: () => void;
  onDownloadTrack: (hash: string) => void;
  onDownloadAll: (missingHashes: string[], totalBytes: number) => void;
}

export function LibraryView(props: LibraryViewProps) {
  const [query, setQuery] = useState('');
  const [visibleLimit, setVisibleLimit] = useState(PAGE_SIZE);
  const [manageMode, setManageMode] = useState(false);
  const [flashBtn, setFlashBtn] = useState<string | null>(null);
  const [toast, setToast] = useState('');

  const triggerBtnFeedback = (key: string, msg: string) => {
    setFlashBtn(key);
    setToast(msg);
    if (typeof navigator.vibrate === 'function') navigator.vibrate(25);
    window.setTimeout(() => setFlashBtn((cur) => (cur === key ? null : cur)), 1000);
    window.setTimeout(() => setToast((cur) => (cur === msg ? '' : cur)), 1300);
  };

  const filtered = useMemo(
    () => fuzzySearchTracks(props.tracks, query),
    [props.tracks, query]
  );

  const shown = filtered.slice(0, visibleLimit);
  const missing = props.tracks.filter((t) => !t.hasLocalBlob && t.partnerHas);
  const missingBytes = missing.reduce((sum, t) => sum + t.size, 0);

  return (
    <section className="card">
      <div className="row between">
        <h2>Shared Library ({props.tracks.length})</h2>
        <div className="row" style={{ gap: 6 }}>
          {props.tracks.length > 0 && (
            <button
              className={manageMode ? 'small tap-btn' : 'ghost small tap-btn'}
              onClick={() => setManageMode((v) => !v)}
            >
              {manageMode ? 'Done' : 'Manage'}
            </button>
          )}
          <label className="file-btn small">
            + Import Songs
            <input
              type="file"
              multiple
              accept="audio/*,.mp3,.m4a,.flac"
              onChange={(e) => {
                const selected = e.target.files ? Array.from(e.target.files) : [];
                e.target.value = '';
                if (selected.length > 0) props.onImportFiles(selected);
              }}
            />
          </label>
        </div>
      </div>

      <div className="row" style={{ flexWrap: 'nowrap' }}>
        <input
          type="text"
          placeholder="Search song, artist, album (typos & partial OK)…"
          value={query}
          onChange={(e) => {
            setQuery(e.target.value);
            setVisibleLimit(PAGE_SIZE);
          }}
        />
        {query && (
          <button className="ghost small" onClick={() => setQuery('')} title="Clear search">
            ✕
          </button>
        )}
      </div>

      {manageMode && props.tracks.length > 1 && (
        <button
          className="ghost small tap-btn"
          onClick={props.onCleanDuplicates}
        >
          🧹 Remove Exact Duplicates (safe check)
        </button>
      )}

      {query.trim() && (
        <span className="mono">{filtered.length} match(es) for “{query.trim()}”</span>
      )}

      {window.location.hostname.endsWith('.lhr.life') && (
        <p className="warn-text">
          Temp preview URL: each new tunnel link has separate browser storage. Use the permanent GitHub Pages URL so your library stays saved.
        </p>
      )}

      {missing.length > 0 && (
        <div className="row between">
          <span className="muted">
            {missing.length} song(s) only on partner ({(missingBytes / 1024 / 1024).toFixed(1)} MB)
          </span>
          <button
            className="ghost small"
            disabled={!props.connected || Boolean(props.transfer)}
            onClick={() => props.onDownloadAll(missing.map((m) => m.hash), missingBytes)}
          >
            Download All
          </button>
        </div>
      )}

      {props.statusText && /import|saved|failed|low/i.test(props.statusText) && (
        <div className="mono">{props.statusText}</div>
      )}

      {props.transfer && (
        <div>
          <div className="mono">
            {props.transfer.direction === 'recv' ? 'Downloading' : 'Sending'}: {props.transfer.percent}%
          </div>
          <div className="progress-bar">
            <div style={{ width: `${props.transfer.percent}%` }} />
          </div>
        </div>
      )}

      {filtered.length === 0 ? (
        <p className="muted">
          {query.trim()
            ? 'No matching songs found — try fewer letters.'
            : 'No songs yet. Import MP3, M4A, or FLAC files — duplicates merge by SHA-256.'}
        </p>
      ) : (
        <>
          {shown.map((t) => {
            const unavailable = !t.hasLocalBlob && !props.connected;
            return (
              <div
                key={t.hash}
                className={`track-item ${t.hash === props.currentHash ? 'active' : ''}`}
              >
                <div className="track-thumb">
                  {t.coverDataUrl ? <img src={t.coverDataUrl} alt="" /> : '🎵'}
                </div>
                <div className="track-meta">
                  <MarqueeText text={t.title} className="track-title" />
                  <MarqueeText
                    text={`${t.artist} · ${t.addedBy} · ${(t.size / 1024 / 1024).toFixed(1)} MB · ${
                      t.hasLocalBlob ? 'Ready' : unavailable ? 'Unavailable (offline)' : 'On partner'
                    }`}
                    className="track-sub"
                  />
                </div>
                <div className="row" style={{ gap: 4 }}>
                  {manageMode ? (
                    <button
                      className="danger small tap-btn"
                      onClick={() => {
                        if (window.confirm(`Delete "${t.title}" from this device’s library?`)) {
                          props.onDeleteTrack(t.hash);
                          triggerBtnFeedback(`del:${t.hash}`, '🗑 Deleted from library');
                        }
                      }}
                      title="Delete song"
                    >
                      🗑
                    </button>
                  ) : (
                    <>
                      {!t.hasLocalBlob && t.partnerHas && (
                        <button
                          className="ghost small"
                          disabled={!props.connected}
                          onClick={() => props.onDownloadTrack(t.hash)}
                          title="Download from partner"
                        >
                          ⬇
                        </button>
                      )}
                      <button
                        className={`ghost small tap-btn ${flashBtn === `next:${t.hash}` ? 'tapped' : ''}`}
                        disabled={unavailable}
                        onClick={() => {
                          props.onPlayNext(t.hash);
                          triggerBtnFeedback(`next:${t.hash}`, `⏭ Playing next: ${t.title.slice(0, 22)}`);
                        }}
                        title="Play next"
                      >
                        {flashBtn === `next:${t.hash}` ? '✓' : '⏭'}
                      </button>
                      <button
                        className={`ghost small tap-btn ${flashBtn === `queue:${t.hash}` ? 'tapped' : ''}`}
                        disabled={unavailable}
                        onClick={() => {
                          props.onAddToPlaylist(t.hash);
                          triggerBtnFeedback(`queue:${t.hash}`, `＋ Added to queue: ${t.title.slice(0, 22)}`);
                        }}
                        title="Add to queue"
                      >
                        {flashBtn === `queue:${t.hash}` ? '✓' : '＋'}
                      </button>
                      <button
                        className="small tap-btn"
                        disabled={unavailable}
                        onClick={() => {
                          triggerBtnFeedback(`play:${t.hash}`, `▶ ${t.title.slice(0, 22)}`);
                          props.onPlayTrack(t.hash);
                        }}
                        title="Play now"
                      >
                        ▶
                      </button>
                    </>
                  )}
                </div>
              </div>
            );
          })}
          {filtered.length > visibleLimit && (
            <button
              className="ghost small"
              onClick={() => setVisibleLimit((n) => n + PAGE_SIZE)}
            >
              Show more ({filtered.length - visibleLimit} remaining)
            </button>
          )}
        </>
      )}
      {toast && <div className="mini-toast">{toast}</div>}
    </section>
  );
}
