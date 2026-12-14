// Emberfall Tactics — synthesised WebAudio effects, no audio files.
// A muted flag persists in memory only; the first user gesture unlocks audio.

let ctx = null;
let muted = false;

export function setMuted(value) { muted = value; }
export function isMuted() { return muted; }

function ensure() {
  if (!ctx) {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (AC) ctx = new AC();
  }
  if (ctx && ctx.state === 'suspended') ctx.resume();
  return ctx;
}

function tone(freq, dur, type = 'sine', gain = 0.08, slideTo = null, delay = 0) {
  if (muted) return;
  const ac = ensure();
  if (!ac) return;
  const t0 = ac.currentTime + delay;
  const osc = ac.createOscillator();
  const amp = ac.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t0);
  if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, t0 + dur);
  amp.gain.setValueAtTime(gain, t0);
  amp.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  osc.connect(amp).connect(ac.destination);
  osc.start(t0);
  osc.stop(t0 + dur + 0.02);
}

export const sfx = {
  select: () => tone(660, 0.07, 'triangle', 0.05),
  move: () => tone(300, 0.09, 'triangle', 0.04, 420),
  hit: () => { tone(180, 0.16, 'square', 0.07, 70); tone(90, 0.2, 'sine', 0.1, 45); },
  miss: () => tone(900, 0.14, 'sine', 0.04, 1400),
  heal: () => { tone(523, 0.18, 'sine', 0.06); tone(784, 0.24, 'sine', 0.06, null, 0.1); },
  death: () => tone(220, 0.45, 'sawtooth', 0.05, 55),
  turn: () => { tone(392, 0.14, 'triangle', 0.06); tone(587, 0.18, 'triangle', 0.06, null, 0.12); },
  enemyTurn: () => { tone(196, 0.2, 'triangle', 0.07); tone(147, 0.28, 'triangle', 0.07, null, 0.14); },
  victory: () => [523, 659, 784, 1047].forEach((f, i) => tone(f, 0.3, 'triangle', 0.07, null, i * 0.14)),
  defeat: () => [392, 330, 262, 196].forEach((f, i) => tone(f, 0.34, 'triangle', 0.06, null, i * 0.16)),
};
