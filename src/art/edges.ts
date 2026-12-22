// Where one kind of ground meets another: grass spilling onto a path, a muddy bank at the water, the kerb of a
// temple channel. Also the edges that give a wall its height, and the shadows it throws.

import { FRINGE_BITS, WALL_RISE } from './manifest';
import { type Img, blank, get, set } from './draw';

// ---------------------------------------------------------------- fringes

/** How far the land reaches in from an edge, along that edge. The same on every tile, so neighbouring fringes line up. */
const REACH_NS = [2, 2, 3, 3, 2, 1, 1, 2, 3, 2, 2, 1, 2, 3, 3, 2];
const REACH_EW = [2, 3, 3, 2, 1, 2, 2, 3, 2, 1, 1, 2, 3, 2, 2, 2];
const ROUND = 3; // how much a corner where two edges of land meet is rounded off

/** Which way the nearest land lies. Land to the north shows us the face of its bank. */
export type Side = 'n' | 'e' | 's' | 'w';

export interface FringeStyle {
  /** The ground that reaches in, raggedly. Missing for dressed stone, which stops dead at the tile's edge. */
  land?: Img;
  /** The outermost pixel of the land. */
  lip?: (side: Side) => string;
  /** What lies `k` pixels (0, 1, 2...) beyond the land: the bank, a shadow, a ripple. '.' for nothing. */
  beyond: (k: number, side: Side, x: number, y: number) => string;
}

/**
 * One fringe frame. `shape` says which neighbours are land; it reaches a few pixels in from each of them,
 * and the style says what the edge looks like.
 */
export function fringe(shape: number, style: FringeStyle): Img {
  const img = blank(16, 16);
  const B = FRINGE_BITS;
  const soft = !!style.land;
  for (let y = 0; y < 16; y++) {
    for (let x = 0; x < 16; x++) {
      const px = x + 0.5;
      const py = y + 0.5;
      // k < 0: land, by that many pixels. k >= 0: that far outside it.
      let k = 99;
      let side: Side = 'n';
      const take = (v: number, s: Side): void => {
        if (v < k) {
          k = v;
          side = s;
        }
      };
      const n = py - (soft ? REACH_NS[x] : 0);
      const s = 16 - py - (soft ? REACH_NS[(x + 7) & 15] : 0);
      const w = px - (soft ? REACH_EW[y] : 0);
      const e = 16 - px - (soft ? REACH_EW[(y + 5) & 15] : 0);
      if (shape & B.n) take(n, 'n');
      if (shape & B.s) take(s, 's');
      if (shape & B.w) take(w, 'w');
      if (shape & B.e) take(e, 'e');
      // a lone corner of land: a rounded nub of turf, or the square corner of a kerb
      const corner = (dx: number, dy: number): number => (soft ? Math.hypot(dx, dy) - 2.6 : Math.max(dx, dy));
      if (shape & B.ne) take(corner(16 - px, py), 'n');
      if (shape & B.nw) take(corner(px, py), 'n');
      if (shape & B.se) take(corner(16 - px, 16 - py), 's');
      if (shape & B.sw) take(corner(px, 16 - py), 's');
      // where two edges of land meet, fill the corner in so the path turns in a curve
      const inner = (a: number, b: number, on: boolean, sd: Side): void => {
        if (!soft || !on || a >= ROUND || b >= ROUND || a < 0 || b < 0) return;
        take(ROUND - Math.hypot(ROUND - a, ROUND - b), sd);
      };
      inner(n, e, (shape & (B.n | B.e)) === (B.n | B.e), 'n');
      inner(n, w, (shape & (B.n | B.w)) === (B.n | B.w), 'n');
      inner(s, e, (shape & (B.s | B.e)) === (B.s | B.e), 's');
      inner(s, w, (shape & (B.s | B.w)) === (B.s | B.w), 's');

      if (k < -1 && style.land) set(img, x, y, get(style.land, x, y));
      else if (k < 0 && style.lip) set(img, x, y, style.lip(side));
      else if (k >= 0 && k < 99) set(img, x, y, style.beyond(Math.floor(k), side, x, y));
    }
  }
  return img;
}

type Beyond = FringeStyle['beyond'];
/** Rows of keys by distance, one list for a bank that faces us and one for the others. A key in brackets is dithered. */
const bands = (facing: string[], other: string[]): Beyond => (k, side, x, y) => {
  const c = (side === 'n' ? facing : other)[k];
  if (!c) return '.';
  if (c.length === 1) return c;
  return (x + y * 2) % 3 === 0 ? c[1] : '.';
};

