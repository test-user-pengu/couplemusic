import { useState } from 'react';
import type { PeerRole } from '../connection/peerClient';
import {
  C4_COLS,
  DARES_ADULT,
  DARES_SFW,
  MOST_LIKELY_ADULT,
  MOST_LIKELY_PROMPTS,
  parseBulkTodPrompts,
  resolveRps,
  rollLoveDice,
  THIS_OR_THAT,
  THIS_OR_THAT_ADULT,
  TRUTHS_ADULT,
  TRUTHS_SFW,
  type C4State,
  type LoveDiceRoll,
  type MemoryGameState,
  type RpsChoice,
  type TttState
} from '../games/gameLogic';
import { DoodleGame, type DoodleSegment } from './DoodleGame';
import type { FlashChatMessage } from './ChatFlashOverlay';

type GameKind = 'ttt' | 'c4' | 'doodle' | 'memory' | 'rps' | 'tod' | 'tot' | 'likely' | 'dice';

export interface TodCard {
  kind: 'Truth' | 'Dare';
  text: string;
  spicy: boolean;
  forPlayer?: 'A' | 'B';
  custom?: boolean;
}

export interface CustomTodPrompt {
  id: string;
  kind: 'Truth' | 'Dare';
  text: string;
}

export interface ActivePunishment {
  from: 'you' | 'partner';
  game: string;
  text: string;
}

export interface GamesPanelProps {
  role: PeerRole;
  connected: boolean;
  adultUnlocked: boolean;
  activePunishment: ActivePunishment | null;
  onSendPunishment: (game: string, text: string) => void;
  onPunishmentDone: () => void;
  ttt: TttState;
  c4: C4State;
  memory: MemoryGameState;
  rpsMyPick: RpsChoice | null;
  rpsPartnerPick: RpsChoice | null;
  rpsScore: { a: number; b: number };
  todCard: TodCard | null;
  totIdx: number;
  totMyPick: 'a' | 'b' | null;
  totPartnerPick: 'a' | 'b' | null;
  totMatches: number;
  likelyIdx: number;
  likelyMyPick: 'A' | 'B' | null;
  likelyPartnerPick: 'A' | 'B' | null;
  doodleWord: string;
  doodleIsDrawer: boolean;
  doodleLastGuess: { text: string; correct: boolean } | null;
  doodleIncomingSeg: DoodleSegment | null;
  doodleClearTick: number;
  diceRoll: LoveDiceRoll | null;
  todTurn: 'A' | 'B';
  todScore: { a: number; b: number };
  customTod: CustomTodPrompt[];
  onDiceRoll: (roll: LoveDiceRoll) => void;
  onTodResult: (completed: boolean) => void;
  onAddCustomTod: (items: Array<{ kind: 'Truth' | 'Dare'; text: string }>) => void;
  onRemoveCustomTod: (id: string) => void;
  chatHistory: FlashChatMessage[];
  onSendChat: (text: string) => void;
  onTttMove: (index: number) => void;
  onTttReset: () => void;
  onC4Drop: (col: number) => void;
  onC4Reset: () => void;
  onMemoryFlip: (idx: number) => void;
  onMemoryReset: () => void;
  onRpsPick: (choice: RpsChoice) => void;
  onRpsReset: () => void;
  onTodDraw: (card: TodCard) => void;
  onTotPick: (pick: 'a' | 'b') => void;
  onTotNext: () => void;
  onLikelyPick: (pick: 'A' | 'B') => void;
  onLikelyNext: () => void;
  onDoodleSeg: (seg: DoodleSegment) => void;
  onDoodleClear: () => void;
  onDoodleStart: (word: string) => void;
  onDoodleGuess: (guess: string) => void;
}

const RPS_EMOJI: Record<RpsChoice, string> = {
  rock: '🪨',
  paper: '📄',
  scissors: '✂️'
};

