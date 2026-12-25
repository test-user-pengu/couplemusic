import { useState } from 'react';
import type { PeerRole } from '../connection/peerClient';
import {
  DARES_ADULT,
  DARES_SFW,
  resolveRps,
  THIS_OR_THAT,
  TRUTHS_ADULT,
  TRUTHS_SFW,
  type RpsChoice,
  type TttState
} from '../games/gameLogic';

type GameKind = 'ttt' | 'rps' | 'tod' | 'tot';

export interface TodCard {
  kind: 'Truth' | 'Dare';
  text: string;
  spicy: boolean;
}

export interface GamesPanelProps {
  role: PeerRole;
  connected: boolean;
  adultUnlocked: boolean;
  ttt: TttState;
  rpsMyPick: RpsChoice | null;
  rpsPartnerPick: RpsChoice | null;
  rpsScore: { a: number; b: number };
  todCard: TodCard | null;
  totIdx: number;
  totMyPick: 'a' | 'b' | null;
  totPartnerPick: 'a' | 'b' | null;
  totMatches: number;
  onTttMove: (index: number) => void;
  onTttReset: () => void;
  onRpsPick: (choice: RpsChoice) => void;
  onRpsReset: () => void;
  onTodDraw: (card: TodCard) => void;
  onTotPick: (pick: 'a' | 'b') => void;
  onTotNext: () => void;
}

const RPS_EMOJI: Record<RpsChoice, string> = {
  rock: '🪨',
  paper: '📄',
  scissors: '✂️'
};

export function GamesPanel(props: GamesPanelProps) {
  const [game, setGame] = useState<GameKind>('ttt');
  const myMark = props.role === 'A' ? '♥' : '★';
  const isMyTurn = props.ttt.turn === props.role && !props.ttt.winner;

  const rpsRevealed = Boolean(props.rpsMyPick && props.rpsPartnerPick);
  const rpsWinner = rpsRevealed
    ? resolveRps(
        props.role === 'A' ? props.rpsMyPick! : props.rpsPartnerPick!,
        props.role === 'A' ? props.rpsPartnerPick! : props.rpsMyPick!
      )
    : null;

  const totQ = THIS_OR_THAT[props.totIdx % THIS_OR_THAT.length];
  const totRevealed = Boolean(props.totMyPick && props.totPartnerPick);

  const drawTod = (kind: 'Truth' | 'Dare', spicy: boolean) => {
    const pool =
      kind === 'Truth'
        ? spicy
          ? TRUTHS_ADULT
          : TRUTHS_SFW
        : spicy
          ? DARES_ADULT
          : DARES_SFW;
    const text = pool[Math.floor(Math.random() * pool.length)];
    props.onTodDraw({ kind, text, spicy });
  };

  return (
    <section className="card">
      <div className="row between">
        <h2>Mini Games</h2>
        <span className="mono">{props.connected ? 'Live sync' : 'Solo preview (connect to play)'}</span>
      </div>

      <div className="chip-row">
        {(
          [
            ['ttt', 'Tic Tac Toe'],
            ['rps', 'RPS'],
            ['tod', 'Truth or Dare'],
            ['tot', 'This or That']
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
          <div className="row" style={{ justifyContent: 'center' }}>
            <button className="small" onClick={() => drawTod('Truth', false)}>
              💭 Truth
            </button>
            <button className="small" onClick={() => drawTod('Dare', false)}>
              ✨ Dare
            </button>
            {props.adultUnlocked && (
              <>
                <button className="danger small" onClick={() => drawTod('Truth', true)}>
                  🔥 18+ Truth
                </button>
                <button className="danger small" onClick={() => drawTod('Dare', true)}>
                  🔥 18+ Dare
                </button>
              </>
            )}
          </div>
          {props.todCard ? (
            <div className="safety-box" style={{ fontSize: '0.92rem', fontFamily: 'inherit', letterSpacing: 0 }}>
              <strong style={{ color: 'var(--accent)' }}>
                {props.todCard.spicy ? '🔥 18+ ' : ''}
                {props.todCard.kind}
              </strong>
              <br />
              {props.todCard.text}
            </div>
          ) : (
            <p className="muted" style={{ textAlign: 'center' }}>
              Draw a card — the same prompt shows on both phones!
            </p>
          )}
        </>
      )}

      {game === 'tot' && (
        <>
          <div className="row between">
            <span className="muted">Do you pick the same one?</span>
            <span className="mono">💞 Matches: {props.totMatches}</span>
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
    </section>
  );
}
