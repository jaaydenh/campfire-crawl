// Runtime-synthesised audio: sound effects and music built from oscillators and
// filtered noise. No audio files. Every place's music is a scape (scape.ts), which
// is not a loop. The chiptune loops written here are what it replaced: they are kept
// to be heard beside it, and their tunes are no longer what a place is known by.
//
// Everything is a safe no-op until unlock() succeeds, and wherever `window` or
// `AudioContext` does not exist (this module is also imported by Node scripts).

import { RAINED_OFF, type AirSound, type Ambience, type AudioApi, type MusicTrack, type Room, type SfxName, type VisionTimes } from './manifest';
import { hz, noteHz, parseNotes, type NoteEv } from './notes';
import { conduct, plainHunt, reflect, RING, SCAPES, type Conductor, type Scape, type Sends } from './scape';
import { makeAir } from './voices';

// ---------------------------------------------------------------------------
// Note data
// ---------------------------------------------------------------------------

type Wave = 'p50' | 'p25' | 'p12' | 'tri' | 'saw' | 'sine';

interface DrumEv {
  step: number;
  hit: DrumHit;
}

type DrumHit = 'k' | 's' | 'h' | 'o' | 't';

interface ChannelBase {
  name: string;
  vol: number;
  /** Total length in steps. */
  steps: number;
  /** Length in steps of each source string (normally one bar each). */
  parts: number[];
  /** 'fight': this part is only heard while a fight is on. The rest always play. */
  when?: 'fight';
}

interface ToneChannel extends ChannelBase {
  kind: 'tone';
  wave: Wave;
  /** Fraction of the written length that actually sounds. */
  gate: number;
  /** Sustain level relative to the peak (lower = pluckier). */
  sus: number;
  /** Quiet repeat of every note: [delay in steps, relative level]. */
  echo?: [number, number];
  /** Second oscillator doubling the note. */
  layer?: { wave: Wave; vol: number; semis: number };
  /** Seconds a note takes to swell and to die away. Left out, it starts and stops at once, like a plucked string. */
  attack?: number;
  release?: number;
  events: NoteEv[];
}

interface DrumChannel extends ChannelBase {
  kind: 'drums';
  events: DrumEv[];
}

type Channel = ToneChannel | DrumChannel;

export interface TrackData {
  bpm: number;
  key: string;
  stepsPerBar: number;
  /** Loop length in steps (a step is a sixteenth note). */
  steps: number;
  /** Seconds per step. */
  stepDur: number;
  channels: Channel[];
  /** True when the piece changes with the mood. One that does not is always played whole. */
  moods: boolean;
}

interface ToneVoice {
  wave: Wave;
  vol: number;
  gate: number;
  sus: number;
  echo?: [number, number];
  layer?: { wave: Wave; vol: number; semis: number };
  attack?: number;
  release?: number;
  when?: 'fight';
}

function toneCh(name: string, voice: ToneVoice, bars: string[]): ToneChannel {
  const events: NoteEv[] = [];
  const parts: number[] = [];
  let offset = 0;
  for (const bar of bars) {
    const parsed = parseNotes(bar);
    for (const ev of parsed.events) events.push({ ...ev, step: ev.step + offset });
    parts.push(parsed.steps);
    offset += parsed.steps;
  }
  return { kind: 'tone', name, ...voice, events, steps: offset, parts };
}

/** Drum bars: one character per step. k kick, s snare, h hat, o open hat, t tom, . rest. */
function drumCh(vol: number, bars: string[], when?: 'fight'): DrumChannel {
  const events: DrumEv[] = [];
  const parts: number[] = [];
  let offset = 0;
  for (const bar of bars) {
    for (let i = 0; i < bar.length; i++) {
      const ch = bar[i];
      if (ch === '.') continue;
      if (ch !== 'k' && ch !== 's' && ch !== 'h' && ch !== 'o' && ch !== 't') {
        throw new Error(`audio: bad drum "${ch}"`);
      }
      events.push({ step: offset + i, hit: ch });
    }
    parts.push(bar.length);
    offset += bar.length;
  }
  return { kind: 'drums', name: 'drums', vol, events, steps: offset, parts, when };
}

function makeTrack(bpm: number, key: string, stepsPerBar: number, channels: Channel[], moods = false): TrackData {
  return {
    bpm,
    key,
    stepsPerBar,
    steps: Math.max(...channels.map((c) => c.steps)),
    stepDur: 60 / bpm / 4,
    channels,
    moods,
  };
}

/** Expands a chord progression (one symbol per bar) through a per-chord bar pattern. */
function byChord(chords: string, patterns: Record<string, string>): string[] {
  return chords
    .trim()
    .split(/\s+/)
    .map((chord) => {
      const bar = patterns[chord];
      if (bar === undefined) throw new Error(`audio: no pattern for chord "${chord}"`);
      return bar;
    });
}

const twice = (s: string): string => `${s} ${s}`;
/** One 4/4 bar of eighth-note arpeggio: a b c b a b c b. */
const arp8 = (a: string, b: string, c: string): string => twice(`${a}:2 ${b}:2 ${c}:2 ${b}:2`);

// ---------------------------------------------------------------------------
// Music. Every piece is original. A step is a sixteenth note.
// ---------------------------------------------------------------------------

// --- the campfire motif ------------------------------------------------------
//
// The checkpoint jingle climbs 1 3 5 8, then 6 8 10. The camp's tune and the
// first map's both quote it in their own keys, so reaching a fire sounds like
// coming back to something known.

// --- hub: a slow lullaby waltz, F major, 3/4 (12 steps per bar), 32 bars ----

const HUB_A = 'F C Dm Bb F Gm C F';
const HUB_A2 = 'F C Dm Bb Gm C F F';
const HUB_B = 'Bb F Gm Dm Bb F Gm C';
const HUB_CHORDS = [HUB_A, HUB_A2, HUB_B, HUB_A2].join(' ');

const HUB_LEAD = [
  // A
  'A4:6 Bb4:2 C5:4',
  'G4:8 E4:4',
  'F4:6 G4:2 A4:4',
  'D5:8 Bb4:4',
  'C5:6 D5:2 C5:4',
  'Bb4:4 A4:4 G4:4',
  'A4:4 G4:4 E4:4',
  'F4:8 -:4',
  // A', ending on the campfire motif
  'A4:6 Bb4:2 C5:4',
  'G4:8 C5:4',
  'D5:6 E5:2 F5:4',
  'D5:8 Bb4:4',
  'Bb4:4 D5:4 C5:4',
  'Bb4:4 G4:4 E4:4',
  'F4:2 A4:2 C5:2 F5:6',
  'D5:2 F5:2 A5:8',
  // B
  'F5:8 D5:4',
  'C5:6 A4:2 C5:4',
  'D5:4 Bb4:4 G4:4',
  'A4:8 F4:4',
  'Bb4:4 D5:4 F5:4',
  'A5:8 F5:4',
  'G5:4 F5:4 D5:4',
  'E5:4 D5:4 C5:2 Bb4:2',
  // A''
  'A4:6 Bb4:2 C5:4',
  'G4:8 E4:4',
  'F4:6 G4:2 A4:4',
  'D5:8 F5:4',
  'D5:4 Bb4:4 G4:4',
  'A4:4 G4:4 E4:4',
  'F4:12',
  '-:8 F4:2 G4:2',
];

const HUB_BASS: Record<string, string> = {
  F: 'F3:8 C3:4',
  C: 'C3:8 G2:4',
  Dm: 'D3:8 A2:4',
  Bb: 'Bb2:8 F3:4',
  Gm: 'G2:8 D3:4',
};

// "pah-pah" dyads on beats two and three.
const HUB_HARMONY: Record<string, string> = {
  F: '-:4 A3+C4:4 A3+C4:4',
  C: '-:4 G3+E4:4 G3+E4:4',
  Dm: '-:4 A3+F4:4 A3+F4:4',
  Bb: '-:4 Bb3+D4:4 Bb3+D4:4',
  Gm: '-:4 Bb3+D4:4 Bb3+D4:4',
};

// No drums: a soft tune over a plucked bass, the off-beats on a round, quiet voice.
const HUB = makeTrack(88, 'F major', 12, [
  toneCh('lead', { wave: 'tri', vol: 0.34, gate: 0.95, sus: 0.45, layer: { wave: 'sine', vol: 0.07, semis: 12 } }, HUB_LEAD),
  toneCh('harmony', { wave: 'sine', vol: 0.1, gate: 0.6, sus: 0.4, attack: 0.02, release: 0.08 }, byChord(HUB_CHORDS, HUB_HARMONY)),
  toneCh('bass', { wave: 'tri', vol: 0.3, gate: 0.9, sus: 0.5 }, byChord(HUB_CHORDS, HUB_BASS)),
]);

// --- forest: an unhurried walk in the woods, G major, 4/4, 24 bars ----------
//
// While all is quiet it is a plucked tune over a broken chord and a held one,
// with room left between the phrases. A fight brings in a walking bass and
// soft drums; they leave again when it is over.

const FOREST_A = 'G Em C D G Em C D';
const FOREST_A2 = 'G Em C D Em C AmD G';
const FOREST_B = 'Em Bm C G Am Em C D';
const FOREST_CHORDS = [FOREST_A, FOREST_A2, FOREST_B].join(' ');

const FOREST_LEAD = [
  // A: opens on the campfire motif
  'G4:2 B4:2 D5:2 G5:6 -:4',
  'E5:2 G5:2 B5:8 -:4',
  'A5:4 G5:4 E5:6 D5:2',
  'D5:10 -:2 B4:2 D5:2',
  'G5:6 F#5:2 E5:4 D5:4',
  'E5:6 D5:2 B4:8',
  'C5:4 E5:4 G5:4 E5:4',
  'D5:12 -:4',
  // A'
  'G4:2 B4:2 D5:2 G5:6 A5:4',
  'B5:6 A5:2 G5:8',
  'E5:4 G5:4 C6:6 B5:2',
  'A5:8 F#5:4 D5:4',
  'E5:6 G5:2 B4:4 E5:4',
  'D5:2 E5:2 G5:4 E5:4 C5:4',
  'C5:4 E5:4 D5:4 F#5:4',
  'G5:12 -:4',
  // B: lower and quieter
  'B4:6 E5:2 G5:8',
  'F#5:6 D5:2 B4:8',
  'C5:4 E5:4 G5:6 E5:2',
  'D5:12 B4:4',
  'A4:4 C5:4 E5:6 D5:2',
  'B4:8 G4:4 B4:4',
  'C5:4 D5:4 E5:4 G5:4',
  'F#5:8 D5:4 -:4',
];

const FOREST_ARP: Record<string, string> = {
  G: arp8('G3', 'D4', 'B4'),
  Em: arp8('E3', 'B3', 'G4'),
  C: arp8('C3', 'G3', 'E4'),
  D: arp8('D3', 'A3', 'F#4'),
  Am: arp8('A2', 'E3', 'C4'),
  Bm: arp8('B2', 'F#3', 'D4'),
  AmD: 'A2:2 E3:2 C4:2 E3:2 D3:2 A3:2 F#4:2 A3:2',
};

// One held pair of notes a bar, moving as little as it can from chord to chord.
const FOREST_PAD: Record<string, string> = {
  G: 'B3+D4:16',
  Em: 'B3+E4:16',
  C: 'C4+E4:16',
  D: 'A3+D4:16',
  Am: 'C4+E4:16',
  Bm: 'B3+D4:16',
  AmD: 'C4+E4:8 A3+D4:8',
};

/** Walking eighths: root root fifth root | root root fifth octave. */
const bounce = (r: string, f: string, o: string): string =>
  `${r}:2 ${r}:2 ${f}:2 ${r}:2 ${r}:2 ${r}:2 ${f}:2 ${o}:2`;
const FOREST_DRIVE: Record<string, string> = {
  G: bounce('G2', 'D3', 'G3'),
  Em: bounce('E2', 'B2', 'E3'),
  C: bounce('C3', 'G2', 'C3'),
  D: bounce('D3', 'A2', 'D3'),
  Am: bounce('A2', 'E3', 'A2'),
  Bm: bounce('B2', 'F#3', 'B2'),
  AmD: 'A2:2 A2:2 E3:2 A2:2 D3:2 D3:2 A2:2 D3:2',
};

// Kick and hats, no snare: a pulse to fight to, not a march.
const F_MAIN = 'k.h.h.h.k.h.h.h.';
const F_TURN = 'k.h.h.h.k.h.t.t.';
const FOREST_DRUMS = [F_MAIN, F_MAIN, F_MAIN, F_TURN];

const FOREST = makeTrack(88, 'G major', 16, [
  toneCh('lead', { wave: 'tri', vol: 0.3, gate: 0.92, sus: 0.3, echo: [3, 0.22], layer: { wave: 'sine', vol: 0.06, semis: 12 } }, FOREST_LEAD),
  toneCh('arp', { wave: 'tri', vol: 0.13, gate: 0.9, sus: 0.15 }, byChord(FOREST_CHORDS, FOREST_ARP)),
  toneCh('pad', { wave: 'sine', vol: 0.09, gate: 1, sus: 1, attack: 0.3, release: 0.5 }, byChord(FOREST_CHORDS, FOREST_PAD)),
  toneCh('drive', { wave: 'tri', vol: 0.3, gate: 0.75, sus: 0.7, when: 'fight' }, byChord(FOREST_CHORDS, FOREST_DRIVE)),
  drumCh(0.2, [...FOREST_DRUMS, ...FOREST_DRUMS, ...FOREST_DRUMS, ...FOREST_DRUMS, ...FOREST_DRUMS, ...FOREST_DRUMS], 'fight'),
], true);

// --- cave: sparse and tense, D minor, 4/4, 16 bars --------------------------

const CAVE_CHORDS = 'Dm Dm Bb A Dm Dm Gm A Dm C Bb A Gm DmF Eb A';
// The plucked ostinato stays out for the first four bars to leave room.
const CAVE_OSTINATO = '- - - - Dm Dm Gm A Dm C Bb A Gm DmF Eb A';

const CAVE_LEAD = [
  '-:4 A4:2 D5:6 -:4',
  '-:4 F5:2 E5:6 -:4',
  '-:2 D5:2 F5:2 Bb4:6 -:4',
  'A4:2 C#5:2 E5:8 -:4',
  '-:4 A4:2 D5:4 E5:2 F5:4',
  'E5:2 D5:6 -:8',
  '-:4 G4:2 Bb4:2 D5:6 -:2',
  'C#5:6 A4:2 -:8',
  'D5:2 -:2 D5:2 F5:6 -:4',
  'E5:2 -:2 E5:2 G5:6 -:4',
  'F5:4 D5:4 Bb4:4 -:4',
  'A4:6 -:2 E5:2 C#5:2 A4:4',
  '-:4 Bb4:2 D5:2 G5:6 -:2',
  'F5:2 E5:2 D5:4 A4:4 -:4',
  'Eb5:6 -:2 Bb4:2 G4:2 Eb5:4',
  'E5:2 C#5:2 A4:8 -:4',
];

/** Heartbeat bass: long root, a short repeat, then the fifth. */
const pulseBass = (r: string, f: string): string => `${r}:6 -:2 ${r}:2 -:2 ${f}:4`;
const CAVE_BASS: Record<string, string> = {
  Dm: pulseBass('D3', 'A2'),
  Bb: pulseBass('Bb2', 'F3'),
  A: pulseBass('A2', 'E3'),
  Gm: pulseBass('G2', 'D3'),
  C: pulseBass('C3', 'G2'),
  DmF: pulseBass('F3', 'D3'),
  Eb: pulseBass('Eb3', 'Bb2'),
};

const drip = (a: string, b: string, c: string): string => `${a}:4 ${b}:4 ${c}:4 ${b}:4`;
const CAVE_PLUCK: Record<string, string> = {
  '-': '-:16',
  Dm: drip('D4', 'A3', 'F4'),
  Bb: drip('D4', 'Bb3', 'F4'),
  A: drip('C#4', 'A3', 'E4'),
  Gm: drip('D4', 'Bb3', 'G4'),
  C: drip('C4', 'G3', 'E4'),
  DmF: drip('D4', 'A3', 'F4'),
  Eb: drip('Eb4', 'Bb3', 'G4'),
};

const C_ONE = 'k.......h.....h.';
const C_TOM = 'k.......h...t.t.';
const C_SNR = 'k.....k.s.......';
const CAVE_DRUMS = [
  C_ONE, C_ONE, C_ONE, C_TOM,
  C_ONE, C_ONE, C_ONE, C_TOM,
  C_SNR, C_ONE, C_SNR, C_ONE,
  C_SNR, C_ONE, C_SNR, C_TOM,
];

const CAVE = makeTrack(72, 'D minor', 16, [
  toneCh('lead', { wave: 'tri', vol: 0.24, gate: 0.9, sus: 0.45, echo: [3, 0.3], layer: { wave: 'p25', vol: 0.03, semis: 0 } }, CAVE_LEAD),
  toneCh('pluck', { wave: 'p12', vol: 0.05, gate: 0.35, sus: 0.2 }, byChord(CAVE_OSTINATO, CAVE_PLUCK)),
  toneCh('bass', { wave: 'tri', vol: 0.38, gate: 0.9, sus: 0.7 }, byChord(CAVE_CHORDS, CAVE_BASS)),
  drumCh(0.22, CAVE_DRUMS, 'fight'),
], true);

// --- boss: fast and driving, A minor, 4/4, 24 bars --------------------------

const BOSS_A = 'Am Am F G Am Am F E';
const BOSS_B = 'Dm Dm Am Am Bb Bb E E';

const BOSS_LEAD = [
  // A
  'A4:2 C5:2 E5:2 A4:2 C5:2 E5:2 A5:4',
  'G5:2 E5:2 C5:2 E5:2 D5:2 C5:2 B4:4',
  'A4:2 C5:2 F5:2 A4:2 C5:2 F5:2 A5:4',
  'G5:2 D5:2 B4:2 D5:2 G5:4 B5:4',
  'C6:4 B5:2 A5:2 E5:4 A5:4',
  'G5:2 A5:2 G5:2 E5:2 D5:2 E5:2 C5:4',
  'F5:3 F5:3 F5:2 E5:3 E5:3 D5:2',
  'E5:3 E5:3 E5:2 G#5:4 B5:4',
  // A'
  'A5:3 E5:3 A5:2 C6:3 B5:3 A5:2',
  'G5:2 E5:2 G5:2 A5:2 E5:8',
  'F5:3 C5:3 F5:2 A5:3 G5:3 F5:2',
  'G5:2 D5:2 G5:2 B5:2 A5:4 G5:4',
  'E5:2 A5:2 E5:2 C5:2 E5:2 A5:2 E5:2 C5:2',
  'E5:2 G5:2 E5:2 C5:2 D5:2 E5:2 D5:2 B4:2',
  'C5:2 F5:2 A5:2 F5:2 C6:4 A5:4',
  'B5:4 G#5:4 E5:2 G#5:2 B5:2 E5:2',
  // B
  'D5:6 F5:6 A5:4',
  'G5:2 F5:2 E5:2 F5:2 D5:8',
  'C5:6 E5:6 A5:4',
  'G5:2 E5:2 D5:2 E5:2 C5:8',
  'Bb4:6 D5:6 F5:4',
  'Bb5:4 A5:2 F5:2 D5:4 F5:4',
  'E5:2 E5:2 G#5:2 E5:2 B5:2 E5:2 G#5:2 E5:2',
  'B5:2 G#5:2 E5:2 B4:2 D5:2 E5:2 G#5:2 B5:2',
];

