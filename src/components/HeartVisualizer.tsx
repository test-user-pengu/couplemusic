import { useEffect, useRef } from 'react';

interface HeartVisualizerProps {
  isPlaying: boolean;
  calmMode: boolean;
  analyser: AnalyserNode | null;
  coverSrc?: string;
  accentColor: string;
}

/**
 * Glowing heart-shaped audio visualizer driven directly by real Web Audio FFT bins
 * (bass thumps the heart & center cover; mid/high frequencies drive the radial bars).
 */
export function HeartVisualizer({
  isPlaying,
  calmMode,
  analyser,
  coverSrc,
  accentColor
}: HeartVisualizerProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const centerRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const size = 256;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    canvas.width = size * dpr;
    canvas.height = size * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    const bins = analyser ? new Uint8Array(analyser.frequencyBinCount) : null;
    const count = 64;
    const smoothed = new Float32Array(count);
    let smoothBass = 0;
    let raf = 0;
    let lastFrameMs = 0;

    const heartPoint = (t: number, scale: number) => {
      const x = 16 * Math.pow(Math.sin(t), 3);
      const y = -(13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t));
      return { x: size / 2 + x * scale, y: size / 2 + 6 + y * scale };
    };

    const draw = (nowMs: number) => {
      if (!calmMode && isPlaying && lastFrameMs > 0 && nowMs - lastFrameMs < 32) {
        raf = window.requestAnimationFrame(draw);
        return;
      }
      lastFrameMs = nowMs;
      ctx.clearRect(0, 0, size, size);

      let bass = 0;
      if (analyser && bins && isPlaying) {
        analyser.getByteFrequencyData(bins);
        let sum = 0;
        const bassBins = Math.min(6, bins.length);
        for (let b = 0; b < bassBins; b += 1) sum += bins[b];
        bass = bassBins > 0 ? sum / (bassBins * 255) : 0;
      }

      // Fast attack, smooth decay so the beat feels punchy yet silky.
      smoothBass = bass > smoothBass ? smoothBass * 0.35 + bass * 0.65 : smoothBass * 0.86 + bass * 0.14;
      const tSec = nowMs / 1000;
      const beatScale = !calmMode && isPlaying
        ? (analyser ? 1 + smoothBass * 0.11 : 1 + Math.sin(tSec * 2.6) * 0.025)
        : 1;
      const baseScale = 4.9 * beatScale;

      if (centerRef.current) {
        centerRef.current.style.transform = `scale(${1 + (calmMode ? 0 : smoothBass * 0.12)})`;
        centerRef.current.style.boxShadow = `0 0 ${18 + smoothBass * 34}px rgba(255, 92, 147, ${0.28 + smoothBass * 0.5})`;
      }

      // Soft inner heart glow fill
      ctx.save();
      ctx.beginPath();
      for (let i = 0; i <= 80; i += 1) {
        const p = heartPoint((i / 80) * Math.PI * 2, baseScale * 0.94);
        if (i === 0) ctx.moveTo(p.x, p.y);
        else ctx.lineTo(p.x, p.y);
      }
      ctx.closePath();
      const grad = ctx.createRadialGradient(size / 2, size / 2, 12, size / 2, size / 2, 114);
      grad.addColorStop(0, `rgba(255, 92, 147, ${isPlaying ? 0.18 + smoothBass * 0.25 : 0.1})`);
      grad.addColorStop(1, 'rgba(255, 92, 147, 0.02)');
      ctx.fillStyle = grad;
      ctx.fill();
      ctx.strokeStyle = `rgba(255, 130, 178, ${0.38 + smoothBass * 0.45})`;
      ctx.lineWidth = 1.6 + smoothBass * 1.4;
      ctx.stroke();
      ctx.restore();

      // Symmetrical radial frequency bars around the heart curve
      for (let i = 0; i < count; i += 1) {
        const angle = (i / count) * Math.PI * 2;
        const inner = heartPoint(angle, baseScale);

        let raw = 0.06;
        if (!calmMode && isPlaying) {
          if (bins && analyser) {
            const symIdx = i < count / 2 ? i : count - i;
            const binIdx = Math.min(bins.length - 1, Math.floor((symIdx / (count / 2)) * (bins.length * 0.72)));
            raw = 0.05 + (bins[binIdx] / 255) * 0.95;
          } else {
            raw = 0.1;
          }
        }

        smoothed[i] = raw > smoothed[i] ? smoothed[i] * 0.35 + raw * 0.65 : smoothed[i] * 0.8 + raw * 0.2;
        const energy = smoothed[i];

        const len = 3 + energy * 30;
        const dx = inner.x - size / 2;
        const dy = inner.y - (size / 2 + 6);
        const dist = Math.hypot(dx, dy) || 1;
        const ox = inner.x + (dx / dist) * len;
        const oy = inner.y + (dy / dist) * len;

        ctx.beginPath();
        ctx.moveTo(inner.x, inner.y);
        ctx.lineTo(ox, oy);
        ctx.strokeStyle = i % 2 === 0 ? accentColor : '#ffb3cf';
        ctx.globalAlpha = 0.34 + energy * 0.66;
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
      <div ref={centerRef} className="heart-viz-center">
        {coverSrc ? <img src={coverSrc} alt="" /> : <span aria-hidden="true">💗</span>}
      </div>
    </div>
  );
}
