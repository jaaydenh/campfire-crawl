// Music that is not a loop. A place has a handful of chords, a tune written as short phrases, and a conductor that
// decides as it goes which chord comes next, which phrase is played over it, on what, and how long nothing is played
// at all. It is never the same twice, and most of it is space.

import type { Mood, MusicTrack } from './manifest';
import { hz, midiOf, parseNotes, type NoteEv } from './notes';
import { bow, boom, call, deep, glint, knock, makeEcho, pad, piano, pluck, rim, shake, toll, type Rig } from './voices';

/** One chord a place can rest on: the notes under it, the notes held in the middle, and the high ones that glint over it. */
export interface Colour {
  name: string;
  /** How often it is chosen, beside the others. */
  weight: number;
  /** Its root and its fifth. */
  deep: number[];
  pad: number[];
  glints: number[];
}

export interface Phrase {
  events: NoteEv[];
  /** Its written length, in units. */
  steps: number;
}

/** What the tune is played on: a felt piano, a plucked string, glass bells, a voice a long way off, or a rubbed glass. */
export type Hand = 'keys' | 'harp' | 'bells' | 'voice' | 'glass';

/** Where in the bar a fight's low string is struck, in sixteenths, with which of the chord's notes (root, fifth, octave), and how hard. */
export type Stroke = [number, 0 | 1 | 2, number];

/** What makes one place's music unlike another's, beyond its notes. */
export interface Style {
  /** Units to a bar: 8 is four in a bar, 6 is three. */
  bar: number;
  /** A chord is held for between this many bars and this many. */
  bars: [number, number];
  /** How far the held chord opens at its brightest, in Hz: between these. Low is dark. */
  open: [number, number];
  padLevel: number;
  /** How loud the whole piece is, beside the forest's: a busy piece is turned down to sit level with a sparse one. */
  level: number;
  /** Who plays the tune, and how often beside the others. */
  hands: Partial<Record<Hand, number>>;
  /** Units of nothing after a phrase, while all is quiet: between these. */
  rest: [number, number];
  /** The chance that a rest is a long one. */
  longRest: number;
  /** Units of nothing after a phrase in a fight. */
  fightRest: [number, number];
  /** The chance that a chord is left alone, with no tune over it. */
  still: number;
  /** The chance, each unit, of a glass bell. */
  glints: number;
  /** The chance that a chord left alone has a voice over it, far off. */
  calls: number;
  /** The chance that a high phrase is played an octave down. */
  low: number;
  /** What marks a new chord, and how often: the piano's left hand, or a bell tolling. */
  anchor: { with: 'keys' | 'toll'; chance: number };
  /** True: every note of the tune has the octave below under it. */
  double: boolean;
  /** How loud what a fight adds is, beside the forest's. */
  drive: number;
  /** A fight's drums: the usual bar, and every fourth one. A character to a sixteenth: B big drum, k hand drum, s shaker. */
  drums: [string, string];
  strokes: Stroke[];
  /** The one mood the piece is always played in, whatever the game asks for. */
  fixed?: Mood;
  /**
   * Set where the tune is followed by its own reflection: another hand plays each phrase again, this many units
   * behind and upside down. A note and the one that answers it add up to `mirror`.
   */
  canon?: { behind: number; mirror: number };
}

export interface Scape extends Style {
  /** A unit, the length a phrase is written in, is an eighth note at this tempo. */
  bpm: number;
  key: string;
  /** The pitch classes everything in it is drawn from. */
  scale: number[];
  colours: Colour[];
  /** The place's tune, a phrase at a time, in order. The first is what is heard on arriving. */
  tune: Phrase[];
}

// Three, three and two: a fight is felt in the feet, but it does not march.
const PLAIN: Style = {
  bar: 8,
  bars: [3, 5],
  open: [850, 1350],
  padLevel: 0.17,
  level: 1,
  hands: { keys: 3, harp: 2 },
  rest: [4, 14],
  longRest: 0.2,
  fightRest: [2, 7],
  still: 0.3,
  glints: 0.045,
  calls: 0.65,
  low: 0.35,
  anchor: { with: 'keys', chance: 0.55 },
  double: false,
  drive: 1,
  drums: ['B.sk.sk.B.sk.sk.', 'B.sk.sk.B.skk.kk'],
  strokes: [[0, 0, 1], [3, 0, 0.7], [6, 1, 0.8], [8, 0, 0.95], [11, 0, 0.7], [14, 2, 0.8]],
};

/** A fight three in a bar: one big drum, then two lighter steps. */
const IN_THREE: Pick<Style, 'bar' | 'drums' | 'strokes'> = {
  bar: 6,
  drums: ['B...s...k.s.', 'B...s...k.kk'],
  strokes: [[0, 0, 1], [4, 1, 0.7], [8, 0, 0.8]],
};

const notes = (src: string): number[] => src.trim().split(/\s+/).map(midiOf);

function colour(name: string, weight: number, low: string, mid: string, high: string): Colour {
  return { name, weight, deep: notes(low), pad: notes(mid), glints: notes(high) };
}

function makeScape(bpm: number, key: string, scale: string, style: Partial<Style>, colours: Colour[], tune: string[]): Scape {
  return {
    ...PLAIN,
    ...style,
    bpm,
    key,
    scale: scale.trim().split(/\s+/).map((n) => midiOf(`${n}4`) % 12),
    colours,
    tune: tune.map((src) => {
      const { events, steps } = parseNotes(src);
      return { events, steps };
    }),
  };
}

// Every piece keeps to seven notes, and none of its chords leads to the next the way a song's would, so nothing ever
// arrives. Every phrase ends on a long note, and hardly any on the note the piece is built on.

// --- hub: a lullaby by the fire, F major leaning on its bright fourth, three in a bar ---
//
// The camp between runs. Warm and close: the plainest of them, and the only one with no dark in it. It opens on the
// campfire motif (1 3 5 8, then 6 8 10), as the checkpoint jingle does.

const HUB: Scape = makeScape(80, 'F major', 'F G A Bb C D E', {
  ...IN_THREE,
  bars: [4, 6],
  open: [800, 1200],
  padLevel: 0.16,
  hands: { keys: 3, harp: 2 },
  rest: [4, 12],
  still: 0.2,
  glints: 0.04,
  calls: 0.3,
  low: 0.3,
  fixed: 'calm',
}, [
  colour('F warm', 3, 'F2 C3', 'A3 C4 E4 G4', 'C5 E5 G5 A5 C6'),
  colour('D soft', 3, 'D2 A2', 'F3 A3 C4 E4', 'E5 F5 A5 C6'),
  colour('Bb bright', 2, 'Bb2 F3', 'A3 D4 F4', 'D5 E5 F5 A5 D6'),
  colour('C floating', 2, 'C3 G3', 'D4 F4 G4', 'D5 G5 C6 D6'),
  colour('F bare', 1, 'F2 C3', 'C4 G4', 'G5 C6'),
], [
  'F4:2 A4:2 C5:2 F5:12',
  'D5:2 F5:2 A5:8 G5:6',
  'A4:6 Bb4:2 C5:4 G4:12',
  'F4:4 G4:2 A4:6 D5:12',
  'C5:4 D5:2 C5:6 A4:12',
  'Bb4:4 A4:2 G4:6 E4:6',
  'F5:6 D5:6 C5:4 A4:2 C5:12',
  'D5:4 Bb4:2 G4:6 A4:12',
  'A5:6 F5:6 G5:4 F5:2 D5:12',
  'C5:2 D5:2 F5:2 E5:12',
  'G4:2 A4:2 C5:8 D5:12',
  'E5:4 D5:2 C5:6 G4:12',
  'A4:2 C5:2 E5:2 G5:6 F5:6 C5:12',
  'F4:6 C5:6 Bb4:4 A4:2 G4:12',
]);