export function GamesPanel(props: GamesPanelProps) {
  const [game, setGame] = useState<GameKind>('ttt');
  const [spicyMode, setSpicyMode] = useState(false);
  const [seenTod, setSeenTod] = useState<Record<string, number[]>>({});
  const [customTruthText, setCustomTruthText] = useState('');
  const [customDareText, setCustomDareText] = useState('');
  const [punishText, setPunishText] = useState('');
  const [gameChatInput, setGameChatInput] = useState('');
  const useSpicy = props.adultUnlocked && spicyMode;
  const myMark = props.role === 'A' ? '♥' : '★';
  const isMyTurn = props.ttt.turn === props.role && !props.ttt.winner;
  const isC4Turn = props.c4.turn === props.role && !props.c4.winner;
  const isMemTurn = props.memory.turn === props.role && props.memory.matched.length < props.memory.cards.length;

  const rpsRevealed = Boolean(props.rpsMyPick && props.rpsPartnerPick);
  const rpsWinner = rpsRevealed
    ? resolveRps(
        props.role === 'A' ? props.rpsMyPick! : props.rpsPartnerPick!,
        props.role === 'A' ? props.rpsPartnerPick! : props.rpsMyPick!
      )
    : null;

  const totPool = useSpicy ? THIS_OR_THAT_ADULT : THIS_OR_THAT;
  const totQ = totPool[props.totIdx % totPool.length];
  const totRevealed = Boolean(props.totMyPick && props.totPartnerPick);

  const likelyPool = useSpicy ? MOST_LIKELY_ADULT : MOST_LIKELY_PROMPTS;
  const likelyPrompt = likelyPool[props.likelyIdx % likelyPool.length];
  const likelyRevealed = Boolean(props.likelyMyPick && props.likelyPartnerPick);

  const memDone = props.memory.matched.length === props.memory.cards.length;
  const memWinner =
    memDone && props.memory.scoreA !== props.memory.scoreB
      ? props.memory.scoreA > props.memory.scoreB
        ? 'A'
        : 'B'
      : null;

  const wonCurrentGame: string | null =
    game === 'ttt' && props.ttt.winner === props.role
      ? 'Tic Tac Toe'
      : game === 'c4' && props.c4.winner === props.role
        ? 'Connect 4'
        : game === 'rps' && rpsWinner === props.role
          ? 'RPS'
          : game === 'memory' && memWinner === props.role
            ? 'Memory Match'
            : null;

  const drawTod = (kind: 'Truth' | 'Dare', spicy: boolean) => {
    const key = `${kind}-${spicy ? '18' : 'sfw'}`;
    const customPool = spicy
      ? props.customTod.filter((c) => c.kind === kind).map((c) => c.text)
      : [];
    const basePool =
      kind === 'Truth'
        ? spicy
          ? TRUTHS_ADULT
          : TRUTHS_SFW
        : spicy
          ? DARES_ADULT
          : DARES_SFW;
    const pool = [...customPool, ...basePool];
    const used = seenTod[key] ?? [];
    const remaining = pool.map((_, i) => i).filter((i) => !used.includes(i));
    const fresh = remaining.length > 0 ? remaining : pool.map((_, i) => i);
    const pickIdx = fresh[Math.floor(Math.random() * fresh.length)];
    const nextUsed = remaining.length > 0 ? [...used, pickIdx] : [pickIdx];
    setSeenTod((prev) => ({ ...prev, [key]: nextUsed }));
    props.onTodDraw({
      kind,
      text: pool[pickIdx],
      spicy,
      forPlayer: props.todTurn,
      custom: pickIdx < customPool.length
    });
  };

  return (
    <section className="card">
      <div className="row between">
        <h2>Couple Games (8)</h2>
        <span className="mono">{props.connected ? 'Live sync' : 'Solo preview'}</span>
      </div>

      <div className="chip-row">
        {(
          [
            ['ttt', 'Tic Tac Toe'],
            ['c4', 'Connect 4'],
            ['doodle', 'Doodle'],
            ['memory', 'Memory'],
            ['rps', 'RPS'],
            ['tod', 'Truth/Dare'],
            ['tot', 'This/That'],
            ['likely', 'Most Likely'],
            ...(props.adultUnlocked ? ([['dice', '🔥 Love Dice']] as Array<[GameKind, string]>) : [])
          ] as Array<[GameKind, string]>
        ).map(([id, label]) => (
          <button
            key={id}
            className={game === id ? 'chip active' : 'chip'}
            onClick={() => setGame(id)}
          >
            {label}
          </button>
        ))}
      </div>

      {game === 'ttt' && (
        <>
          <div className="row between">
            <span className="muted">
              You: <strong>{myMark}</strong> ·{' '}
              {props.ttt.winner === 'draw'
                ? 'Draw!'
                : props.ttt.winner
                  ? props.ttt.winner === props.role
                    ? 'You won! 🎉'
                    : 'Partner won! 💗'
                  : isMyTurn
                    ? 'Your turn'
                    : 'Partner’s turn…'}
            </span>
            <span className="mono">♥ {props.ttt.scoreA} – {props.ttt.scoreB} ★</span>
          </div>
          <div className="ttt-grid">
            {props.ttt.board.map((cell, i) => (
              <button
                key={i}
                className={`ttt-cell ${cell === 'A' ? 'mark-a' : cell === 'B' ? 'mark-b' : ''}`}
                disabled={Boolean(cell) || !isMyTurn}
                onClick={() => props.onTttMove(i)}
              >
                {cell === 'A' ? '♥' : cell === 'B' ? '★' : ''}
              </button>
            ))}
          </div>
          <button className="ghost small" onClick={props.onTttReset}>
            New Round
          </button>
        </>
      )}

      {game === 'c4' && (
        <>
          <div className="row between">
            <span className="muted">
              {props.c4.winner === 'draw'
                ? 'Draw!'
                : props.c4.winner
                  ? props.c4.winner === props.role
                    ? 'You won! 🎉'
                    : 'Partner won! 💗'
                  : isC4Turn
                    ? `Your turn (${props.role === 'A' ? '💗' : '⭐'}) — tap column`
                    : 'Partner’s turn…'}
            </span>
            <span className="mono">💗 {props.c4.scoreA} – {props.c4.scoreB} ⭐</span>
          </div>
          <div className="c4-grid">
            {props.c4.board.map((cell, i) => {
              const col = i % C4_COLS;
              return (
                <button
                  key={i}
                  className={`c4-cell ${cell === 'A' ? 'disc-a' : cell === 'B' ? 'disc-b' : ''}`}
                  disabled={!isC4Turn}
                  onClick={() => props.onC4Drop(col)}
                  aria-label={`Column ${col + 1}`}
                />
              );
            })}
          </div>
          <button className="ghost small" onClick={props.onC4Reset}>
            New Round
          </button>
        </>
      )}

      {game === 'doodle' && (
        <DoodleGame
          secretWord={props.doodleWord}
          isDrawer={props.doodleIsDrawer}
          lastGuess={props.doodleLastGuess}
          incomingSeg={props.doodleIncomingSeg}
          clearTick={props.doodleClearTick}
          onSendSegment={props.onDoodleSeg}
          onClear={props.onDoodleClear}
          onStartRound={props.onDoodleStart}
          onSubmitGuess={props.onDoodleGuess}
        />
      )}

      {game === 'memory' && (
        <>
          <div className="row between">
            <span className="muted">
              {props.memory.matched.length === props.memory.cards.length
                ? 'All matched! 🎉'
                : isMemTurn
                  ? 'Your turn — flip 2 cards'
                  : 'Partner’s turn…'}
            </span>
            <span className="mono">A {props.memory.scoreA} – {props.memory.scoreB} B</span>
          </div>
          <div className="mem-grid">
            {props.memory.cards.map((sym, i) => {
              const isOpen = props.memory.matched.includes(i) || props.memory.flipped.includes(i);
              return (
                <button
                  key={i}
                  className={`mem-cell ${isOpen ? 'open' : ''}`}
                  disabled={isOpen || !isMemTurn || props.memory.flipped.length >= 2}
                  onClick={() => props.onMemoryFlip(i)}
                >
                  {isOpen ? sym : '💌'}
                </button>
              );
            })}
          </div>
          <button className="ghost small" onClick={props.onMemoryReset}>
            Shuffle New Deck
          </button>
        </>
      )}

      {game === 'rps' && (
        <>
          <div className="row between">
            <span className="muted">Pick secretly — reveals when both choose!</span>
            <span className="mono">A {props.rpsScore.a} – {props.rpsScore.b} B</span>
          </div>
          <div className="row" style={{ justifyContent: 'center' }}>
            {(['rock', 'paper', 'scissors'] as RpsChoice[]).map((c) => (
              <button
                key={c}
                className={props.rpsMyPick === c ? '' : 'ghost'}
                disabled={Boolean(props.rpsMyPick) && !rpsRevealed}
                onClick={() => props.onRpsPick(c)}
              >
                {RPS_EMOJI[c]} {c}
              </button>
            ))}
          </div>
          <div className="safety-box" style={{ fontSize: '0.95rem' }}>
            {rpsRevealed
              ? `You ${RPS_EMOJI[props.rpsMyPick!]} vs Partner ${RPS_EMOJI[props.rpsPartnerPick!]} · ${
                  rpsWinner === 'draw'
                    ? 'Draw!'
                    : rpsWinner === props.role
                      ? 'You win! 🎉'
                      : 'Partner wins! 💗'
                }`
              : props.rpsMyPick
                ? `Locked ${RPS_EMOJI[props.rpsMyPick]} — waiting for partner…`
                : props.rpsPartnerPick
                  ? 'Partner picked! Your turn…'
                  : 'Make your move'}
          </div>
          {rpsRevealed && (
            <button className="ghost small" onClick={props.onRpsReset}>
              Play Again
            </button>
          )}
        </>
      )}

      {game === 'tod' && (
        <>
          <div className="row between">
            <span className="muted">
              Turn: <strong>{props.todTurn === props.role ? 'Your turn' : 'Partner’s turn'}</strong>
            </span>
            <span className="mono">♥ {props.todScore.a} – {props.todScore.b} ★</span>
          </div>

          <div className="row between">
            <span className="mono">
              Deck: {props.adultUnlocked && spicyMode ? '18+ Bold' : 'Sweet'} ({props.customTod.length} custom)
            </span>
            {props.adultUnlocked && (
              <button
                className={spicyMode ? 'danger small' : 'ghost small'}
                onClick={() => setSpicyMode((v) => !v)}
              >
                {spicyMode ? '🔥 18+ ON' : '🔥 18+ Mode'}
              </button>
            )}
          </div>

          <div className="tod-card-stage">
            {props.todCard ? (
              <div className={`tod-card ${props.todCard.spicy ? 'spicy' : ''}`} key={`${props.todCard.kind}-${props.todCard.text}`}>
                <div className="tod-badge">
                  {props.todCard.spicy ? '🔥 18+ ' : '💗 '}
                  {props.todCard.kind.toUpperCase()}
                  {props.todCard.custom ? ' · CUSTOM' : ''}
                </div>
                <div className="tod-text">{props.todCard.text}</div>
                <div className="mono">
                  For: {props.todCard.forPlayer === props.role ? 'You' : props.todCard.forPlayer ? 'Partner' : 'Either'}
                </div>
              </div>
            ) : (
              <div className="tod-card">
                <div className="tod-badge">💗 READY</div>
                <div className="tod-text">Tap Truth or Dare below to draw a card!</div>
              </div>
            )}
          </div>

          <div className="row" style={{ flexWrap: 'nowrap' }}>
            <button style={{ flex: 1 }} onClick={() => drawTod('Truth', useSpicy)}>
              💭 Draw Truth
            </button>
            <button style={{ flex: 1 }} className={useSpicy ? 'danger' : ''} onClick={() => drawTod('Dare', useSpicy)}>
              ✨ Draw Dare
            </button>
          </div>

          {props.todCard && (
            <div className="row" style={{ flexWrap: 'nowrap' }}>
              <button style={{ flex: 1 }} className="small" onClick={() => props.onTodResult(true)}>
                ✅ Done (+1)
              </button>
              <button style={{ flex: 1 }} className="ghost small" onClick={() => props.onTodResult(false)}>
                ⏭ Skip Turn
              </button>
            </div>
          )}

          {props.adultUnlocked && (
            <details style={{ marginTop: 4 }}>
              <summary className="muted" style={{ cursor: 'pointer' }}>
                + Add your own private prompts ({props.customTod.length})
              </summary>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 10, marginTop: 8 }}>
                <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                  <strong style={{ fontSize: '0.82rem', color: 'var(--accent)' }}>Add Truths</strong>
                  <textarea
                    placeholder="Paste one truth per line (1., -, • automatically stripped)…"
                    value={customTruthText}
                    onChange={(e) => setCustomTruthText(e.target.value)}
                  />
                  <button
                    className="small"
                    disabled={!customTruthText.trim()}
                    onClick={() => {
                      const parsed = parseBulkTodPrompts(customTruthText, 'Truth').map((p) => ({
                        kind: 'Truth' as const,
                        text: p.text
                      }));
                      if (parsed.length > 0) props.onAddCustomTod(parsed);
                      setCustomTruthText('');
                    }}
                  >
                    + Add {parseBulkTodPrompts(customTruthText, 'Truth').length || ''} Truth(s)
                  </button>
                </div>

                <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                  <strong style={{ fontSize: '0.82rem', color: 'var(--accent)' }}>Add Dares</strong>
                  <textarea
                    placeholder="Paste one dare per line (1., -, • automatically stripped)…"
                    value={customDareText}
                    onChange={(e) => setCustomDareText(e.target.value)}
                  />
                  <button
                    className="danger small"
                    disabled={!customDareText.trim()}
                    onClick={() => {
                      const parsed = parseBulkTodPrompts(customDareText, 'Dare').map((p) => ({
                        kind: 'Dare' as const,
                        text: p.text
                      }));
                      if (parsed.length > 0) props.onAddCustomTod(parsed);
                      setCustomDareText('');
                    }}
                  >
                    + Add {parseBulkTodPrompts(customDareText, 'Dare').length || ''} Dare(s)
                  </button>
                </div>

                <span className="mono">Saved only in your private IndexedDB &amp; synced E2E P2P (never on GitHub).</span>
                {props.customTod.map((c) => (
                  <div key={c.id} className="track-item">
                    <div className="track-meta">
                      <div className="track-sub" style={{ whiteSpace: 'normal' }}>
                        <strong>{c.kind}:</strong> {c.text}
                      </div>
                    </div>
                    <button className="ghost small" onClick={() => props.onRemoveCustomTod(c.id)}>
                      ✕
                    </button>
                  </div>
                ))}
              </div>
            </details>
          )}
        </>
      )}

      {game === 'tot' && (
        <>
          <div className="row between">
            <span className="muted">Do you pick the same one?</span>
            <div className="row" style={{ gap: 6 }}>
              {props.adultUnlocked && (
                <button className={useSpicy ? 'danger small' : 'ghost small'} onClick={() => setSpicyMode((v) => !v)}>
                  {useSpicy ? '🔥 Spicy ON' : '🔥 Spicy'}
                </button>
              )}
              <span className="mono">💞 {props.totMatches}</span>
            </div>
          </div>
          <div className="row" style={{ flexWrap: 'nowrap' }}>
            <button
              style={{ flex: 1 }}
              className={props.totMyPick === 'a' ? '' : 'ghost'}
              onClick={() => props.onTotPick('a')}
            >
              {totQ.a}
            </button>
            <button
              style={{ flex: 1 }}
              className={props.totMyPick === 'b' ? '' : 'ghost'}
              onClick={() => props.onTotPick('b')}
            >
              {totQ.b}
            </button>
          </div>
          <div className="safety-box" style={{ fontSize: '0.9rem', fontFamily: 'inherit', letterSpacing: 0 }}>
            {totRevealed
              ? props.totMyPick === props.totPartnerPick
                ? `💞 MATCH! Both chose ${props.totMyPick === 'a' ? totQ.a : totQ.b}`
                : `You: ${props.totMyPick === 'a' ? totQ.a : totQ.b} · Partner: ${props.totPartnerPick === 'a' ? totQ.a : totQ.b}`
              : props.totMyPick
                ? 'Locked — waiting for partner…'
                : props.totPartnerPick
                  ? 'Partner picked! Your turn…'
                  : 'Pick one!'}
          </div>
          <button className="ghost small" onClick={props.onTotNext}>
            Next Question →
          </button>
        </>
      )}

      {game === 'likely' && (
        <>
          {props.adultUnlocked && (
            <div className="row" style={{ justifyContent: 'flex-end' }}>
              <button className={useSpicy ? 'danger small' : 'ghost small'} onClick={() => setSpicyMode((v) => !v)}>
                {useSpicy ? '🔥 Spicy Deck ON' : '🔥 Switch to Spicy'}
              </button>
            </div>
          )}
          <div className="safety-box" style={{ fontSize: '0.94rem', fontFamily: 'inherit', letterSpacing: 0 }}>
            {likelyPrompt}
          </div>
          <div className="row" style={{ flexWrap: 'nowrap' }}>
            <button
              style={{ flex: 1 }}
              className={props.likelyMyPick === 'A' ? '' : 'ghost'}
              onClick={() => props.onLikelyPick('A')}
            >
              {props.role === 'A' ? 'Me 🙋' : 'Partner 💗'}
            </button>
            <button
              style={{ flex: 1 }}
              className={props.likelyMyPick === 'B' ? '' : 'ghost'}
              onClick={() => props.onLikelyPick('B')}
            >
              {props.role === 'B' ? 'Me 🙋' : 'Partner 💗'}
            </button>
          </div>
          <p className="muted" style={{ textAlign: 'center' }}>
            {likelyRevealed
              ? props.likelyMyPick === props.likelyPartnerPick
                ? `💞 You both agree: ${props.likelyMyPick === props.role ? 'You!' : 'Partner!'}`
                : 'You voted differently! 😂'
              : props.likelyMyPick
                ? 'Vote locked — waiting for partner…'
                : props.likelyPartnerPick
                  ? 'Partner voted! Your turn…'
                  : 'Vote secretly!'}
          </p>
          <button className="ghost small" onClick={props.onLikelyNext}>
            Next Prompt →
          </button>
        </>
      )}

      {game === 'dice' && props.adultUnlocked && (
        <>
          <p className="muted" style={{ textAlign: 'center' }}>
            Private 18+ Love Dice — roll together! Only visible while both phones have 18+ ON.
          </p>
          <div className="safety-box" style={{ fontSize: '1.05rem', fontFamily: 'inherit', letterSpacing: 0 }}>
            {props.diceRoll
              ? `🔥 ${props.diceRoll.action} · ${props.diceRoll.spot} · ${props.diceRoll.time}`
              : 'Tap Roll to spin the dice'}
          </div>
          <button onClick={() => props.onDiceRoll(rollLoveDice())}>
            🎲 Roll Love Dice
          </button>
        </>
      )}
      {props.activePunishment && (
        <div className="tod-card spicy" style={{ minHeight: 'auto', padding: '12px' }}>
          <div className="tod-badge">
            🏆 {props.activePunishment.game.toUpperCase()} PUNISHMENT ·{' '}
            {props.activePunishment.from === 'partner' ? 'FOR YOU' : 'SENT TO PARTNER'}
          </div>
          <div className="tod-text" style={{ fontSize: '0.94rem' }}>
            {props.activePunishment.text}
          </div>
          <button className="small" onClick={props.onPunishmentDone}>
            {props.activePunishment.from === 'partner' ? '✅ Done!' : 'Clear'}
          </button>
        </div>
      )}

      {wonCurrentGame && !props.activePunishment && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 6, padding: 10, borderRadius: 12, border: '1px dashed var(--accent)', background: 'rgba(255, 92, 147, 0.08)' }}>
          <span style={{ fontSize: '0.82rem', fontWeight: 700, color: 'var(--accent)' }}>
            🏆 You won {wonCurrentGame}! Assign a task / punishment:
          </span>
          <div className="row" style={{ flexWrap: 'nowrap' }}>
            <input
              type="text"
              placeholder="Write loser’s punishment or dare…"
              value={punishText}
              onChange={(e) => setPunishText(e.target.value)}
            />
            <button
              className="danger small"
              disabled={!punishText.trim()}
              onClick={() => {
                props.onSendPunishment(wonCurrentGame, punishText.trim());
                setPunishText('');
              }}
            >
              Send
            </button>
          </div>
        </div>
      )}

      <div style={{ borderTop: '1px solid var(--border)', paddingTop: 10, display: 'flex', flexDirection: 'column', gap: 6 }}>
        <span className="mono">Game Chat {props.connected ? '' : '(offline)'}</span>
        <div className="row" style={{ flexWrap: 'nowrap' }}>
          <input
            type="text"
            placeholder="Chat while playing…"
            value={gameChatInput}
            maxLength={140}
            onChange={(e) => setGameChatInput(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && gameChatInput.trim()) {
                props.onSendChat(gameChatInput.trim());
                setGameChatInput('');
              }
            }}
          />
          <button
            className="small"
            disabled={!gameChatInput.trim()}
            onClick={() => {
              props.onSendChat(gameChatInput.trim());
              setGameChatInput('');
            }}
          >
            Send
          </button>
        </div>
        {props.chatHistory.length > 0 && (
          <div className="chat-history">
            {props.chatHistory.filter((m) => m.text).slice(0, 5).map((m) => (
              <div key={m.id} className="chat-history-line">
                <strong>{m.from === 'partner' ? 'Partner' : 'You'}:</strong> {m.text}
              </div>
            ))}
          </div>
        )}
      </div>
    </section>
  );
}