/** Galloping bass: three "dum da-da" figures, then an accent and a pickup. */
const gallop = (r: string, o: string): string =>
  `${r}:2 ${r}:1 ${r}:1 ${r}:2 ${r}:1 ${r}:1 ${r}:2 ${r}:1 ${r}:1 ${o}:2 ${r}:2`;
const BOSS_BASS: Record<string, string> = {
  Am: gallop('A2', 'A3'),
  F: gallop('F2', 'F3'),
  G: gallop('G2', 'G3'),
  E: gallop('E2', 'E3'),
  Dm: gallop('D3', 'A3'),
  Bb: gallop('Bb2', 'Bb3'),
};

const BOSS_ARP: Record<string, string> = {
  Am: arp8('A3', 'C4', 'E4'),
  F: arp8('A3', 'C4', 'F4'),
  G: arp8('G3', 'B3', 'D4'),
  E: arp8('G#3', 'B3', 'E4'),
  Dm: arp8('A3', 'D4', 'F4'),
  Bb: arp8('Bb3', 'D4', 'F4'),
};

const B_MAIN = 'k.h.s.hkk.h.s.h.';
const B_ALT = 'k.h.s.hkk.k.s.ss';
const B_FILL = 'k.k.s.s.kks.ssss';
const B_PUSH = 'k.hks.h.k.hks.h.';
const BOSS_DRUMS_A = [B_MAIN, B_MAIN, B_MAIN, B_ALT, B_MAIN, B_MAIN, B_MAIN, B_FILL];
const BOSS_DRUMS_B = [B_PUSH, B_PUSH, B_PUSH, B_ALT, B_PUSH, B_PUSH, B_PUSH, B_FILL];

const BOSS = makeTrack(164, 'A minor', 16, [
  toneCh('lead', { wave: 'p25', vol: 0.16, gate: 0.8, sus: 0.5 }, BOSS_LEAD),
  toneCh('arp', { wave: 'p12', vol: 0.06, gate: 0.55, sus: 0.3 }, [
    ...byChord(BOSS_A, BOSS_ARP),
    ...byChord(BOSS_A, BOSS_ARP),
    ...byChord(BOSS_B, BOSS_ARP),
  ]),
  toneCh(
    'bass',
    { wave: 'tri', vol: 0.38, gate: 0.8, sus: 0.85, layer: { wave: 'p25', vol: 0.03, semis: 12 } },
    [...byChord(BOSS_A, BOSS_BASS), ...byChord(BOSS_A, BOSS_BASS), ...byChord(BOSS_B, BOSS_BASS)],
  ),
  drumCh(0.28, [...BOSS_DRUMS_A, ...BOSS_DRUMS_A, ...BOSS_DRUMS_B]),
]);

// --- swamp: slow and lurching, E minor with a flat second, 4/4, 16 bars -----

const SWAMP_CHORDS = 'Em Em C B Em Em Am B Em D C B Am Em F B';

const SWAMP_LEAD = [
  'E4:4 G4:2 B4:6 -:4',
  '-:4 A4:2 G4:2 E4:8',
  'C5:6 B4:2 G4:4 E4:4',
  'F#4:4 D#4:4 B3:8',
  'E4:2 -:2 E4:2 G4:2 B4:4 D5:4',
  'C5:2 B4:2 G4:4 E4:8',
  'A4:4 C5:4 E5:6 -:2',
  'D#5:4 B4:4 F#4:8',
  'E5:6 D5:2 B4:4 G4:4',
  'A4:6 F#4:2 D4:8',
  'G4:4 E4:4 C4:6 -:2',
  'B3:4 D#4:4 F#4:4 B4:4',
  'A4:2 -:2 A4:2 C5:2 E5:8',
  'B4:4 G4:4 E4:8',
  'F4:6 A4:2 C5:4 F5:4',
  'D#5:4 B4:4 F#4:4 B3:4',
];

/** Squelching bass: a heavy root, a short repeat, the fifth, and the root again. */
const squelch = (r: string, f: string): string => `${r}:3 -:1 ${r}:2 -:2 ${f}:3 -:1 ${r}:4`;
const SWAMP_BASS: Record<string, string> = {
  Em: squelch('E2', 'B2'),
  C: squelch('C3', 'G2'),
  B: squelch('B2', 'F#2'),
  Am: squelch('A2', 'E3'),
  D: squelch('D3', 'A2'),
  F: squelch('F2', 'C3'),
};

/** Two croaks off the beat, twice a bar. */
const croak = (a: string, b: string): string => `-:2 ${a}:1 ${a}:1 -:4 -:2 ${b}:1 ${b}:1 -:4`;
const SWAMP_CROAK: Record<string, string> = {
  Em: croak('G3', 'B3'),
  C: croak('G3', 'C4'),
  B: croak('F#3', 'B3'),
  Am: croak('A3', 'C4'),
  D: croak('F#3', 'A3'),
  F: croak('A3', 'C4'),
};

const S_ONE = 'k.....h.s.....h.';
const S_TOM = 'k.....h.s...t.t.';
const SWAMP_DRUMS = [S_ONE, S_ONE, S_ONE, S_TOM, S_ONE, S_ONE, S_ONE, S_TOM, S_ONE, S_ONE, S_ONE, S_TOM, S_ONE, S_ONE, S_TOM, S_TOM];

const SWAMP = makeTrack(92, 'E minor', 16, [
  toneCh('lead', { wave: 'tri', vol: 0.22, gate: 0.85, sus: 0.5, echo: [4, 0.25], layer: { wave: 'p50', vol: 0.025, semis: 0 } }, SWAMP_LEAD),
  toneCh('croak', { wave: 'p12', vol: 0.06, gate: 0.5, sus: 0.2 }, byChord(SWAMP_CHORDS, SWAMP_CROAK)),
  toneCh('bass', { wave: 'tri', vol: 0.38, gate: 0.85, sus: 0.7 }, byChord(SWAMP_CHORDS, SWAMP_BASS)),
  drumCh(0.2, SWAMP_DRUMS, 'fight'),
], true);

// --- temple: a slow drowned chant, B minor, 3/4 (12 steps per bar), 16 bars --

const TEMPLE_CHORDS = 'Bm Bm G F# Bm Bm Em F# D A G F# Em Bm G F#';

const TEMPLE_LEAD = [
  'B4:6 D5:6',
  'F#5:8 E5:4',
  'D5:6 B4:6',
  'A#4:8 C#5:4',
  'B4:4 D5:4 F#5:4',
  'B5:8 A5:4',
  'G5:6 E5:6',
  'F#5:12',
  'A5:6 F#5:6',
  'E5:8 C#5:4',
  'D5:6 B4:6',
  'C#5:8 A#4:4',
  'E5:4 G5:4 B5:4',
  'F#5:8 D5:4',
  'G5:6 B4:6',
  'A#4:6 F#4:6',
];

/** A held root, then the fifth. */
const drone = (r: string, f: string): string => `${r}:8 ${f}:4`;
const TEMPLE_BASS: Record<string, string> = {
  Bm: drone('B2', 'F#3'),
  G: drone('G2', 'D3'),
  'F#': drone('F#2', 'C#3'),
  Em: drone('E2', 'B2'),
  D: drone('D3', 'A2'),
  A: drone('A2', 'E3'),
};

/** Two bells a bar, high and far away. */
const bells = (a: string, b: string): string => `-:4 ${a}:2 -:2 ${b}:2 -:2`;
const TEMPLE_BELLS: Record<string, string> = {
  Bm: bells('B5', 'F#5'),
  G: bells('B5', 'G5'),
  'F#': bells('A#5', 'F#5'),
  Em: bells('G5', 'E5'),
  D: bells('A5', 'F#5'),
  A: bells('A5', 'E5'),
};

const T_TOLL = 't...........';
const T_STEP = 'k.....h.....';
const TEMPLE_DRUMS = [T_TOLL, T_STEP, T_STEP, T_STEP, T_TOLL, T_STEP, T_STEP, T_STEP, T_TOLL, T_STEP, T_STEP, T_STEP, T_TOLL, T_STEP, T_STEP, T_TOLL];

const TEMPLE = makeTrack(84, 'B minor', 12, [
  toneCh('lead', { wave: 'tri', vol: 0.2, gate: 0.95, sus: 0.8, layer: { wave: 'p25', vol: 0.04, semis: 12 } }, TEMPLE_LEAD),
  toneCh('bells', { wave: 'p12', vol: 0.05, gate: 0.4, sus: 0.15, echo: [3, 0.4] }, byChord(TEMPLE_CHORDS, TEMPLE_BELLS)),
  toneCh('bass', { wave: 'tri', vol: 0.36, gate: 0.95, sus: 0.85 }, byChord(TEMPLE_CHORDS, TEMPLE_BASS)),
  drumCh(0.2, TEMPLE_DRUMS, 'fight'),
], true);

// --- graveyard: a cold music box over a tolling bell, G minor, 4/4, 16 bars ---

const GRAVEYARD_CHORDS = 'Gm Cm Gm D Gm Cm Eb D Bb F Eb D Gm Cm D Gm';

// Every note starts four steps clear of anything its echo would grate against.
const GRAVEYARD_LEAD = [
  'D6:4 Bb5:2 G5:2 Bb5:6 -:2',
  'C6:4 G5:2 Eb5:2 G5:6 -:2',
  'Bb5:2 D6:2 G5:4 D5:6 -:2',
  'F#5:4 A5:4 D5:8',
  'D6:4 Bb5:2 G5:2 D6:4 Bb5:4',
  'Eb6:4 C6:2 G5:2 C6:6 -:2',
  'G5:2 Bb5:2 Eb6:4 Bb5:6 -:2',
  'A5:6 F#5:2 D5:8',
  'D6:4 F6:2 D6:2 Bb5:6 -:2',
  'C6:4 F6:2 C6:2 A5:6 -:2',
  'Bb5:4 Eb6:2 Bb5:2 G5:6 -:2',
  'F#5:2 A5:2 D6:4 C6:4 D5:4',
  'G5:2 -:2 G5:2 Bb5:2 D6:4 -:4',
  'Eb6:4 C6:4 G5:6 -:2',
  'F#5:2 A5:2 C6:4 A5:4 D5:4',
  'G5:8 -:2 D5:2 G5:2 Bb5:2',
];

/** The bell: the root struck on the bar and left to ring, the fifth on the last beat. */
const knell = (r: string, f: string): string => `${r}:12 ${f}:4`;
const GRAVEYARD_BELL: Record<string, string> = {
  Gm: knell('G2', 'D3'),
  Cm: knell('C3', 'G2'),
  Eb: knell('Eb3', 'Bb2'),
  D: knell('D3', 'A2'),
  Bb: knell('Bb2', 'F3'),
  F: knell('F2', 'C3'),
};

/** Two soft notes on the middle beats, between the bell and its fifth. */
const lull = (a: string, b: string): string => `-:4 ${a}:4 ${b}:4 -:4`;
const GRAVEYARD_HARP: Record<string, string> = {
  Gm: lull('Bb3', 'D4'),
  Cm: lull('C4', 'Eb4'),
  Eb: lull('Bb3', 'Eb4'),
  D: lull('A3', 'F#4'),
  Bb: lull('D4', 'F4'),
  F: lull('A3', 'C4'),
};

const G_TICK = '....h.......h...';
const G_TURN = '....h.......h.h.';
const GRAVEYARD_DRUMS = [
  G_TICK, G_TICK, G_TICK, G_TURN,
  G_TICK, G_TICK, G_TICK, G_TURN,
  G_TICK, G_TICK, G_TICK, G_TURN,
  G_TICK, G_TICK, G_TICK, G_TURN,
];

const GRAVEYARD = makeTrack(100, 'G minor', 16, [
  toneCh(
    'lead',
    { wave: 'sine', vol: 0.18, gate: 0.95, sus: 0.08, echo: [4, 0.22], layer: { wave: 'p12', vol: 0.02, semis: 12 } },
    GRAVEYARD_LEAD,
  ),
  toneCh('harp', { wave: 'tri', vol: 0.1, gate: 0.9, sus: 0.2 }, byChord(GRAVEYARD_CHORDS, GRAVEYARD_HARP)),
  toneCh(
    'bell',
    { wave: 'tri', vol: 0.34, gate: 0.95, sus: 0.2, layer: { wave: 'sine', vol: 0.06, semis: 19 } },
    byChord(GRAVEYARD_CHORDS, GRAVEYARD_BELL),
  ),
  drumCh(0.22, GRAVEYARD_DRUMS, 'fight'),
], true);

// --- crypt: a creeping bass under a hollow lead, C minor, 4/4, 16 bars -------

const CRYPT_CHORDS = 'Cm Cm Fm Cm Cm Cm Ab G Fm Fm Cm Cm Ab Fm G G';

// Held notes keep off the bass's passing notes: nothing sits a semitone over them.
const CRYPT_LEAD = [
  '-:4 G4:4 Eb4:6 -:2',
  'G3:4 C4:8 -:4',
  '-:4 C5:4 Ab4:4 -:4',
  'G4:8 Eb4:6 -:2',
  '-:4 G4:4 C5:4 -:4',
  'Bb4:4 G4:8 -:4',
  'C5:6 Ab4:6 -:4',
  'D4:4 B3:6 -:6',
  'C5:8 Ab4:6 -:2',
  '-:4 Ab4:2 G4:2 F4:4 -:4',
  '-:8 Eb4:4 G4:4',
  'C5:10 -:6',
  'Eb5:6 C5:2 Ab4:4 -:4',
  'C5:6 -:2 F4:4 -:4',
  '-:4 D4:4 G4:6 -:2',
  'B3:8 D4:4 -:4',
];

/** Creeping bass: up two steps and back, a held breath, then a snatch at the note below. */
const creep = (r: string, s: string, t: string, n: string): string =>
  `${r}:2 ${s}:2 ${t}:2 ${s}:2 ${r}:4 -:1 ${n}:1 ${r}:2`;
const CRYPT_BASS: Record<string, string> = {
  Cm: creep('C3', 'D3', 'Eb3', 'B2'),
  Fm: creep('F2', 'G2', 'Ab2', 'E2'),
  Ab: creep('Ab2', 'Bb2', 'C3', 'G2'),
  G: creep('G2', 'Ab2', 'B2', 'F2'),
};

/** Two drips a bar, high up and off the beat. */
const drips = (a: string, b: string): string => `-:6 ${a}:1 -:3 ${b}:1 -:5`;
const CRYPT_DRIP: Record<string, string> = {
  Cm: drips('C6', 'G5'),
  Fm: drips('C6', 'Ab5'),
  Ab: drips('C6', 'Eb6'),
  G: drips('D6', 'G5'),
};

const K_BEAT = 'k.k.............';
const K_KNOCK = 'k.k.........t...';
const CRYPT_DRUMS = [
  K_BEAT, K_BEAT, K_BEAT, K_BEAT,
  K_BEAT, K_BEAT, K_BEAT, K_KNOCK,
  K_BEAT, K_BEAT, K_BEAT, K_BEAT,
  K_BEAT, K_BEAT, K_BEAT, K_KNOCK,
];

const CRYPT = makeTrack(80, 'C minor', 16, [
  toneCh('lead', { wave: 'p50', vol: 0.1, gate: 0.9, sus: 0.4, echo: [4, 0.28] }, CRYPT_LEAD),
  toneCh('drip', { wave: 'tri', vol: 0.08, gate: 0.6, sus: 0.1, echo: [3, 0.4] }, byChord(CRYPT_CHORDS, CRYPT_DRIP)),
  toneCh('bass', { wave: 'tri', vol: 0.34, gate: 0.8, sus: 0.6 }, byChord(CRYPT_CHORDS, CRYPT_BASS)),
  drumCh(0.2, CRYPT_DRUMS, 'fight'),
], true);

// --- pass: a lone whistle over a bare fifth, D dorian, 4/4, 16 bars ----------

const PASS_CHORDS = 'Dm Dm C G Dm Dm Am G F C G Dm Am C G Dm';

// Long notes and wide leaps, with the B natural that keeps the key from settling into plain minor.
const PASS_LEAD = [
  'A5:8 D6:6 -:2',
  'C6:2 B5:2 A5:8 -:4',
  'G5:6 E5:2 G5:8',
  'B5:4 D6:4 B5:6 -:2',
  'A5:8 D6:4 E6:4',
  'F6:6 E6:2 D6:8',
  'C6:4 A5:4 E5:6 -:2',
  'G5:4 B5:4 D6:8',
  'C6:6 A5:2 F5:8',
  'E5:4 G5:4 C6:6 -:2',
  'B5:6 A5:2 G5:4 D5:4',
  'A5:12 -:4',
  'E6:6 C6:2 A5:8',
  'G5:4 C6:4 E6:6 -:2',
  'D6:6 B5:2 G5:4 B5:4',
  'D6:10 -:2 A5:2 C6:2',
];

/** The drone: a root and its fifth with nothing between them, swelling and sinking once a bar like the wind. */
const bare = (r: string, f: string): string => `${r}+${f}:16`;
const PASS_DRONE: Record<string, string> = {
  Dm: bare('D2', 'A2'),
  C: bare('C3', 'G3'),
  G: bare('G2', 'D3'),
  Am: bare('A2', 'E3'),
  F: bare('F2', 'C3'),
};

/** Two plucked notes a bar, off the beat and far apart. */
const lone = (a: string, b: string): string => `-:6 ${a}:2 -:4 ${b}:2 -:2`;
const PASS_PLUCK: Record<string, string> = {
  Dm: lone('D4', 'A4'),
  C: lone('C4', 'G4'),
  G: lone('G3', 'D4'),
  Am: lone('A3', 'E4'),
  F: lone('F3', 'C4'),
};

const P_STEP = 'k.....h.k...h...';
const P_TURN = 'k.....h.k...t.t.';
const PASS_DRUMS = [
  P_STEP, P_STEP, P_STEP, P_TURN,
  P_STEP, P_STEP, P_STEP, P_TURN,
  P_STEP, P_STEP, P_STEP, P_TURN,
  P_STEP, P_STEP, P_STEP, P_TURN,
];

const PASS = makeTrack(84, 'D dorian', 16, [
  toneCh(
    'lead',
    { wave: 'sine', vol: 0.15, gate: 0.96, sus: 0.85, echo: [6, 0.14], layer: { wave: 'tri', vol: 0.02, semis: 12 }, attack: 0.05, release: 0.12 },
    PASS_LEAD,
  ),
  toneCh('pluck', { wave: 'tri', vol: 0.12, gate: 0.9, sus: 0.12, echo: [3, 0.3] }, byChord(PASS_CHORDS, PASS_PLUCK)),
  toneCh(
    'drone',
    { wave: 'tri', vol: 0.17, gate: 1, sus: 1, layer: { wave: 'sine', vol: 0.04, semis: 12 }, attack: 0.5, release: 0.6 },
    byChord(PASS_CHORDS, PASS_DRONE),
  ),
  drumCh(0.2, PASS_DRUMS, 'fight'),
], true);

// --- fortress: a slow march under a stern horn, E minor, 4/4, 16 bars --------

const FORTRESS_CHORDS = 'Em Em C D Em Em Am B G D C B Em Am B Em';