// --- forest: light through leaves, G lydian and E dorian ---------------------
//
// The notes of D major, but D is never home. The chords rest on G, where the C sharp is a raised fourth and the air
// is bright and strange, and on E, where the same C sharp is a raised sixth and it is wistful. It opens on the
// campfire motif too.

const FOREST: Scape = makeScape(76, 'G lydian', 'D E F# G A B C#', {}, [
  colour('G bright', 3, 'G2 D3', 'B3 D4 F#4 A4', 'F#5 A5 B5 C#6 D6'),
  colour('E wistful', 3, 'E2 B2', 'G3 B3 D4 F#4', 'E5 F#5 B5 C#6 E6'),
  colour('B dim', 2, 'B2 F#3', 'A3 D4 E4 F#4', 'F#5 A5 B5 D6 E6'),
  colour('A floating', 2, 'A2 E3', 'B3 D4 E4 A4', 'E5 A5 B5 D6 E6'),
  colour('G bare', 1, 'G2 D3', 'D4 A4', 'A5 B5 D6'),
  colour('E bare', 1, 'E2 B2', 'B3 E4 F#4', 'B5 E6 F#6'),
], [
  'G4:2 B4:2 D5:2 G5:8',
  'E5:2 G5:2 B5:6 A5:2 F#5:8',
  'B4:3 A4:1 B4:2 D5:6 E5:8',
  'E5:4 D5:2 B4:2 A4:8',
  'F#5:2 E5:2 C#5:4 B4:8',
  'D5:6 E5:2 G5:4 F#5:4 D5:8',
  'A4:2 B4:2 E5:8 D5:4 B4:8',
  'G5:4 F#5:2 D5:2 E5:10',
  'B4:6 C#5:2 E5:4 F#5:8',
  'B4:2 E5:2 F#5:2 A5:6 G5:2 E5:8',
  'C#5:4 D5:2 E5:2 B4:8',
  'E4:4 B4:4 A4:2 G4:2 A4:8',
  'G5:2 A5:2 C#6:6 B5:8',
  'D5:2 B4:2 G4:4 A4:8',
  'A5:6 G5:2 E5:4 D5:2 E5:8',
  'B5:4 A5:4 F#5:4 E5:10',
]);

// --- cave: a long way under, D minor ----------------------------------------
//
// Dark, slow and mostly silence. The tune keeps low and leans on the two notes that pull at a minor key, the second
// and the flat sixth. A fight is a heartbeat: one big drum, a long way apart.

const CAVE: Scape = makeScape(66, 'D minor', 'D E F G A Bb C', {
  open: [450, 800],
  padLevel: 0.15,
  rest: [6, 18],
  longRest: 0.3,
  still: 0.35,
  glints: 0.03,
  calls: 0.5,
  low: 0.5,
  anchor: { with: 'keys', chance: 0.4 },
  drums: ['B.....k.B...k...', 'B.....k.B..k.k..'],
  strokes: [[0, 0, 1], [6, 0, 0.6], [8, 0, 0.9], [12, 1, 0.8]],
}, [
  colour('D dark', 3, 'D2 A2', 'F3 A3 C4 E4', 'E5 A5 C6 D6 E6'),
  colour('Bb hollow', 2, 'Bb2 F3', 'A3 D4 F4', 'E5 F5 A5 D6'),
  colour('G low', 2, 'G2 D3', 'Bb3 D4 F4', 'D5 F5 A5 Bb5 D6'),
  colour('D bare', 2, 'D2 A2', 'A3 D4 E4', 'A5 D6 E6'),
  colour('C pale', 1, 'C3 G3', 'D4 E4 G4', 'E5 G5 C6 D6'),
  colour('A bare', 1, 'A2 E3', 'E4 A4', 'E5 A5 E6'),
], [
  'A4:2 D5:6 E5:2 F5:8',
  'F5:2 E5:6 D5:2 A4:8',
  'D5:2 F5:2 Bb4:8 A4:8',
  'A4:4 C5:2 E5:8 D5:8',
  'D4:4 A4:4 G4:2 F4:2 E4:10',
  'G4:2 Bb4:2 D5:6 C5:8',
  'E5:6 D5:2 Bb4:4 A4:10',
  'A4:2 Bb4:2 A4:2 E4:10',
  'D5:4 E5:4 G5:6 F5:2 E5:10',
  'F4:4 A4:4 Bb4:8 G4:8',
  'C5:2 D5:2 E5:2 A5:8 G5:8',
  'A4:6 G4:2 F4:4 E4:10',
]);

// --- swamp: slow and lurching, E with a flat second ---------------------------
//
// The F natural a half step over the home note is what makes it uneasy: the tune keeps sinking onto it and stopping
// there. A reed pipe has the tune as often as a string does, and a fight limps.

const SWAMP: Scape = makeScape(70, 'E phrygian', 'E F G A B C D', {
  open: [500, 900],
  hands: { harp: 3, keys: 2, voice: 2 },
  rest: [5, 14],
  glints: 0.02,
  calls: 0.6,
  anchor: { with: 'keys', chance: 0.4 },
  drums: ['B..k....B.k..s..', 'B..k....B.k.k.sk'],
  strokes: [[0, 0, 1], [3, 0, 0.75], [8, 1, 0.9], [10, 0, 0.7]],
}, [
  colour('E murk', 3, 'E2 B2', 'G3 B3 D4', 'B4 D5 E5 G5 B5'),
  colour('F loom', 2, 'F2 C3', 'A3 C4 E4', 'E5 G5 A5 C6'),
  colour('A sunk', 2, 'A2 E3', 'G3 C4 E4', 'E5 G5 A5 C6'),
  colour('D haze', 2, 'D2 A2', 'F3 A3 C4 E4', 'A5 C6 E6'),
  colour('E bare', 2, 'E2 B2', 'B3 E4 A4', 'B5 E6'),
  colour('C low', 1, 'C3 G3', 'E4 G4 B4', 'G5 B5 E6'),
], [
  'E4:2 G4:2 B4:6 A4:2 G4:8',
  'B4:4 C5:2 B4:2 G4:8',
  'A4:2 G4:2 F4:4 E4:2 F4:10',
  'E5:4 D5:2 B4:2 C5:8 B4:8',
  'G4:3 A4:1 B4:4 D5:8 C5:8',
  'B4:2 E5:6 D5:2 C5:2 A4:10',
  'E4:4 B4:4 A4:2 F4:2 G4:10',
  'D5:2 E5:2 F5:6 E5:2 B4:10',
  'A4:4 C5:4 B4:2 G4:2 A4:10',
  'G5:4 F5:2 E5:2 B4:8 D5:8',
  'E4:2 F4:2 A4:6 G4:10',
  'C5:6 B4:2 G4:4 F4:4 G4:8',
]);

