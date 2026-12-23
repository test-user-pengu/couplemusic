import { useEffect, useState } from 'react';
import {
  BUILTIN_STICKERS,
  FLIRTY_COMBOS,
  GESTURES,
  QUICK_EMOJIS,
  type GestureId
} from '../fun/gestures';
import { searchGiphy, type GiphyItem } from '../fun/giphy';

export interface DecryptedSecret {
  id: string;
  from: 'you' | 'partner';
  text: string;
  createdAt: number;
}

export interface DecryptedMemory {
  id: string;
  date: string;
  text: string;
  createdAt: number;
}

export interface ViewSticker {
  id: string;
  name: string;
  mime: string;
  url: string;
  adult: boolean;
  from: 'you' | 'partner';
}

interface FunViewProps {
  connected: boolean;
  paired: boolean;
  giphyKey: string;
  adultLocalOn: boolean;
  adultPartnerOn: boolean;
  secrets: DecryptedSecret[];
  memories: DecryptedMemory[];
  stickers: ViewSticker[];
  onSendEmoji: (emoji: string) => void;
  onSendGesture: (id: GestureId) => void;
  onSendSecret: (text: string) => void;
  onDeleteSecret: (id: string) => void;
  onAddMemory: (date: string, text: string) => void;
  onDeleteMemory: (id: string) => void;
  onImportSticker: (file: File, adult: boolean) => void;
  onDeleteSticker: (id: string) => void;
  onToggleAdult: (enabled: boolean) => void;
  onSendGiphy: (url: string, title: string) => void;
  lastReceivedGif: { url: string; title: string } | null;
}