// Horn calls: dotted steps and plain fourths and fifths, kept low.
const FORTRESS_LEAD = [
  'E4:6 B3:2 E4:4 G4:4',
  'F#4:3 G4:1 F#4:4 E4:8',
  'G4:6 E4:2 C4:4 E4:4',
  'F#4:4 A4:4 D4:6 -:2',
  'E4:6 B3:2 E4:4 G4:4',
  'B4:8 G4:3 A4:1 B4:4',
  'C5:6 B4:2 A4:4 E4:4',
  'F#4:4 D#4:4 B3:6 -:2',
  'D5:6 B4:2 G4:4 B4:4',
  'A4:3 B4:1 A4:4 F#4:6 -:2',
  'G4:6 E4:2 G4:4 C5:4',
  'B4:8 F#4:4 D#4:4',
  'E5:6 B4:2 G4:4 E4:4',
  'A4:3 B4:1 C5:4 A4:6 -:2',
  'B4:4 A4:4 F#4:4 D#4:4',
  'E4:12 -:2 B3:2',
];

/** The tread: a boot down on every beat, root and fifth by turns, and two quick steps to bring the next bar in. */
const tread = (r: string, f: string): string => `${r}:3 -:1 ${f}:3 -:1 ${r}:3 -:1 ${f}:2 ${r}:2`;
const FORTRESS_BASS: Record<string, string> = {
  Em: tread('E2', 'B2'),
  C: tread('C3', 'G2'),
  D: tread('D3', 'A2'),
  Am: tread('A2', 'E2'),
  B: tread('B2', 'F#2'),
  G: tread('G2', 'D3'),
};

// Two held pipes a bar, as from an organ at the far end of a hall.
const FORTRESS_PIPES: Record<string, string> = {
  Em: 'G3+B3:16',
  C: 'G3+C4:16',
  D: 'F#3+A3:16',
  Am: 'A3+C4:16',
  B: 'F#3+B3:16',
  G: 'B3+D4:16',
};

const W_MARCH = 'k...s.s.k...s...';
const W_ROLL = 'k...s.s.k.s.s.ss';
const FORTRESS_DRUMS = [
  W_MARCH, W_MARCH, W_MARCH, W_ROLL,
  W_MARCH, W_MARCH, W_MARCH, W_ROLL,
  W_MARCH, W_MARCH, W_MARCH, W_ROLL,
  W_MARCH, W_MARCH, W_MARCH, W_ROLL,
];

const FORTRESS = makeTrack(76, 'E minor', 16, [
  toneCh(
    'lead',
    { wave: 'saw', vol: 0.065, gate: 0.9, sus: 0.7, layer: { wave: 'tri', vol: 0.1, semis: -12 }, attack: 0.03, release: 0.08 },
    FORTRESS_LEAD,
  ),
  toneCh('pipes', { wave: 'p50', vol: 0.03, gate: 1, sus: 1, attack: 0.15, release: 0.3 }, byChord(FORTRESS_CHORDS, FORTRESS_PIPES)),
  toneCh('bass', { wave: 'tri', vol: 0.36, gate: 0.9, sus: 0.6 }, byChord(FORTRESS_CHORDS, FORTRESS_BASS)),
  drumCh(0.2, FORTRESS_DRUMS, 'fight'),
], true);

// --- harbour: a boat song nobody is left to sing, C mixolydian, 6/8 (12 steps per bar), 16 bars ---

const HARBOUR_CHORDS = 'C C Bb C F C Gm C Am F Bb Gm Dm Bb Gm C';

// Two pulls to a bar, a long note and a short one, and the flat seventh wherever it would have been glad.
const HARBOUR_LEAD = [
  'G4:4 C5:2 E5:6',
  'D5:4 C5:2 G4:6',
  'F4:4 Bb4:2 D5:6',
  'C5:4 D5:2 E5:4 -:2',
  'F5:4 E5:2 C5:4 A4:2',
  'G4:4 C5:2 E5:6',
  'D5:4 Bb4:2 G4:4 Bb4:2',
  'C5:10 -:2',
  'E5:4 A5:2 G5:6',
  'F5:4 A5:2 C6:4 A5:2',
  'Bb5:4 F5:2 D5:6',
  'D5:4 G5:2 Bb5:4 G5:2',
  'A5:4 F5:2 D5:6',
  'D5:4 F5:2 Bb4:4 D5:2',
  'G4:4 Bb4:2 D5:4 Bb4:2',
  'C5:8 -:2 G4:2',
];

/** The oar: a long pull on the root, the fifth as the blade comes back, and a shorter pull. */
const pull = (r: string, f: string): string => `${r}:5 -:1 ${f}:2 ${r}:3 -:1`;
const HARBOUR_BASS: Record<string, string> = {
  C: pull('C3', 'G2'),
  Bb: pull('Bb2', 'F3'),
  F: pull('F2', 'C3'),
  Gm: pull('G2', 'D3'),
  Am: pull('A2', 'E3'),
  Dm: pull('D3', 'A2'),
};

/** A squeezebox somewhere ashore: two notes drawn out and let go, once on each pull. */
const squeeze = (a: string): string => `${a}:5 -:1 ${a}:5 -:1`;
const HARBOUR_BOX: Record<string, string> = {
  C: squeeze('E4+G4'),
  Bb: squeeze('D4+F4'),
  F: squeeze('A3+C4'),
  Gm: squeeze('Bb3+D4'),
  Am: squeeze('C4+E4'),
  Dm: squeeze('F4+A4'),
};

const H_ROW = 'k...h.s...h.';
const H_TURN = 'k...h.s.k.t.';
const HARBOUR_DRUMS = [
  H_ROW, H_ROW, H_ROW, H_TURN,
  H_ROW, H_ROW, H_ROW, H_TURN,
  H_ROW, H_ROW, H_ROW, H_TURN,
  H_ROW, H_ROW, H_ROW, H_TURN,
];

const HARBOUR = makeTrack(88, 'C mixolydian', 12, [
  toneCh('lead', { wave: 'tri', vol: 0.2, gate: 0.9, sus: 0.45, echo: [6, 0.16], layer: { wave: 'p25', vol: 0.02, semis: 12 } }, HARBOUR_LEAD),
  toneCh('box', { wave: 'p50', vol: 0.028, gate: 1, sus: 0.9, attack: 0.12, release: 0.2 }, byChord(HARBOUR_CHORDS, HARBOUR_BOX)),
  toneCh('bass', { wave: 'tri', vol: 0.36, gate: 0.9, sus: 0.7 }, byChord(HARBOUR_CHORDS, HARBOUR_BASS)),
  drumCh(0.2, HARBOUR_DRUMS, 'fight'),
], true);

// --- belfry: plain hunt on six bells over a held tenor, G dorian, 4/4, 12 bars ---

const BELFRY_CHORDS = 'Gm Gm C Gm F F Bb C Dm Dm Gm Gm';

// A row to a bar: six bells, then the breath a band leaves before the next row. Twelve rows and they come round, so
// the loop ends where it began with nothing to mark the join.
const BELFRY_LEAD = plainHunt(RING).map((row) => `${row.map((bell) => `${bell}:2`).join(' ')} -:4`);

/** The tenor behind: the root held under the row, and its fifth through the breath. */
const behind = (r: string, f: string): string => `${r}:12 ${f}:4`;
const BELFRY_BASS: Record<string, string> = {
  Gm: behind('G2', 'D3'),
  C: behind('C3', 'G2'),
  F: behind('F2', 'C3'),
  Bb: behind('Bb2', 'F3'),
  Dm: behind('D3', 'A2'),
};

// What the tower keeps of the last row: two notes hanging in the stone, right through the breath.
const BELFRY_HUM: Record<string, string> = {
  Gm: 'Bb3+D4:16',
  C: 'C4+E4:16',
  F: 'A3+C4:16',
  Bb: 'Bb3+F4:16',
  Dm: 'A3+D4:16',
};

const R_ROW = 'k.......s.......';
const R_TURN = 'k.......s...t.t.';
const BELFRY_DRUMS = [R_ROW, R_ROW, R_ROW, R_TURN, R_ROW, R_ROW, R_ROW, R_TURN, R_ROW, R_ROW, R_ROW, R_TURN];

const BELFRY = makeTrack(76, 'G dorian', 16, [
  toneCh('lead', { wave: 'sine', vol: 0.17, gate: 0.95, sus: 0.1, echo: [3, 0.26], layer: { wave: 'tri', vol: 0.03, semis: 12 } }, BELFRY_LEAD),
  toneCh('hum', { wave: 'p50', vol: 0.022, gate: 1, sus: 1, attack: 0.3, release: 0.4 }, byChord(BELFRY_CHORDS, BELFRY_HUM)),
  toneCh('bass', { wave: 'tri', vol: 0.34, gate: 0.95, sus: 0.8, layer: { wave: 'sine', vol: 0.05, semis: 19 } }, byChord(BELFRY_CHORDS, BELFRY_BASS)),
  drumCh(0.2, BELFRY_DRUMS, 'fight'),
], true);

// --- waste: a rubbed glass over one low note, E flat acoustic, 5/4 (20 steps per bar), 16 bars ---

const WASTE_CHORDS = 'Eb Eb Eb Eb Cm Eb F Bb Eb F Cm Bb Eb F Eb Bb';

// Three beats and two to a bar, and a note is as often left to hang as followed. The A natural is the raised fourth
// and the D flat the flattened seventh; with them the scale is its own reflection about F, which is what the
// mausoleum is made of. Each bar, turned upside down, sits well over the bar before it: the mausoleum plays the two
// together.
const WASTE_LEAD = [
  'Bb4:12 F5:8',
  'A5:16 -:4',
  'F5:8 G5:4 Bb5:8',
  'Db5:12 -:8',
  'C5:12 Eb5:8',
  'G5:16 -:4',
  'C5:12 A5:8',
  'F5:16 -:4',
  'Bb5:12 A5:8',
  'G5:12 F5:8',
  'Eb5:16 -:4',
  '-:20',
  'Bb4:12 Eb5:8',
  'A5:12 G5:8',
  'Db5:12 Eb5:8',
  'F5:16 -:4',
];

// The ground: one low note to a bar, with the note a twelfth over it sounding inside it like an overtone.
const WASTE_GROUND: Record<string, string> = {
  Eb: 'Eb2:20',
  F: 'F2:20',
  Cm: 'C3:20',
  Bb: 'Bb2:20',
};

/** The haze: nothing for three beats, then two high notes a step apart, by turns, like air trembling over hot ground. */
const tremble = (a: string, b: string): string => `-:12 ${a}:2 ${b}:2 ${a}:2 ${b}:2`;
const WASTE_HAZE: Record<string, string> = {
  Eb: tremble('A5', 'Bb5'),
  F: tremble('G5', 'A5'),
  Cm: tremble('F5', 'G5'),
  Bb: tremble('C6', 'Bb5'),
};

/** What a fight adds underneath: three steps on the root and two on the fifth. */
const threeTwo = (r: string, f: string): string => `${r}:4 ${r}:4 ${r}:4 ${f}:4 ${f}:4`;
const WASTE_DRIVE: Record<string, string> = {
  Eb: threeTwo('Eb2', 'Bb2'),
  F: threeTwo('F2', 'C3'),
  Cm: threeTwo('C3', 'G2'),
  Bb: threeTwo('Bb2', 'F2'),
};

const D_HEAT = 'k...h...h...k...h...';
const D_TURN = 'k...h...h...k...t.t.';
const WASTE_DRUMS = [
  D_HEAT, D_HEAT, D_HEAT, D_TURN,
  D_HEAT, D_HEAT, D_HEAT, D_TURN,
  D_HEAT, D_HEAT, D_HEAT, D_TURN,
  D_HEAT, D_HEAT, D_HEAT, D_TURN,
];

// The lead's second wave is a hair sharp of the first, so every note beats slowly against itself: the shimmer.
const WASTE = makeTrack(72, 'Eb acoustic', 20, [
  toneCh(
    'lead',
    { wave: 'sine', vol: 0.13, gate: 1, sus: 1, layer: { wave: 'sine', vol: 0.055, semis: 0.08 }, attack: 0.35, release: 0.6 },
    WASTE_LEAD,
  ),
  toneCh('haze', { wave: 'sine', vol: 0.035, gate: 0.9, sus: 0.25 }, byChord(WASTE_CHORDS, WASTE_HAZE)),
  toneCh(
    'ground',
    { wave: 'tri', vol: 0.16, gate: 1, sus: 1, layer: { wave: 'sine', vol: 0.045, semis: 19 }, attack: 0.9, release: 1.1 },
    byChord(WASTE_CHORDS, WASTE_GROUND),
  ),
  toneCh('drive', { wave: 'tri', vol: 0.28, gate: 0.75, sus: 0.7, when: 'fight' }, byChord(WASTE_CHORDS, WASTE_DRIVE)),
  drumCh(0.2, WASTE_DRUMS, 'fight'),
], true);

// --- mausoleum: a canon in a looking-glass over one held note, B flat melodic minor, 5/4 (20 steps per bar), 16 bars ---

const MAUSOLEUM_CHORDS = 'Bb Bb Bb F Bb Bb Bb F Bb Bb Eb F Bb Bb F Bb';

// The waste's tune turned upside down about F, bar for bar: where that rose a fifth, this falls one. The same seven
// notes come out, but heard from B flat they are a minor key.
const MAUSOLEUM_LEAD = WASTE_LEAD.map(reflect);
// What the glass gives back: the tune the right way up, as it is in the waste, one bar behind. The loop's last bar
// is its first, so the canon has no join.
const MAUSOLEUM_GLASS = [...WASTE_LEAD.slice(-1), ...WASTE_LEAD.slice(0, -1)];

// The held note: the home note under nearly every bar, with its fifth or its fourth now and then.
const MAUSOLEUM_TONE: Record<string, string> = {
  Bb: 'Bb2:20',
  F: 'F2:20',
  Eb: 'Eb2:20',
};

/** What a fight adds underneath: the waste's bar turned round, two steps and then three. */
const twoThree = (r: string, f: string): string => `${r}:4 ${f}:4 ${r}:4 ${r}:4 ${f}:4`;
const MAUSOLEUM_STEP: Record<string, string> = {
  Bb: twoThree('Bb2', 'F3'),
  F: twoThree('F2', 'C3'),
  Eb: twoThree('Eb2', 'Bb2'),
};

const M_PACE = 'k...h...k...h...h...';
const M_TURN = 'k...h...k...t...t...';
const MAUSOLEUM_DRUMS = [
  M_PACE, M_PACE, M_PACE, M_TURN,
  M_PACE, M_PACE, M_PACE, M_TURN,
  M_PACE, M_PACE, M_PACE, M_TURN,
  M_PACE, M_PACE, M_PACE, M_TURN,
];

// A small hammer on a steel bar: the note, and the one two octaves over it. Neither voice has an echo: each is the other's.
const MAUSOLEUM = makeTrack(60, 'Bb melodic minor', 20, [
  toneCh('lead', { wave: 'sine', vol: 0.17, gate: 0.95, sus: 0.06, layer: { wave: 'sine', vol: 0.03, semis: 24 } }, MAUSOLEUM_LEAD),
  toneCh('glass', { wave: 'sine', vol: 0.1, gate: 0.95, sus: 0.06, layer: { wave: 'sine', vol: 0.018, semis: 24 } }, MAUSOLEUM_GLASS),
  toneCh(
    'tone',
    { wave: 'sine', vol: 0.2, gate: 1, sus: 1, layer: { wave: 'tri', vol: 0.03, semis: 12 }, attack: 0.7, release: 0.9 },
    byChord(MAUSOLEUM_CHORDS, MAUSOLEUM_TONE),
  ),
  toneCh('step', { wave: 'tri', vol: 0.26, gate: 0.5, sus: 0.6, when: 'fight' }, byChord(MAUSOLEUM_CHORDS, MAUSOLEUM_STEP)),
  drumCh(0.2, MAUSOLEUM_DRUMS, 'fight'),
], true);

/** Exported for tooling and tests; the game only needs `audio`. */
export const MUSIC: Record<MusicTrack, TrackData> = {
  hub: HUB,
  forest: FOREST,
  cave: CAVE,
  swamp: SWAMP,
  temple: TEMPLE,
  graveyard: GRAVEYARD,
  crypt: CRYPT,
  pass: PASS,
  fortress: FORTRESS,
  harbour: HARBOUR,
  belfry: BELFRY,
  waste: WASTE,
  mausoleum: MAUSOLEUM,
  boss: BOSS,
};

// ---------------------------------------------------------------------------
// Engine
// ---------------------------------------------------------------------------

interface Engine {
  c: AudioContext;
  music: GainNode;
  sfx: GainNode;
  noise: AudioBuffer;
  waves: Partial<Record<Wave, PeriodicWave>>;
  /** How much of each room's echo is heard. Only the room the listener stands in is turned up. */
  rooms: Record<Room, GainNode>;
  /** The way in to a long, dark echo that belongs to no room: the music box's story phrases are played through it. */
  hall: GainNode;
  /** The way in to the far, dark space a scape is played in. Made when the first one starts; null if it cannot be. */
  air?: GainNode | null;
}

const TICK_MS = 30;
const LOOKAHEAD = 0.16;
const FADE = 0.4;
const SFX_MIN_GAP_MS = 40;

/** Each room's echo: how long it rings, how dark it is, and how loud it is beside the sound itself. */
const ROOMS: Record<Room, { secs: number; dark: number; wet: number }> = {
  open: { secs: 0.9, dark: 0.5, wet: 0.3 },
  stone: { secs: 2.6, dark: 0.25, wet: 0.9 },
};
/** The echo the music box's story phrases are played through: longer than any room's. */
const HALL = { secs: 3.6, dark: 0.3, wet: 0.7 };
/** How much of the music goes to the echo, beside the sound effects. */
const MUSIC_SEND = 0.5;
const ROOM_FADE = 0.5;

let eng: Engine | null = null;
let wantedRoom: Room = 'open';
const vols = { music: 0.35, sfx: 0.6 };
let lastResumeAt = 0;

function quiet(p: Promise<void> | undefined): void {
  if (p && typeof p.catch === 'function') p.catch(() => {});
}

function isHidden(): boolean {
  return typeof document !== 'undefined' && document.hidden === true;
}

/** Band-limited pulse wave, slightly rolled off so it never gets piercing. */
function pulseWave(c: AudioContext, duty: number): PeriodicWave {
  const harmonics = 32;
  const real = new Float32Array(harmonics + 1);
  const imag = new Float32Array(harmonics + 1);
  for (let k = 1; k <= harmonics; k++) {
    const x = (Math.PI * k) / (harmonics + 1);
    const taper = Math.sin(x) / x;
    real[k] = ((2 * Math.sin(2 * Math.PI * k * duty)) / (Math.PI * k)) * taper;
    imag[k] = ((2 * (1 - Math.cos(2 * Math.PI * k * duty))) / (Math.PI * k)) * taper;
  }
  return c.createPeriodicWave(real, imag);
}

/**
 * The echo of a room, as the sound of one clap in it: noise that dies away, darker as it fades, a little different in
 * each ear. A convolver plays every sound through it.
 */
function impulse(c: AudioContext, secs: number, dark: number): AudioBuffer {
  const n = Math.floor(c.sampleRate * secs);
  const gap = Math.floor(c.sampleRate * 0.012); // the first echo is a moment behind the sound
  const buf = c.createBuffer(2, n, c.sampleRate);
  for (let ch = 0; ch < 2; ch++) {
    const data = buf.getChannelData(ch);
    let low = 0;
    for (let i = gap; i < n; i++) {
      const k = (i - gap) / (n - gap);
      // a one-pole low-pass that closes as the tail fades: the high end of an echo dies first
      low += (Math.random() * 2 - 1 - low) * (dark + (1 - dark) * (1 - k) ** 2);
      data[i] = low * Math.exp(-6.9 * k);
    }
  }
  return buf;
}