// --- temple: a drowned chant, B minor, three in a bar -------------------------
//
// Sung, not played: a voice far off has the tune, moving by step like a chant, with glass bells answering and a big
// bell tolling as the chord changes.

const TEMPLE: Scape = makeScape(72, 'B minor', 'B C# D E F# G A', {
  ...IN_THREE,
  bars: [4, 6],
  open: [550, 950],
  hands: { voice: 4, bells: 2, keys: 1 },
  rest: [6, 14],
  still: 0.25,
  glints: 0.05,
  calls: 0.5,
  low: 0.3,
  anchor: { with: 'toll', chance: 0.6 },
}, [
  colour('B deep', 3, 'B2 F#3', 'A3 D4 F#4', 'F#5 A5 B5 D6'),
  colour('G vault', 3, 'G2 D3', 'B3 D4 F#4 A4', 'F#5 A5 B5 D6'),
  colour('E low', 2, 'E2 B2', 'G3 B3 D4 F#4', 'B5 D6 E6 F#6'),
  colour('D pale', 2, 'D3 A2', 'F#3 A3 E4', 'E5 F#5 A5 D6'),
  colour('B bare', 2, 'B2 F#3', 'F#4 B4 C#5', 'F#5 B5 C#6'),
  colour('A drift', 1, 'A2 E3', 'B3 E4 G4', 'E5 G5 A5 B5'),
], [
  'B4:4 C#5:2 D5:6 C#5:6 F#4:12',
  'D5:4 E5:2 F#5:6 E5:4 D5:2 C#5:12',
  'F#4:2 A4:2 B4:8 A4:6 F#4:12',
  'B4:6 A4:4 G4:2 F#4:12',
  'D5:6 C#5:2 B4:4 A4:6 C#5:12',
  'F#5:4 G5:2 F#5:6 D5:6 E5:12',
  'E5:4 D5:2 B4:6 D5:12',
  'B4:2 D5:2 F#5:8 E5:6 C#5:12',
  'G4:4 A4:2 B4:6 D5:4 C#5:2 A4:12',
  'A5:6 F#5:6 G5:4 F#5:2 E5:12',
  'F#4:6 B4:6 A4:4 G4:2 A4:12',
  'C#5:4 D5:2 E5:6 F#5:12',
]);

// --- graveyard: a cold music box over a tolling bell, G minor -----------------
//
// The tune is on glass bells more often than not, so it is a music box even away from a fire, and a big bell tolls
// under it. A fight walks: four even steps in a bar.

const GRAVEYARD: Scape = makeScape(72, 'G minor', 'G A Bb C D Eb F', {
  open: [500, 900],
  hands: { bells: 4, keys: 2, harp: 1 },
  rest: [5, 14],
  glints: 0.03,
  calls: 0.5,
  low: 0.2,
  anchor: { with: 'toll', chance: 0.65 },
  drums: ['B.s.k.s.B.s.k.s.', 'B.s.k.s.B.s.k.kk'],
  strokes: [[0, 0, 1], [4, 1, 0.75], [8, 0, 0.9], [12, 2, 0.75]],
}, [
  colour('G grave', 3, 'G2 D3', 'Bb3 D4 F4 A4', 'D5 F5 A5 Bb5 D6'),
  colour('Eb cold', 3, 'Eb2 Bb2', 'G3 Bb3 D4 A4', 'D5 G5 A5 Bb5 D6'),
  colour('C hollow', 2, 'C3 G3', 'Bb3 Eb4 G4', 'Eb5 G5 Bb5 C6'),
  colour('D bare', 2, 'D2 A2', 'A3 D4 G4', 'D5 A5 D6'),
  colour('G bare', 2, 'G2 D3', 'D4 G4 A4', 'D5 A5 D6'),
  colour('F pale', 1, 'F2 C3', 'A3 C4 G4', 'C5 F5 G5 A5'),
], [
  'G4:2 Bb4:2 D5:6 C5:2 A4:8',
  'D5:2 Eb5:2 D5:4 Bb4:8',
  'Bb4:4 A4:2 G4:2 D5:8 C5:8',
  'G5:4 F5:2 D5:2 Eb5:8 D5:8',
  'A4:2 Bb4:2 C5:2 F5:6 Eb5:2 C5:10',
  'D5:6 C5:2 Bb4:4 A4:10',
  'G4:4 D5:4 Eb5:2 D5:2 A4:10',
  'Bb5:4 A5:2 G5:2 D5:8 F5:8',
  'C5:2 D5:2 Eb5:6 G5:2 F5:10',
  'D4:4 G4:4 A4:2 Bb4:2 A4:10',
  'F5:6 Eb5:2 D5:4 C5:2 D5:10',
  'Eb5:4 D5:4 Bb4:2 A4:2 Bb4:10',
]);

// --- crypt: something creeping under a hollow voice, C minor -------------------
//
// The slowest and the darkest: the chords barely open, the tune stays low and is as often sung as played, and whole
// chords pass with nothing over them. A fight is two slow beats and a knock.

const CRYPT: Scape = makeScape(60, 'C minor', 'C D Eb F G Ab Bb', {
  open: [400, 700],
  padLevel: 0.15,
  hands: { voice: 3, keys: 3, harp: 1 },
  rest: [8, 20],
  longRest: 0.3,
  still: 0.4,
  glints: 0.02,
  calls: 0.7,
  low: 0.6,
  anchor: { with: 'keys', chance: 0.4 },
  drums: ['B.....B....k....', 'B.....B....k.k.k'],
  strokes: [[0, 0, 1], [6, 0, 0.85], [11, 1, 0.7], [14, 0, 0.6]],
}, [
  colour('C tomb', 3, 'C2 G2', 'Eb3 G3 Bb3 D4', 'G4 Bb4 D5 Eb5 G5'),
  colour('Ab vault', 3, 'Ab2 Eb3', 'G3 C4 Eb4', 'Eb5 G5 Ab5 C6'),
  colour('F dust', 2, 'F2 C3', 'Ab3 C4 Eb4', 'C5 Eb5 G5 Ab5'),
  colour('G bare', 2, 'G2 D3', 'C4 D4 G4', 'D5 G5 C6'),
  colour('C bare', 2, 'C2 G2', 'G3 C4 D4', 'G5 C6 D6'),
  colour('Bb pale', 1, 'Bb2 F3', 'C4 D4 F4', 'D5 F5 Bb5'),
], [
  'G4:2 C5:6 D5:2 Eb5:8',
  'Eb5:2 D5:6 C5:2 G4:8',
  'C4:4 G4:4 Ab4:2 G4:2 D4:10',
  'G4:4 Ab4:4 F4:2 Eb4:2 D4:10',
  'C5:6 Bb4:2 Ab4:4 G4:10',
  'Eb4:2 F4:2 G4:6 Bb4:2 Ab4:10',
  'D5:4 Eb5:4 C5:2 Ab4:2 G4:10',
  'G4:2 Ab4:2 G4:2 D4:10',
  'F4:4 G4:4 C5:6 Bb4:2 G4:10',
  'Ab4:6 G4:2 Eb4:4 F4:10',
  'C5:2 D5:2 Eb5:2 G5:6 F5:2 D5:10',
  'Bb4:4 Ab4:4 G4:2 F4:2 G4:10',
]);