/** Grass onto a dirt path: the turf throws a thin shadow. */
export const grassOnDirt = (turf: Img): FringeStyle => ({ land: turf, lip: (s) => (s === 'n' ? 'G' : 'j'), beyond: bands(['e'], ['e']) });
/** Grass at a pond: the earth of the bank shows where the bank faces us. */
export const grassAtWater = (turf: Img): FringeStyle => ({ land: turf, lip: (s) => (s === 'n' ? 'G' : 'j'), beyond: bands(['B', 'b', 'n'], ['B', '(U)']) });
/** Mud onto a dirt path. */
export const mudOnDirt = (mud: Img): FringeStyle => ({ land: mud, lip: () => 'N', beyond: bands(['b', '(e)'], ['e']) });
/** Mud at the shallows: a low, dark bank and a line of scum where the water laps it. */
export const mudAtBog = (mud: Img): FringeStyle => ({ land: mud, lip: (s) => (s === 'n' ? 'L' : 'N'), beyond: bands(['N', 'X', '(Z)'], ['X', '(Z)']) });
/** Mud at deep water: a taller bank, black where it goes under. */
export const mudAtMurk = (mud: Img): FringeStyle => ({ land: mud, lip: (s) => (s === 'n' ? 'L' : 'N'), beyond: bands(['N', 'N', '0', '(i)'], ['0', '(i)']) });
/** Shallows over deep water: the bottom drops away. */
export const bogAtMurk = (bog: Img): FringeStyle => ({ land: bog, lip: () => 'X', beyond: bands(['X', '(X)', '(i)'], ['(X)', '(i)']) });
/** Flagstones at the shallows: the kerb's face, and the water lapping it. */
export const stoneAtBog: FringeStyle = { beyond: bands(['f', 'C', 'X', '(Z)'], ['X', '(Z)']) };
/** Flagstones at a flooded channel: a deeper kerb. */
export const stoneAtFlood: FringeStyle = { beyond: bands(['f', 'f', 'C', 'n', '(l)'], ['n', '(l)']) };
/** Flagstones at a drained channel: the whole wall of the channel, and its shadow on the wet bed. */
export const stoneAtDrained: FringeStyle = { beyond: bands(['F', 'f', 'f', 'C', '0', '(0)'], ['0', '(C)']) };
/** Graveyard sod onto a dirt path: thin turf, so only a faint shadow where it faces us. */
export const sodOnDirt = (sod: Img): FringeStyle => ({ land: sod, lip: (s) => (s === 'n' ? 'X' : 'f'), beyond: bands(['e'], ['(e)']) });
/** Graveyard sod at a puddle: no bank to speak of, only wet earth and the dark of the water's edge. */
export const sodAtPuddle = (sod: Img): FringeStyle => ({ land: sod, lip: (s) => (s === 'n' ? 'X' : 'f'), beyond: bands(['N', '6', '(6)'], ['6', '(6)']) });
/** Cave floor at a pool: wet rock going down into it. */
export const rockAtPool = (rock: Img): FringeStyle => ({ land: rock, lip: (s) => (s === 'n' ? 'x' : 'v'), beyond: bands(['v', '1', '(0)'], ['1', '(0)']) });
/** Scree onto a dirt path: loose stones spilling over the edge of the trodden way. */
export const screeOnDirt = (scree: Img): FringeStyle => ({ land: scree, lip: (s) => (s === 'n' ? 'É' : 'Ê'), beyond: bands(['e'], ['(e)']) });
/** Snow lying over scree: a soft white edge, and a thin shadow where its bank faces us. */
export const snowOnScree = (snow: Img): FringeStyle => ({ land: snow, lip: (s) => (s === 'n' ? '4' : '5'), beyond: bands(['É', '(É)'], ['(É)']) });
/** Grit onto the old road: sand drifting in over the edge of the slabs. */
export const gritOnRoad = (grit: Img): FringeStyle => ({ land: grit, lip: (s) => (s === 'n' ? 'Ó' : 'Ô'), beyond: bands(['Ð'], ['(Ð)']) });
/** A sheet of glaze lying over grit: its edge catches the sun, and its thickness shows dark where it faces us. */
export const glazeOnGrit = (glaze: Img): FringeStyle => ({ land: glaze, lip: (s) => (s === 'n' ? 'Ú' : 'w'), beyond: bands(['Ó', '(Ó)'], ['(Ó)']) });
/** Crypt paving at a pool: the edge of a slab, and the water lying a finger deep against it. */
export const slabAtPool: FringeStyle = { beyond: bands(['7', '6', '(0)'], ['6', '(0)']) };

// ---------------------------------------------------------------- walls

export interface WallStyle {
  /** The top of the wall, to carry its texture on into the edge that stands over the tile behind. */
  top: Img;
  /** The dark line round the top of the wall. */
  line: string;
  /** The rim inside that line, where it catches the light and where it does not. */
  lit: [string, string]; // mostly the first key, now and then the second
  dim: string;
  /** The face's corner: in the light, in the shade. */
  corner: [string, string];
  /** True for rough rock: the rim wanders. */
  rough: boolean;
}

