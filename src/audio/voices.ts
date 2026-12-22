// Soft instruments, for music that is meant to sound far off and half remembered: a felt piano, a plucked string, a
// bowed pad, a glass bell, a distant voice, a rubbed glass, and low drums. Each is built from oscillators and noise as it is played,
// and none of them starts or stops at once: that hard edge is what makes a tone sound like a chip.
//
// Nothing here needs an AudioContext until a note is played, so the module can be imported anywhere.

import { hz } from './notes';

/** What a voice needs to sound: a context (the live one, or one that renders to a buffer) and some noise to shape. */
export interface Rig {
  c: BaseAudioContext;
  noise: AudioBuffer;
}

const rnd = (lo: number, hi: number): number => lo + Math.random() * (hi - lo);

/** Somewhere between the left ear (-1) and the right (1). Where a browser cannot place a sound, it stays in the middle. */
function placed(c: BaseAudioContext, dest: AudioNode, pan: number): AudioNode {
  if (!pan || typeof c.createStereoPanner !== 'function') return dest;
  const p = c.createStereoPanner();
  p.pan.value = Math.max(-1, Math.min(1, pan));
  p.connect(dest);
  return p;
}

/** A level that comes up, dies away on its own toward nothing, and is let go before it is cut off. */
function ringOut(p: AudioParam, t: number, peak: number, attack: number, ring: number, life: number): void {
  p.setValueAtTime(0, t);
  p.linearRampToValueAtTime(peak, t + attack);
  p.setTargetAtTime(0, t + attack, ring);
  const end = t + life;
  p.setValueAtTime(peak * Math.exp(-(life - attack - 0.06) / ring), end - 0.06);
  p.linearRampToValueAtTime(0, end);
}

/** A level that swells, holds, and fades: a bowed or a breathed note. */
function swell(p: AudioParam, t: number, peak: number, attack: number, secs: number, release: number): void {
  const up = Math.min(attack, secs * 0.6);
  p.setValueAtTime(0, t);
  p.linearRampToValueAtTime(peak, t + up);
  p.setValueAtTime(peak, t + Math.max(up, secs));
  p.linearRampToValueAtTime(0, t + Math.max(up, secs) + release);
}

function burst(r: Rig, dest: AudioNode, t: number, type: BiquadFilterType, f: number, q: number, peak: number, attack: number, secs: number): void {
  const src = r.c.createBufferSource();
  src.buffer = r.noise;
  src.loop = true;
  const filter = r.c.createBiquadFilter();
  filter.type = type;
  filter.frequency.value = f;
  filter.Q.value = q;
  const g = r.c.createGain();
  g.gain.setValueAtTime(0, t);
  g.gain.linearRampToValueAtTime(peak, t + attack);
  g.gain.setTargetAtTime(0, t + attack, secs / 4);
  src.connect(filter);
  filter.connect(g);
  g.connect(dest);
  src.start(t, Math.random() * 1.5);
  src.stop(t + attack + secs + 0.05);
}

// ---------------------------------------------------------------------------
// Felt piano
// ---------------------------------------------------------------------------

/** Each overtone of a struck string: which one, how loud beside the first, and how soon it dies beside the first. */
const STRING: Array<[number, number, number]> = [
  [1, 1, 1],
  [2, 0.4, 0.55],
  [3, 0.15, 0.36],
  [4, 0.06, 0.25],
  [5, 0.025, 0.18],
];

/**
 * A piano with felt over its hammers: a soft start, a round tone, and a long dying ring. Low notes ring longer than
 * high ones, a hard strike is brighter than a soft one, and two strings a hair apart make the note move.
 */
export function piano(r: Rig, dest: AudioNode, t: number, midi: number, vel: number, pan = 0): void {
  const c = r.c;
  const f = hz(midi);
  const ring = 1.9 * 2 ** ((60 - midi) / 24);
  const attack = 0.008 + 0.012 * (1 - vel);
  const out = placed(c, dest, pan);
  for (const [k, level, fade] of STRING) {
    // a stiff string's overtones are a little sharp
    const fk = f * k * Math.sqrt(1 + 0.0004 * k * k);
    if (fk > 9000) break;
    const peak = vel * level * (k === 1 ? 0.6 : 0.35 + 0.65 * vel);
    const life = Math.min(14, ring * fade * 4.6 + attack + 0.1);
    for (const off of k === 1 ? [0, 1.9] : [0]) {
      const osc = c.createOscillator();
      osc.type = 'sine';
      osc.frequency.value = fk;
      osc.detune.value = off;
      const g = c.createGain();
      ringOut(g.gain, t, peak, attack, ring * fade, life);
      osc.connect(g);
      g.connect(out);
      osc.start(t);
      osc.stop(t + life + 0.02);
    }
  }
  // the hammer itself: a small dull thump under the note
  burst(r, out, t, 'lowpass', Math.min(1400, Math.max(300, f * 2)), 0.6, 0.1 * vel, 0.004, 0.05);
}