// --- pass: a pipe blown into the wind, D dorian --------------------------------
//
// High, bare and wide. The chords are hardly chords: a root, its fifth and one note more, held open and bright. A
// pipe a long way off has the tune, in long notes and wide leaps, and a plucked string answers it; the B natural
// keeps it from settling into plain minor. The piano's left hand is seldom heard. A fight is driven like sleet: a
// big drum, and the rest blown off the beat.

const PASS: Scape = makeScape(66, 'D dorian', 'D E F G A B C', {
  bars: [4, 6],
  open: [750, 1500],
  padLevel: 0.14,
  hands: { voice: 4, harp: 3 },
  rest: [6, 16],
  longRest: 0.3,
  glints: 0.015,
  calls: 0.75,
  low: 0.15,
  anchor: { with: 'keys', chance: 0.2 },
  drums: ['B...k.s.B.k...s.', 'B...k.s.B.k.k.sk'],
  strokes: [[0, 0, 1], [4, 1, 0.7], [8, 0, 0.9], [10, 1, 0.7], [14, 2, 0.75]],
}, [
  colour('D open', 3, 'D2 A2', 'A3 D4 A4', 'A5 D6 E6'),
  colour('G high', 2, 'G2 D3', 'D4 G4 A4', 'D5 G5 B5 D6'),
  colour('A bare', 2, 'A2 E3', 'E4 A4 B4', 'E5 A5 B5 E6'),
  colour('C far', 2, 'C3 G3', 'G3 D4 G4', 'D5 G5 C6'),
  colour('D cold', 2, 'D2 A2', 'A3 E4 A4', 'B5 D6 E6'),
  colour('E thin', 1, 'E2 B2', 'B3 E4 A4', 'B5 E6'),
], [
  'A4:2 D5:6 E5:2 C5:10',
  'D5:4 E5:2 G5:6 E5:10',
  'A4:4 B4:2 D5:6 B4:10',
  'G5:6 E5:2 D5:4 B4:10',
  'E5:2 D5:2 B4:4 A4:10',
  'D4:4 A4:6 G4:2 E4:10',
  'C5:4 D5:4 E5:2 G5:2 A5:10',
  'A4:2 C5:2 D5:8 G4:10',
  'F5:6 E5:2 C5:4 D5:2 B4:10',
  'E5:4 G5:4 F5:2 E5:2 C5:10',
  'G4:4 A4:2 C5:6 B4:2 G4:10',
  'A5:6 G5:2 E5:4 D5:2 E5:10',
]);

// --- fortress: a garrison's slow march, E minor ---------------------------------
//
// Stern and plain: the chords are whole and close, and kept dark. The tune is horn calls, dotted steps and bare
// fourths and fifths, played low with the octave under every note, or blown by somebody on the wall. The left hand
// sets down nearly every chord. A fight is a march: a boot on each beat, and a drum roll every fourth bar.

const FORTRESS: Scape = makeScape(64, 'E minor', 'E F# G A B C D', {
  bars: [4, 6],
  open: [450, 800],
  padLevel: 0.16,
  level: 0.9,
  hands: { keys: 4, voice: 2 },
  rest: [6, 14],
  still: 0.25,
  glints: 0.015,
  calls: 0.4,
  low: 0.5,
  anchor: { with: 'keys', chance: 0.75 },
  double: true,
  drive: 1.1,
  drums: ['B...k.k.B...k.kk', 'B...k.k.B.k.kkkk'],
  strokes: [[0, 0, 1], [4, 1, 0.8], [8, 0, 0.95], [12, 1, 0.8], [14, 0, 0.6]],
}, [
  colour('E keep', 3, 'E2 B2', 'G3 B3 E4', 'B4 E5 G5 B5'),
  colour('C wall', 3, 'C3 G3', 'G3 C4 E4', 'E5 G5 C6'),
  colour('A hall', 2, 'A2 E3', 'A3 C4 E4', 'C5 E5 A5'),
  colour('B bare', 2, 'B2 F#3', 'F#3 B3 E4', 'B4 F#5 B5'),
  colour('E bare', 2, 'E2 B2', 'B3 E4 F#4', 'B5 E6'),
  colour('D grim', 1, 'D3 A2', 'F#3 A3 D4', 'D5 F#5 A5'),
], [
  'E4:3 E4:1 B4:6 A4:2 G4:8',
  'B4:3 B4:1 E5:4 D5:2 B4:10',
  'G4:2 A4:2 B4:4 A4:2 F#4:10',
  'E4:4 B3:4 E4:2 F#4:2 G4:10',
  'B4:4 C5:4 B4:2 A4:2 B4:10',
  'E5:3 D5:1 B4:4 G4:2 A4:10',
  'A4:3 A4:1 C5:4 B4:4 F#4:10',
  'G4:4 F#4:2 E4:2 D4:4 B3:10',
  'B3:2 E4:2 G4:4 F#4:2 D4:10',
  'D5:4 B4:4 C5:2 A4:2 B4:10',
  'E4:3 F#4:1 G4:4 B4:4 A4:10',
  'C5:6 B4:2 G4:4 A4:2 F#4:10',
]);

// --- harbour: a boat song for a town under the water, C mixolydian, two in a bar ---
//
// The Sunken Bell, out on the sound. It rocks: every bar is two slow pulls, a long note and a short one, as a skiff
// is rowed. The tune is a shanty with nobody left to sing it, plucked more often than not, and sometimes taken up by
// a voice a long way off over the water. The flat seventh keeps it from ever sounding glad. A fight is rowed harder:
// the big drum on the pull, a hand drum on the return.

const HARBOUR: Scape = makeScape(72, 'C mixolydian', 'C D E F G A Bb', {
  bar: 6,
  bars: [4, 6],
  open: [700, 1250],
  padLevel: 0.15,
  hands: { harp: 4, voice: 2, keys: 1 },
  rest: [5, 14],
  longRest: 0.25,
  glints: 0.03,
  calls: 0.6,
  low: 0.3,
  anchor: { with: 'keys', chance: 0.45 },
  drums: ['B...s.k...s.', 'B...s.k.k.sk'],
  strokes: [[0, 0, 1], [4, 1, 0.6], [6, 0, 0.85], [10, 2, 0.65]],
}, [
  colour('C slack', 3, 'C3 G3', 'G3 C4 E4', 'G5 C6 D6 E6'),
  colour('Bb tide', 3, 'Bb2 F3', 'F3 Bb3 D4', 'D5 F5 A5 Bb5'),
  colour('F lee', 2, 'F2 C3', 'A3 C4 F4', 'C5 F5 G5 A5'),
  colour('G ebb', 2, 'G2 D3', 'Bb3 D4 G4', 'D5 G5 Bb5'),
  colour('D drowned', 2, 'D2 A2', 'A3 D4 F4', 'A5 D6 F6'),
  colour('A far', 1, 'A2 E3', 'A3 C4 E4', 'E5 A5 C6'),
  colour('C bare', 1, 'C3 G3', 'G3 C4 D4', 'G5 C6 D6'),
], [
  'G4:2 C5:1 E5:3 D5:2 C5:1 Bb4:9',
  'C5:2 D5:1 E5:2 G5:1 F5:3 D5:9',
  'E5:3 D5:2 C5:1 Bb4:2 A4:1 G4:9',
  'G4:2 A4:1 Bb4:3 C5:2 D5:1 E5:9',
  'G5:3 E5:2 C5:1 D5:3 F5:9',
  'A4:2 C5:1 F5:3 E5:2 D5:1 G4:9',
  'C5:3 Bb4:2 G4:1 F4:3 A4:9',
  'D5:2 E5:1 F5:2 A5:1 G5:3 E5:9',
  'E4:2 G4:1 C5:3 Bb4:2 A4:1 D5:9',
  'Bb4:3 D5:2 F5:1 E5:3 C5:2 D5:1 A4:12',
  'G5:2 F5:1 E5:2 D5:1 C5:2 Bb4:1 D5:9',
  'C5:2 E5:1 G5:3 A5:2 G5:1 E5:9',
]);