function createEngine(): Engine | null {
  if (typeof window === 'undefined') return null;
  const w = window as unknown as {
    AudioContext?: typeof AudioContext;
    webkitAudioContext?: typeof AudioContext;
  };
  const Ctor = w.AudioContext ?? w.webkitAudioContext;
  if (!Ctor) return null;
  try {
    return buildEngine(new Ctor(), vols.music, vols.sfx);
  } catch {
    return null;
  }
}

/** Everything between a sound and the speakers, in a context: the live one, or one that renders to a buffer. */
function buildEngine(c: AudioContext, musicVol: number, sfxVol: number): Engine | null {
  try {

    // music -> lowpass --+--------\
    //                    |         +--> limiter -> headroom -> speakers
    // sfx ---------------|-+------/
    //                    v v     /
    //                   echo ---/      one convolver for each room, only the listener's turned up
    const limiter = c.createDynamicsCompressor();
    limiter.threshold.value = -10;
    limiter.knee.value = 8;
    limiter.ratio.value = 12;
    limiter.attack.value = 0.002;
    limiter.release.value = 0.2;
    const headroom = c.createGain();
    headroom.gain.value = 0.85;
    limiter.connect(headroom);
    headroom.connect(c.destination);

    const music = c.createGain();
    music.gain.value = musicVol;
    const soften = c.createBiquadFilter();
    soften.type = 'lowpass';
    soften.frequency.value = 6500;
    soften.Q.value = 0.5;
    music.connect(soften);
    soften.connect(limiter);

    const sfx = c.createGain();
    sfx.gain.value = sfxVol;
    sfx.connect(limiter);

    const echo = c.createGain();
    sfx.connect(echo);
    const musicSend = c.createGain();
    musicSend.gain.value = MUSIC_SEND;
    soften.connect(musicSend);
    musicSend.connect(echo);
    const room = (name: Room): GainNode => {
      const wet = c.createGain();
      wet.gain.value = name === wantedRoom ? ROOMS[name].wet : 0;
      wet.connect(limiter);
      try {
        const conv = c.createConvolver();
        conv.buffer = impulse(c, ROOMS[name].secs, ROOMS[name].dark);
        echo.connect(conv);
        conv.connect(wet);
      } catch {
        // No echo: everything still plays, dry.
      }
      return wet;
    };
    const rooms = { open: room('open'), stone: room('stone') };

    // The hall comes back through the music, so it is as loud as the music is set and silent when the music is off.
    const hall = c.createGain();
    try {
      const conv = c.createConvolver();
      conv.buffer = impulse(c, HALL.secs, HALL.dark);
      const wet = c.createGain();
      wet.gain.value = HALL.wet;
      hall.connect(conv);
      conv.connect(wet);
      wet.connect(music);
    } catch {
      // No hall: the phrase still plays, dry.
    }

    const noise = c.createBuffer(1, Math.floor(c.sampleRate * 2), c.sampleRate);
    const data = noise.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;

    const waves: Partial<Record<Wave, PeriodicWave>> = {};
    try {
      waves.p50 = pulseWave(c, 0.5);
      waves.p25 = pulseWave(c, 0.25);
      waves.p12 = pulseWave(c, 0.125);
    } catch {
      // Plain square oscillators are used instead.
    }

    return { c, music, sfx, noise, waves, rooms, hall };
  } catch {
    return null;
  }
}

// ---------------------------------------------------------------------------
// Synth primitives
// ---------------------------------------------------------------------------

interface ToneOpts {
  w: Wave;
  /** Frequency in Hz. */
  f: number;
  /** Slide target in Hz, reached at the end of the note. */
  f2?: number;
  /** Duration in seconds. */
  d: number;
  /** Peak gain. */
  v: number;
  a?: number;
  r?: number;
  /** Sustain level relative to peak; 1 holds flat, 0 decays to silence. */
  s?: number;
  /** Vibrato: [rate in Hz, depth in Hz]. */
  vib?: [number, number];
}

interface NoiseOpts {
  ft: BiquadFilterType;
  f: number;
  f2?: number;
  q?: number;
  d: number;
  v: number;
  a?: number;
  r?: number;
  s?: number;
}

/** Attack, exponential decay toward the sustain level, short linear release. */
function envelope(p: AudioParam, t: number, d: number, v: number, a: number, r: number, s: number): void {
  const attack = Math.min(a, d * 0.4);
  const release = Math.min(r, d * 0.4);
  const hold = d - attack - release;
  p.setValueAtTime(0, t);
  p.linearRampToValueAtTime(v, t + attack);
  let level = v;
  if (s < 1 && hold > 0.004) {
    p.setTargetAtTime(v * s, t + attack, hold / 3);
    // Where the decay curve has got to after three time constants.
    level = v * (s + (1 - s) * Math.exp(-3));
  }
  p.setValueAtTime(level, t + d - release);
  p.linearRampToValueAtTime(0, t + d);
}

function tone(e: Engine, dest: AudioNode, t: number, o: ToneOpts): void {
  const c = e.c;
  const osc = c.createOscillator();
  const wave = e.waves[o.w];
  if (wave) osc.setPeriodicWave(wave);
  else if (o.w === 'tri') osc.type = 'triangle';
  else if (o.w === 'saw') osc.type = 'sawtooth';
  else if (o.w === 'sine') osc.type = 'sine';
  else osc.type = 'square';

  osc.frequency.setValueAtTime(o.f, t);
  if (o.f2 !== undefined) osc.frequency.exponentialRampToValueAtTime(Math.max(1, o.f2), t + o.d);

  const stopAt = t + o.d + 0.02;
  if (o.vib) {
    const lfo = c.createOscillator();
    const depth = c.createGain();
    lfo.frequency.value = o.vib[0];
    depth.gain.value = o.vib[1];
    lfo.connect(depth);
    depth.connect(osc.frequency);
    lfo.start(t);
    lfo.stop(stopAt);
  }

  const g = c.createGain();
  envelope(g.gain, t, o.d, o.v, o.a ?? 0.004, o.r ?? 0.02, o.s ?? 0.6);
  osc.connect(g);
  g.connect(dest);
  osc.start(t);
  osc.stop(stopAt);
}

function noise(e: Engine, dest: AudioNode, t: number, o: NoiseOpts): void {
  const c = e.c;
  const src = c.createBufferSource();
  src.buffer = e.noise;
  src.loop = true;

  const filter = c.createBiquadFilter();
  filter.type = o.ft;
  filter.Q.value = o.q ?? 0.8;
  filter.frequency.setValueAtTime(o.f, t);
  if (o.f2 !== undefined) filter.frequency.exponentialRampToValueAtTime(Math.max(20, o.f2), t + o.d);

  const g = c.createGain();
  envelope(g.gain, t, o.d, o.v, o.a ?? 0.002, o.r ?? 0.01, o.s ?? 0);
  src.connect(filter);
  filter.connect(g);
  g.connect(dest);
  src.start(t, Math.random() * 1.5);
  src.stop(t + o.d + 0.02);
}

function drum(e: Engine, dest: AudioNode, t: number, hit: DrumHit, vol: number): void {
  switch (hit) {
    case 'k':
      tone(e, dest, t, { w: 'tri', f: 150, f2: 48, d: 0.11, v: vol, s: 0.15, a: 0.002 });
      noise(e, dest, t, { ft: 'lowpass', f: 1200, d: 0.02, v: vol * 0.3 });
      break;
    case 's':
      noise(e, dest, t, { ft: 'bandpass', f: 1900, q: 0.6, d: 0.1, v: vol * 0.6 });
      tone(e, dest, t, { w: 'tri', f: 200, f2: 130, d: 0.06, v: vol * 0.45, s: 0.2, a: 0.002 });
      break;
    case 'h':
      noise(e, dest, t, { ft: 'highpass', f: 6500, d: 0.035, v: vol * 0.28 });
      break;
    case 'o':
      noise(e, dest, t, { ft: 'highpass', f: 6000, d: 0.14, v: vol * 0.24 });
      break;
    case 't':
      tone(e, dest, t, { w: 'tri', f: 130, f2: 70, d: 0.16, v: vol * 0.9, s: 0.2, a: 0.002 });
      break;
  }
}

// ---------------------------------------------------------------------------
// Sound effects
// ---------------------------------------------------------------------------

interface Fx {
  e: Engine;
  /** Start time on the context clock. */
  t: number;
  /** Small random pitch factor, used by the sounds that repeat constantly. */
  k: number;
  /** How many of this sound came just before it, for the ones that climb as they pile up. */
  n: number;
  /** Where this sound goes: the effects bus, or a quieter tap on it for one heard from a distance. */
  out: AudioNode;
  /** Which of its variations to play, for a sound that has several. */
  pick: number;
}

type ToneExtra = Partial<Pick<ToneOpts, 'f2' | 'a' | 'r' | 's' | 'vib'>>;
type NoiseExtra = Partial<Pick<NoiseOpts, 'f2' | 'q' | 'a' | 'r' | 's'>>;

/** Tone at `at` seconds after the effect starts. */
function T(x: Fx, w: Wave, f: number, at: number, d: number, v: number, o: ToneExtra = {}): void {
  tone(x.e, x.out, x.t + at, { w, f, d, v, ...o });
}

/** Filtered noise burst at `at` seconds after the effect starts. */
function N(x: Fx, ft: BiquadFilterType, f: number, at: number, d: number, v: number, o: NoiseExtra = {}): void {
  noise(x.e, x.out, x.t + at, { ft, f, d, v, ...o });
}

/**
 * A struck bar, like a music box or a kalimba: a sine that rings on as it dies away, under a brighter overtone that
 * is gone almost at once. It is the voice of everything gentle here: menus, pickups and the little tunes.
 */
function B(x: Fx, f: number, at: number, d: number, v: number): void {
  tone(x.e, x.out, x.t + at, { w: 'sine', f, d, v, a: 0.003, r: Math.min(0.08, d * 0.4), s: 0.08 });
  tone(x.e, x.out, x.t + at, { w: 'sine', f: f * 3, d: Math.min(d, 0.12), v: v * 0.2, a: 0.002, s: 0 });
}

/** A muted strike under water, with two slightly out-of-tune partials fading together. */
function submergedBell(x: Fx, f: number): void {
  N(x, 'lowpass', 620, 0, 0.22, 0.23, { f2: 150 });
  T(x, 'sine', f / 2, 0, 1.55, 0.22, { a: 0.04, s: 0.18, r: 0.55 });
  T(x, 'sine', f, 0, 1.1, 0.31, { a: 0.01, s: 0.12, r: 0.4 });
  for (const partial of [2, 2.014]) T(x, 'sine', f * partial, 0, 0.7, 0.08, { s: 0.07, r: 0.32 });
}

const phraseCache = new Map<string, NoteEv[]>();

function phrase(src: string): NoteEv[] {
  let events = phraseCache.get(src);
  if (!events) {
    events = parseNotes(src).events;
    phraseCache.set(src, events);
  }
  return events;
}

/** A short phrase in the music notation, `unit` seconds per length unit. */
function Q(x: Fx, w: Wave, src: string, at: number, unit: number, v: number, o: ToneExtra = {}): void {
  for (const ev of phrase(src)) {
    for (const m of ev.midis) {
      tone(x.e, x.out, x.t + at + ev.step * unit, { w, f: hz(m), d: ev.len * unit * 0.95, v, s: 0.5, ...o });
    }
  }
}

/** A phrase on the bars. Each note rings `ring` seconds past its place in the tune, over the notes that follow. */
function QB(x: Fx, src: string, at: number, unit: number, v: number, ring = 0.25): void {
  for (const ev of phrase(src)) {
    for (const m of ev.midis) B(x, hz(m), at + ev.step * unit, ev.len * unit + ring, v);
  }
}

/**
 * A sound made in somebody's throat with the mouth shut: a soft, slightly wavering tone that slides from one pitch
 * to another. A greeting is one or two of them.
 */
function H(x: Fx, f: number, f2: number, at: number, d: number, v = 0.22): void {
  const r = Math.min(0.08, d * 0.35);
  tone(x.e, x.out, x.t + at, { w: 'tri', f: f * x.k, f2: f2 * x.k, d, v, a: 0.03, r, s: 0.85, vib: [5.5, f * 0.012] });
  tone(x.e, x.out, x.t + at, { w: 'sine', f: f * 2 * x.k, f2: f2 * 2 * x.k, d, v: v * 0.25, a: 0.04, r, s: 0.7 });
}

/** The murmurs somebody may greet the hero with. One is picked each time, never the one before or the one before that. */
const TALK: Array<(x: Fx) => void> = [
  // "hmm": a long hum, sinking a little
  (x) => H(x, 150, 132, 0, 0.34),
  // "hm?": short and rising
  (x) => H(x, 138, 196, 0, 0.24),
  // "mm-hm": low, then higher
  (x) => {
    H(x, 140, 140, 0, 0.11);
    H(x, 182, 176, 0.15, 0.2);
  },
  // "oh": starting high and falling
  (x) => H(x, 196, 150, 0, 0.22, 0.24),
  // "ah... hm": a short fall, then a low hum
  (x) => {
    H(x, 168, 150, 0, 0.13);
    H(x, 132, 124, 0.17, 0.26);
  },
  // "heh": two quick breaths of a laugh
  (x) => {
    H(x, 160, 150, 0, 0.07, 0.18);
    H(x, 150, 138, 0.11, 0.09, 0.18);
  },
  // "hmm-mm?": down, then up again
  (x) => {
    H(x, 150, 126, 0, 0.18);
    H(x, 126, 164, 0.18, 0.2);
  },
];

/** Coins picked up in a run climb this scale from B5, a step each, and stay on the top note. */
const COIN_STEPS = [0, 2, 4, 7, 9, 12, 14];
/** How soon the next one must come to count as part of the run, ms. */
const CHAIN_MS = 900;

