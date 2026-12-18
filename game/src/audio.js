// audio.js — procedural WebAudio: card snaps, lantern chimes, burn whooshes.
// No audio files; every sound is a few oscillators and a noise burst.

let ctx = null;
let muted = false;

export function setMuted(value) { muted = value; }
export function isMuted() { return muted; }

function ensureContext() {
  if (!ctx) ctx = new (window.AudioContext || window.webkitAudioContext)();
  if (ctx.state === 'suspended') ctx.resume();
  return ctx;
}

function tone(freq, dur, type = 'sine', gain = 0.12, slideTo = null, delay = 0) {
  if (muted) return;
  const ac = ensureContext();
  const t = ac.currentTime + delay;
  const osc = ac.createOscillator(), amp = ac.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t);
  if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, t + dur);
  amp.gain.setValueAtTime(gain, t);
  amp.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  osc.connect(amp).connect(ac.destination);
  osc.start(t); osc.stop(t + dur + 0.02);
}

function noiseBurst(dur, gain = 0.1, delay = 0) {
  if (muted) return;
  const ac = ensureContext();
  const t = ac.currentTime + delay;
  const buffer = ac.createBuffer(1, ac.sampleRate * dur, ac.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < data.length; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / data.length);
  const src = ac.createBufferSource(); src.buffer = buffer;
  const amp = ac.createGain(); amp.gain.value = gain;
  const filter = ac.createBiquadFilter(); filter.type = 'bandpass'; filter.frequency.value = 900;
  src.connect(filter).connect(amp).connect(ac.destination);
  src.start(t);
}

export const sfx = {
  playCard() { noiseBurst(0.09, 0.14); tone(520, 0.08, 'triangle', 0.06, 760); },
  burn() { noiseBurst(0.28, 0.16); tone(220, 0.3, 'sawtooth', 0.05, 70); },
  shield() { tone(392, 0.22, 'sine', 0.1); tone(587, 0.26, 'sine', 0.08, null, 0.07); },
  heal() { [523, 659, 784].forEach((f, i) => tone(f, 0.24, 'sine', 0.09, null, i * 0.09)); },
  draw() { tone(880, 0.1, 'triangle', 0.05, 1175); },
  combo() { [659, 880, 1319].forEach((f, i) => tone(f, 0.2, 'triangle', 0.1, null, i * 0.06)); },
  endTurn() { tone(330, 0.16, 'triangle', 0.08, 262); },
  win() { [523, 659, 784, 1047, 1319].forEach((f, i) => tone(f, 0.42, 'triangle', 0.12, null, i * 0.13)); },
  lose() { [392, 330, 262, 196].forEach((f, i) => tone(f, 0.45, 'sine', 0.11, null, i * 0.17)); },
};