// --- belfry: changes rung in a drowned tower, G dorian --------------------------
//
// The Sunken Bell's tower. There is no tune here in the ordinary way: there is a ring of six bells, and what is heard
// is change ringing. The bells start in rounds, highest to lowest, and at every row each bell changes places with a
// neighbour, so that the treble hunts down to the back and up again; after twelve rows they come round. Each phrase
// is one of those rows, with its last bell left to ring. The chords under them are dark and barely open, and a big
// bell marks each one. The boss's own strokes (D, F, A) are notes of this key. A fight is slow and heavy.

/**
 * Plain hunt on the bells given, highest first: the rows a band rings by swapping neighbours, all the pairs from the
 * front and then all the pairs from the second place, turn about. Twice as many rows as bells, and the next would be
 * rounds again.
 */
export function plainHunt(bells: string[]): string[][] {
  const rows: string[][] = [];
  let row = [...bells];
  for (let i = 0; i < bells.length * 2; i++) {
    rows.push(row);
    const next = [...row];
    for (let j = i % 2; j + 1 < next.length; j += 2) [next[j], next[j + 1]] = [next[j + 1], next[j]];
    row = next;
  }
  return rows;
}

/** The belfry's ring, treble to tenor. The tenor is the note the piece is built on. */
export const RING = ['E5', 'D5', 'C5', 'Bb4', 'A4', 'G4'];

const BELFRY: Scape = makeScape(62, 'G dorian', 'G A Bb C D E F', {
  bars: [4, 6],
  open: [420, 780],
  padLevel: 0.14,
  hands: { bells: 5, keys: 1 },
  rest: [6, 14],
  longRest: 0.3,
  still: 0.2,
  glints: 0.02,
  calls: 0.5,
  low: 0.25,
  anchor: { with: 'toll', chance: 0.8 },
  drums: ['B.....k.B...k...', 'B.....k.B.k.k.kk'],
  strokes: [[0, 0, 1], [6, 1, 0.7], [8, 0, 0.9], [12, 2, 0.7]],
}, [
  colour('G tenor', 3, 'G2 D3', 'Bb3 D4 G4', 'D5 G5 A5 Bb5'),
  colour('C louvre', 3, 'C3 G3', 'G3 C4 E4', 'E5 G5 C6'),
  colour('D stair', 2, 'D2 A2', 'A3 D4 F4', 'A5 D6 F6'),
  colour('F rope', 2, 'F2 C3', 'A3 C4 F4', 'C5 F5 A5'),
  colour('Bb drowned', 2, 'Bb2 F3', 'F3 Bb3 D4', 'D5 F5 Bb5'),
  colour('G bare', 1, 'G2 D3', 'D4 G4 A4', 'D5 A5 D6'),
], plainHunt(RING).map((row) => `${row.slice(0, -1).map((bell) => `${bell}:1`).join(' ')} ${row[row.length - 1]}:7`));

// --- waste: a glass rubbed with a wet finger, E flat acoustic, five in a bar -----
//
// Map 5's desert, scoured to glass. Its seven notes are the ones nearest the overtones of a single note: a major
// scale with its fourth raised and its seventh flattened, so it is bright and never settles. A rubbed glass has the
// tune, slow, with a shimmer in every note, and glass bells take it up; they glint more often here than anywhere,
// and nothing marks a new chord. Five in a bar, three and two: it hangs in the heat and does not walk. A fight is
// dry: the big drum on the three and on the two, and seeds shaken between.

/**
 * A note and its reflection add up to this. The glass stands in the crack between B flat and C: F stays F, an octave
 * off, G becomes E flat, A becomes D flat and B flat becomes C. The waste's seven notes are their own reflection.
 */
export const MIRROR = midiOf('F4') + midiOf('F5');

const FLATS = ['C', 'Db', 'D', 'Eb', 'E', 'F', 'Gb', 'G', 'Ab', 'A', 'Bb', 'B'];

/** A line of notes turned upside down in that glass: every length is kept, and every note is as far below it as it was above. */
export function reflect(src: string): string {
  const turned = (note: string): string => {
    const m = MIRROR - midiOf(note);
    return `${FLATS[m % 12]}${Math.floor(m / 12) - 1}`;
  };
  return src
    .trim()
    .split(/\s+/)
    .map((token) => {
      const [pitch, len] = token.split(':');
      const there = pitch === '-' ? pitch : pitch.split('+').map(turned).join('+');
      return len === undefined ? there : `${there}:${len}`;
    })
    .join(' ');
}

// Each phrase ends on a note whose reflection sits well against the note it began on: in the mausoleum the one is
// still ringing when the other is struck.
const WASTE_TUNE = [
  'Bb4:6 F5:4 A5:10',
  'G5:4 A5:2 Bb5:4 G5:10',
  'F5:4 G5:6 Db5:10',
  'C5:6 F5:4 G5:10',
  'A5:4 G5:2 Eb5:4 F5:10',
  'F5:6 Bb5:4 G5:4 A5:10',
  'Bb4:4 C5:2 Eb5:4 G5:10',
  'Db5:6 Eb5:4 A5:10',
  'A5:3 A5:3 Bb5:4 F5:10',
  'F5:4 Eb5:2 C5:4 Db5:10',
  'Bb5:6 A5:4 F5:4 Eb5:10',
  'C5:4 Bb5:6 G5:10',
];

const WASTE: Scape = makeScape(63, 'Eb acoustic', 'Eb F G A Bb C Db', {
  bar: 10,
  bars: [3, 5],
  open: [1000, 1800],
  padLevel: 0.13,
  hands: { glass: 4, bells: 2 },
  rest: [8, 18],
  longRest: 0.35,
  glints: 0.06,
  calls: 0.25,
  low: 0.1,
  anchor: { with: 'keys', chance: 0 },
  drums: ['B...s.k...s.B...k.s.', 'B...s.k...s.B.k.k.sk'],
  strokes: [[0, 0, 1], [6, 1, 0.6], [12, 0, 0.95], [16, 2, 0.7]],
}, [
  colour('Eb glare', 3, 'Eb2 Bb2', 'G3 Bb3 F4 A4', 'F5 A5 Bb5 Eb6 G6'),
  colour('F white', 3, 'F2 C3', 'A3 C4 G4', 'G5 A5 C6 F6'),
  colour('C dry', 2, 'C3 G3', 'G3 Bb3 Eb4 F4', 'Eb5 G5 Bb5 C6'),
  colour('Eb haze', 2, 'Eb2 Bb2', 'Bb3 Db4 G4 A4', 'Db5 G5 A5 Eb6'),
  colour('Bb far', 2, 'Bb2 F3', 'F3 C4 F4', 'C5 F5 G5 C6'),
  colour('Eb bare', 1, 'Eb2 Bb2', 'Bb3 Eb4 F4', 'Bb5 Eb6 F6'),
], WASTE_TUNE);

