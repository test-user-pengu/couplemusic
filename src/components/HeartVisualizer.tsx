import { useEffect, useRef } from 'react';

interface HeartVisualizerProps {
  isPlaying: boolean;
  calmMode: boolean;
  analyser: AnalyserNode | null;
  coverSrc?: string;
  accentColor: string;
}

/**
 * Glowing heart-shaped audio visualizer.
 * Uses real Web Audio frequency bins when analyser is provided, or a smooth
 * lock-screen-safe heartbeat pulse otherwise.
 */
export function HeartVisualizer({
  isPlaying,
  calmMode,
  analyser,
  coverSrc,
  accentColor
}: HeartVisualizerProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const size = 250;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    canvas.width = size * dpr;
    canvas.height = size * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    const bins = analyser ? new Uint8Array(analyser.frequencyBinCount) : null;
    const count = 64;
    let raf = 0;

    const heartPoint = (t: number, scale: number) => {
      const x = 16 * Math.pow(Math.sin(t), 3);
      const y = -(13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t));
      return { x: size / 2 + x * scale, y: size / 2 + 6 + y * scale };
    };

    const draw = (nowMs: number) => {
      ctx.clearRect(0, 0, size, size);

      if (analyser && bins && isPlaying) {
        analyser.getByteFrequencyData(bins);
      }

      const tSec = nowMs / 1000;
      const idleBreath = !calmMode && isPlaying ? 1 + Math.sin(tSec * 2.6) * 0.03 : 1;
      const baseScale = 4.9 * idleBreath;

      // Soft inner heart glow fill
      ctx.save();
      ctx.beginPath();
      for (let i = 0; i <= 80; i += 1) {
        const p = heartPoint((i / 80) * Math.PI * 2, baseScale * 0.94);
        if (i === 0) ctx.moveTo(p.x, p.y);
        else ctx.lineTo(p.x, p.y);
      }
      ctx.closePath();
      const grad = ctx.createRadialGradient(size / 2, size / 2, 12, size / 2, size / 2, 108);
      grad.addColorStop(0, isPlaying ? 'rgba(255, 92, 147, 0.24)' : 'rgba(255, 92, 147, 0.10)');
      grad.addColorStop(1, 'rgba(255, 92, 147, 0.02)');
      ctx.fillStyle = grad;
      ctx.fill();
      ctx.strokeStyle = 'rgba(255, 130, 178, 0.42)';
      ctx.lineWidth = 1.6;
      ctx.stroke();
      ctx.restore();

      // Radial frequency bars around the heart curve
      for (let i = 0; i < count; i += 1) {
        const angle = (i / count) * Math.PI * 2;
        const inner = heartPoint(angle, baseScale);

        let energy = 0.08;
        if (!calmMode && isPlaying) {
          if (bins && analyser) {
            const symIdx = i < count / 2 ? i : count - i;
            const binIdx = Math.min(bins.length - 1, Math.floor((symIdx / (count / 2)) * (bins.length * 0.6)));
            energy = 0.12 + (bins[binIdx] / 255) * 0.88;
          } else {
            const waveA = Math.sin(tSec * 4.2 + angle * 3) * 0.5 + 0.5;
            const waveB = Math.sin(tSec * 2.1 - angle * 5) * 0.5 + 0.5;
            const beat = Math.pow(Math.sin(tSec * 1.9) * 0.5 + 0.5, 2);
            energy = 0.14 + (waveA * 0.45 + waveB * 0.3 + beat * 0.35) * 0.58;
          }
        }

        const len = 4 + energy * 24;
        const dx = inner.x - size / 2;
        const dy = inner.y - (size / 2 + 6);
        const dist = Math.hypot(dx, dy) || 1;
        const ox = inner.x + (dx / dist) * len;
        const oy = inner.y + (dy / dist) * len;

        ctx.beginPath();
        ctx.moveTo(inner.x, inner.y);
        ctx.lineTo(ox, oy);
        ctx.strokeStyle = i % 2 === 0 ? accentColor : '#ffb3cf';
        ctx.globalAlpha = 0.38 + energy * 0.6;
        ctx.lineWidth = 2.6;
        ctx.lineCap = 'round';
        ctx.stroke();
      }
      ctx.globalAlpha = 1;

      if (!calmMode && isPlaying) {
        raf = window.requestAnimationFrame(draw);
      }
    };

    draw(performance.now());
    return () => {
      if (raf) window.cancelAnimationFrame(raf);
    };
  }, [isPlaying, calmMode, analyser, accentColor]);

  return (
    <div className="heart-viz-wrap">
      <canvas ref={canvasRef} className="heart-viz-canvas" />
      <div className={`heart-viz-center ${isPlaying && !calmMode ? 'beat' : ''}`}>
        {coverSrc ? (
          <img src={coverSrc} alt="" />
        ) : (
          <span aria-hidden="true">💗</span>
        )}
      </div>
    </div>
  );
}