// ---------------------------------------------------------------------------
// Plucked string
// ---------------------------------------------------------------------------

const PLUCK_RATE = 24000;
const PLUCK_SECS = 3;

/**
 * A plucked string, worked out sample by sample: a burst of noise goes round a loop as long as one wave of the note,
 * and is smoothed a little on every pass, so the brightness of the pluck dies first and the note after it. Played
 * `rate` times as fast as it was written, it is in tune.
 */
export function pluckWave(midi: number): { data: Float32Array; rate: number } {
  const f = hz(midi);
  const n = Math.max(2, Math.round(PLUCK_RATE / f));
  // how long the note itself rings: lower strings longer
  const ring = 1.6 * Math.sqrt(220 / f);
  const w = (2 * Math.PI * f) / PLUCK_RATE;
  // the smoothing loses a share of the note on each pass; what it does not lose that should be lost, `keep` takes
  const most = (f * w * w) / 2;
  const mix = Math.min(0.25, 1 / ring / most);
  const s = (1 - Math.sqrt(1 - 4 * mix)) / 2;
  const keep = 1 - Math.max(0, 1 / ring - most * mix) / f;

  const loop = new Float32Array(n);
  for (let i = 0; i < n; i++) loop[i] = Math.random() * 2 - 1;
  // a fingertip, not a pick: the noise is dulled before it starts round, twice forward and so twice round the loop
  const a = 1 - Math.exp((-2 * Math.PI * (1800 + 3 * f)) / PLUCK_RATE);
  for (let pass = 0; pass < 2; pass++) {
    let low = loop[n - 1];
    for (let i = 0; i < n * 2; i++) {
      low += (loop[i % n] - low) * a;
      loop[i % n] = low;
    }
  }
  let mean = 0;
  let top = 0;
  for (let i = 0; i < n; i++) mean += loop[i] / n;
  for (let i = 0; i < n; i++) top = Math.max(top, Math.abs((loop[i] -= mean)));
  for (let i = 0; i < n; i++) loop[i] /= top || 1;

  const len = Math.floor(PLUCK_RATE * PLUCK_SECS);
  const tail = Math.floor(PLUCK_RATE * 0.25);
  const data = new Float32Array(len);
  for (let i = 0; i < len; i++) {
    const at = i % n;
    const y = loop[at];
    data[i] = i > len - tail ? (y * (len - i)) / tail : y;
    loop[at] = keep * ((1 - s) * y + s * loop[(at + 1) % n]);
  }
  // each pass round the loop is `s` of a sample short of the loop's length, the smoothing reaching ahead by that much
  return { data, rate: (f * (n - s)) / PLUCK_RATE };
}

const plucked = new WeakMap<BaseAudioContext, Map<number, { buf: AudioBuffer; rate: number }>>();

/** A harp or a quiet guitar: a string plucked with a fingertip. */
export function pluck(r: Rig, dest: AudioNode, t: number, midi: number, vel: number, pan = 0): void {
  const c = r.c;
  let made = plucked.get(c);
  if (!made) plucked.set(c, (made = new Map()));
  let note = made.get(midi);
  if (!note) {
    const { data, rate } = pluckWave(midi);
    const buf = c.createBuffer(1, data.length, PLUCK_RATE);
    buf.getChannelData(0).set(data);
    made.set(midi, (note = { buf, rate }));
  }
  const src = c.createBufferSource();
  src.buffer = note.buf;
  src.playbackRate.value = note.rate;
  // a harder pluck is a brighter one
  const tone = c.createBiquadFilter();
  tone.type = 'lowpass';
  tone.frequency.value = 900 + 4200 * vel;
  tone.Q.value = 0.4;
  const g = c.createGain();
  g.gain.setValueAtTime(0, t);
  g.gain.linearRampToValueAtTime(vel * 0.55, t + 0.004);
  src.connect(tone);
  tone.connect(g);
  g.connect(placed(c, dest, pan));
  src.start(t);
}

// ---------------------------------------------------------------------------
// Bowed pad, and the deep notes under it
// ---------------------------------------------------------------------------

export interface PadOpts {
  /** How loud the whole chord is at its fullest. */
  level: number;
  attack: number;
  release: number;
  /** How far the tone opens at its brightest, in Hz. */
  open: number;
  /** How loud a breath of each note an octave up is, beside the chord. */
  air: number;
}

