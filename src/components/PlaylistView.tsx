import type { PlaylistState, TrackMeta } from '../library/db';

interface PlaylistViewProps {
  playlist: PlaylistState;
  tracksByHash: Map<string, TrackMeta>;
  onSelectIndex: (idx: number) => void;
  onMove: (from: number, to: number) => void;
  onRemove: (idx: number) => void;
  onToggleShuffle: () => void;
  onCycleRepeat: () => void;
}

export function PlaylistView(props: PlaylistViewProps) {
  const { playlist } = props;

  return (
    <section className="card">
      <div className="row between">
        <h2>Shared Playlist ({playlist.trackHashes.length})</h2>
        <div className="row">
          <button
            className={playlist.shuffle ? 'small' : 'ghost small'}
            onClick={props.onToggleShuffle}
          >
            Shuffle {playlist.shuffle ? 'ON' : 'OFF'}
          </button>
          <button
            className={playlist.repeat !== 'off' ? 'small' : 'ghost small'}
            onClick={props.onCycleRepeat}
          >
            Repeat: {playlist.repeat}
          </button>
        </div>
      </div>

      {playlist.trackHashes.length === 0 ? (
        <p className="muted">Playlist is empty. Tap ＋ on any song in Library.</p>
      ) : (
        playlist.trackHashes.map((hash, idx) => {
          const track = props.tracksByHash.get(hash);
          const active = idx === playlist.currentIndex;
          return (
            <div key={`${hash}-${idx}`} className={`track-item ${active ? 'active' : ''}`}>
              <div className="track-meta" onClick={() => props.onSelectIndex(idx)} style={{ cursor: 'pointer' }}>
                <div className="track-title">
                  {idx + 1}. {track?.title ?? `Missing track (${hash.slice(0, 8)})`}
                </div>
                <div className="track-sub">
                  {track ? `${track.artist} · ${track.hasLocalBlob ? 'Ready' : 'Partner copy'}` : 'Unavailable'}
                </div>
              </div>
              <div className="row" style={{ gap: 4 }}>
                <button className="ghost small" disabled={idx === 0} onClick={() => props.onMove(idx, idx - 1)}>
                  ↑
                </button>
                <button
                  className="ghost small"
                  disabled={idx === playlist.trackHashes.length - 1}
                  onClick={() => props.onMove(idx, idx + 1)}
                >
                  ↓
                </button>
                <button className="ghost small" onClick={() => props.onRemove(idx)}>
                  ✕
                </button>
              </div>
            </div>
          );
        })
      )}
    </section>
  );
}
