// Sound, made in code: a few WebAudio bleeps, no audio files. Everything waits for the
// pilot's first gesture (browsers will not play before one), and M mutes it all.

export function createAudio() {
  let context = null;
  let muted = false;

  function ensure() {
    if (context) {
      if (context.state === 'suspended') context.resume().catch(() => {});
      return context;
    }
    try {
      const AudioContext = window.AudioContext || window.webkitAudioContext;
      if (!AudioContext) return null;
      context = new AudioContext();
    } catch {
      context = null;
    }
    return context;
  }

  function tone(frequency, seconds, type, gainValue, when = 0) {
    if (muted) return;
    const ctx = ensure();
    if (!ctx) return;
    try {
      const start = ctx.currentTime + when;
      const oscillator = ctx.createOscillator();
      const gain = ctx.createGain();
      oscillator.type = type;
      oscillator.frequency.setValueAtTime(frequency, start);
      gain.gain.setValueAtTime(0.0001, start);
      gain.gain.exponentialRampToValueAtTime(gainValue, start + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.0001, start + seconds);
      oscillator.connect(gain).connect(ctx.destination);
      oscillator.start(start);
      oscillator.stop(start + seconds + 0.05);
    } catch {
      // Sound is garnish: a failure here never stops the game.
    }
  }

  return {
    /** Call on the first user gesture so later sounds are allowed to play. */
    unlock() {
      ensure();
    },
    toggleMute() {
      muted = !muted;
      return muted;
    },
    isMuted() {
      return muted;
    },
    scanTick() {
      tone(880, 0.07, 'sine', 0.05);
    },
    discovered() {
      tone(523.25, 0.16, 'sine', 0.09);
      tone(783.99, 0.28, 'sine', 0.09, 0.12);
    },
    hit() {
      tone(110, 0.25, 'sawtooth', 0.08);
    },
    dock() {
      tone(392, 0.1, 'triangle', 0.07);
      tone(523.25, 0.14, 'triangle', 0.07, 0.09);
    },
    complete() {
      tone(523.25, 0.2, 'sine', 0.09);
      tone(659.25, 0.2, 'sine', 0.09, 0.16);
      tone(783.99, 0.34, 'sine', 0.1, 0.32);
    },
    stranded() {
      tone(220, 0.4, 'sawtooth', 0.07);
      tone(164.81, 0.5, 'sawtooth', 0.06, 0.18);
    },
  };
}
