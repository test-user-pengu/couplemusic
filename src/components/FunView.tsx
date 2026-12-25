import { useEffect, useMemo, useState } from 'react';
import {
  BUILTIN_STICKERS,
  FLIRTY_COMBOS,
  GESTURES,
  QUICK_EMOJIS,
  type GestureId
} from '../fun/gestures';
import { searchGiphy, trendingGiphy, type GiphyItem, type GiphyKind } from '../fun/giphy';
import { GamesPanel, type GamesPanelProps } from './GamesPanel';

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
  pack: string;
  mime: string;
  url: string;
  adult: boolean;
  from: 'you' | 'partner';
}

type FunTab = 'stickers' | 'gifs' | 'notes' | 'games' | 'adult';

interface FunViewProps {
  connected: boolean;
  paired: boolean;
  giphyKey: string;
  adultLocalOn: boolean;
  adultPartnerOn: boolean;
  secrets: DecryptedSecret[];
  memories: DecryptedMemory[];
  stickers: ViewSticker[];
  gamesProps: GamesPanelProps;
  onSendEmoji: (emoji: string) => void;
  onSendGesture: (id: GestureId) => void;
  onSendSecret: (text: string) => void;
  onDeleteSecret: (id: string) => void;
  onAddMemory: (date: string, text: string) => void;
  onDeleteMemory: (id: string) => void;
  onImportStickers: (files: FileList, adult: boolean) => void;
  onImportPack: (file: File, adult: boolean) => void;
  onTapSticker: (sticker: ViewSticker) => void;
  onDeleteSticker: (id: string) => void;
  onToggleAdult: (enabled: boolean) => void;
  onSendGiphy: (url: string, title: string) => void;
  lastReceivedGif: { url: string; title: string } | null;
}

