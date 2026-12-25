let chimeCtx: AudioContext | null = null;

function getCtx(): AudioContext | null {
  const AudioCtx =
    window.AudioContext ||
    (window as Window & { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!AudioCtx) return null;
  if (!chimeCtx) chimeCtx = new AudioCtx();
  return chimeCtx;
}

/**
 * Unlocks Web Audio on the first real user tap so incoming WebRTC messages
 * can play a chime on Android Chrome without getting blocked by autoplay policy.
 */
export function unlockMessageChime(): void {
  try {
    const ctx = getCtx();
    if (!ctx) return;
    if (ctx.state === 'suspended') {
      void ctx.resume().catch(() => undefined);
    }
    // Play a 1-frame silent buffer to fully arm audio output on mobile browsers.
    const buf = ctx.createBuffer(1, 1, 22050);
    const src = ctx.createBufferSource();
    src.buffer = buf;
    src.connect(ctx.destination);
    src.start(0);
  } catch {
    // Ignore errors before gesture.
  }
}

/**
 * Plays a clear, warm two-note bell chime via standalone Web Audio API
 * (never connects to the <audio> element, so locked-screen playback is unaffected).
 */
export function playMessageChime(enabled: boolean, calmMode: boolean, force = false): void {
  if (!force && (!enabled || calmMode)) return;
  try {
    const ctx = getCtx();
    if (!ctx) return;

    const trigger = () => {
      const now = ctx.currentTime;
      const notes = [
        { freq: 659.25, start: 0, dur: 0.24 }, // E5
        { freq: 987.77, start: 0.11, dur: 0.42 } // B5
      ];
      for (const n of notes) {
        const osc = ctx.createOscillator();
        const overtone = ctx.createOscillator();
        const gain = ctx.createGain();

        osc.type = 'sine';
        osc.frequency.setValueAtTime(n.freq, now + n.start);
        overtone.type = 'triangle';
        overtone.frequency.setValueAtTime(n.freq * 2, now + n.start);

        const overGain = ctx.createGain();
        overGain.gain.setValueAtTime(0.18, now + n.start);

        gain.gain.setValueAtTime(0.0001, now + n.start);
        gain.gain.exponentialRampToValueAtTime(0.38, now + n.start + 0.02);
        gain.gain.exponentialRampToValueAtTime(0.0001, now + n.start + n.dur);

        osc.connect(gain);
        overtone.connect(overGain);
        overGain.connect(gain);
        gain.connect(ctx.destination);

        osc.start(now + n.start);
        overtone.start(now + n.start);
        osc.stop(now + n.start + n.dur + 0.03);
        overtone.stop(now + n.start + n.dur + 0.03);
      }
    };

    if (ctx.state === 'suspended') {
      void ctx.resume().then(trigger).catch(() => undefined);
    } else {
      trigger();
    }
  } catch {
    // Ignore audio errors on blocked contexts.
  }
}
