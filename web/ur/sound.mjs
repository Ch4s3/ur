// Short synthesized cues; there are no audio files. Browsers allow sound only after the player has
// clicked or pressed a key, and a cue before that is dropped.
const storageKey = 'ur-sound-volume';
export const volumeNames = ['Off', 'Low', 'Medium', 'High', 'Full'];
const gains = [0, 0.05, 0.12, 0.22, 0.36], initial = 2;

// Each note is [start in seconds, frequency, length, shape, level].
export const cues = {
  build: [[0, 196, 0.09, 'triangle', 1], [0.05, 294, 0.12, 'triangle', 0.8]],
  clear: [[0, 220, 0.08, 'triangle', 0.9], [0.06, 147, 0.14, 'triangle', 0.9]],
  refuse: [[0, 156, 0.07, 'square', 0.3], [0.1, 147, 0.1, 'square', 0.3]],
  undo: [[0, 330, 0.06, 'sine', 0.8], [0.06, 247, 0.1, 'sine', 0.8]],
  redo: [[0, 247, 0.06, 'sine', 0.8], [0.06, 330, 0.1, 'sine', 0.8]],
  warn: [[0, 440, 0.16, 'sine', 1], [0.2, 349, 0.16, 'sine', 1], [0.4, 440, 0.24, 'sine', 1]],
  done: [[0, 392, 0.12, 'sine', 0.9], [0.12, 494, 0.12, 'sine', 0.9], [0.24, 587, 0.3, 'sine', 0.9]],
};

export const validVolume = value => Number.isInteger(value) && value >= 0 && value < gains.length;

export function createSound(storage, Context = globalThis.AudioContext) {
  let volume = initial, context = null, output = null, last = '', lastAt = -1;
  try {
    const stored = storage?.getItem(storageKey);
    if (stored !== null && stored !== undefined && validVolume(Number(stored))) volume = Number(stored);
  } catch { /* Storage may be blocked: start at the usual volume. */ }

  return {
    get volume() { return volume; },
    setVolume(value) {
      if (!validVolume(value)) return;
      volume = value;
      if (output) output.gain.value = gains[volume];
      try { storage?.setItem(storageKey, String(volume)); } catch { /* This visit keeps the setting. */ }
    },
    // Call from a click or a key press.
    unlock() {
      if (!Context || !volume) return;
      if (!context) {
        context = new Context();
        output = context.createGain();
        output.gain.value = gains[volume];
        output.connect(context.destination);
      }
      if (context.state === 'suspended') void context.resume().catch(() => {});
    },
    // Whether it sounded. The same cue twice within a tenth of a second sounds once.
    play(name) {
      if (!volume || !context || context.state !== 'running') return false;
      const now = context.currentTime;
      if (name === last && now - lastAt < 0.1) return false;
      last = name;
      lastAt = now;
      for (const [at, frequency, length, shape, level] of cues[name]) {
        const tone = context.createOscillator(), envelope = context.createGain();
        tone.type = shape;
        tone.frequency.value = frequency;
        // A short rise and a fall to nothing, so no note clicks.
        envelope.gain.setValueAtTime(0, now + at);
        envelope.gain.linearRampToValueAtTime(level, now + at + 0.008);
        envelope.gain.exponentialRampToValueAtTime(0.001, now + at + length);
        tone.connect(envelope).connect(output);
        tone.start(now + at);
        tone.stop(now + at + length + 0.02);
      }
      return true;
    },
  };
}