export function FunView(props: FunViewProps) {
  const [subTab, setSubTab] = useState<FunTab>('stickers');
  const [stickerSearch, setStickerSearch] = useState('');
  const [selectedPack, setSelectedPack] = useState('All');
  const [manageMode, setManageMode] = useState(false);

  const [adultSearch, setAdultSearch] = useState('');
  const [adultPack, setAdultPack] = useState('All');
  const [adultManage, setAdultManage] = useState(false);

  const [secretInput, setSecretInput] = useState('');
  const [revealedId, setRevealedId] = useState<string | null>(null);
  const [memoryDate, setMemoryDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [memoryText, setMemoryText] = useState('');

  const [giphyKind, setGiphyKind] = useState<GiphyKind>('stickers');
  const [giphyQuery, setGiphyQuery] = useState('');
  const [giphyResults, setGiphyResults] = useState<GiphyItem[]>([]);
  const [giphyErr, setGiphyErr] = useState('');

  const adultUnlocked = props.adultLocalOn && props.adultPartnerOn;
  const normalStickers = useMemo(() => props.stickers.filter((s) => !s.adult), [props.stickers]);
  const adultStickers = useMemo(() => props.stickers.filter((s) => s.adult), [props.stickers]);

  const normalPacks = useMemo(
    () => ['All', ...Array.from(new Set(normalStickers.map((s) => s.pack || 'Custom')))],
    [normalStickers]
  );
  const adultPacks = useMemo(
    () => ['All', ...Array.from(new Set(adultStickers.map((s) => s.pack || 'Private')))],
    [adultStickers]
  );

  const filteredNormal = useMemo(() => {
    const q = stickerSearch.trim().toLowerCase();
    return normalStickers.filter((s) => {
      if (selectedPack !== 'All' && (s.pack || 'Custom') !== selectedPack) return false;
      if (!q) return true;
      return s.name.toLowerCase().includes(q) || (s.pack || '').toLowerCase().includes(q);
    });
  }, [normalStickers, selectedPack, stickerSearch]);

  const filteredAdult = useMemo(() => {
    const q = adultSearch.trim().toLowerCase();
    return adultStickers.filter((s) => {
      if (adultPack !== 'All' && (s.pack || 'Private') !== adultPack) return false;
      if (!q) return true;
      return s.name.toLowerCase().includes(q) || (s.pack || '').toLowerCase().includes(q);
    });
  }, [adultStickers, adultPack, adultSearch]);

  const runGiphy = async (mode: 'search' | 'trending', kind: GiphyKind = giphyKind) => {
    setGiphyErr('');
    try {
      const items =
        mode === 'trending' || !giphyQuery.trim()
          ? await trendingGiphy(props.giphyKey, kind)
          : await searchGiphy(props.giphyKey, giphyQuery, kind);
      setGiphyResults(items);
    } catch (e) {
      setGiphyErr(e instanceof Error ? e.message : String(e));
    }
  };

  useEffect(() => {
    if (subTab === 'gifs' && props.giphyKey.trim() && giphyResults.length === 0) {
      void runGiphy('trending', giphyKind);
    }
  }, [subTab, props.giphyKey]);

  return (
    <>
      <div className="segmented-tabs">
        {(
          [
            ['stickers', '😍 Stickers'],
            ['gifs', '🎁 GIFs'],
            ['notes', '💌 Notes'],
            ['games', '🎮 Games'],
            ['adult', adultUnlocked ? '🔥 18+ ON' : '🔒 18+']
          ] as Array<[FunTab, string]>
        ).map(([id, label]) => (
          <button
            key={id}
            className={subTab === id ? 'small' : 'ghost small'}
            onClick={() => setSubTab(id)}
          >
            {label}
          </button>
        ))}
      </div>

      {subTab === 'stickers' && (
        <>
          <section className="card">
            <div className="row between">
              <h2>Quick Emojis &amp; Gestures</h2>
            </div>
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
          </section>

          <section className="card">
            <div className="row between">
              <h2>Sticker Picker ({normalStickers.length})</h2>
              <button className="ghost small" onClick={() => setManageMode((v) => !v)}>
                {manageMode ? 'Done' : 'Manage'}
              </button>
            </div>
            <div className="row">
              <label className="file-btn small">
                + Import .wastickers / .zip
                <input
                  type="file"
                  accept=".wastickers,.zip,application/zip"
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    if (f) props.onImportPack(f, false);
                    e.target.value = '';
                  }}
                />
              </label>
              <label className="file-btn ghost small">
                + Add Images
                <input
                  type="file"
                  multiple
                  accept="image/*"
                  onChange={(e) => {
                    if (e.target.files?.length) props.onImportStickers(e.target.files, false);
                    e.target.value = '';
                  }}
                />
              </label>
            </div>
            <input
              type="text"
              placeholder="Search stickers or pack name…"
              value={stickerSearch}
              onChange={(e) => setStickerSearch(e.target.value)}
            />
            {normalPacks.length > 1 && (
              <div className="chip-row">
                {normalPacks.map((p) => (
                  <button
                    key={p}
                    className={selectedPack === p ? 'chip active' : 'chip'}
                    onClick={() => setSelectedPack(p)}
                  >
                    {p}
                  </button>
                ))}
              </div>
            )}
            {filteredNormal.length === 0 ? (
              <p className="muted">Tap a sticker to flash it on both screens. Import a WhatsApp `.wastickers` pack or images to start.</p>
            ) : (
              <div className="wa-sticker-grid">
                {filteredNormal.map((s) => (
                  <div
                    key={s.id}
                    className="wa-sticker-cell"
                    onClick={() => {
                      if (!manageMode) props.onTapSticker(s);
                    }}
                    title={s.name}
                  >
                    <img src={s.url} alt={s.name} loading="lazy" />
                    {manageMode && (
                      <button
                        className="wa-del-btn"
                        onClick={(e) => {
                          e.stopPropagation();
                          props.onDeleteSticker(s.id);
                        }}
                      >
                        ✕
                      </button>
                    )}
                  </div>
                ))}
              </div>
            )}
          </section>
        </>
      )}

      {subTab === 'gifs' && (
        <section className="card">
          <div className="row between">
            <h2>GIPHY (SFW only)</h2>
            <div className="row" style={{ gap: 4 }}>
              <button
                className={giphyKind === 'stickers' ? 'small' : 'ghost small'}
                onClick={() => {
                  setGiphyKind('stickers');
                  if (props.giphyKey.trim()) void runGiphy(giphyQuery.trim() ? 'search' : 'trending', 'stickers');
                }}
              >
                Stickers
              </button>
              <button
                className={giphyKind === 'gifs' ? 'small' : 'ghost small'}
                onClick={() => {
                  setGiphyKind('gifs');
                  if (props.giphyKey.trim()) void runGiphy(giphyQuery.trim() ? 'search' : 'trending', 'gifs');
                }}
              >
                GIFs
              </button>
            </div>
          </div>

          {props.giphyKey.trim() ? (
            <>
              <div className="row" style={{ flexWrap: 'nowrap' }}>
                <input
                  type="text"
                  value={giphyQuery}
                  onChange={(e) => setGiphyQuery(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') void runGiphy('search');
                  }}
                  placeholder={`Search GIPHY ${giphyKind}…`}
                />
                <button className="small" onClick={() => void runGiphy('search')}>
                  Go
                </button>
                <button className="ghost small" onClick={() => void runGiphy('trending')}>
                  Hot
                </button>
              </div>
              {giphyErr && <p className="warn-text">{giphyErr}</p>}
              {props.lastReceivedGif && (
                <div>
                  <div className="mono">Latest shared (Powered by GIPHY)</div>
                  <img
                    src={props.lastReceivedGif.url}
                    alt={props.lastReceivedGif.title}
                    style={{ width: '100%', maxHeight: 170, objectFit: 'contain', borderRadius: 12 }}
                  />
                </div>
              )}
              <div className="gif-grid">
                {giphyResults.map((item) => (
                  <img
                    key={item.id}
                    src={item.previewUrl}
                    alt={item.title}
                    loading="lazy"
                    onClick={() => props.onSendGiphy(item.url, item.title)}
                  />
                ))}
              </div>
              <span className="mono">Powered by GIPHY · Live URLs only (not cached)</span>
            </>
          ) : (
            <p className="muted">
              Optional &amp; free (100 searches/hr). Paste your public GIPHY API key in <strong>More → GIPHY</strong> to enable live GIF &amp; sticker search.
            </p>
          )}
        </section>
      )}

      {subTab === 'notes' && (
        <>
          <section className="card">
            <h2>Hold-to-Reveal Secret Messages</h2>
            {!props.paired && (
              <p className="warn-text">Pair both phones first to encrypt &amp; send secrets end-to-end.</p>
            )}
            <div className="row" style={{ flexWrap: 'nowrap' }}>
              <input
                type="text"
                value={secretInput}
                onChange={(e) => setSecretInput(e.target.value)}
                placeholder="Write a secret message…"
              />
              <button
                className="small"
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
                className="small"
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
        </>
      )}

      {subTab === 'games' && <GamesPanel {...props.gamesProps} />}

      {subTab === 'adult' && (
        <section className="card">
          <h2>Private 18+ Section (Consenting Adults)</h2>
          <p className="muted">
            Off by default. Unlocks only while <strong>both</strong> phones switch it ON. Either can turn it OFF immediately.
            Imported `.wastickers` packs stay strictly in encrypted IndexedDB &amp; travel E2E phone-to-phone only — never GIPHY, never GitHub, never Gallery.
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
                <h3>Private Stickers ({adultStickers.length})</h3>
                <button className="ghost small" onClick={() => setAdultManage((v) => !v)}>
                  {adultManage ? 'Done' : 'Manage'}
                </button>
              </div>
              <div className="row">
                <label className="file-btn small">
                  + Import .wastickers / .zip
                  <input
                    type="file"
                    accept=".wastickers,.zip,application/zip"
                    onChange={(e) => {
                      const f = e.target.files?.[0];
                      if (f) props.onImportPack(f, true);
                      e.target.value = '';
                    }}
                  />
                </label>
                <label className="file-btn ghost small">
                  + Add Files
                  <input
                    type="file"
                    multiple
                    accept="image/*,.gif,.webp"
                    onChange={(e) => {
                      if (e.target.files?.length) props.onImportStickers(e.target.files, true);
                      e.target.value = '';
                    }}
                  />
                </label>
              </div>
              <input
                type="text"
                placeholder="Search private stickers or pack…"
                value={adultSearch}
                onChange={(e) => setAdultSearch(e.target.value)}
              />
              {adultPacks.length > 1 && (
                <div className="chip-row">
                  {adultPacks.map((p) => (
                    <button
                      key={p}
                      className={adultPack === p ? 'chip active' : 'chip'}
                      onClick={() => setAdultPack(p)}
                    >
                      {p}
                    </button>
                  ))}
                </div>
              )}
              <div className="wa-sticker-grid">
                {filteredAdult.map((s) => (
                  <div
                    key={s.id}
                    className="wa-sticker-cell"
                    onClick={() => {
                      if (!adultManage) props.onTapSticker(s);
                    }}
                    title={s.name}
                  >
                    <img src={s.url} alt="" loading="lazy" />
                    {adultManage && (
                      <button
                        className="wa-del-btn"
                        onClick={(e) => {
                          e.stopPropagation();
                          props.onDeleteSticker(s.id);
                        }}
                      >
                        ✕
                      </button>
                    )}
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
      )}
    </>
  );
}