// --- mausoleum: the waste's tune in a looking-glass, B flat melodic minor, five in a bar ---
//
// Map 5's hall of mirrors, and nothing in it is its own. Every phrase is the waste's phrase of the same number turned
// upside down about F, note for note and length for length (`reflect`); the waste's seven notes are their own
// reflection, so it is still in them, but they are heard from B flat now, where they are a minor key with its sixth
// and seventh raised: cold, and never at rest. It is a canon: a bar behind, another hand gives the phrase back the
// right way up, as it was outside, so everything is heard twice. Glass bells and a plucked string, low chords that
// barely open, long silences. Five in a bar again, but two and three: the bar is turned round as well. A fight is
// exact: drums on the beat and nothing between.

const MAUSOLEUM: Scape = makeScape(60, 'Bb melodic minor', 'Bb C Db Eb F G A', {
  bar: 10,
  bars: [3, 5],
  open: [380, 680],
  padLevel: 0.12,
  level: 0.9,
  hands: { bells: 4, harp: 2 },
  rest: [10, 20],
  longRest: 0.35,
  still: 0.35,
  glints: 0.012,
  calls: 0.4,
  low: 0,
  anchor: { with: 'keys', chance: 0.3 },
  canon: { behind: 10, mirror: MIRROR },
  drive: 1.15,
  drums: ['B...k...B...k...k...', 'B...k...B...k.k.k.kk'],
  strokes: [[0, 0, 1], [4, 1, 0.65], [8, 0, 0.95], [12, 1, 0.65], [16, 0, 0.75]],
}, [
  colour('Bb vault', 3, 'Bb2 F3', 'Db4 F4 A4', 'F5 A5 Bb5 Db6'),
  colour('Eb pane', 2, 'Eb2 Bb2', 'G3 Db4 F4', 'Db5 F5 G5 Bb5'),
  colour('F facing', 2, 'F2 C3', 'A3 C4 Eb4', 'C5 Eb5 F5 A5'),
  colour('C dim', 2, 'C3 G3', 'G3 Bb3 Eb4', 'Eb5 G5 Bb5 C6'),
  colour('Bb bare', 2, 'Bb2 F3', 'F3 Bb3 C4', 'F5 Bb5 C6'),
  colour('F cold', 1, 'F2 C3', 'A3 Db4 F4', 'Db5 F5 A5'),
], WASTE_TUNE.map(reflect));

// --- boss: a storm that does not break, A minor -------------------------------
//
// Always a fight. Faster than the rest, the chords change every few seconds and are held bright and loud, the drums
// never leave, the low string is struck on every beat, and the tune comes in short urgent phrases with the octave
// under every note and hardly a breath between them.

const BOSS: Scape = makeScape(112, 'A minor', 'A B C D E F G', {
  bars: [2, 3],
  open: [1300, 2100],
  padLevel: 0.2,
  level: 0.68,
  hands: { keys: 3, harp: 2, bells: 1 },
  fightRest: [1, 4],
  still: 0,
  glints: 0.02,
  calls: 0,
  low: 0,
  anchor: { with: 'keys', chance: 0.7 },
  double: true,
  drive: 1.1,
  drums: ['B.sBk.s.B.sBk.sk', 'B.sBk.s.BkBkkkkk'],
  strokes: [[0, 0, 1], [2, 0, 0.7], [4, 1, 0.8], [6, 0, 0.7], [8, 0, 0.95], [10, 0, 0.7], [12, 2, 0.85], [14, 1, 0.75]],
  fixed: 'fight',
}, [
  colour('A storm', 3, 'A2 E3', 'C4 E4 G4 B4', 'E5 G5 A5 B5 C6'),
  colour('F wall', 3, 'F2 C3', 'A3 C4 E4 G4', 'E5 G5 A5 C6'),
  colour('D under', 2, 'D3 A2', 'F3 A3 C4 E4', 'E5 A5 C6'),
  colour('E bare', 2, 'E2 B2', 'B3 E4 A4', 'E5 B5 E6'),
  colour('G rise', 2, 'G2 D3', 'B3 D4 A4', 'D5 A5 B5 D6'),
  colour('A bare', 1, 'A2 E3', 'E4 A4 B4', 'E5 A5 B5'),
], [
  'A4:2 C5:2 E5:2 A5:6',
  'E5:1 F5:1 E5:2 C5:2 D5:2 B4:8',
  'A5:2 G5:2 E5:2 F5:4 E5:6',
  'E5:2 D5:2 C5:2 B4:2 C5:2 A4:6',
  'C5:2 E5:2 G5:4 F5:2 D5:6',
  'A4:1 B4:1 C5:2 E5:4 D5:8',
  'F5:4 E5:2 C5:2 B4:8',
  'A5:4 E5:2 G5:2 F5:2 E5:6',
  'D5:2 F5:2 A5:4 G5:2 E5:6',
  'E5:2 A5:2 B5:2 C6:4 B5:2 G5:8',
  'B4:2 C5:2 D5:2 E5:2 F5:2 E5:6',
  'C6:4 A5:2 F5:2 E5:8',
]);

