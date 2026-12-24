import { useState } from 'react';
import type { TrackMeta } from '../library/db';
import type { TransferProgress } from '../transfer/transferManager';

interface LibraryViewProps {
  tracks: TrackMeta[];
  currentHash: string | null;
  connected: boolean;
  transfer: TransferProgress | null;
  onImportFiles: (files: FileList | null) => void;
  onPlayTrack: (hash: string) => void;
  onAddToPlaylist: (hash: string) => void;
  onDownloadTrack: (hash: string) => void;
  onDownloadAll: (missingHashes: string[], totalBytes: number) => void;
}

export function LibraryView(props: LibraryViewProps) {
  const [query, setQuery] = useState('');
  const q = query.trim().toLowerCase();

  const filtered = props.tracks.filter((t) => {
    if (!q) return true;
    return (
      t.title.toLowerCase().includes(q) ||
      t.artist.toLowerCase().includes(q) ||
      t.album.toLowerCase().includes(q) ||
      t.addedBy.toLowerCase().includes(q)
    );
  });

  const missing = props.tracks.filter((t) => !t.hasLocalBlob && t.partnerHas);
  const missingBytes = missing.reduce((sum, t) => sum + t.size, 0);

  return (
    <section className="card">
      <div className="row between">
        <h2>Shared Library ({props.tracks.length})</h2>
        <label className="file-btn small">
          + Import Songs
          <input
            type="file"
            multiple
            accept="audio/*,.mp3,.m4a,.flac"
            onChange={(e) => {
              props.onImportFiles(e.target.files);
              e.target.value = '';
            }}
          />
        </label>
      </div>

      <input
        type="text"
        placeholder="Search title, artist, album, who added…"
        value={query}
        onChange={(e) => setQuery(e.target.value)}
      />

      {window.location.hostname.endsWith('.lhr.life') && (
        <p className="warn-text">
          Temp preview URL: each new tunnel link has separate browser storage. Push to GitHub/Cloudflare Pages so your library stays permanently.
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
        <p className="muted">No songs yet. Import MP3, M4A, or FLAC files — duplicates merge by SHA-256.</p>
      ) : (
        filtered.map((t) => {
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
                <div className="track-title">{t.title}</div>
                <div className="track-sub">
                  {t.artist} · {t.addedBy} · {(t.size / 1024 / 1024).toFixed(1)} MB ·{' '}
                  {t.hasLocalBlob ? 'Ready' : unavailable ? 'Unavailable (offline)' : 'On partner'}
                </div>
              </div>
              <div className="row" style={{ gap: 4 }}>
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
                  className="ghost small"
                  disabled={unavailable}
                  onClick={() => props.onAddToPlaylist(t.hash)}
                  title="Add to playlist"
                >
                  ＋
                </button>
                <button
                  className="small"
                  disabled={unavailable}
                  onClick={() => props.onPlayTrack(t.hash)}
                >
                  ▶
                </button>
              </div>
            </div>
          );
        })
      )}
    </section>
  );
}