const SFX: Record<SfxName, (x: Fx) => void> = {
  // --- interface: the bars, struck softly ---
  ui: (x) => {
    B(x, 1175, 0, 0.09, 0.13);
  },
  deny: (x) => {
    T(x, 'tri', 220, 0, 0.07, 0.3, { s: 0.3 });
    T(x, 'tri', 165, 0.085, 0.13, 0.3, { s: 0.3 });
  },
  buy: (x) => {
    N(x, 'highpass', 6000, 0, 0.03, 0.08);
    QB(x, 'D6:1 A6:3', 0, 0.06, 0.15);
  },
  turn: (x) => {
    QB(x, 'G5:1 D6:1 G6:2', 0, 0.07, 0.24, 0.4);
  },

  // --- combat: short, soft-edged, slightly different every time ---
  punch: (x) => {
    N(x, 'lowpass', 900 * x.k, 0, 0.07, 0.4, { f2: 200 });
    T(x, 'tri', 190 * x.k, 0, 0.08, 0.45, { f2: 60, s: 0.2 });
  },
  swing: (x) => {
    N(x, 'bandpass', 700 * x.k, 0, 0.12, 0.38, { f2: 2600 * x.k, q: 1.5, a: 0.02, s: 0.4 });
    T(x, 'tri', 420 * x.k, 0, 0.09, 0.1, { f2: 180 });
  },
  shoot: (x) => {
    T(x, 'tri', 980 * x.k, 0, 0.09, 0.3, { f2: 320 * x.k, s: 0.2 });
    N(x, 'highpass', 3500, 0, 0.035, 0.16);
  },
  hit: (x) => {
    N(x, 'bandpass', 2000 * x.k, 0, 0.05, 0.3, { q: 0.8 });
    T(x, 'tri', 540 * x.k, 0, 0.07, 0.3, { f2: 230 * x.k, s: 0.3 });
  },
  thud: (x) => {
    // the crack of the blow, and the weight behind it
    N(x, 'bandpass', 1300 * x.k, 0, 0.06, 0.34, { q: 0.8 });
    N(x, 'lowpass', 520, 0, 0.13, 0.5, { f2: 110, s: 0.2 });
    T(x, 'tri', 170 * x.k, 0, 0.14, 0.5, { f2: 58, s: 0.25 });
  },
  slam: (x) => {
    N(x, 'bandpass', 1700 * x.k, 0, 0.05, 0.36, { q: 0.7 });
    N(x, 'lowpass', 900, 0, 0.3, 0.6, { f2: 80, s: 0.2 });
    T(x, 'tri', 150 * x.k, 0, 0.3, 0.6, { f2: 38, s: 0.3 });
    T(x, 'sine', 880 * x.k, 0, 0.12, 0.14, { f2: 1760, s: 0.2 });
  },
  heave: (x) => {
    N(x, 'bandpass', 320 * x.k, 0, 0.13, 0.22, { f2: 900 * x.k, q: 1.2, a: 0.04, s: 0.5 });
  },
  charged: (x) => {
    B(x, 1568, 0, 0.16, 0.16);
    B(x, 2349, 0.05, 0.28, 0.14);
    N(x, 'highpass', 6000, 0, 0.05, 0.06);
  },
  sizzle: (x) => {
    N(x, 'highpass', 3200 * x.k, 0, 0.16, 0.12, { f2: 6500, a: 0.01, s: 0.3 });
    N(x, 'bandpass', 1400 * x.k, 0.03, 0.02, 0.14, { q: 5, a: 0.001 });
    N(x, 'bandpass', 2100 * x.k, 0.09, 0.02, 0.1, { q: 5, a: 0.001 });
  },
  hurt: (x) => {
    T(x, 'tri', 250 * x.k, 0, 0.05, 0.38);
    T(x, 'tri', 180 * x.k, 0.05, 0.085, 0.38, { f2: 95 * x.k });
    N(x, 'lowpass', 1200, 0, 0.05, 0.2);
  },
  parry: (x) => {
    N(x, 'highpass', 4400, 0, 0.03, 0.16);
    T(x, 'tri', 390, 0, 0.06, 0.2, { f2: 190 });
    T(x, 'sine', 1320, 0, 0.25, 0.18, { s: 0.08 });
    T(x, 'sine', 1980, 0.04, 0.32, 0.13, { s: 0.08 });
  },
  block: (x) => {
    T(x, 'sine', 1245, 0, 0.16, 0.2, { s: 0.1 });
    T(x, 'sine', 1865, 0, 0.12, 0.12, { s: 0.1 });
    T(x, 'tri', 220, 0, 0.05, 0.3, { f2: 140 });
    N(x, 'highpass', 4000, 0, 0.025, 0.16);
  },
  dash: (x) => {
    N(x, 'bandpass', 500, 0, 0.16, 0.3, { f2: 4000, q: 2, s: 0.4 });
    T(x, 'sine', 330, 0, 0.12, 0.12, { f2: 990 });
  },

  // --- spells and bombs ---
  fire: (x) => {
    T(x, 'saw', 240, 0, 0.16, 0.14, { f2: 880 });
    T(x, 'p25', 440, 0.02, 0.2, 0.09, { f2: 1320, s: 0.2 });
    N(x, 'bandpass', 700, 0, 0.32, 0.4, { f2: 3200, q: 0.9, s: 0.3 });
  },
  shatter: (x) => {
    N(x, 'highpass', 3500, 0, 0.075, 0.23);
    for (const [i, hz] of [2110, 3130, 1730].entries()) T(x, 'sine', hz, i * 0.025, 0.12, 0.09, { s: 0.1 });
  },
  frost: (x) => {
    QB(x, 'C7:1 G6:1 E6:1 C6:1 G5:1 E5:2', 0, 0.04, 0.14, 0.3);
    T(x, 'tri', 1320, 0, 0.3, 0.1, { f2: 440 });
    N(x, 'highpass', 5000, 0, 0.35, 0.12, { f2: 9000, s: 0.3 });
  },
  explode: (x) => {
    N(x, 'lowpass', 2400, 0, 0.6, 0.7, { f2: 90, s: 0.15 });
    T(x, 'tri', 130, 0, 0.45, 0.6, { f2: 32, s: 0.3 });
    T(x, 'p50', 90, 0, 0.25, 0.16, { f2: 40 });
  },

  // --- water, gas and stone (map 2) ---
  splash: (x) => {
    N(x, 'lowpass', 2200, 0, 0.38, 0.5, { f2: 320, s: 0.2 });
    T(x, 'tri', 320, 0, 0.2, 0.2, { f2: 90 });
    N(x, 'highpass', 4200, 0.04, 0.22, 0.1, { s: 0.2 });
  },
  poison: (x) => {
    N(x, 'highpass', 2800, 0, 0.45, 0.16, { f2: 6500, a: 0.04, s: 0.4 });
    T(x, 'p12', 233 * x.k, 0, 0.3, 0.08, { f2: 165, vib: [14, 8] });
  },
  zap: (x) => {
    T(x, 'saw', 1900 * x.k, 0, 0.11, 0.12, { f2: 320 });
    T(x, 'p12', 2600, 0.02, 0.08, 0.07, { f2: 900, s: 0.2 });
    N(x, 'highpass', 5000, 0, 0.1, 0.14, { s: 0.2 });
  },
  crumble: (x) => {
    N(x, 'lowpass', 900, 0, 0.42, 0.45, { f2: 150, s: 0.3 });
    T(x, 'p50', 110, 0, 0.3, 0.14, { f2: 48 });
    N(x, 'bandpass', 1800, 0.08, 0.12, 0.16, { q: 2, s: 0.2 });
  },
  valve: (x) => {
    N(x, 'bandpass', 520, 0.1, 1.1, 0.34, { f2: 1500, q: 0.8, a: 0.15, s: 0.5 });
    T(x, 'tri', 82, 0, 0.5, 0.3, { f2: 60, s: 0.7 });
  },

  // --- bone, bell and ghost (map 3) ---
  bones: (x) => {
    // six dry knocks, falling in pitch and bunching up, then the heap settling
    const at = [0, 0.06, 0.11, 0.19, 0.25, 0.36];
    const f = [1500, 1150, 1700, 950, 1300, 800];
    for (let i = 0; i < at.length; i++) {
      N(x, 'bandpass', f[i] * x.k, at[i], 0.03, 0.4 - i * 0.03, { q: 4, a: 0.001 });
      T(x, 'tri', f[i] * 0.42 * x.k, at[i], 0.035, 0.2, { f2: f[i] * 0.3 * x.k, s: 0.1, a: 0.001 });
    }
    N(x, 'lowpass', 500, 0.3, 0.14, 0.25, { f2: 180 });
  },
  rise: (x) => {
    // earth shifting and a groan that climbs, with a run of clicks as the joints find each other
    N(x, 'lowpass', 300, 0, 0.55, 0.4, { f2: 1100, a: 0.08, s: 0.6 });
    T(x, 'saw', 55 * x.k, 0, 0.55, 0.15, { f2: 120 * x.k, vib: [11, 5], a: 0.06, s: 0.8 });
    T(x, 'tri', 48, 0, 0.5, 0.3, { f2: 96, a: 0.05, s: 0.8 });
    for (let i = 0; i < 4; i++) {
      N(x, 'bandpass', (900 + i * 350) * x.k, 0.14 + i * 0.1, 0.025, 0.24, { q: 4, a: 0.001 });
    }
  },
  lamp: (x) => {
    // an open fifth, high and thin, on a breath of flame
    N(x, 'highpass', 7000, 0, 0.12, 0.05, { a: 0.03, s: 0.3 });
    T(x, 'sine', noteHz('E6'), 0, 0.5, 0.2, { s: 0.1, r: 0.1, vib: [6, 4] });
    T(x, 'sine', noteHz('B6'), 0.07, 0.5, 0.13, { s: 0.1, r: 0.1 });
    T(x, 'p12', noteHz('E7'), 0.07, 0.25, 0.025, { s: 0.1 });
  },
  snuff: (x) => {
    // the puff, the lamp's note dropping away, then the wick hissing out
    N(x, 'bandpass', 900, 0, 0.14, 0.32, { f2: 350, q: 0.8, a: 0.03, s: 0.4 });
    T(x, 'sine', noteHz('E6'), 0, 0.16, 0.07, { f2: noteHz('E5'), s: 0.2 });
    N(x, 'highpass', 5200, 0.09, 0.4, 0.13, { f2: 3000, a: 0.02, s: 0.25 });
  },
  bellEast: (x) => submergedBell(x, noteHz('D3')),
  bellNorth: (x) => submergedBell(x, noteHz('F3')),
  bellWest: (x) => submergedBell(x, noteHz('A3')),
  bellSouth: (x) => submergedBell(x, noteHz('D4')),
  toll: (x) => {
    // a bell's partials: the hum an octave under the strike note, a minor third, a fifth and a beating octave over it
    const f = noteHz('G3');
    N(x, 'bandpass', 1400, 0, 0.03, 0.2, { q: 1.5, a: 0.001 });
    T(x, 'sine', f / 2, 0, 1.2, 0.34, { s: 0.15, r: 0.4 });
    T(x, 'tri', f, 0, 1.0, 0.3, { s: 0.08, a: 0.003, r: 0.3 });
    T(x, 'sine', f * 1.189, 0, 0.8, 0.12, { s: 0.05, r: 0.2 });
    T(x, 'sine', f * 1.5, 0, 0.6, 0.07, { s: 0.05, r: 0.1 });
    T(x, 'sine', f * 2, 0, 0.7, 0.08, { s: 0.05, r: 0.1 });
    T(x, 'sine', f * 2.012, 0, 0.7, 0.05, { s: 0.05, r: 0.1 });
  },
  wail: (x) => {
    // a cry that climbs an octave and sinks further than it rose, with a thin voice a fifth above
    const k = x.k;
    T(x, 'tri', 370 * k, 0, 0.3, 0.26, { f2: 740 * k, vib: [7, 12], a: 0.08, r: 0.1, s: 0.9 });
    T(x, 'tri', 740 * k, 0.22, 0.45, 0.26, { f2: 311 * k, vib: [7, 16], a: 0.08, r: 0.2, s: 0.7 });
    T(x, 'sine', 555 * k, 0, 0.3, 0.09, { f2: 1110 * k, vib: [7, 18], a: 0.08, r: 0.1, s: 0.9 });
    T(x, 'sine', 1110 * k, 0.22, 0.45, 0.09, { f2: 466 * k, vib: [7, 24], a: 0.08, r: 0.2, s: 0.7 });
    N(x, 'bandpass', 1100, 0, 0.65, 0.12, { f2: 2200, q: 3, a: 0.1, r: 0.15, s: 0.6 });
  },

  // --- glass and light (map 5) ---
  // it comes several times a second when a shot is caught between two walls, so it is small: one clear note, a trace
  // of the pane's own overtone, and the tap that set it going. No two are at quite the same pitch.
  chime: (x) => {
    T(x, 'sine', 2093 * x.k, 0, 0.16, 0.085, { a: 0.002, r: 0.05, s: 0.04 });
    T(x, 'sine', 5777 * x.k, 0, 0.05, 0.016, { a: 0.001, s: 0 });
    N(x, 'bandpass', 4200, 0, 0.008, 0.04, { q: 3, a: 0.0005 });
  },
  // brass turning on brass, dry, climbing a little; then the mirror seats with a clunk and its frame rings
  pivot: (x) => {
    T(x, 'p12', 300 * x.k, 0, 0.2, 0.06, { f2: 410 * x.k, a: 0.03, r: 0.04, s: 0.8, vib: [23, 15] });
    N(x, 'bandpass', 2300 * x.k, 0, 0.2, 0.05, { f2: 3000, q: 5, a: 0.03, r: 0.05, s: 0.7 });
    N(x, 'lowpass', 620, 0.22, 0.06, 0.28, { f2: 200 });
    T(x, 'tri', 140, 0.22, 0.07, 0.3, { f2: 85, s: 0.2 });
    T(x, 'sine', 1480 * x.k, 0.22, 0.24, 0.045, { s: 0.06 });
  },
  // a warm note that swells and climbs a fifth as it comes, its octave waking over it, and one soft bar struck where it
  // arrives: something has been switched on
  sunlit: (x) => {
    T(x, 'tri', noteHz('Eb4'), 0, 0.5, 0.2, { f2: noteHz('Bb4'), a: 0.2, r: 0.14, s: 1 });
    T(x, 'sine', noteHz('Eb5'), 0.06, 0.44, 0.09, { f2: noteHz('Bb5'), a: 0.2, r: 0.14, s: 1 });
    N(x, 'highpass', 5200, 0.2, 0.3, 0.025, { a: 0.15, r: 0.12, s: 0.8 });
    B(x, noteHz('Bb5'), 0.36, 0.22, 0.09);
  },

  // --- defeats ---
  // a soft pop and a puff, with one bright note after it: a thing sent packing
  monsterDie: (x) => {
    T(x, 'sine', 300 * x.k, 0, 0.07, 0.4, { f2: 760 * x.k, s: 0.5 });
    N(x, 'lowpass', 1500, 0.01, 0.2, 0.26, { f2: 300, a: 0.01, s: 0.2 });
    B(x, 1568 * x.k, 0.07, 0.28, 0.1);
  },
  death: (x) => {
    QB(x, 'B4:2 A4:2 G4:2 E4:3', 0, 0.085, 0.3, 0.35);
    T(x, 'tri', 165, 0.76, 0.6, 0.4, { f2: 82, s: 0.4 });
  },

  // --- pickups ---
  pickup: (x) => {
    QB(x, 'E5:1 A5:2', 0, 0.055, 0.22);
  },
  // coins that come in a run climb a scale, so a pile of them plays a little rising tune
  coin: (x) => {
    const f = hz(83 + COIN_STEPS[Math.min(x.n, COIN_STEPS.length - 1)]);
    B(x, f, 0, 0.07, 0.16);
    B(x, (f * 4) / 3, 0.06, 0.34, 0.2);
  },
  heart: (x) => {
    QB(x, 'C5:1 E5:1 G5:1 C6:3', 0, 0.065, 0.26, 0.35);
    Q(x, 'tri', 'C4:6', 0, 0.065, 0.2, { s: 0.3 });
  },
  key: (x) => {
    QB(x, 'A5:1 C#6:1 E6:1 A6:3', 0, 0.05, 0.17, 0.3);
  },

  // --- dungeon furniture ---
  door: (x) => {
    T(x, 'p50', 82, 0, 0.26, 0.13, { f2: 124, s: 0.9 });
    N(x, 'lowpass', 500, 0, 0.28, 0.3, { f2: 300, s: 0.8, a: 0.02 });
    T(x, 'tri', 95, 0.28, 0.12, 0.5, { f2: 48 });
    N(x, 'lowpass', 800, 0.28, 0.07, 0.35);
  },
  lever: (x) => {
    N(x, 'bandpass', 1600, 0, 0.03, 0.3, { q: 2 });
    T(x, 'tri', 233, 0, 0.04, 0.3);
    N(x, 'bandpass', 900, 0.09, 0.04, 0.35, { q: 2 });
    T(x, 'tri', 156, 0.09, 0.07, 0.32);
  },
  plate: (x) => {
    N(x, 'bandpass', 750, 0, 0.035, 0.35, { q: 1.5 });
    T(x, 'tri', 210, 0, 0.06, 0.4, { f2: 120 });
  },
  push: (x) => {
    for (let i = 0; i < 3; i++) {
      N(x, 'bandpass', 320 + i * 40, i * 0.09, 0.085, 0.4, { q: 0.9, a: 0.015, s: 0.6 });
    }
    T(x, 'tri', 62, 0, 0.28, 0.35, { s: 0.8 });
  },
  chest: (x) => {
    N(x, 'lowpass', 700, 0, 0.06, 0.35);
    T(x, 'tri', 150, 0, 0.07, 0.35, { f2: 90 });
    QB(x, 'G4:1 C5:1 E5:1 G5:4', 0.09, 0.07, 0.24, 0.4);
  },
  torch: (x) => {
    N(x, 'bandpass', 500, 0, 0.3, 0.35, { f2: 3000, q: 0.8, a: 0.03, s: 0.4 });
    T(x, 'saw', 150, 0, 0.18, 0.09, { f2: 420 });
    N(x, 'highpass', 5000, 0.12, 0.2, 0.07);
  },

  // --- puzzle feedback and the little tunes, on the bars over a plucked bass ---
  wrong: (x) => {
    T(x, 'tri', 311, 0, 0.13, 0.3, { s: 0.4 });
    T(x, 'tri', 208, 0.15, 0.26, 0.3, { s: 0.3 });
    T(x, 'sine', 196, 0.15, 0.26, 0.12);
  },
  solved: (x) => {
    QB(x, 'G4:1 C5:1 E5:1 G5:1 E5:1 G5:1 C6:5', 0, 0.08, 0.24, 0.4);
    QB(x, '-:6 E5:5', 0, 0.08, 0.12, 0.4);
    Q(x, 'tri', 'C3:6 C4:5', 0, 0.08, 0.36);
  },
  secret: (x) => {
    QB(x, 'A4:1 C5:1 E5:1 G#5:1 B5:1 E6:5', 0, 0.07, 0.22, 0.5);
    QB(x, 'A4:1 C5:1 E5:1 G#5:1 B5:1 E6:5', 0.105, 0.07, 0.07, 0.5);
    T(x, 'tri', noteHz('A3'), 0.35, 0.42, 0.28);
  },
  checkpoint: (x) => {
    QB(x, 'D4:1 F#4:1 A4:1 D5:2 B4:1 D5:1 F#5:4', 0, 0.1, 0.26, 0.5);
    QB(x, '-:3 F#4:2 G4:2 A4:4', 0, 0.1, 0.12, 0.4);
    Q(x, 'tri', 'D3:5 G3:2 D3:4', 0, 0.1, 0.36);
  },
  rescue: (x) => {
    QB(x, 'E5:2 G5:2 C6:4 -:1 E5:1 G5:1 C6:5', 0, 0.07, 0.19, 0.42);
    Q(x, 'tri', 'C4:4 G4:5 C5:7', 0, 0.07, 0.23);
  },
  life: (x) => {
    QB(x, 'C5:1 E5:1 G5:1 E5:1 G5:1 C6:1 E6:1 G6:3', 0, 0.065, 0.2, 0.35);
    Q(x, 'tri', 'C4:3 G4:2 C5:5', 0, 0.065, 0.28);
  },
  victory: (x) => {
    QB(x, 'G4:1 C5:1 E5:1 G5:2 E5:1 G5:1 A5:1 B5:1 C6:5', 0, 0.105, 0.26, 0.5);
    QB(x, 'E4:1 G4:1 C5:1 E5:2 C5:1 E5:1 F5:1 G5:1 E5:5', 0, 0.105, 0.13, 0.5);
    Q(x, 'tri', 'C3:3 C3:2 G3:2 F3:1 G3:1 C3:5', 0, 0.105, 0.4);
    N(x, 'highpass', 6000, 0.945, 0.3, 0.06, { s: 0.2 });
  },
  gameover: (x) => {
    QB(x, 'A4:2 G4:2 F4:2 E4:6', 0, 0.125, 0.26, 0.6);
    QB(x, 'C5:2 B4:2 A4:2 G#4:6', 0, 0.125, 0.1, 0.6);
    Q(x, 'tri', 'A2:4 F2:2 E2:6', 0, 0.125, 0.36, { s: 0.8 });
  },

  // --- boss ---
  bossRoar: (x) => {
    T(x, 'saw', 120, 0, 0.9, 0.28, { f2: 52, vib: [26, 14], a: 0.05, s: 0.8 });
    T(x, 'saw', 127, 0, 0.9, 0.2, { f2: 49, vib: [31, 10], a: 0.05, s: 0.8 });
    T(x, 'tri', 60, 0, 0.9, 0.4, { f2: 38, s: 0.8 });
    N(x, 'lowpass', 900, 0, 0.9, 0.35, { f2: 220, a: 0.08, s: 0.6 });
  },
  phase: (x) => {
    N(x, 'lowpass', 4000, 0, 0.35, 0.5, { f2: 200, s: 0.15 });
    QB(x, 'E6:1 B5:1 G5:1 E5:1 B4:1', 0, 0.05, 0.2, 0.3);
    T(x, 'saw', noteHz('E3'), 0.3, 0.5, 0.15, { s: 0.5 });
    T(x, 'saw', noteHz('B3'), 0.3, 0.5, 0.11, { s: 0.5 });
    T(x, 'tri', noteHz('E5'), 0.3, 0.5, 0.2, { s: 0.4 });
  },

  // --- title screen ---
  pop: (x) => {
    // a sharp crack with a little knock of wood under it, then two sparks spitting
    N(x, 'bandpass', 2300 * x.k, 0, 0.03, 0.5, { q: 1.4, a: 0.0005 });
    N(x, 'highpass', 4800, 0, 0.01, 0.22, { a: 0.0005 });
    T(x, 'tri', 190 * x.k, 0, 0.07, 0.2, { f2: 70, s: 0.1, a: 0.001 });
    N(x, 'bandpass', 3600 * x.k, 0.055, 0.006, 0.2, { q: 3, a: 0.0005 });
    N(x, 'bandpass', 5000 * x.k, 0.1, 0.005, 0.13, { q: 3, a: 0.0005 });
  },

  // --- footfalls: barely there, and no two the same ---
  stepGrass: (x) => {
    N(x, 'bandpass', 3000 * x.k * x.k, 0, 0.07, 0.07, { q: 0.7, a: 0.012, s: 0.3 });
  },
  stepDirt: (x) => {
    N(x, 'lowpass', 800 * x.k, 0, 0.05, 0.13, { f2: 300 });
    T(x, 'tri', 105 * x.k, 0, 0.04, 0.08, { f2: 70, s: 0.2 });
  },
  stepStone: (x) => {
    N(x, 'bandpass', 1700 * x.k * x.k, 0, 0.022, 0.12, { q: 2 });
    T(x, 'tri', 170 * x.k, 0, 0.035, 0.09, { f2: 110, s: 0.2 });
  },
  stepWood: (x) => {
    T(x, 'tri', 200 * x.k * x.k, 0, 0.05, 0.16, { f2: 130, s: 0.15 });
    N(x, 'bandpass', 900, 0, 0.02, 0.08, { q: 1.5 });
  },
  stepMud: (x) => {
    N(x, 'lowpass', 600 * x.k, 0, 0.08, 0.26, { f2: 180, a: 0.008, s: 0.3 });
    N(x, 'bandpass', 380, 0.02, 0.07, 0.12, { f2: 1100 * x.k, q: 3, a: 0.01, s: 0.3 });
  },
  stepWater: (x) => {
    N(x, 'lowpass', 1900 * x.k, 0, 0.11, 0.13, { f2: 500, a: 0.008, s: 0.3 });
    N(x, 'highpass', 4500, 0.01, 0.05, 0.03, { a: 0.006 });
  },

  // --- traps at work: a few hundredths of a second each, soft-edged and quiet, since they come round for ever ---
  spikesUp: (x) => {
    N(x, 'bandpass', 2400 * x.k, 0, 0.028, 0.11, { q: 1.6, a: 0.003 });
    T(x, 'tri', 310 * x.k, 0, 0.045, 0.1, { f2: 520 * x.k, s: 0.2 });
  },
  spikesDown: (x) => {
    N(x, 'lowpass', 900 * x.k, 0, 0.04, 0.08, { f2: 400, a: 0.004 });
    T(x, 'tri', 260 * x.k, 0, 0.04, 0.05, { f2: 170 * x.k, s: 0.2 });
  },
  dart: (x) => {
    N(x, 'bandpass', 2600 * x.k, 0, 0.07, 0.13, { f2: 700, q: 1.2, a: 0.006, s: 0.3 });
    T(x, 'tri', 640 * x.k, 0, 0.05, 0.07, { f2: 300 * x.k, s: 0.2 });
  },
  vent: (x) => {
    N(x, 'bandpass', 500 * x.k, 0, 0.3, 0.1, { f2: 1400, q: 0.8, a: 0.06, s: 0.4 });
  },
  // longer than the rest, but with no edge at all: a body of air that swells, lifts as it goes by, and thins away
  gust: (x) => {
    N(x, 'lowpass', 300 * x.k, 0, 0.8, 0.1, { f2: 180, a: 0.32, r: 0.32, s: 0.8 });
    N(x, 'bandpass', 520 * x.k, 0.04, 0.72, 0.13, { f2: 1150 * x.k, q: 1.1, a: 0.28, r: 0.3, s: 0.8 });
    N(x, 'highpass', 3400, 0.15, 0.45, 0.01, { a: 0.18, r: 0.18, s: 0.8 });
  },

  // --- the sky ---
  // the crack, then the roll after it, tumbling lower
  thunder: (x) => {
    N(x, 'lowpass', 1800 * x.k, 0, 0.16, 0.5, { f2: 300, a: 0.004, s: 0.2 });
    N(x, 'lowpass', 420 * x.k, 0.06, 1.1, 0.55, { f2: 110, a: 0.05, r: 0.4, s: 0.5 });
    N(x, 'lowpass', 260 * x.k, 0.7, 1.5, 0.4, { f2: 70, a: 0.2, r: 0.7, s: 0.5 });
    T(x, 'sine', 58 * x.k, 0.02, 1.3, 0.35, { f2: 34, a: 0.03, r: 0.5, s: 0.4 });
  },

  // --- the world, once it is quiet ---
  settle: (x) => {
    QB(x, 'E6:1 A6:1 C#7:3', 0.25, 0.11, 0.07, 0.5);
  },
  // a low flutter in the chest, twice: in and out
  purr: (x) => {
    for (let i = 0; i < 2; i++) T(x, 'tri', 52 * x.k, i * 0.62, 0.5, 0.2, { a: 0.12, r: 0.2, s: 0.9, vib: [24, 9] });
  },

  // --- somebody greets the hero ---
  talk: (x) => TALK[x.pick % TALK.length](x),
};