/** Every place's music, played this way. */
export const SCAPES: Partial<Record<MusicTrack, Scape>> = {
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
// The conductor
// ---------------------------------------------------------------------------

/** Where a group of instruments is heard: as it is, and from far off in the dark. */
export interface Sends {
  dry: AudioNode;
  wet: AudioNode;
}

export interface ScapeOuts {
  /** Everything that plays while nothing is wrong. */
  calm: Sends;
  /** What a fight adds. */
  fight: Sends;
  /** One note of the music box, for the campfire: when, its pitch in Hz, how long it is held. */
  box(t: number, f: number, secs: number): void;
}

export interface Conductor {
  /** Plays everything due before `horizon`. Ask it often, a little ahead of the clock. */
  run(now: number, horizon: number): void;
  mood(mood: Mood, now: number): void;
}

/** Seconds a fight's drums take to leave once it is over: as long as the mix takes to let them go. */
const FIGHT_TAIL = 2.6;
/** A music box note rings this long past its place. */
const BOX_RING = 0.5;

const rnd = (lo: number, hi: number): number => lo + Math.random() * (hi - lo);
const within = (range: [number, number]): number => rnd(range[0], range[1]);
const chance = (p: number): boolean => Math.random() < p;
const pick = <T>(list: readonly T[]): T => list[Math.floor(Math.random() * list.length)];

/** One of a list, each as likely as its weight beside the others'. */
function weighted<T>(list: readonly T[], weight: (x: T) => number): T {
  let roll = Math.random() * list.reduce((sum, x) => sum + weight(x), 0);
  for (const x of list) {
    roll -= weight(x);
    if (roll < 0) return x;
  }
  return list[list.length - 1];
}

interface Queued {
  t: number;
  box: boolean;
  play(t: number): void;
}

/**
 * Starts a place's music at `t0`. `arriving`: the first phrase is the first of the tune, so a place is known by how
 * it begins. Otherwise it begins anywhere.
 */
export function conduct(rig: Rig, sc: Scape, outs: ScapeOuts, t0: number, arriving: boolean): Conductor {
  const c = rig.c;
  const u = 60 / sc.bpm / 2;

  // --- who plays, and how far off each of them is ---
  const echo = makeEcho(c, u * 1.5, u * 2);
  echo.out.connect(outs.calm.dry);
  const echoFar = c.createGain();
  echoFar.gain.value = 0.7;
  echo.out.connect(echoFar);
  echoFar.connect(outs.calm.wet);
  const seat = (to: Sends, level: number, far: number, echoed = 0): GainNode => {
    const g = c.createGain();
    g.gain.value = level * sc.level;
    g.connect(to.dry);
    const w = c.createGain();
    w.gain.value = far;
    g.connect(w);
    w.connect(to.wet);
    if (echoed > 0) {
      const x = c.createGain();
      x.gain.value = echoed;
      g.connect(x);
      x.connect(echo.in);
    }
    return g;
  };
  const pads = seat(outs.calm, 1, 0.6);
  const deeps = seat(outs.calm, 1, 0.15);
  const keys = seat(outs.calm, 0.62, 0.7, 0.3);
  const harp = seat(outs.calm, 0.6, 0.65, 0.4);
  const chimes = seat(outs.calm, 0.6, 1, 0.45);
  const bells = seat(outs.calm, 0.22, 1.4, 0.6);
  const voice = seat(outs.calm, 0.18, 1.5, 0.25);
  const glass = seat(outs.calm, 0.26, 1.2, 0.3);
  const tolls = seat(outs.calm, 0.3, 1.2);
  const strings = seat(outs.fight, 0.6 * sc.drive, 0.3);
  const drums = seat(outs.fight, 0.6 * sc.drive, 0.4);

  const hands = (Object.keys(sc.hands) as Hand[]).filter((h) => (sc.hands[h] ?? 0) > 0);
  const handOtherThan = (not: Hand | null): Hand => {
    const others = hands.filter((h) => h !== not);
    return weighted(others.length ? others : hands, (h) => sc.hands[h] ?? 0);
  };

  // --- what it remembers ---
  let n = 0; // the next unit to be played
  let mood: Mood = 'calm';
  let fightUntil = -1;
  const queue: Queued[] = [];

  let col = sc.colours[0];
  let before: Colour | null = null;
  let sectionEnd = 0;
  let sections = 0;
  let sinceStill = 0;
  let still = false;

  let nextPhrase = 5;
  let hand = handOtherThan(null);
  const lately: number[] = [];
  let first = arriving;

  let nextBox = 0;
  let boxAt = 0;

  const later = (t: number, play: (t: number) => void, box = false): void => {
    queue.push({ t, box, play });
  };
  /** One note of the tune: who plays it, when, what, how hard, and how long it is written for. */
  const strike = (which: Hand, t: number, midi: number, vel: number, secs: number): void => {
    const pan = Math.max(-0.5, Math.min(0.5, (midi - 72) / 40)) + rnd(-0.12, 0.12);
    if (which === 'keys') later(t, (at) => piano(rig, keys, at, midi, vel, pan));
    else if (which === 'harp') later(t, (at) => pluck(rig, harp, at, midi, vel, -pan));
    else if (which === 'bells') later(t, (at) => glint(rig, chimes, at, midi, vel, pan));
    else if (which === 'glass') later(t, (at) => rim(rig, glass, at, midi, Math.max(0.6, secs * 0.9), vel, pan));
    else later(t, (at) => call(rig, voice, at, midi, Math.max(0.5, secs * 0.92), vel, pan * 0.5));
  };

  function newSection(at: number, t: number): void {
    if (sections > 0) {
      const next = weighted(sc.colours.filter((x) => x !== col && x !== before), (x) => x.weight);
      before = col;
      col = next;
    }
    const units = (sc.bars[0] + Math.floor(Math.random() * (sc.bars[1] - sc.bars[0] + 1))) * sc.bar;
    sectionEnd = at + units;
    // now and then everything but the chord itself falls silent for a while
    still = sections > 1 && sinceStill >= 3 && chance(sc.still);
    sinceStill = still ? 0 : sinceStill + 1;
    sections++;

    const secs = units * u;
    pad(rig, pads, t, still ? col.pad.slice(0, 3) : col.pad, secs, {
      level: sc.padLevel * (still ? 0.7 : 1),
      attack: Math.min(4, secs * 0.3),
      release: Math.min(5, secs * 0.4),
      open: still ? sc.open[0] * 1.1 : within(sc.open),
      air: 0.1,
    });
    deep(rig, deeps, t, col.deep, secs, 0.11, Math.min(2.5, secs * 0.2), Math.min(4, secs * 0.35));

    if (still) {
      // nobody plays the tune: at most, somebody a long way off sings a note or two
      nextPhrase = Math.max(nextPhrase, sectionEnd - Math.floor(rnd(0, 4)));
      if (chance(sc.calls)) {
        const a = pick(col.glints) - 12;
        const start = t + rnd(4, 8) * u;
        const held = rnd(7, 11) * u;
        later(start, (x) => call(rig, voice, x, a, held, 0.9, rnd(-0.4, 0.4)));
        if (chance(0.5)) {
          const b = pick(col.glints.filter((m) => m - 12 !== a)) - 12;
          later(start + held + rnd(0.2, 1), (x) => call(rig, voice, x, b, held * 0.8, 0.7, rnd(-0.4, 0.4)));
        }
      }
      return;
    }
    if (at === 0) return;
    // what marks the new chord: a bell a long way off, or the piano's left hand setting down its lowest note
    if (chance(sc.anchor.chance)) {
      if (sc.anchor.with === 'toll') {
        // the note is this chord's, settled now: by the time the bell is struck the conductor may be chords further on
        const note = col.deep[0] + 12;
        later(t + rnd(0, 0.03), (x) => toll(rig, tolls, x, note, rnd(0.7, 1), rnd(-0.3, 0.3)));
      } else {
        const vel = mood === 'fight' ? 0.7 : 0.42;
        strike('keys', t + rnd(0, 0.03), col.deep[0] + 12, vel, 2);
        if (chance(0.45)) strike('keys', t + u * 2 + rnd(0, 0.03), col.deep[1] + 12, vel * 0.8, 2);
      }
    }
    // or a slow run up the chord on the harp, the tune waiting for it
    else if ((sc.hands.harp ?? 0) > 0 && mood !== 'fight' && chance(0.3)) {
      const run = [...new Set([col.deep[0] + 12, ...col.pad, pick(col.glints) - 12])].sort((a, b) => a - b);
      const start = Math.max(at, nextPhrase) - at + 2;
      let when = t + start * u;
      run.forEach((m, i) => {
        strike('harp', when, m, 0.5 + 0.06 * i, 2);
        when += u * (0.95 - 0.07 * i);
      });
      nextPhrase = at + start + run.length + Math.floor(rnd(5, 9));
    }
  }

  function playPhrase(at: number, t: number): void {
    let which = 0;
    if (!first) {
      do which = Math.floor(Math.random() * sc.tune.length);
      while (lately.includes(which));
    }
    first = false;
    lately.push(which);
    if (lately.length > Math.min(5, sc.tune.length - 1)) lately.shift();
    const ph = sc.tune[which];

    if (chance(0.35)) hand = handOtherThan(hand);
    let evs = ph.events;
    let steps = ph.steps;
    // sometimes only how it begins, the rest left unsaid
    if (evs.length >= 4 && chance(0.22)) {
      evs = evs.slice(0, Math.ceil(evs.length / 2));
      const last = evs[evs.length - 1];
      steps = last.step + Math.max(last.len, 6);
    }
    const pitches = evs.flatMap((ev) => ev.midis);
    const lo = Math.min(...pitches);
    const hi = Math.max(...pitches);
    // a voice does not go as high as a string, and a dark place keeps its tune low
    const shift = hand === 'voice' ? (hi > 79 ? -12 : 0) : lo >= 67 && chance(sc.low) ? -12 : 0;
    const give = mood === 'fight' ? 1 : rnd(0.95, 1.15); // nobody keeps strict time alone
    const loud = mood === 'fight' ? 1 : rnd(0.72, 0.95);
    const timeOf = (ev: NoteEv, i: number): number => t + ev.step * u * give * (i === evs.length - 1 && i > 0 ? 1.04 : 1) + rnd(0, 0.018);
    evs.forEach((ev, i) => {
      for (const m of ev.midis) {
        const vel = loud * (0.68 + (0.32 * (m - lo)) / Math.max(1, hi - lo)) * rnd(0.92, 1.05);
        strike(hand, timeOf(ev, i), m + shift, vel, ev.len * u * give);
        if (sc.double && hand !== 'voice') strike(hand, timeOf(ev, i), m + shift - 12, vel * 0.7, ev.len * u * give);
      }
    });
    // in a hall of mirrors another hand follows, softer, with the phrase upside down
    let behind = 0;
    if (sc.canon) {
      const { mirror } = sc.canon;
      const other = handOtherThan(hand);
      behind = sc.canon.behind;
      evs.forEach((ev, i) => {
        for (const m of ev.midis) strike(other, timeOf(ev, i) + behind * u * give, mirror - m, loud * 0.6, ev.len * u * give);
      });
    }
    const lastEv = evs[evs.length - 1];
    const lastAt = timeOf(lastEv, evs.length - 1);
    // the last note is sometimes given a note of the chord to lean on
    if (hand !== 'voice' && chance(0.25)) {
      const top = lastEv.midis[0] + shift;
      const under = [...col.pad, ...col.pad.map((m) => m + 12)].filter((m) => top - m >= 3 && top - m <= 10);
      if (under.length) strike(hand, lastAt + rnd(0.01, 0.05), pick(under), loud * 0.5, 2);
    }
    // and sometimes another hand answers with how the phrase ended, higher and softer: not where the whole of it is answered
    let extra = 0;
    if (!sc.canon && evs.length >= 3 && chance(0.3)) {
      const tail = evs.slice(-(chance(0.5) ? 3 : 2));
      const other = handOtherThan(hand);
      const up = other !== 'voice' && hi + shift <= 81 ? 12 : 0;
      const wait = Math.floor(rnd(3, 6));
      const span = lastEv.step - tail[0].step;
      tail.forEach((ev) => {
        for (const m of ev.midis) strike(other, lastAt + (wait + (ev.step - tail[0].step) * give) * u + rnd(0, 0.018), m + shift + up, loud * 0.55, ev.len * u * give);
      });
      // the answer starts while the last note is still ringing, and may outlast it
      extra = Math.max(0, wait + span + 5 - (steps - lastEv.step));
    }
    const rest = mood === 'fight' ? within(sc.fightRest) : chance(sc.longRest) ? rnd(16, 28) : within(sc.rest);
    nextPhrase = at + Math.ceil((steps + behind) * give + extra + rest);
  }

  /** The campfire's music box plays the tune through, in order, with nothing under it. */
  function playBox(at: number, t: number): void {
    const ph = sc.tune[boxAt];
    for (const ev of ph.events) {
      for (const m of ev.midis) {
        const when = t + ev.step * u + rnd(0, 0.012);
        later(when, (x) => outs.box(x, hz(m) * 2, ev.len * u + BOX_RING), true);
      }
    }
    boxAt = (boxAt + 1) % sc.tune.length;
    nextBox = at + ph.steps + (boxAt === 0 ? 10 : Math.floor(rnd(1, 4)));
  }

  function fightUnit(at: number, t: number): void {
    const bar = Math.floor(at / sc.bar);
    const drumsNow = sc.drums[bar % 4 === 3 ? 1 : 0];
    for (let half = 0; half < 2; half++) {
      const pos = (at % sc.bar) * 2 + half;
      const when = t + (half * u) / 2;
      const hit = drumsNow[pos];
      if (hit === 'B') boom(rig, drums, when, 1);
      else if (hit === 'k') knock(rig, drums, when, rnd(0.7, 0.9));
      else if (hit === 's') shake(rig, drums, when, rnd(0.35, 0.55));
      for (const [where, note, vel] of sc.strokes) {
        if (where !== pos) continue;
        const m = note === 2 ? col.deep[0] + 12 : col.deep[note];
        bow(rig, strings, when, m, u * 1.1, vel * rnd(0.9, 1));
      }
    }
  }

  function unit(at: number, t: number): void {
    if (at >= sectionEnd) newSection(at, t);
    if (mood === 'camp') {
      if (at >= nextBox) playBox(at, t);
    } else {
      if (at >= nextPhrase) playPhrase(at, t);
      if (chance(sc.glints * (still ? 0.7 : 1))) {
        const a = pick(col.glints);
        later(t + rnd(0, u), (x) => glint(rig, bells, x, a, rnd(0.5, 0.9), rnd(-0.7, 0.7)));
        if (chance(0.3)) {
          const b = pick(col.glints.filter((m) => m !== a));
          later(t + u * rnd(1.5, 2.5), (x) => glint(rig, bells, x, b, rnd(0.35, 0.6), rnd(-0.7, 0.7)));
        }
      }
    }
    if (mood === 'fight' || t < fightUntil) fightUnit(at, t);
  }

  return {
    run(now: number, horizon: number): void {
      // if the clock got ahead (a throttled tab, a long frame), everything moves along rather than being played late
      const due = t0 + n * u;
      if (due < now - 0.02) {
        const slip = now + 0.03 - due;
        t0 += slip;
        for (const q of queue) q.t += slip;
      }
      for (let t = t0 + n * u; t < horizon; t = t0 + ++n * u) unit(n, t);
      for (let i = 0; i < queue.length; ) {
        const q = queue[i];
        if (q.t >= horizon) {
          i++;
          continue;
        }
        queue.splice(i, 1);
        q.play(Math.max(q.t, now));
      }
    },

    mood(to: Mood, now: number): void {
      if (to === mood) return;
      if (mood === 'fight') fightUntil = now + FIGHT_TAIL;
      if (mood === 'camp') {
        // the box stops where it is, and the tune is picked up again by hand after a breath
        for (let i = queue.length - 1; i >= 0; i--) if (queue[i].box) queue.splice(i, 1);
        nextPhrase = n + Math.floor(rnd(3, 8));
      }
      if (to === 'camp') {
        boxAt = 0;
        nextBox = n + 3;
      }
      if (to === 'fight') nextPhrase = Math.min(nextPhrase, n + 6);
      mood = to;
    },
  };
}