export const ROCK_WALL = (top: Img): WallStyle => ({ top, line: '0', lit: ['3', '2'], dim: '2', corner: ['4', '2'], rough: true });
export const TEMPLE_WALL = (top: Img): WallStyle => ({ top, line: '0', lit: ['I', 'F'], dim: 'f', corner: ['A', 'f'], rough: false });
export const CRYPT_WALL = (top: Img): WallStyle => ({ top, line: '0', lit: ['9', '8'], dim: '7', corner: ['E', '7'], rough: false });
export const CRAG_WALL = (top: Img): WallStyle => ({ top, line: '0', lit: ['5', '4'], dim: '2', corner: ['4', '2'], rough: true });
export const FORT_WALL = (top: Img): WallStyle => ({ top, line: '0', lit: ['Ï', 'Î'], dim: 'Í', corner: ['Ð', 'Í'], rough: false });
export const GLASS_WALL = (top: Img): WallStyle => ({ top, line: '0', lit: ['Ô', 'Û'], dim: 'Ö', corner: ['Û', 'Ù'], rough: true });
export const MIRROR_WALL = (top: Img): WallStyle => ({ top, line: '0', lit: ['O', 'a'], dim: 'ã', corner: ['a', 'ã'], rough: false });

const fleck = (i: number, style: WallStyle): string => (style.rough && (i * 7 + 3) % 5 === 0 ? style.lit[1] : style.lit[0]);

/** The side of a wall's top where it stands beside open ground: a dark line and a rim. Returns the frames for west, east, both. */
export function wallEdges(style: WallStyle): Img[] {
  const one = (w: boolean, e: boolean): Img => {
    const img = blank(16, 16);
    for (let y = 0; y < 16; y++) {
      if (w) {
        set(img, 0, y, style.line);
        set(img, 1, y, fleck(y, style));
        if (style.rough && y % 5 === 2) set(img, 2, y, style.lit[1]);
      }
      if (e) {
        set(img, 15, y, style.line);
        set(img, 14, y, style.dim);
      }
    }
    return img;
  };
  return [one(true, false), one(false, true), one(true, true)];
}

/** The ends of a wall's front face: its west corner catches the light, its east one is in shade. West, east, both. */
export function faceEdges(style: WallStyle): Img[] {
  const one = (w: boolean, e: boolean): Img => {
    const img = blank(16, 16);
    for (let y = 0; y < 15; y++) {
      if (w) {
        set(img, 0, y, style.line);
        if (y < 13) set(img, 1, y, style.corner[0]);
      }
      if (e) {
        set(img, 15, y, style.line);
        if (y > 0) set(img, 14, y, style.corner[1]);
        if (y > 0 && y % 2 === 0) set(img, 13, y, style.corner[1]);
      }
    }
    return img;
  };
  return [one(true, false), one(false, true), one(true, true)];
}

/**
 * The near edge of a wall's top, standing WALL_RISE pixels over the tile behind it. Plain, ending on the west,
 * ending on the east, and both.
 */
export function wallLips(style: WallStyle): Img[] {
  const y0 = 16 - WALL_RISE;
  const one = (w: boolean, e: boolean): Img => {
    const img = blank(16, 16);
    for (let x = 0; x < 16; x++) {
      for (let y = y0; y < 16; y++) {
        // the top's own texture, run on upward
        const c = get(style.top, x, (y - y0 + 16 - WALL_RISE) & 15);
        set(img, x, y, y === y0 ? style.line : y === y0 + 1 ? fleck(x, style) : c);
      }
    }
    if (w) {
      for (let y = y0; y < 16; y++) set(img, 0, y, style.line);
      for (let y = y0 + 1; y < 16; y++) set(img, 1, y, y === y0 + 1 ? style.line : fleck(y, style));
      set(img, 0, y0, '.');
      set(img, 2, y0 + 1, style.lit[0]);
    }
    if (e) {
      for (let y = y0; y < 16; y++) set(img, 15, y, style.line);
      for (let y = y0 + 1; y < 16; y++) set(img, 14, y, y === y0 + 1 ? style.line : style.dim);
      set(img, 15, y0, '.');
    }
    return img;
  };
  return [one(false, false), one(true, false), one(false, true), one(true, true)];
}

// ---------------------------------------------------------------- shadows

const SHADE = 5; // how far a wall's shadow reaches

/** Sheet 'shade', in enum SH order: solid shapes, drawn see-through by the scene. */
export function buildShade(): Img[] {
  const shape = (on: (x: number, y: number) => boolean): Img => {
    const img = blank(16, 16);
    for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) if (on(x, y)) set(img, x, y, '0');
    return img;
  };
  // the last row of a shadow is every other pixel, so its edge is soft
  const band = (d: number, along: number): boolean => d < SHADE - 1 || (d === SHADE - 1 && (along + d) % 2 === 0);
  const north = (x: number, y: number): boolean => band(y, x);
  const west = (x: number, y: number): boolean => band(x, y);
  return [
    shape(north),
    shape((x, y) => north(x, y) && x >= y),
    shape(west),
    shape((x, y) => west(x, y) && y >= x),
    shape((x, y) => north(x, y) || west(x, y)),
    shape((x, y) => x < SHADE && y < SHADE && band(Math.max(x, y), Math.min(x, y))),
  ];
}