/** How many variations a sound has, for the ones with more than one. */
const VARIATIONS: Partial<Record<SfxName, number>> = { talk: TALK.length };
/** The last two variations each such sound played, which the next one avoids. */
const lastPicks: Partial<Record<SfxName, number[]>> = {};

/** Picks a variation of a sound at random, other than the two it played last. Exported for the rule checks. */
export function variation(name: SfxName): number {
  const count = VARIATIONS[name];
  if (!count) return 0;
  const recent = lastPicks[name] ?? [];
  const fresh = Array.from({ length: count }, (_, i) => i).filter((i) => !recent.includes(i));
  const pick = fresh[Math.floor(Math.random() * fresh.length)] ?? 0;
  lastPicks[name] = [...recent, pick].slice(-Math.min(2, count - 1));
  return pick;
}

/** The last sound that climbs with a run of itself: which, when, and how far up the run has got. */
const chain: { name: SfxName | null; at: number; n: number } = { name: null, at: 0, n: 0 };
const CHAINED = new Set<SfxName>(['coin']);

const lastSfxAt: Partial<Record<SfxName, number>> = {};
/** How loud each sound was when it last played. */
const lastSfxVol: Partial<Record<SfxName, number>> = {};

// ---------------------------------------------------------------------------
// Ambience: the campfire, and the air of each place
// ---------------------------------------------------------------------------
//
// A bed is a few strands of looping noise with passing sounds scattered over
// them at random. The campfire is a low roar that breathes, the flutter of the
// flames and a trace of hiss, under crackles: clicks of band-passed noise a few
// milliseconds long, mostly in little runs. The places are quieter: wind and
// birdsong, drips in the dark, frogs and crickets, water running somewhere.

interface Amb {
  /** Fades the whole bed in and out. */
  gain: GainNode;
  sources: AudioBufferSourceNode[];
  /** Scatters the bed's passing sounds as far ahead as the scheduler looks. Called every tick. */
  tick(now: number): void;
}

const AMB_IN = 1.5;
const AMB_OUT = 0.6;
const ROAR = 0.4;
/** How loud a place's bed is beside the title screen's fire. */
const PLACE = 0.8;
/** How loud a campfire in the world is when the listener stands beside it. */
const FIRE_MAX = 0.9;

/** What the game last asked for; survives until unlock() if there is no context yet. */
let wantedAmb: Ambience | null = null;
let amb: Amb | null = null;
/** The campfire the listener is walking up to: how near the game last said it is, and its bed while it is in earshot. */
let wantedFire = 0;
let fire: Amb | null = null;
/** The rain: how hard the game last said it falls for the listener, whether they are under a roof, and its bed while it is heard. */
let wantedRain = 0;
let rainIndoors = false;
let rain: (Amb & { muffle: BiquadFilterNode }) | null = null;
/** How loud the heaviest rain is. */
const RAIN_MAX = 0.8;
/** Where the rain's sound is cut off, Hz: in the open, and heard from under a roof. */
const RAIN_OPEN = 14000;
const RAIN_DULL = 620;

const between = (a: number, b: number): number => a + Math.random() * (b - a);

/** Who is told of the small sounds of the air, so they can be seen as well as heard (see AudioApi.onAir). */
let airHeard: ((what: AirSound, ms: number) => void) | null = null;
function tellAir(e: Engine, what: AirSound, t: number): void {
  try {
    airHeard?.(what, Math.max(0, t - e.c.currentTime) * 1000);
  } catch {
    // Audio must never take the game down.
  }
}

/** Calls `play` at random moments, `gap()` seconds apart, as far ahead as the scheduler looks. */
function scatter(first: number, gap: () => number, play: (t: number) => void): (now: number) => void {
  let next = first;
  return (now) => {
    while (next < now + LOOKAHEAD) {
      const t = Math.max(next, now + 0.005);
      play(t);
      next = t + gap();
    }
  };
}

/** Lets a level wander: every so often it drifts toward a new value between `lo` and `hi`. */
function wander(p: AudioParam, lo: number, hi: number, every: () => number, glide: number): (now: number) => void {
  let next = 0;
  return (now) => {
    if (now < next) return;
    next = now + every();
    p.setTargetAtTime(between(lo, hi), now, glide);
  };
}

/**
 * A silent bed that fades in to `level`, or stays silent at 0 for the caller to raise. `loop` adds a strand of the
 * shared noise to it, each played at its own speed so the loops never line up.
 */
function openBed(e: Engine, dest: AudioNode, level: number) {
  const c = e.c;
  const now = c.currentTime;
  const gain = c.createGain();
  gain.gain.setValueAtTime(0, now);
  if (level > 0) gain.gain.linearRampToValueAtTime(level, now + AMB_IN);
  gain.connect(dest);
  const sources: AudioBufferSourceNode[] = [];
  const loop = (rate: number, ft: BiquadFilterType, f: number, q: number, v: number, to: AudioNode = gain): void => {
    const src = c.createBufferSource();
    src.buffer = e.noise;
    src.loop = true;
    src.playbackRate.value = rate;
    const filter = c.createBiquadFilter();
    filter.type = ft;
    filter.frequency.value = f;
    filter.Q.value = q;
    const g = c.createGain();
    g.gain.value = v;
    src.connect(filter);
    filter.connect(g);
    g.connect(to);
    src.start(now, Math.random() * 1.5);
    sources.push(src);
  };
  /** A gain between some strands and the bed, for a level that moves on its own. */
  const group = (v: number): GainNode => {
    const g = c.createGain();
    g.gain.value = v;
    g.connect(gain);
    return g;
  };
  return { now, gain, sources, loop, group };
}

function campfireBed(e: Engine, dest: AudioNode, level = 1): Amb {
  const bed = openBed(e, dest, level);
  const roar = bed.group(ROAR);
  bed.loop(0.47, 'lowpass', 240, 0.5, 1, roar);
  bed.loop(0.81, 'bandpass', 560, 0.7, 0.3, roar);
  bed.loop(1, 'highpass', 5200, 0.4, 0.016);
  const breathe = wander(roar.gain, ROAR * 0.65, ROAR * 1.35, () => between(0.12, 0.37), 0.18);
  let nextCrackle = bed.now + 0.3;
  return {
    gain: bed.gain,
    sources: bed.sources,
    tick(now) {
      while (nextCrackle < now + LOOKAHEAD) {
        const t = Math.max(nextCrackle, now + 0.005);
        // Mostly faint ticks, now and then a sharp snap.
        const snap = Math.random() ** 3;
        const d = 0.003 + Math.random() * 0.006 + snap * 0.022;
        noise(e, bed.gain, t, { ft: 'bandpass', f: 900 * 2 ** (Math.random() * 2.6), q: 1.2 + Math.random() * 3, d, v: 0.05 + snap * 0.4, a: 0.0005, r: d * 0.6 });
        // A crackle is usually followed at once by another; the runs are spaced out at random.
        nextCrackle = t + (Math.random() < 0.4 ? 0.012 + Math.random() * 0.05 : -Math.log(1 - Math.random()) * 0.3);
      }
      breathe(now);
    },
  };
}

/** A few chirps from one bird: quick slides of a sine at that bird's own pitch, and sometimes a longer falling note to end on. */
function birdsong(e: Engine, dest: AudioNode, t: number): void {
  const pitch = between(2300, 4200);
  const v = between(0.02, 0.05);
  const rising = Math.random() < 0.6;
  const n = 1 + Math.floor(Math.random() * 4);
  const gap = between(0.09, 0.16);
  for (let i = 0; i < n; i++) {
    const f = pitch * between(0.94, 1.06);
    tone(e, dest, t + i * gap, { w: 'sine', f: rising ? f : f * 1.3, f2: rising ? f * 1.3 : f, d: between(0.05, 0.09), v, a: 0.01, r: 0.02, s: 0.7 });
  }
  if (Math.random() < 0.35) tone(e, dest, t + n * gap, { w: 'sine', f: pitch * 1.2, f2: pitch * 0.85, d: 0.18, v, a: 0.015, r: 0.05, s: 0.6 });
}

/** A drop of water landing: a quick rising plink with a little body under it, and now and then a second drop after it. */
function waterDrop(e: Engine, dest: AudioNode, t: number): void {
  const f = between(1300, 2300);
  const v = between(0.03, 0.08);
  tone(e, dest, t, { w: 'sine', f, f2: f * 1.5, d: 0.05, v, a: 0.002, s: 0.2 });
  tone(e, dest, t + 0.012, { w: 'sine', f: f * 0.5, d: 0.03, v: v * 0.5, s: 0.1 });
  if (Math.random() < 0.3) tone(e, dest, t + between(0.11, 0.2), { w: 'sine', f: f * 1.12, f2: f * 1.6, d: 0.04, v: v * 0.6, a: 0.002, s: 0.2 });
}

/** A frog: one to three croaks of two notes each, low then higher, with a rattle in the throat. */
function frog(e: Engine, dest: AudioNode, t: number): void {
  const f = between(95, 150);
  const v = between(0.025, 0.05);
  const rattle = between(28, 40);
  const n = 1 + Math.floor(Math.random() * 3);
  const gap = between(0.3, 0.42);
  for (let i = 0; i < n; i++) {
    tone(e, dest, t + i * gap, { w: 'p25', f, d: 0.07, v, a: 0.01, r: 0.02, s: 0.8, vib: [rattle, f * 0.12] });
    tone(e, dest, t + i * gap + 0.08, { w: 'p25', f: f * 1.5, d: 0.09, v, a: 0.01, r: 0.03, s: 0.8, vib: [rattle, f * 0.18] });
  }
}

/** A cricket: a short trill of one very high note. */
function cricket(e: Engine, dest: AudioNode, t: number): void {
  const f = between(4100, 4900);
  const v = between(0.006, 0.014);
  const n = 4 + Math.floor(Math.random() * 6);
  for (let i = 0; i < n; i++) tone(e, dest, t + i * 0.03, { w: 'sine', f, d: 0.016, v, a: 0.003, r: 0.006, s: 1 });
}

/** A bubble coming up through the mud. */
function bubble(e: Engine, dest: AudioNode, t: number): void {
  const f = between(220, 300);
  tone(e, dest, t, { w: 'sine', f, f2: f * between(2, 2.6), d: 0.07, v: between(0.03, 0.05), a: 0.008, r: 0.02, s: 0.8 });
}

/** Wind in the leaves, rising and falling, and birds. */
function forestBed(e: Engine, dest: AudioNode): Amb {
  const bed = openBed(e, dest, PLACE);
  const wind = bed.group(0.5);
  bed.loop(0.37, 'lowpass', 420, 0.4, 0.3, wind);
  bed.loop(0.93, 'highpass', 3600, 0.4, 0.014, wind);
  const gust = wander(wind.gain, 0.3, 1, () => between(1.5, 4), 0.9);
  const birds = scatter(bed.now + 1.5, () => between(2.5, 9), (t) => {
    if (wantedRain <= RAINED_OFF) birdsong(e, bed.gain, t);
  });
  return { gain: bed.gain, sources: bed.sources, tick: (now) => (gust(now), birds(now)) };
}

/** The low, moving air of a cave, and water dripping. */
function caveBed(e: Engine, dest: AudioNode): Amb {
  const bed = openBed(e, dest, PLACE);
  const air = bed.group(0.6);
  bed.loop(0.29, 'lowpass', 140, 0.5, 0.6, air);
  const draught = wander(air.gain, 0.4, 1, () => between(2, 5), 1.2);
  const drips = scatter(bed.now + 1, () => between(1.2, 5.5), (t) => (waterDrop(e, bed.gain, t), tellAir(e, 'drip', t)));
  return { gain: bed.gain, sources: bed.sources, tick: (now) => (draught(now), drips(now)) };
}

/** Heavy, still air over the swamp: crickets, frogs, and bubbles in the mud. */
function swampBed(e: Engine, dest: AudioNode): Amb {
  const bed = openBed(e, dest, PLACE);
  bed.loop(0.41, 'lowpass', 300, 0.5, 0.2);
  const crickets = scatter(bed.now + 0.5, () => between(0.7, 2.6), (t) => cricket(e, bed.gain, t));
  const frogs = scatter(bed.now + 2, () => between(2.5, 8), (t) => (frog(e, bed.gain, t), tellAir(e, 'frog', t)));
  const bubbles = scatter(bed.now + 3, () => between(3, 9), (t) => bubble(e, bed.gain, t));
  return { gain: bed.gain, sources: bed.sources, tick: (now) => (crickets(now), frogs(now), bubbles(now)) };
}

/** An owl, some way off: a short hoot and a longer one that sinks. */
function owl(e: Engine, dest: AudioNode, t: number): void {
  const f = between(320, 400);
  const v = between(0.015, 0.035);
  tone(e, dest, t, { w: 'sine', f, f2: f * 0.95, d: 0.2, v, a: 0.04, r: 0.08, s: 0.8 });
  tone(e, dest, t + 0.34, { w: 'sine', f: f * 0.98, f2: f * 0.86, d: 0.4, v, a: 0.05, r: 0.15, s: 0.8 });
}
/** A colder, emptier wind than the woods', with no birds in it: only an owl, now and then. */
function graveyardBed(e: Engine, dest: AudioNode): Amb {
  const bed = openBed(e, dest, PLACE);
  const wind = bed.group(0.5);
  bed.loop(0.33, 'lowpass', 340, 0.4, 0.32, wind);
  bed.loop(0.71, 'bandpass', 760, 2.5, 0.02, wind);
  const gust = wander(wind.gain, 0.25, 1, () => between(2, 5), 1.3);
  const owls = scatter(bed.now + 4, () => between(9, 24), (t) => (owl(e, bed.gain, t), tellAir(e, 'owl', t)));
  return { gain: bed.gain, sources: bed.sources, tick: (now) => (gust(now), owls(now)) };
}
/** Still, dead air under the ground, and a drip a long way off. */
function cryptBed(e: Engine, dest: AudioNode): Amb {
  const bed = openBed(e, dest, PLACE);
  const air = bed.group(0.5);
  bed.loop(0.23, 'lowpass', 110, 0.5, 0.6, air);
  const draught = wander(air.gain, 0.5, 1, () => between(3, 7), 1.6);
  const drips = scatter(bed.now + 2, () => between(4, 12), (t) => (waterDrop(e, bed.gain, t), tellAir(e, 'drip', t)));
  return { gain: bed.gain, sources: bed.sources, tick: (now) => (draught(now), drips(now)) };
}

/** Thunder a long way off: no crack to it, only the roll, low and slow. */
function farThunder(e: Engine, dest: AudioNode, t: number): void {
  const v = between(0.05, 0.11);
  noise(e, dest, t, { ft: 'lowpass', f: between(260, 380), f2: 90, d: between(1.6, 2.4), v, a: 0.3, r: 0.8, s: 0.5 });
  noise(e, dest, t + between(0.5, 0.9), { ft: 'lowpass', f: 200, f2: 60, d: between(1.8, 2.6), v: v * 0.8, a: 0.4, r: 1, s: 0.5 });
  tone(e, dest, t + 0.05, { w: 'sine', f: between(48, 60), f2: 32, d: 1.8, v: v * 0.7, a: 0.2, r: 0.7, s: 0.5 });
}
/**
 * A hard wind over bare rock: it comes in long gusts, keener than the graveyard's and with a whistle in it when it
 * blows hardest, and thunder rolls somewhere beyond the peaks. Nothing lives up here to sing.
 */
function passBed(e: Engine, dest: AudioNode): Amb {
  const bed = openBed(e, dest, PLACE);
  const wind = bed.group(0.6);
  bed.loop(0.39, 'lowpass', 520, 0.4, 0.38, wind);
  bed.loop(0.83, 'bandpass', 900, 1.2, 0.06, wind);
  bed.loop(1, 'highpass', 3800, 0.4, 0.012, wind);
  const whistle = bed.group(0);
  bed.loop(0.67, 'bandpass', 1500, 9, 0.05, whistle);
  const gust = wander(wind.gain, 0.3, 1.2, () => between(1.2, 3.5), 0.7);
  const keen = wander(whistle.gain, 0, 1, () => between(2, 6), 1);
  const rumbles = scatter(bed.now + 8, () => between(16, 40), (t) => farThunder(e, bed.gain, t));
  return { gain: bed.gain, sources: bed.sources, tick: (now) => (gust(now), keen(now), rumbles(now)) };
}

