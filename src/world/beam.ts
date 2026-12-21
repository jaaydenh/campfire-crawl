// Sunbeams: light leaves a lens along a row or a column, turns a quarter turn at every mirror, and stops at the
// first solid thing. Pure, so the game and the map checks trace a beam the same way.

/**
 * What a beam meets on a tile. `slash` and `back` are the two positions of a mirror on a pivot: a forward slash
 * with its top to the right, and a backslash with its top to the left.
 */
export type BeamCell = 'open' | 'stop' | 'slash' | 'back' | 'seal';

/** The four ways a beam can run, in the order maps use for a direction: down, left, up, right. */
export const BEAM_DIRS: readonly (readonly [number, number])[] = [[0, 1], [-1, 0], [0, -1], [1, 0]];
/** The way a beam leaves each mirror, by the way it came in. */
const SLASH = [1, 0, 3, 2];
const BACK = [3, 2, 1, 0];

/** A length of beam within one tile, from point to point in tile units. */
export interface BeamSeg {
  i: number; // the tile it lies in
  ax: number;
  ay: number;
  bx: number;
  by: number;
}

export interface Beam {
  /** Every length of it, in order from the lens. */
  segs: BeamSeg[];
  /** The open tiles it crosses: whatever stands on one is in the light. */
  tiles: number[];
  /** The tile of the sun seal it rests on, or -1. */
  seal: number;
}

/**
 * Follows a beam from a lens at (x, y) pointing along `dir`. It cannot run for ever: a ring of mirrors that sent
 * it round and round would bring it back to the lens, which stops it.
 */
export function traceBeam(w: number, h: number, x: number, y: number, dir: number, cell: (x: number, y: number) => BeamCell): Beam {
  const out: Beam = { segs: [], tiles: [], seal: -1 };
  let [dx, dy] = BEAM_DIRS[dir];
  out.segs.push({ i: y * w + x, ax: x + 0.5, ay: y + 0.5, bx: x + 0.5 + dx / 2, by: y + 0.5 + dy / 2 });
  // a beam never crosses a tile the same way twice, so this is every step it could ever take
  for (let guard = 0; guard < 4 * w * h; guard++) {
    x += dx;
    y += dy;
    if (x < 0 || y < 0 || x >= w || y >= h) break;
    const c = cell(x, y);
    if (c === 'stop') break;
    const i = y * w + x;
    const inX = x + 0.5 - dx / 2;
    const inY = y + 0.5 - dy / 2;
    if (c === 'open') {
      out.tiles.push(i);
      out.segs.push({ i, ax: inX, ay: inY, bx: x + 0.5 + dx / 2, by: y + 0.5 + dy / 2 });
      continue;
    }
    out.segs.push({ i, ax: inX, ay: inY, bx: x + 0.5, by: y + 0.5 });
    if (c === 'seal') {
      out.seal = i;
      break;
    }
    dir = (c === 'slash' ? SLASH : BACK)[dir];
    [dx, dy] = BEAM_DIRS[dir];
    out.segs.push({ i, ax: x + 0.5, ay: y + 0.5, bx: x + 0.5 + dx / 2, by: y + 0.5 + dy / 2 });
  }
  return out;
}

/**
 * Where a reflection goes when the hero it copies moves by (dx, dy): the same step with left and right swapped,
 * up and down swapped, or both. A glass that does not say mirrors left and right.
 */
export function mirrored(flip: 'x' | 'y' | 'both' = 'x', dx: number, dy: number): [number, number] {
  return [flip === 'y' ? dx : -dx, flip === 'x' ? dy : -dy];
}
