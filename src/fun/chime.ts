let chimeCtx: AudioContext | null = null;

/**
 * Plays a soft, romantic two-note chime via standalone Web Audio API
 * (never connects to the <audio> element, so locked-screen playback is unaffected).
 */
export function playMessageChime(enabled: boolean, calmMode: boolean): void {
  if (!enabled || calmMode) return;
  try {
    const AudioCtx = window.AudioContext || (window as Window & { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    if (!chimeCtx) chimeCtx = new AudioCtx();
    if (chimeCtx.state === 'suspended') {
      void chimeCtx.resume().catch(() => undefined);
    }

    const now = chimeCtx.currentTime;
    const notes = [
      { freq: 587.33, start: 0, dur: 0.22 }, // D5
      { freq: 880.0, start: 0.11, dur: 0.34 } // A5
    ];

    for (const n of notes) {
      const osc = chimeCtx.createOscillator();
      const gain = chimeCtx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(n.freq, now + n.start);

      gain.gain.setValueAtTime(0.0001, now + n.start);
      gain.gain.exponentialRampToValueAtTime(0.11, now + n.start + 0.025);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + n.start + n.dur);

      osc.connect(gain);
      gain.connect(chimeCtx.destination);
      osc.start(now + n.start);
      osc.stop(now + n.start + n.dur + 0.02);
    }
  } catch {
    // Ignore audio errors on blocked autoplay contexts.
  }
}