/** A link or two of chain shifting somewhere down a passage: a few small, dull rings of iron. */
function chainClink(e: Engine, dest: AudioNode, t: number): void {
  const f = between(1700, 2600);
  const v = between(0.008, 0.02);
  const n = 2 + Math.floor(Math.random() * 3);
  let at = t;
  for (let i = 0; i < n; i++) {
    const link = f * between(0.9, 1.12);
    tone(e, dest, at, { w: 'sine', f: link, d: 0.09, v, a: 0.001, r: 0.03, s: 0.1 });
    tone(e, dest, at, { w: 'sine', f: link * 2.76, d: 0.05, v: v * 0.5, a: 0.001, s: 0.05 });
    noise(e, dest, at, { ft: 'bandpass', f: link * 1.5, q: 4, d: 0.012, v: v * 1.5, a: 0.0005 });
    at += between(0.07, 0.22);
  }
}
/** Iron taking a strain: a slow, dry creak that climbs a little and stops. */
function ironCreak(e: Engine, dest: AudioNode, t: number): void {
  const f = between(190, 280);
  const d = between(0.35, 0.7);
  tone(e, dest, t, { w: 'p12', f, f2: f * between(1.15, 1.4), d, v: between(0.006, 0.012), a: 0.08, r: 0.15, s: 0.8, vib: [between(17, 26), f * 0.05] });
}
/**
 * A draught through stone halls: the low air of a cave, and over it one narrow band of the wind outside that slides
 * up and down as it leans on the walls, which is the moan. Now and then iron stirs: a chain, or something creaking.
 */
function fortressBed(e: Engine, dest: AudioNode): Amb {
  const bed = openBed(e, dest, PLACE);
  const air = bed.group(0.5);
  bed.loop(0.27, 'lowpass', 130, 0.5, 0.55, air);
  const voice = bed.group(0.2);
  const moan = e.c.createBiquadFilter();
  moan.type = 'bandpass';
  moan.frequency.value = 220;
  moan.Q.value = 7;
  moan.connect(voice);
  bed.loop(0.53, 'lowpass', 900, 0.4, 0.5, moan);
  const draught = wander(air.gain, 0.45, 1, () => between(3, 6), 1.5);
  const pitch = wander(moan.frequency, 170, 300, () => between(2.5, 6), 1.8);
  const swell = wander(voice.gain, 0.05, 0.5, () => between(3, 8), 2);
  const iron = scatter(bed.now + 5, () => between(7, 20), (t) => (Math.random() < 0.6 ? chainClink(e, bed.gain, t) : ironCreak(e, bed.gain, t)));
  return { gain: bed.gain, sources: bed.sources, tick: (now) => (draught(now), pitch(now), swell(now), iron(now)) };
}

/** A gull a long way off over the water: two or three cries, each lifting a little and then falling away. */
function farGull(e: Engine, dest: AudioNode, t: number): void {
  const f = between(1450, 1900);
  const v = between(0.005, 0.012);
  const n = 2 + Math.floor(Math.random() * 2);
  let at = t;
  for (let i = 0; i < n; i++) {
    tone(e, dest, at, { w: 'p25', f: f * 0.86, f2: f, d: 0.05, v: v * 0.7, a: 0.015, r: 0.01, s: 1 });
    tone(e, dest, at + 0.05, { w: 'p25', f, f2: f * between(0.66, 0.76), d: between(0.18, 0.26), v, a: 0.005, r: 0.1, s: 0.7 });
    at += between(0.3, 0.42);
  }
}
/** Water under a jetty or against a hull: a dull slap, and the trickle that runs off after it. */
function lap(e: Engine, dest: AudioNode, t: number): void {
  noise(e, dest, t, { ft: 'lowpass', f: between(520, 820), f2: 220, d: between(0.18, 0.3), v: between(0.02, 0.045), a: 0.02, s: 0.3 });
  noise(e, dest, t + 0.08, { ft: 'bandpass', f: between(1800, 2600), q: 1.2, d: 0.25, v: between(0.004, 0.01), a: 0.05, s: 0.4 });
}
/** Timber working: a mooring post or a bell frame easing under its load. Lower and longer than iron. */
function timberCreak(e: Engine, dest: AudioNode, t: number): void {
  const f = between(70, 110);
  const d = between(0.5, 1.1);
  tone(e, dest, t, { w: 'saw', f, f2: f * between(0.8, 1.25), d, v: between(0.004, 0.009), a: 0.1, r: 0.2, s: 0.8, vib: [between(9, 15), f * 0.08] });
}
/**
 * A calm sound at dusk: the swell heaving in and drawing back, with the hiss of it running up a sandbar as it comes,
 * water slapping under the jetties, a post creaking, and gulls a long way off.
 */
function harbourBed(e: Engine, dest: AudioNode): Amb {
  const bed = openBed(e, dest, PLACE);
  const swell = bed.group(0.5);
  bed.loop(0.35, 'lowpass', 260, 0.4, 0.5, swell);
  bed.loop(0.61, 'bandpass', 700, 0.6, 0.07, swell);
  const wash = bed.group(0);
  bed.loop(0.89, 'highpass', 2600, 0.4, 0.03, wash);
  bed.loop(1, 'highpass', 4200, 0.4, 0.008);
  const heave = wander(swell.gain, 0.3, 1, () => between(2.5, 5), 1.6);
  const hiss = wander(wash.gain, 0, 1, () => between(2.5, 5), 1.2);
  const laps = scatter(bed.now + 1, () => between(1.5, 5), (t) => lap(e, bed.gain, t));
  const gulls = scatter(bed.now + 5, () => between(8, 22), (t) => farGull(e, bed.gain, t));
  const wood = scatter(bed.now + 7, () => between(9, 24), (t) => timberCreak(e, bed.gain, t));
  return { gain: bed.gain, sources: bed.sources, tick: (now) => (heave(now), hiss(now), laps(now), gulls(now), wood(now)) };
}

/** The bell is never quite silent: its hum and the third over it come and go on the air, too quiet to be sure of. */
function bellHum(e: Engine, dest: AudioNode, t: number): void {
  const f = noteHz('D3');
  const d = between(4, 7);
  const v = between(0.006, 0.012);
  tone(e, dest, t, { w: 'sine', f, d, v, a: d * 0.4, r: d * 0.4, s: 1 });
  tone(e, dest, t, { w: 'sine', f: f * 2.4, d: d * 0.8, v: v * 0.25, a: d * 0.3, r: d * 0.3, s: 1 });
}
/** Wings in the rafters: something roosting shifts, and settles again. */
function wings(e: Engine, dest: AudioNode, t: number): void {
  const n = 3 + Math.floor(Math.random() * 4);
  let at = t;
  for (let i = 0; i < n; i++) {
    noise(e, dest, at, { ft: 'bandpass', f: between(900, 1500), q: 1.2, d: 0.05, v: between(0.01, 0.02) * (1 - i / (n + 2)), a: 0.01 });
    at += between(0.07, 0.11);
  }
}
/**
 * Inside the bell tower: still air, the sea heard low through the walls, the wind thin in the louvres, a drip, the
 * frame creaking or wings shifting overhead, and now and then the bell's own hum.
 */
function belfryBed(e: Engine, dest: AudioNode): Amb {
  const bed = openBed(e, dest, PLACE);
  const air = bed.group(0.5);
  bed.loop(0.25, 'lowpass', 150, 0.5, 0.5, air);
  bed.loop(0.47, 'lowpass', 300, 0.4, 0.055);
  const louvre = bed.group(0.3);
  bed.loop(0.69, 'bandpass', 620, 3, 0.05, louvre);
  const draught = wander(air.gain, 0.4, 1, () => between(3, 6), 1.4);
  const sigh = wander(louvre.gain, 0.05, 0.6, () => between(3, 7), 2);
  const hum = scatter(bed.now + 6, () => between(10, 24), (t) => bellHum(e, bed.gain, t));
  const roost = scatter(bed.now + 4, () => between(8, 22), (t) => (Math.random() < 0.6 ? wings(e, bed.gain, t) : timberCreak(e, bed.gain, t)));
  const drips = scatter(bed.now + 2, () => between(4, 11), (t) => (waterDrop(e, bed.gain, t), tellAir(e, 'drip', t)));
  return { gain: bed.gain, sources: bed.sources, tick: (now) => (draught(now), sigh(now), hum(now), roost(now), drips(now)) };
}

/** Glass giving as it cools: a tick, dry and very short, and now and then the pane it came from left ringing. */
function glassTick(e: Engine, dest: AudioNode, t: number): void {
  const f = between(2500, 4100);
  const v = between(0.006, 0.015);
  noise(e, dest, t, { ft: 'bandpass', f: f * 1.3, q: 6, d: 0.008, v: v * 2, a: 0.0005 });
  tone(e, dest, t, { w: 'sine', f, d: 0.05, v, a: 0.001, s: 0.05 });
  if (Math.random() < 0.4) {
    const ring = f * between(0.48, 0.66);
    tone(e, dest, t + 0.004, { w: 'sine', f: ring, d: between(1.2, 2.2), v: v * 0.6, a: 0.003, r: 0.4, s: 0.03 });
    tone(e, dest, t + 0.004, { w: 'sine', f: ring * 2.32, d: 0.3, v: v * 0.15, a: 0.002, s: 0.05 });
  }
}
/**
 * A dry wind over a desert of glass: there is not much of it, it rises and falls slowly, and when it rises the sand
 * hisses along the ground. Nothing lives here. Far off, the glass ticks and rings as it cools.
 */
function wasteBed(e: Engine, dest: AudioNode): Amb {
  const bed = openBed(e, dest, PLACE);
  const wind = bed.group(0.45);
  bed.loop(0.31, 'lowpass', 380, 0.4, 0.24, wind);
  bed.loop(0.59, 'bandpass', 1250, 0.7, 0.03, wind);
  const sand = bed.group(0);
  bed.loop(0.87, 'bandpass', 3300, 1.4, 0.026, sand);
  bed.loop(1, 'highpass', 5400, 0.4, 0.007, sand);
  const drift = wander(wind.gain, 0.25, 1, () => between(3, 7), 2);
  const hiss = wander(sand.gain, 0, 1, () => between(2.5, 6), 1.3);
  const glass = scatter(bed.now + 5, () => between(6, 18), (t) => glassTick(e, bed.gain, t));
  return { gain: bed.gain, sources: bed.sources, tick: (now) => (drift(now), hiss(now), glass(now)) };
}

/** One clear chime, a note of the mausoleum's own key: a pane somewhere answering nothing that can be seen. */
const HALL_CHIMES = ['F6', 'A6', 'Bb6', 'C7'];
function hallChime(e: Engine, dest: AudioNode, t: number): void {
  const f = noteHz(HALL_CHIMES[Math.floor(Math.random() * HALL_CHIMES.length)]);
  const v = between(0.008, 0.018);
  tone(e, dest, t, { w: 'sine', f, d: between(2.2, 3.2), v, a: 0.003, r: 0.6, s: 0.02 });
  tone(e, dest, t, { w: 'sine', f: f * 2.76, d: 0.25, v: v * 0.15, a: 0.002, s: 0.05 });
}
/**
 * A hall of mirrors: as near to silence as a place gets. The air hardly moves, and over it, very high and very
 * faint, is a sheen that comes and goes, like a wet finger a long way off on the rim of a glass. Now and then a
 * single chime.
 */
function mausoleumBed(e: Engine, dest: AudioNode): Amb {
  const bed = openBed(e, dest, PLACE);
  const air = bed.group(0.4);
  bed.loop(0.21, 'lowpass', 120, 0.5, 0.34, air);
  const sheen = bed.group(0.3);
  bed.loop(0.91, 'bandpass', 6100, 14, 0.03, sheen);
  bed.loop(0.97, 'bandpass', 7900, 16, 0.018, sheen);
  const draught = wander(air.gain, 0.3, 0.8, () => between(4, 8), 2);
  const glimmer = wander(sheen.gain, 0.05, 1, () => between(3, 8), 2.2);
  const chimes = scatter(bed.now + 7, () => between(11, 28), (t) => hallChime(e, bed.gain, t));
  return { gain: bed.gain, sources: bed.sources, tick: (now) => (draught(now), glimmer(now), chimes(now)) };
}

/** A drowned hall: the air of a cave, water running somewhere out of sight, and slow drips. */
function templeBed(e: Engine, dest: AudioNode): Amb {
  const bed = openBed(e, dest, PLACE);
  const air = bed.group(0.5);
  bed.loop(0.31, 'lowpass', 160, 0.5, 0.5, air);
  bed.loop(0.77, 'bandpass', 1100, 0.6, 0.022);
  const draught = wander(air.gain, 0.4, 1, () => between(2, 5), 1.2);
  const drips = scatter(bed.now + 1.5, () => between(2, 7), (t) => (waterDrop(e, bed.gain, t), tellAir(e, 'drip', t)));
  return { gain: bed.gain, sources: bed.sources, tick: (now) => (draught(now), drips(now)) };
}

/**
 * Rain: a steady wash of it on leaves and ground, and the patter of the nearer drops over that. It is silent until
 * `setRain` raises it, and everything in it goes through one filter that dulls it for a listener under a roof.
 */
function rainBed(e: Engine, dest: AudioNode): Amb & { muffle: BiquadFilterNode } {
  const bed = openBed(e, dest, 0);
  const muffle = e.c.createBiquadFilter();
  muffle.type = 'lowpass';
  muffle.frequency.value = RAIN_OPEN;
  muffle.Q.value = 0.3;
  muffle.connect(bed.gain);
  bed.loop(0.43, 'lowpass', 520, 0.4, 0.2, muffle);
  bed.loop(0.79, 'bandpass', 1500, 0.5, 0.06, muffle);
  bed.loop(1, 'highpass', 4400, 0.4, 0.022, muffle);
  const patter = scatter(bed.now + 0.1, () => between(0.02, 0.12), (t) => {
    const d = between(0.006, 0.014);
    noise(e, muffle, t, { ft: 'bandpass', f: between(1800, 5200), q: 2, d, v: between(0.01, 0.035), a: 0.001, r: d * 0.5 });
  });
  return { gain: bed.gain, sources: bed.sources, muffle, tick: patter };
}

const BEDS: Record<Ambience, (e: Engine, dest: AudioNode) => Amb> = { campfire: campfireBed, forest: forestBed, cave: caveBed, swamp: swampBed, temple: templeBed, graveyard: graveyardBed, crypt: cryptBed, pass: passBed, fortress: fortressBed, harbour: harbourBed, belfry: belfryBed, waste: wasteBed, mausoleum: mausoleumBed };

/** Fades a bed out and lets go of it. */
function stopBed(e: Engine, a: Amb): void {
  const now = e.c.currentTime;
  const g = a.gain.gain;
  const level = g.value;
  g.cancelScheduledValues(now);
  g.setValueAtTime(level, now);
  g.linearRampToValueAtTime(0, now + AMB_OUT);
  a.sources[0].onended = () => a.gain.disconnect();
  for (const src of a.sources) src.stop(now + AMB_OUT + 0.05);
}

function switchAmbience(e: Engine, name: Ambience | null): void {
  if (amb) stopBed(e, amb);
  amb = name ? BEDS[name](e, e.sfx) : null;
  syncTimer();
}

/** Brings the world's campfire into earshot at this nearness, or takes it out again at 0. */
function setFire(e: Engine, near: number): void {
  if (near <= 0) {
    if (fire) stopBed(e, fire);
    fire = null;
  } else {
    fire ??= campfireBed(e, e.sfx, 0);
    fire.gain.gain.setTargetAtTime(near * FIRE_MAX, e.c.currentTime, 0.2);
  }
  syncTimer();
}

/** Brings the rain in at this level, or takes it away at 0. */
function setRain(e: Engine, level: number, indoors: boolean): void {
  if (level <= 0) {
    if (rain) stopBed(e, rain);
    rain = null;
  } else {
    rain ??= rainBed(e, e.sfx);
    rain.gain.gain.setTargetAtTime(level * RAIN_MAX, e.c.currentTime, 0.4);
    rain.muffle.frequency.setTargetAtTime(indoors ? RAIN_DULL : RAIN_OPEN, e.c.currentTime, 0.3);
  }
  syncTimer();
}

function setRoom(e: Engine, name: Room): void {
  const now = e.c.currentTime;
  for (const r of Object.keys(ROOMS) as Room[]) {
    const g = e.rooms[r].gain;
    g.cancelScheduledValues(now);
    g.setTargetAtTime(r === name ? ROOMS[r].wet : 0, now, ROOM_FADE / 3);
  }
}

// ---------------------------------------------------------------------------
// Music player
// ---------------------------------------------------------------------------

type Mood = Parameters<AudioApi['mood']>[0];

/** How loud a mood makes [the parts that always play, the parts kept for a fight, the music box]. */
const MIX: Record<Mood, [number, number, number]> = { calm: [1, 0, 0], fight: [1, 1, 0], camp: [0, 0, 1] };
/** Seconds the music takes to settle into a mood: a fight comes in fast and leaves slowly. */
const MOOD_FADE: Record<Mood, number> = { calm: 2.4, fight: 0.35, camp: 1.4 };
/** The music box plays the tune an octave up, each note ringing this long past its place. */
const BOX_RING = 0.5;
const BOX_VOL = 0.28;

interface Player {
  track: TrackData;
  gain: GainNode;
  /** A gain for each channel, so a part can come and go on its own. */
  parts: GainNode[];
  /** The tune alone on a music box, for the campfire. */
  box: GainNode;
  /** Context time of step 0 of loop 0. */
  t0: number;
  /** Next event index per channel. */
  idx: number[];
  /** Loop count per channel. */
  loop: number[];
  /** Nothing is scheduled at or after this time. */
  stopAt: number;
  /** Set when the piece is a scape: `track` is then only the loop it stands in for, and none of that is played. */
  scape?: {
    conductor: Conductor;
    /** What goes to the far, dark space, faded with `gain`. */
    wet: GainNode;
    calm: { dry: GainNode; wet: GainNode };
    fight: { dry: GainNode; wet: GainNode };
    /** The one mood it is always played in: the camp's is never a fight, and a boss's is never anything else. */
    fixed?: Mood;
  };
}

/** What the game last asked for; survives until unlock() if there is no context yet. */
let wanted: MusicTrack | null = null;
let wantedMood: Mood = 'calm';
let current: Player | null = null;
const fading: Player[] = [];
let timer: ReturnType<typeof setInterval> | null = null;
let listening = false;
/** True plays every place's old loop, for hearing one beside the other. */
let classic = false;
/** When each scape last began, by the wall clock: one that was left a moment ago does not announce itself again. */
const lastBegan: Partial<Record<MusicTrack, number>> = {};
const ARRIVE_AFTER_MS = 120000;

function airOf(e: Engine): GainNode | null {
  if (e.air === undefined) e.air = makeAir(e.c, e.music);
  return e.air;
}

