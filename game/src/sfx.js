// WebAudio synth sound effects: no audio files, everything is an oscillator. The context is
// created lazily on the first user gesture (browsers block audio before that) and every call
// is guarded, so a headless run without audio never throws.
let context = null;

function ac() {
  if (context !== null) return context;
  try {
    const Ctor = window.AudioContext || window.webkitAudioContext;
    if (!Ctor) return null;
    context = new Ctor();
  } catch {
    return null;
  }
  return context;
}

function blip(freq, dur, type, vol, slideTo) {
  const ctx = ac();
  if (ctx === null) return;
  try {
    if (ctx.state === 'suspended') void ctx.resume();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, ctx.currentTime);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, ctx.currentTime + dur);
    gain.gain.setValueAtTime(vol, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + dur);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + dur);
  } catch {
    // Audio is decoration: never let it break the game.
  }
}

export const sfx = {
  /** Call once from a user gesture so later sounds are allowed to play. */
  unlock() {
    ac();
  },
  orb(combo) {
    blip(520 + combo * 90, 0.12, 'sine', 0.22, 780 + combo * 90);
  },
  graze() {
    blip(1400, 0.09, 'sawtooth', 0.1, 2200);
  },
  hit() {
    blip(160, 0.3, 'square', 0.3, 55);
  },
  wave() {
    blip(330, 0.18, 'triangle', 0.2, 660);
  },
  over() {
    blip(392, 0.5, 'triangle', 0.22, 98);
  },
};