/**
 * A held chord that swells in and fades away, like strings bowed very slowly, far off: each note is two bright
 * waves a hair apart, one in each ear, behind a filter that opens as the chord grows and closes as it goes.
 */
export function pad(r: Rig, dest: AudioNode, t: number, midis: number[], secs: number, o: PadOpts): void {
  const c = r.c;
  const end = t + secs + o.release;
  const first = c.createBiquadFilter();
  first.type = 'lowpass';
  first.Q.value = 0.5;
  first.frequency.setValueAtTime(360, t);
  first.frequency.linearRampToValueAtTime(o.open, t + secs * 0.55);
  first.frequency.linearRampToValueAtTime(400, end);
  const second = c.createBiquadFilter();
  second.type = 'lowpass';
  second.Q.value = 0.5;
  second.frequency.value = o.open * 1.7;
  const g = c.createGain();
  swell(g.gain, t, o.level, o.attack, secs, o.release);
  first.connect(second);
  second.connect(g);
  g.connect(dest);

  const left = placed(c, first, -0.55);
  const right = placed(c, first, 0.55);
  const each = c.createGain();
  each.gain.value = 1 / Math.max(1, midis.length);
  each.connect(left);
  const other = c.createGain();
  other.gain.value = 1 / Math.max(1, midis.length);
  other.connect(right);
  const breath = c.createGain();
  swell(breath.gain, t, (o.level * o.air) / Math.max(1, midis.length), o.attack * 1.4, secs, o.release);
  breath.connect(dest);
  for (const m of midis) {
    const cents = rnd(5, 9);
    for (const [to, off] of [[each, -cents], [other, cents]] as Array<[GainNode, number]>) {
      const osc = c.createOscillator();
      osc.type = 'sawtooth';
      osc.frequency.value = hz(m);
      osc.detune.value = off;
      osc.connect(to);
      osc.start(t);
      osc.stop(end + 0.05);
    }
    if (o.air > 0) {
      const osc = c.createOscillator();
      osc.type = 'sine';
      osc.frequency.value = hz(m + 12);
      osc.detune.value = rnd(-4, 4);
      osc.connect(breath);
      osc.start(t);
      osc.stop(end + 0.05);
    }
  }
}

/** The lowest notes of a chord: round and plain, felt more than heard. */
export function deep(r: Rig, dest: AudioNode, t: number, midis: number[], secs: number, level: number, attack: number, release: number): void {
  const c = r.c;
  const g = c.createGain();
  swell(g.gain, t, level, attack, secs, release);
  g.connect(dest);
  for (const m of midis) {
    for (const [k, v] of [[1, 1], [2, 0.16]]) {
      const osc = c.createOscillator();
      osc.type = 'sine';
      osc.frequency.value = hz(m) * k;
      const part = c.createGain();
      part.gain.value = v / midis.length;
      osc.connect(part);
      part.connect(g);
      osc.start(t);
      osc.stop(t + secs + release + 0.05);
    }
  }
}

// ---------------------------------------------------------------------------
// Glass bell, a voice far off, and a rubbed glass
// ---------------------------------------------------------------------------

/** A small glass bell: one clear note with two faint, out-of-tune overtones that are gone almost at once. */
export function glint(r: Rig, dest: AudioNode, t: number, midi: number, vel: number, pan = 0): void {
  const c = r.c;
  const f = hz(midi);
  const out = placed(c, dest, pan);
  for (const [k, level, fade] of [[1, 1, 1], [2.76, 0.2, 0.3], [5.4, 0.07, 0.15]]) {
    if (f * k > 11000) break;
    const ring = 1.2 * fade;
    const life = ring * 4.6 + 0.1;
    const osc = c.createOscillator();
    osc.type = 'sine';
    osc.frequency.value = f * k;
    const g = c.createGain();
    ringOut(g.gain, t, vel * level * 0.5, 0.005, ring, life);
    osc.connect(g);
    g.connect(out);
    osc.start(t);
    osc.stop(t + life + 0.02);
  }
}

/** Each part of a big bell's sound: how high beside the note it is heard as, how loud, and how soon it dies. */
const BELL: Array<[number, number, number]> = [
  [0.5, 0.5, 1],
  [1, 1, 0.7],
  [1.19, 0.4, 0.5],
  [1.5, 0.22, 0.4],
  [2, 0.32, 0.3],
  [2.67, 0.12, 0.2],
  [3.01, 0.08, 0.15],
];