function makePlayer(e: Engine, name: MusicTrack, mood: Mood, scape: Scape | undefined, arriving: boolean): Player {
  const now = e.c.currentTime;
  const track = MUSIC[name];
  const gain = e.c.createGain();
  gain.gain.setValueAtTime(0, now);
  gain.gain.linearRampToValueAtTime(1, now + FADE);
  gain.connect(e.music);
  const sub = (): GainNode => {
    const g = e.c.createGain();
    g.connect(gain);
    return g;
  };
  const p: Player = {
    track,
    gain,
    parts: scape ? [] : track.channels.map(sub),
    box: sub(),
    t0: now + 0.06,
    idx: track.channels.map(() => 0),
    loop: track.channels.map(() => 0),
    stopAt: Infinity,
  };
  if (scape) {
    const wet = e.c.createGain();
    wet.gain.setValueAtTime(0, now);
    wet.gain.linearRampToValueAtTime(1, now + FADE);
    const air = airOf(e);
    if (air) wet.connect(air);
    const group = (): { dry: GainNode; wet: GainNode } => {
      const far = e.c.createGain();
      far.connect(wet);
      return { dry: sub(), wet: far };
    };
    const calm = group();
    const fight = group();
    // the music box is close by, with only a little of the dark round it
    const boxFar = e.c.createGain();
    boxFar.gain.value = 0.3;
    p.box.connect(boxFar);
    boxFar.connect(wet);
    const outs: { calm: Sends; fight: Sends; box(t: number, f: number, secs: number): void } = {
      calm,
      fight,
      box: (t, f, secs) => boxNote(e, p.box, t, f, secs),
    };
    p.scape = { conductor: conduct({ c: e.c, noise: e.noise }, scape, outs, p.t0, arriving), wet, calm, fight, fixed: scape.fixed };
  }
  setMood(e, p, mood, 0);
  return p;
}

function startTrack(e: Engine, name: MusicTrack): void {
  const scape = classic ? undefined : SCAPES[name];
  const stamp = Date.now();
  const arriving = stamp - (lastBegan[name] ?? -Infinity) > ARRIVE_AFTER_MS;
  if (scape) lastBegan[name] = stamp;
  current = makePlayer(e, name, wantedMood, scape, arriving);
}

/** Brings a piece's parts to their levels for a mood, over `fade` seconds. A piece without moods plays whole. */
function setMood(e: Engine, p: Player, asked: Mood, fade: number): void {
  const now = e.c.currentTime;
  const mood = p.scape ? (p.scape.fixed ?? asked) : p.track.moods ? asked : 'fight';
  const [base, fight, box] = MIX[mood];
  const to = (g: GainNode, v: number): void => {
    g.gain.cancelScheduledValues(now);
    if (fade > 0) g.gain.setTargetAtTime(v, now, fade / 3);
    else g.gain.setValueAtTime(v, now);
  };
  if (p.scape) {
    for (const g of [p.scape.calm.dry, p.scape.calm.wet]) to(g, base);
    for (const g of [p.scape.fight.dry, p.scape.fight.wet]) to(g, fight);
    to(p.box, box);
    p.scape.conductor.mood(mood, now);
    return;
  }
  p.track.channels.forEach((ch, i) => to(p.parts[i], ch.when === 'fight' ? fight : base));
  to(p.box, box);
}

/** One note of the music box: a high, clear bar that rings on after it is struck. */
function boxNote(e: Engine, dest: AudioNode, t: number, f: number, d: number): void {
  tone(e, dest, t, { w: 'sine', f, d, v: BOX_VOL, a: 0.004, r: 0.12, s: 0.1 });
  tone(e, dest, t, { w: 'sine', f: f * 4, d: Math.min(d, 0.18), v: BOX_VOL * 0.12, a: 0.002, s: 0 });
}

// ---------------------------------------------------------------------------
// The hidden theme
// ---------------------------------------------------------------------------

/**
 * The music box's own tune, a phrase to each story piece (design document, section 13). It is in E minor and slow,
 * like something sung to a child. No phrase comes to rest: this one stops on the fourth, waiting. Only the first is
 * written.
 */
const THEME = ['B4:4 E5:4 D5:2 B4:2 A4:4 B4:2 G4:2 E4:4 G4:4 A4:8'];
/** Seconds to a length unit of the theme. */
const THEME_UNIT = 0.3;
/** Seconds of the music sinking away before the first note, and of quiet after the last before it comes back. */
const VISION_LEAD = 2.6;
const VISION_REST = 1.6;
/** Each note of a phrase rings this long past its place, over the ones that follow. */
const VISION_RING = 1.5;

/** When each note of a phrase starts, and when the last has rung out, in seconds from the start of the piece. */
function visionSpan(n: number): Pick<VisionTimes, 'notes' | 'end'> {
  const { events, steps } = parseNotes(THEME[n] ?? THEME[0]);
  return { notes: events.map((ev) => VISION_LEAD + ev.step * THEME_UNIT), end: VISION_LEAD + steps * THEME_UNIT + VISION_RING };
}

/**
 * A clock for a phrase that cannot be heard. Like the audio clock it stands in for, it stops while the page is
 * hidden. It counts a quarter of a second at most between one asking and the next, so it has to be asked often.
 */
function stopwatch(): () => number {
  let secs = 0;
  let last = Date.now();
  return () => {
    const stamp = Date.now();
    if (!isHidden()) secs += Math.min(0.25, Math.max(0, (stamp - last) / 1000));
    last = stamp;
    return secs;
  };
}

function playVision(e: Engine, n: number): void {
  const now = e.c.currentTime;
  const { end } = visionSpan(n);
  // whatever is playing sinks away under the phrase and comes back once its last note has rung out and a rest has passed
  for (const g of current ? masters(current) : []) {
    g.cancelScheduledValues(now);
    g.setTargetAtTime(0, now, 0.5);
    g.setTargetAtTime(1, now + end + VISION_REST, 0.9);
  }
  // a low drone on the tune's home note and its fifth: it is there before the first note and outlasts the last
  const droneAt = now + 0.8;
  const droneFor = end + VISION_REST - 0.8;
  tone(e, e.music, droneAt, { w: 'sine', f: noteHz('E2'), d: droneFor, v: 0.14, a: 2.2, r: 3, s: 1 });
  tone(e, e.music, droneAt, { w: 'tri', f: noteHz('E3'), d: droneFor, v: 0.035, a: 2.6, r: 3, s: 1, vib: [0.35, 0.6] });
  tone(e, e.music, droneAt, { w: 'sine', f: noteHz('B3'), d: droneFor, v: 0.03, a: 3, r: 3, s: 1 });
  // the phrase, on the music box, heard as it is and through the hall. Nothing here is timed by the wall clock:
  // the page may be hidden half way through, and the audio clock stops until it is back
  const bus = e.c.createGain();
  bus.connect(e.music);
  bus.connect(e.hall);
  for (const ev of parseNotes(THEME[n] ?? THEME[0]).events) {
    for (const m of ev.midis) boxNote(e, bus, now + VISION_LEAD + ev.step * THEME_UNIT, hz(m) * 2, ev.len * THEME_UNIT + VISION_RING);
  }
}

/** The levels that bring the whole of a piece up and down: what is heard as it is, and what goes to the dark. */
const masters = (p: Player): AudioParam[] => (p.scape ? [p.gain.gain, p.scape.wet.gain] : [p.gain.gain]);

function fadeOutCurrent(e: Engine): void {
  const p = current;
  if (!p) return;
  current = null;
  const now = e.c.currentTime;
  for (const g of masters(p)) {
    const level = g.value;
    g.cancelScheduledValues(now);
    g.setValueAtTime(level, now);
    g.linearRampToValueAtTime(0, now + FADE);
  }
  p.stopAt = now + FADE;
  fading.push(p);
}

function switchTo(e: Engine, name: MusicTrack | null): void {
  fadeOutCurrent(e);
  if (name) startTrack(e, name);
  syncTimer();
}

function playEvent(e: Engine, p: Player, i: number, ev: NoteEv | DrumEv, time: number): void {
  const ch = p.track.channels[i];
  const out = p.parts[i];
  if (ch.kind === 'drums') {
    drum(e, out, time, (ev as DrumEv).hit, ch.vol);
    return;
  }
  const note = ev as NoteEv;
  const sd = p.track.stepDur;
  const d = Math.max(0.03, note.len * sd * ch.gate);
  const a = ch.attack ?? 0.006;
  const r = ch.release ?? 0.03;
  // no two notes are struck quite alike
  const v = 0.9 + Math.random() * 0.2;
  for (const m of note.midis) {
    const f = hz(m);
    tone(e, out, time, { w: ch.wave, f, d, v: ch.vol * v, a, r, s: ch.sus });
    if (ch.layer) {
      const lf = f * 2 ** (ch.layer.semis / 12);
      tone(e, out, time, { w: ch.layer.wave, f: lf, d, v: ch.layer.vol * v, a, r, s: ch.sus });
    }
    if (ch.echo) {
      const at = time + ch.echo[0] * sd;
      tone(e, out, at, { w: ch.wave, f, d, v: ch.vol * ch.echo[1], a, r, s: ch.sus });
    }
    if (ch.name === 'lead' && p.track.moods) boxNote(e, p.box, time, f * 2, note.len * sd + BOX_RING);
  }
}

function schedule(e: Engine, p: Player, now: number, horizon = now + LOOKAHEAD): void {
  if (p.scape) {
    p.scape.conductor.run(now, Math.min(horizon, p.stopAt));
    return;
  }
  const { channels, steps, stepDur } = p.track;
  const timeOf = (i: number): number =>
    p.t0 + (p.loop[i] * steps + channels[i].events[p.idx[i]].step) * stepDur;

  // If the timer was starved (throttled tab, long frame), slide the whole
  // track forward rather than firing a burst of late notes.
  let earliest = Infinity;
  for (let i = 0; i < channels.length; i++) {
    if (channels[i].events.length) earliest = Math.min(earliest, timeOf(i));
  }
  if (earliest < now - 0.02) p.t0 += now + 0.03 - earliest;

  for (let i = 0; i < channels.length; i++) {
    const ch = channels[i];
    const count = ch.events.length;
    if (!count) continue;
    for (;;) {
      const time = timeOf(i);
      if (time >= horizon) break;
      if (time < p.stopAt) playEvent(e, p, i, ch.events[p.idx[i]], time);
      if (++p.idx[i] >= count) {
        p.idx[i] = 0;
        p.loop[i]++;
      }
    }
  }
}

function tick(): void {
  const e = eng;
  if (!e) return;
  try {
    const now = e.c.currentTime;
    for (let i = fading.length - 1; i >= 0; i--) {
      if (now >= fading[i].stopAt + 0.25) {
        fading[i].gain.disconnect();
        fading[i].scape?.wet.disconnect();
        fading.splice(i, 1);
      }
    }
    if (current) schedule(e, current, now);
    for (const p of fading) schedule(e, p, now);
    amb?.tick(now);
    fire?.tick(now);
    rain?.tick(now);
  } catch {
    // Audio must never take the game down.
  }
  if (!current && fading.length === 0 && !amb && !fire && !rain) stopTimer();
}

function stopTimer(): void {
  if (timer !== null) {
    clearInterval(timer);
    timer = null;
  }
}

/** Runs the scheduler only while something is playing and the page is visible. */
function syncTimer(): void {
  const needed = eng !== null && (current !== null || fading.length > 0 || amb !== null || fire !== null || rain !== null) && !isHidden();
  if (needed && timer === null) {
    timer = setInterval(tick, TICK_MS);
    tick();
  } else if (!needed) {
    stopTimer();
  }
}

function resumeContext(e: Engine): void {
  if (e.c.state === 'running' || isHidden()) return;
  lastResumeAt = Date.now();
  try {
    quiet(e.c.resume());
  } catch {
    // Ignored: the next unlock() tries again.
  }
}

function onVisibilityChange(): void {
  const e = eng;
  if (!e) return;
  if (isHidden()) {
    // Freeze the audio clock so music picks up exactly where it stopped.
    stopTimer();
    try {
      quiet(e.c.suspend());
    } catch {
      // Ignored.
    }
  } else {
    lastResumeAt = Date.now();
    try {
      quiet(e.c.resume());
    } catch {
      // Ignored: the next unlock() tries again.
    }
    syncTimer();
  }
}

function clamp01(v: number, fallback: number): number {
  return Number.isFinite(v) ? Math.min(1, Math.max(0, v)) : fallback;
}

// ---------------------------------------------------------------------------
// For listening to the music on its own
// ---------------------------------------------------------------------------

/** Plays every place's old loop (true), or its scape where it has one (false). Whatever is playing starts again. */
export function classicMusic(on: boolean): void {
  if (on === classic) return;
  classic = on;
  if (!eng || !wanted) return;
  try {
    switchTo(eng, wanted);
  } catch {
    // Audio must never take the game down.
  }
}

/**
 * Plays `secs` seconds of a piece in one mood into a buffer, faster than it could be listened to, at the volume the
 * game starts with: for measuring it. `old` gives the loop even where there is a scape.
 */
export async function renderMusic(name: MusicTrack, mood: Mood, secs: number, old = false): Promise<AudioBuffer> {
  const off = new OfflineAudioContext(2, Math.ceil(secs * 44100), 44100);
  const e = buildEngine(off as unknown as AudioContext, 0.35, 0.6);
  if (!e) throw new Error('audio: nothing to render with');
  const p = makePlayer(e, name, mood, old ? undefined : SCAPES[name], true);
  schedule(e, p, 0, secs);
  return off.startRendering();
}

/** The same for the air of a place: `secs` seconds of its bed, with everything it scatters, into a buffer. */
export async function renderAir(name: Ambience, secs: number): Promise<AudioBuffer> {
  const off = new OfflineAudioContext(2, Math.ceil(secs * 44100), 44100);
  const e = buildEngine(off as unknown as AudioContext, 0.35, 0.6);
  if (!e) throw new Error('audio: nothing to render with');
  const bed = BEDS[name](e, e.sfx);
  for (let t = 0; t < secs; t += 0.1) bed.tick(t);
  return off.startRendering();
}

/** A limiter that has only just been made lets little through for its first moments: a sound to be measured waits this long, in seconds. */
export const SFX_LEAD = 1;

/**
 * And for a sound effect: one playing of it, at its own pitch, `SFX_LEAD` seconds into the buffer, with `secs` seconds
 * after that to ring out in.
 */
export async function renderSfx(name: SfxName, secs: number): Promise<AudioBuffer> {
  const off = new OfflineAudioContext(2, Math.ceil((SFX_LEAD + secs) * 44100), 44100);
  const e = buildEngine(off as unknown as AudioContext, 0.35, 0.6);
  if (!e) throw new Error('audio: nothing to render with');
  SFX[name]({ e, t: SFX_LEAD, k: 1, n: 0, out: e.sfx, pick: 0 });
  return off.startRendering();
}

// ---------------------------------------------------------------------------
// Public API
// ---------------------------------------------------------------------------

export const audio: AudioApi = {
  unlock(): void {
    if (!eng) {
      eng = createEngine();
      if (!eng) return;
      lastResumeAt = Date.now();
      if (!listening && typeof document !== 'undefined') {
        document.addEventListener('visibilitychange', onVisibilityChange);
        listening = true;
      }
      if (wanted) switchTo(eng, wanted);
      if (wantedAmb) switchAmbience(eng, wantedAmb);
      if (wantedFire > 0) setFire(eng, wantedFire);
      if (wantedRain > 0) setRain(eng, wantedRain, rainIndoors);
    }
    resumeContext(eng);
  },

  sfx(name: SfxName, how?: { vol?: number; pitch?: number }): void {
    const e = eng;
    if (!e) return;
    const play = SFX[name];
    if (!play) return;
    const vol = clamp01(how?.vol ?? 1, 1);
    if (vol < 0.01) return; // out of earshot: it is not played, and does not stand in the way of a nearer one
    // A context that is not running would queue everything up and fire it all
    // at once later, so drop instead (allowing for a resume that is in flight).
    if (e.c.state !== 'running' && Date.now() - lastResumeAt > 300) return;
    const stamp = Date.now();
    const last = lastSfxAt[name];
    // The same sound again at once is dropped, unless it is louder than the one just played: a trap far off must not
    // silence a nearer one of its kind that works a moment later.
    if (last !== undefined && stamp - last < SFX_MIN_GAP_MS && stamp >= last && vol <= (lastSfxVol[name] ?? 1)) return;
    lastSfxAt[name] = stamp;
    lastSfxVol[name] = vol;
    let n = 0;
    if (CHAINED.has(name)) {
      if (chain.name === name && stamp - chain.at < CHAIN_MS && stamp >= chain.at) n = chain.n + 1;
      chain.name = name;
      chain.at = stamp;
      chain.n = n;
    }
    try {
      let out: AudioNode = e.sfx;
      if (vol < 1) {
        const tap = e.c.createGain();
        tap.gain.value = vol;
        tap.connect(e.sfx);
        out = tap;
      }
      const pitch = Number.isFinite(how?.pitch) && how!.pitch! > 0 ? how!.pitch! : 1;
      play({ e, t: e.c.currentTime + 0.003, k: (1 + (Math.random() * 2 - 1) * 0.07) * pitch, n, out, pick: variation(name) });
    } catch {
      // Audio must never take the game down.
    }
  },

  music(track: MusicTrack | null): void {
    if (track === wanted) return;
    wanted = track;
    if (!eng) return;
    try {
      switchTo(eng, track);
    } catch {
      // Audio must never take the game down.
    }
  },

  mood(mood: Mood): void {
    if (mood === wantedMood) return;
    wantedMood = mood;
    if (!eng || !current) return;
    try {
      setMood(eng, current, mood, MOOD_FADE[mood]);
    } catch {
      // Audio must never take the game down.
    }
  },

  onAir(fn): void {
    airHeard = fn;
  },

  ambience(name: Ambience | null): void {
    if (name === wantedAmb) return;
    wantedAmb = name;
    if (!eng) return;
    try {
      switchAmbience(eng, name);
    } catch {
      // Audio must never take the game down.
    }
  },

  fire(near: number): void {
    // in twentieths: a hero walking toward a fire does not need a new level every frame
    const level = Math.round(clamp01(near, 0) * 20) / 20;
    if (level === wantedFire) return;
    wantedFire = level;
    if (!eng) return;
    try {
      setFire(eng, level);
    } catch {
      // Audio must never take the game down.
    }
  },

  rain(amount: number, indoors: boolean): void {
    // in twentieths, like the fire: a shower coming on does not need a new level every frame
    const level = Math.round(clamp01(amount, 0) * 20) / 20;
    if (level === wantedRain && indoors === rainIndoors) return;
    wantedRain = level;
    rainIndoors = indoors;
    if (!eng) return;
    try {
      setRain(eng, level, indoors);
    } catch {
      // Audio must never take the game down.
    }
  },

  vision(phrase: number): VisionTimes {
    const span = visionSpan(phrase);
    const e = eng;
    // a context that is not running would play the phrase late, after the words have gone by
    if (e && e.c.state === 'running') {
      try {
        const t0 = e.c.currentTime;
        playVision(e, phrase);
        return { ...span, now: () => e.c.currentTime - t0 };
      } catch {
        // Audio must never take the game down.
      }
    }
    return { ...span, now: stopwatch() };
  },

  room(name: Room): void {
    if (name === wantedRoom) return;
    wantedRoom = name;
    if (!eng) return;
    try {
      setRoom(eng, name);
    } catch {
      // Audio must never take the game down.
    }
  },

  setVolumes(music: number, sfx: number): void {
    vols.music = clamp01(music, vols.music);
    vols.sfx = clamp01(sfx, vols.sfx);
    const e = eng;
    if (!e) return;
    const now = e.c.currentTime;
    e.music.gain.cancelScheduledValues(now);
    e.music.gain.setTargetAtTime(vols.music, now, 0.012);
    e.sfx.gain.cancelScheduledValues(now);
    e.sfx.gain.setTargetAtTime(vols.sfx, now, 0.012);
  },

  getVolumes(): { music: number; sfx: number } {
    return { music: vols.music, sfx: vols.sfx };
  },
};