export function FunView(props: FunViewProps) {
  const [secretInput, setSecretInput] = useState('');
  const [revealedId, setRevealedId] = useState<string | null>(null);
  const [memoryDate, setMemoryDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [memoryText, setMemoryText] = useState('');
  const [giphyQuery, setGiphyQuery] = useState('cute love');
  const [giphyResults, setGiphyResults] = useState<GiphyItem[]>([]);
  const [giphyErr, setGiphyErr] = useState('');

  const adultUnlocked = props.adultLocalOn && props.adultPartnerOn;
  const normalStickers = props.stickers.filter((s) => !s.adult);
  const adultStickers = props.stickers.filter((s) => s.adult);

  useEffect(() => {
    setRevealedId(null);
  }, [adultUnlocked]);

  return (
    <>
      <section className="card">
        <h2>Expressions &amp; Stickers</h2>
        <div className="row">
          {QUICK_EMOJIS.map((em) => (
            <button key={em} className="ghost small" onClick={() => props.onSendEmoji(em)}>
              {em}
            </button>
          ))}
        </div>
        <div className="row">
          {GESTURES.map((g) => (
            <button key={g.id} className="small" onClick={() => props.onSendGesture(g.id)}>
              {g.emoji} {g.label}
            </button>
          ))}
        </div>
        <div className="row">
          {BUILTIN_STICKERS.map((s) => (
            <button key={s.id} className="ghost small" onClick={() => props.onSendEmoji(s.emoji)}>
              {s.emoji} {s.label}
            </button>
          ))}
        </div>

        <div className="row between" style={{ marginTop: 4 }}>
          <h3>Imported Stickers (metadata stripped)</h3>
          <label className="file-btn ghost small">
            + Add Sticker
            <input
              type="file"
              accept="image/*"
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) props.onImportSticker(f, false);
                e.target.value = '';
              }}
            />
          </label>
        </div>
        {normalStickers.length > 0 && (
          <div className="sticker-grid">
            {normalStickers.map((s) => (
              <div key={s.id} className="sticker-card">
                <img src={s.url} alt={s.name} />
                <div className="row between" style={{ width: '100%' }}>
                  <span className="mono">{s.from}</span>
                  <button className="ghost small" onClick={() => props.onDeleteSticker(s.id)}>
                    🗑
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      <section className="card">
        <h2>Hold-to-Reveal Secret Messages</h2>
        {!props.paired && (
          <p className="warn-text">Pair both phones first to encrypt &amp; send secrets end-to-end.</p>
        )}
        <div className="row">
          <input
            type="text"
            value={secretInput}
            onChange={(e) => setSecretInput(e.target.value)}
            placeholder="Write a secret message…"
          />
          <button
            disabled={!secretInput.trim()}
            onClick={() => {
              props.onSendSecret(secretInput.trim());
              setSecretInput('');
            }}
          >
            Send
          </button>
        </div>
        {props.secrets.map((m) => (
          <div
            key={m.id}
            className="secret-pill"
            onPointerDown={() => setRevealedId(m.id)}
            onPointerUp={() => setRevealedId(null)}
            onPointerLeave={() => setRevealedId(null)}
            onPointerCancel={() => setRevealedId(null)}
          >
            <div className="row between">
              <span className="mono">{m.from === 'you' ? 'You' : 'Partner'} · Hold to reveal</span>
              <button
                className="ghost small"
                onPointerDown={(e) => e.stopPropagation()}
                onClick={(e) => {
                  e.stopPropagation();
                  props.onDeleteSecret(m.id);
                }}
              >
                Delete both
              </button>
            </div>
            <div style={{ marginTop: 6, filter: revealedId === m.id ? 'none' : 'blur(7px)' }}>
              {revealedId === m.id ? m.text : '••••••••••••••'}
            </div>
          </div>
        ))}
      </section>

      <section className="card">
        <h2>Saved Memories</h2>
        <div className="row">
          <input type="date" value={memoryDate} onChange={(e) => setMemoryDate(e.target.value)} />
          <input
            type="text"
            placeholder="A moment to remember…"
            value={memoryText}
            onChange={(e) => setMemoryText(e.target.value)}
          />
          <button
            disabled={!memoryText.trim()}
            onClick={() => {
              props.onAddMemory(memoryDate, memoryText.trim());
              setMemoryText('');
            }}
          >
            Save
          </button>
        </div>
        {props.memories.map((m) => (
          <div key={m.id} className="track-item">
            <div className="track-meta">
              <div className="track-title">{m.date}</div>
              <div className="track-sub" style={{ whiteSpace: 'normal' }}>{m.text}</div>
            </div>
            <button className="ghost small" onClick={() => props.onDeleteMemory(m.id)}>
              ✕
            </button>
          </div>
        ))}
      </section>

      <section className="card">
        <h2>GIPHY GIFs (optional, never used for 18+)</h2>
        {props.giphyKey.trim() ? (
          <>
            <div className="row">
              <input
                type="text"
                value={giphyQuery}
                onChange={(e) => setGiphyQuery(e.target.value)}
                placeholder="Search GIPHY…"
              />
              <button
                className="small"
                onClick={() => {
                  setGiphyErr('');
                  void searchGiphy(props.giphyKey, giphyQuery)
                    .then(setGiphyResults)
                    .catch((e) => setGiphyErr(String(e)));
                }}
              >
                Search
              </button>
            </div>
            {giphyErr && <p className="warn-text">{giphyErr}</p>}
            {props.lastReceivedGif && (
              <div>
                <div className="mono">Latest shared GIF (Powered by GIPHY)</div>
                <img
                  src={props.lastReceivedGif.url}
                  alt={props.lastReceivedGif.title}
                  style={{ width: '100%', maxHeight: 180, objectFit: 'contain', borderRadius: 12 }}
                />
              </div>
            )}
            <div className="gif-grid">
              {giphyResults.map((item) => (
                <img
                  key={item.id}
                  src={item.previewUrl}
                  alt={item.title}
                  onClick={() => props.onSendGiphy(item.url, item.title)}
                />
              ))}
            </div>
            <span className="mono">Powered by GIPHY</span>
          </>
        ) : (
          <p className="muted">Disabled. Add your public GIPHY client key in Settings to enable GIF search.</p>
        )}
      </section>

      <section className="card">
        <h2>Private 18+ Section (Consenting Adults)</h2>
        <p className="muted">
          Off by default. Unlocks only while <strong>both</strong> phones switch it ON. Either can turn it OFF immediately.
          Encrypted P2P only — never sent to GIPHY or any server, never saved to phone gallery.
        </p>
        <div className="toggle-row">
          <span>
            You: <strong>{props.adultLocalOn ? 'ON' : 'OFF'}</strong> · Partner:{' '}
            <strong>{props.adultPartnerOn ? 'ON' : 'OFF'}</strong>
          </span>
          <button
            className={props.adultLocalOn ? 'danger small' : 'small'}
            onClick={() => props.onToggleAdult(!props.adultLocalOn)}
          >
            {props.adultLocalOn ? 'Turn OFF Now' : 'Turn ON'}
          </button>
        </div>

        {adultUnlocked ? (
          <>
            <div className="row">
              {FLIRTY_COMBOS.map((combo) => (
                <button key={combo} className="ghost small" onClick={() => props.onSendEmoji(combo)}>
                  {combo}
                </button>
              ))}
            </div>
            <div className="row between">
              <h3>Private Stickers / GIFs</h3>
              <label className="file-btn small">
                + Import Private
                <input
                  type="file"
                  accept="image/*,.gif"
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    if (f) props.onImportSticker(f, true);
                    e.target.value = '';
                  }}
                />
              </label>
            </div>
            <div className="sticker-grid">
              {adultStickers.map((s) => (
                <div key={s.id} className="sticker-card">
                  <img src={s.url} alt="" />
                  <div className="row between" style={{ width: '100%' }}>
                    <span className="mono">{s.from}</span>
                    <button className="danger small" onClick={() => props.onDeleteSticker(s.id)}>
                      Delete both
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </>
        ) : (
          <p className="mono">
            Locked ({props.connected ? 'waiting for both toggles ON' : 'connect both phones to unlock'}).
          </p>
        )}
      </section>
    </>
  );
}
