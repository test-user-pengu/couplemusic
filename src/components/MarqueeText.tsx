import { useEffect, useRef, useState } from 'react';

interface MarqueeTextProps {
  text: string;
  className?: string;
}

/**
 * Scrolls long titles smoothly right-to-left only when they actually overflow
 * their container width. Automatically pauses in Calm mode via CSS.
 */
export function MarqueeText({ text, className = '' }: MarqueeTextProps) {
  const wrapRef = useRef<HTMLDivElement | null>(null);
  const textRef = useRef<HTMLSpanElement | null>(null);
  const [shiftPx, setShiftPx] = useState(0);

  useEffect(() => {
    const measure = () => {
      const wrap = wrapRef.current;
      const inner = textRef.current;
      if (!wrap || !inner) return;
      const overflow = inner.scrollWidth - wrap.clientWidth;
      setShiftPx(overflow > 4 ? overflow + 16 : 0);
    };
    measure();
    const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(measure) : null;
    if (ro && wrapRef.current) ro.observe(wrapRef.current);
    return () => ro?.disconnect();
  }, [text]);

  const durationSec = shiftPx > 0 ? Math.max(5, Math.min(18, shiftPx / 24 + 3.5)) : 0;

  return (
    <div ref={wrapRef} className={`marquee-wrap ${className}`}>
      <span
        ref={textRef}
        className={shiftPx > 0 ? 'marquee-text scrolling' : 'marquee-text'}
        style={
          shiftPx > 0
            ? ({
                '--marquee-shift': `-${shiftPx}px`,
                '--marquee-dur': `${durationSec}s`
              } as React.CSSProperties)
            : undefined
        }
      >
        {text}
      </span>
    </div>
  );
}
