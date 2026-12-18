// Seasonfall Court — a tiny synthesized court orchestra. Every sound is made with
// WebAudio oscillators and filtered noise; the game ships no audio files and makes
// no network requests. Sound starts on the first user gesture, as browsers require.

let ctx = null;
let master = null;
let enabled = true;

function ensureContext() {
  if (ctx) {
    if (ctx.state === 'suspended') ctx.resume();
    return ctx;
  }
  const AudioCtor = window.AudioContext || window.webkitAudioContext;
  if (!AudioCtor) return null;
  ctx = new AudioCtor();
  master = ctx.createGain();
  master.gain.value = 0.5;
  const compressor = ctx.createDynamicsCompressor();
  master.connect(compressor);
  compressor.connect(ctx.destination);
  return ctx;
}

export function setSoundEnabled(on) {
  enabled = on;
  if (on) ensureContext();
}

export function soundEnabled() {
  return enabled;
}

/** A single plucked note with a soft courtly decay. */
function pluck(freq, { at = 0, dur = 0.5, gain = 0.22, type = 'triangle' } = {}) {
  if (!enabled || !ensureContext()) return;
  const start = ctx.currentTime + at;
  const osc = ctx.createOscillator();
  const env = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, start);
  env.gain.setValueAtTime(0, start);
  env.gain.linearRampToValueAtTime(gain, start + 0.012);
  env.gain.exponentialRampToValueAtTime(0.0001, start + dur);
  osc.connect(env);
  env.connect(master);
  osc.start(start);
  osc.stop(start + dur + 0.05);
  // A whisper of the octave above gives the pluck its harp-like sheen.
  const shimmer = ctx.createOscillator();
  const shimmerEnv = ctx.createGain();
  shimmer.type = 'sine';
  shimmer.frequency.setValueAtTime(freq * 2, start);
  shimmerEnv.gain.setValueAtTime(gain * 0.35, start);
  shimmerEnv.gain.exponentialRampToValueAtTime(0.0001, start + dur * 0.6);
  shimmer.connect(shimmerEnv);
  shimmerEnv.connect(master);
  shimmer.start(start);
  shimmer.stop(start + dur);
}

/** Filtered noise: card slides, page turns, the hush of a dealt hand. */
function rustle({ at = 0, dur = 0.18, gain = 0.16, from = 2400, to = 700 } = {}) {
  if (!enabled || !ensureContext()) return;
  const start = ctx.currentTime + at;
  const length = Math.max(1, Math.floor(ctx.sampleRate * dur));
  const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < length; i += 1) data[i] = (Math.random() * 2 - 1) * (1 - i / length);
  const source = ctx.createBufferSource();
  source.buffer = buffer;
  const filter = ctx.createBiquadFilter();
  filter.type = 'bandpass';
  filter.Q.value = 0.9;
  filter.frequency.setValueAtTime(from, start);
  filter.frequency.exponentialRampToValueAtTime(Math.max(60, to), start + dur);
  const env = ctx.createGain();
  env.gain.setValueAtTime(gain, start);
  env.gain.exponentialRampToValueAtTime(0.0001, start + dur);
  source.connect(filter);
  filter.connect(env);
  env.connect(master);
  source.start(start);
}

// A pentatonic court scale (D major-ish) keeps every arpeggio consonant.
const SCALE = [293.66, 329.63, 369.99, 440.0, 493.88, 587.33, 659.25, 739.99, 880.0];

export const sfx = {
  click() { pluck(660, { dur: 0.16, gain: 0.12 }); },
  deal() { rustle({ dur: 0.14, gain: 0.13 }); rustle({ at: 0.09, dur: 0.14, gain: 0.11 }); },
  play() { rustle({ dur: 0.2, gain: 0.2, from: 3200, to: 900 }); pluck(440, { at: 0.05, dur: 0.3, gain: 0.1 }); },
  flip() { rustle({ dur: 0.12, gain: 0.15, from: 1800, to: 2600 }); },
  illegal() { pluck(196, { dur: 0.22, gain: 0.14, type: 'square' }); pluck(185, { at: 0.09, dur: 0.26, gain: 0.12, type: 'square' }); },
  winTrick() { [4, 5, 7].forEach((n, i) => pluck(SCALE[n], { at: i * 0.09, dur: 0.55, gain: 0.18 })); },
  loseTrick() { [3, 2, 1].forEach((n, i) => pluck(SCALE[n], { at: i * 0.11, dur: 0.5, gain: 0.14, type: 'sine' })); },
  burn() {
    rustle({ dur: 0.4, gain: 0.22, from: 900, to: 240 });
    pluck(146.83, { dur: 0.6, gain: 0.2, type: 'sawtooth' });
  },
  heal() { [2, 4, 5].forEach((n, i) => pluck(SCALE[n], { at: i * 0.1, dur: 0.7, gain: 0.13, type: 'sine' })); },
  tithe() { pluck(987.77, { dur: 0.3, gain: 0.12 }); pluck(1318.5, { at: 0.08, dur: 0.42, gain: 0.12 }); },
  reveal() { [7, 6, 5, 4].forEach((n, i) => pluck(SCALE[n], { at: i * 0.07, dur: 0.4, gain: 0.1, type: 'sine' })); },
  blessing() { [0, 2, 4, 5].forEach((n, i) => pluck(SCALE[n], { at: i * 0.12, dur: 0.8, gain: 0.16 })); },
  season() { [0, 4, 2, 5].forEach((n, i) => pluck(SCALE[n], { at: i * 0.16, dur: 1.0, gain: 0.15 })); },
  fanfare() {
    [0, 2, 4, 5, 7, 8].forEach((n, i) => pluck(SCALE[n], { at: i * 0.14, dur: 1.1, gain: 0.2 }));
    [0, 4].forEach((n) => pluck(SCALE[n] / 2, { at: 0.84, dur: 1.6, gain: 0.16 }));
  },
  dirge() {
    [4, 3, 2, 1, 0].forEach((n, i) => pluck(SCALE[n] / 2, { at: i * 0.3, dur: 1.2, gain: 0.18, type: 'sine' }));
  },
};