/** A big bell a long way off: struck once, with a hum under the note that outlasts it. */
export function toll(r: Rig, dest: AudioNode, t: number, midi: number, vel: number, pan = 0): void {
  const c = r.c;
  const f = hz(midi);
  const out = placed(c, dest, pan);
  for (const [k, level, fade] of BELL) {
    const ring = 3 * fade;
    const life = ring * 4.6 + 0.1;
    const osc = c.createOscillator();
    osc.type = 'sine';
    osc.frequency.value = f * k;
    const g = c.createGain();
    ringOut(g.gain, t, vel * level * 0.4, 0.006, ring, life);
    osc.connect(g);
    g.connect(out);
    osc.start(t);
    osc.stop(t + life + 0.02);
  }
}

/** A long note sung or blown a long way off: it comes in slowly, wavers once it is held, and has breath in it. */
export function call(r: Rig, dest: AudioNode, t: number, midi: number, secs: number, vel: number, pan = 0): void {
  const c = r.c;
  const f = hz(midi);
  const release = 0.7;
  const end = t + secs + release;
  const g = c.createGain();
  swell(g.gain, t, vel * 0.45, 0.28, secs, release);
  g.connect(placed(c, dest, pan));
  // the waver is not there at first: it grows once the note is held
  const lfo = c.createOscillator();
  lfo.frequency.value = rnd(4.4, 5.2);
  const depth = c.createGain();
  depth.gain.value = 0;
  depth.gain.setValueAtTime(0, t + 0.4);
  depth.gain.linearRampToValueAtTime(11, t + 1.2);
  lfo.connect(depth);
  lfo.start(t);
  lfo.stop(end + 0.05);
  // two singers on the note itself, a hair apart, and the overtones of one
  for (const [k, v, off] of [[1, 0.6, -6], [1, 0.6, 6], [2, 0.16, 0], [3, 0.05, 0]]) {
    const osc = c.createOscillator();
    osc.type = 'sine';
    osc.frequency.value = f * k;
    osc.detune.value = off;
    depth.connect(osc.detune);
    const part = c.createGain();
    part.gain.value = v;
    osc.connect(part);
    part.connect(g);
    osc.start(t);
    osc.stop(end + 0.05);
  }
  const src = c.createBufferSource();
  src.buffer = r.noise;
  src.loop = true;
  const air = c.createBiquadFilter();
  air.type = 'bandpass';
  air.frequency.value = f * 2;
  air.Q.value = 1.6;
  const hush = c.createGain();
  hush.gain.value = 0.22;
  src.connect(air);
  air.connect(hush);
  hush.connect(g);
  src.start(t, Math.random() * 1.5);
  src.stop(end + 0.05);
}

/**
 * A glass rubbed round its rim with a wet finger: the note comes up out of nothing with no edge to it, and rings on
 * after the finger has left. A second rim a hair above the first makes it shimmer, as slowly on a high note as on a
 * low one. There is no breath in it and no waver: it is the stillest of the voices.
 */
export function rim(r: Rig, dest: AudioNode, t: number, midi: number, secs: number, vel: number, pan = 0): void {
  const c = r.c;
  const f = hz(midi);
  const release = 1.3;
  const end = t + secs + release;
  const g = c.createGain();
  swell(g.gain, t, vel * 0.42, 0.4, secs, release);
  g.connect(placed(c, dest, pan));
  // the note, the second rim a few beats a second over it, and the bowl's own overtone, which is not a whole one
  const beat = rnd(2.2, 3.6);
  for (const [fk, v] of [[f, 0.7], [f + beat, 0.3], [f * 2.32, 0.05]]) {
    const osc = c.createOscillator();
    osc.type = 'sine';
    osc.frequency.value = fk;
    const part = c.createGain();
    part.gain.value = v;
    osc.connect(part);
    part.connect(g);
    osc.start(t);
    osc.stop(end + 0.05);
  }
}

// ---------------------------------------------------------------------------
// For a fight: a low bowed string and hand drums
// ---------------------------------------------------------------------------

/** A short stroke on a low string. */
export function bow(r: Rig, dest: AudioNode, t: number, midi: number, secs: number, vel: number): void {
  const c = r.c;
  const f = hz(midi);
  const body = c.createBiquadFilter();
  body.type = 'lowpass';
  body.Q.value = 0.8;
  body.frequency.setValueAtTime(Math.min(2400, f * 14), t);
  body.frequency.exponentialRampToValueAtTime(Math.min(1300, f * 7), t + secs);
  const g = c.createGain();
  g.gain.setValueAtTime(0, t);
  g.gain.linearRampToValueAtTime(vel * 0.5, t + 0.028);
  g.gain.setTargetAtTime(vel * 0.3, t + 0.028, secs / 3);
  g.gain.setValueAtTime(vel * 0.3 * (1 + (0.5 / 0.3 - 1) * Math.exp(-3)), t + secs);
  g.gain.linearRampToValueAtTime(0, t + secs + 0.1);
  body.connect(g);
  g.connect(dest);
  for (const off of [-6, 6]) {
    const osc = c.createOscillator();
    osc.type = 'sawtooth';
    osc.frequency.value = f;
    osc.detune.value = off;
    osc.connect(body);
    osc.start(t);
    osc.stop(t + secs + 0.15);
  }
}

