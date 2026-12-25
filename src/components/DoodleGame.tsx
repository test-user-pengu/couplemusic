import { useEffect, useRef, useState, type PointerEvent } from 'react';
import { DOODLE_WORDS } from '../games/gameLogic';

export interface DoodleSegment {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
  color: string;
}

interface DoodleGameProps {
  secretWord: string;
  isDrawer: boolean;
  lastGuess: { text: string; correct: boolean } | null;
  incomingSeg: DoodleSegment | null;
  clearTick: number;
  onSendSegment: (seg: DoodleSegment) => void;
  onClear: () => void;
  onStartRound: (word: string) => void;
  onSubmitGuess: (guess: string) => void;
}

const COLORS = ['#ff6ca4', '#ffd166', '#ffffff'];

export function DoodleGame(props: DoodleGameProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const drawingRef = useRef(false);
  const lastPtRef = useRef<{ x: number; y: number } | null>(null);
  const [color, setColor] = useState(COLORS[0]);
  const [guessInput, setGuessInput] = useState('');

  const drawSegment = (seg: DoodleSegment) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.strokeStyle = seg.color;
    ctx.lineWidth = 4;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(seg.x0 * canvas.width, seg.y0 * canvas.height);
    ctx.lineTo(seg.x1 * canvas.width, seg.y1 * canvas.height);
    ctx.stroke();
  };

  const clearCanvas = () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.clearRect(0, 0, canvas.width, canvas.height);
  };

  useEffect(() => {
    if (props.incomingSeg) drawSegment(props.incomingSeg);
  }, [props.incomingSeg]);

  useEffect(() => {
    clearCanvas();
  }, [props.clearTick]);

  const toNormPoint = (e: PointerEvent<HTMLCanvasElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    return {
      x: Math.min(1, Math.max(0, (e.clientX - rect.left) / rect.width)),
      y: Math.min(1, Math.max(0, (e.clientY - rect.top) / rect.height))
    };
  };

  const onDown = (e: PointerEvent<HTMLCanvasElement>) => {
    e.currentTarget.setPointerCapture(e.pointerId);
    drawingRef.current = true;
    lastPtRef.current = toNormPoint(e);
  };

  const onMove = (e: PointerEvent<HTMLCanvasElement>) => {
    if (!drawingRef.current || !lastPtRef.current) return;
    const next = toNormPoint(e);
    const seg: DoodleSegment = {
      x0: lastPtRef.current.x,
      y0: lastPtRef.current.y,
      x1: next.x,
      y1: next.y,
      color
    };
    lastPtRef.current = next;
    drawSegment(seg);
    props.onSendSegment(seg);
  };

  const onUp = () => {
    drawingRef.current = false;
    lastPtRef.current = null;
  };

  const pickWord = () => {
    const word = DOODLE_WORDS[Math.floor(Math.random() * DOODLE_WORDS.length)];
    clearCanvas();
    props.onStartRound(word);
  };

  return (
    <>
      <div className="row between">
        <button className="small" onClick={pickWord}>
          ✏️ I’ll Draw (Random Word)
        </button>
        <button
          className="ghost small"
          onClick={() => {
            clearCanvas();
            props.onClear();
          }}
        >
          Clear
        </button>
      </div>

      {props.isDrawer && props.secretWord && (
        <div className="safety-box" style={{ fontSize: '0.9rem', fontFamily: 'inherit', letterSpacing: 0 }}>
          Draw: <strong style={{ color: 'var(--accent)' }}>{props.secretWord}</strong>
        </div>
      )}

      <canvas
        ref={canvasRef}
        width={340}
        height={240}
        className="doodle-canvas"
        onPointerDown={onDown}
        onPointerMove={onMove}
        onPointerUp={onUp}
        onPointerCancel={onUp}
      />

      <div className="row between">
        <div className="row">
          {COLORS.map((c) => (
            <button
              key={c}
              type="button"
              onClick={() => setColor(c)}
              style={{
                width: 26,
                height: 26,
                padding: 0,
                borderRadius: '50%',
                background: c,
                border: color === c ? '2px solid #fff' : '1px solid var(--border)'
              }}
              aria-label={`Color ${c}`}
            />
          ))}
        </div>
        {props.lastGuess && (
          <span className="mono" style={{ color: props.lastGuess.correct ? 'var(--ok)' : 'var(--muted)' }}>
            {props.lastGuess.correct ? `🎉 Correct: ${props.lastGuess.text}` : `Tried: ${props.lastGuess.text}`}
          </span>
        )}
      </div>

      {!props.isDrawer && (
        <div className="row" style={{ flexWrap: 'nowrap' }}>
          <input
            type="text"
            placeholder="Guess the drawing…"
            value={guessInput}
            onChange={(e) => setGuessInput(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && guessInput.trim()) {
                props.onSubmitGuess(guessInput.trim());
                setGuessInput('');
              }
            }}
          />
          <button
            className="small"
            disabled={!guessInput.trim()}
            onClick={() => {
              props.onSubmitGuess(guessInput.trim());
              setGuessInput('');
            }}
          >
            Guess
          </button>
        </div>
      )}
    </>
  );
}
