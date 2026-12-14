// Notes as they are written down: "G4", "Bb2", and a line of them with lengths.

export interface NoteEv {
  step: number;
  len: number;
  midis: number[];
}

const NOTE_INDEX: Record<string, number> = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };

export function midiOf(name: string): number {
  const m = /^([A-G])([#b]?)(\d)$/.exec(name);
  if (!m) throw new Error(`audio: bad note "${name}"`);
  const accidental = m[2] === '#' ? 1 : m[2] === 'b' ? -1 : 0;
  return NOTE_INDEX[m[1]] + accidental + (Number(m[3]) + 1) * 12;
}

export const hz = (midi: number): number => 440 * 2 ** ((midi - 69) / 12);
export const noteHz = (name: string): number => hz(midiOf(name));

/**
 * Parses "C4:2 E4+G4:4 -:2": whitespace separated tokens of `pitch:length`,
 * `+` joins a chord, `-` is a rest, length defaults to 1.
 */
export function parseNotes(src: string): { events: NoteEv[]; steps: number } {
  const events: NoteEv[] = [];
  let step = 0;
  for (const token of src.trim().split(/\s+/)) {
    if (!token) continue;
    const [pitch, lenText] = token.split(':');
    const len = lenText === undefined ? 1 : Number(lenText);
    if (!Number.isFinite(len) || len <= 0) throw new Error(`audio: bad length in "${token}"`);
    if (pitch !== '-') events.push({ step, len, midis: pitch.split('+').map(midiOf) });
    step += len;
  }
  return { events, steps: step };
}