function skin(r: Rig, dest: AudioNode, t: number, from: number, to: number, secs: number, vel: number): void {
  const osc = r.c.createOscillator();
  osc.type = 'sine';
  osc.frequency.setValueAtTime(from, t);
  osc.frequency.exponentialRampToValueAtTime(to, t + secs * 0.6);
  const g = r.c.createGain();
  ringOut(g.gain, t, vel, 0.004, secs / 4, secs);
  osc.connect(g);
  g.connect(dest);
  osc.start(t);
  osc.stop(t + secs + 0.02);
}

/** A big drum struck with a soft beater: deep, with no crack to it. */
export function boom(r: Rig, dest: AudioNode, t: number, vel: number): void {
  skin(r, dest, t, 104, 58, 0.5, vel * 0.75);
  burst(r, dest, t, 'lowpass', 240, 0.7, vel * 0.5, 0.003, 0.06);
}

/** A smaller drum, struck with the hand. */
export function knock(r: Rig, dest: AudioNode, t: number, vel: number): void {
  skin(r, dest, t, 230, 160, 0.24, vel * 0.8);
  burst(r, dest, t, 'bandpass', 760, 0.9, vel * 0.5, 0.003, 0.04);
}

/** Seeds in a gourd. */
export function shake(r: Rig, dest: AudioNode, t: number, vel: number): void {
  burst(r, dest, t, 'bandpass', 4300, 0.8, vel * 0.5, 0.014, 0.07);
}

// ---------------------------------------------------------------------------
// The space the music is played in
// ---------------------------------------------------------------------------

/**
 * A very large, dark space, as the sound of one clap in it: nothing for a moment, then echoes that gather before
 * they fade, duller the longer they go on, and different in each ear. Too long and too soft for any real room.
 */
export function airImpulse(c: BaseAudioContext, secs: number, dark: number): AudioBuffer {
  const n = Math.floor(c.sampleRate * secs);
  const gap = Math.floor(c.sampleRate * 0.028);
  const gather = Math.floor(c.sampleRate * 0.09);
  const buf = c.createBuffer(2, n, c.sampleRate);
  for (let ch = 0; ch < 2; ch++) {
    const data = buf.getChannelData(ch);
    let low = 0;
    for (let i = gap; i < n; i++) {
      const k = (i - gap) / (n - gap);
      low += (Math.random() * 2 - 1 - low) * (dark + (1 - dark) * (1 - k) ** 3);
      data[i] = low * Math.exp(-6.9 * k) * Math.min(1, (i - gap) / gather);
    }
  }
  return buf;
}

/** The way in to that space. What comes back from it goes to `dest`. Null where it cannot be made. */
export function makeAir(c: BaseAudioContext, dest: AudioNode, secs = 6.5, dark = 0.16): GainNode | null {
  try {
    const into = c.createGain();
    const conv = c.createConvolver();
    conv.buffer = airImpulse(c, secs, dark);
    into.connect(conv);
    conv.connect(dest);
    return into;
  } catch {
    return null;
  }
}

/**
 * An echo that crosses from one ear to the other and back, duller each time. `first` and `second` are the two waits,
 * in seconds. What is sent in is not heard again at `out`, only its echoes.
 */
export function makeEcho(c: BaseAudioContext, first: number, second: number, back = 0.4): { in: GainNode; out: GainNode } {
  const into = c.createGain();
  const out = c.createGain();
  const a = c.createDelay(4);
  a.delayTime.value = first;
  const b = c.createDelay(4);
  b.delayTime.value = second;
  const dull = c.createBiquadFilter();
  dull.type = 'lowpass';
  dull.frequency.value = 2200;
  dull.Q.value = 0.5;
  const toB = c.createGain();
  toB.gain.value = back;
  const toA = c.createGain();
  toA.gain.value = back;
  into.connect(a);
  a.connect(dull);
  dull.connect(placed(c, out, -0.6));
  dull.connect(toB);
  toB.connect(b);
  b.connect(placed(c, out, 0.6));
  b.connect(toA);
  toA.connect(a);
  return { in: into, out };
}
