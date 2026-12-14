// Trees in three-quarter view: they stand taller than their tile.
//
// A tree is drawn once, 16 wide and 26 tall, standing on the bottom edge of its tile. The lower 16 rows
// become the tree's own tile (its "foot"); the top CANOPY_RISE rows become a 'canopy' frame that the scene
// draws over the tile behind, above anything standing there.

import { CANOPY_RISE, SHEETS } from './manifest';
import { type Img, blank, clone, get, line, rng, set } from './draw';

const TREE_H = 16 + CANOPY_RISE;

/** A crown's colours, from the shade on its far side to the light on its near one, and the dark of its rim. */
interface Leaves {
  ramp: [string, string, string, string, string];
  rim: [string, string]; // along the sides and the hem, along the top
}
const FOREST: Leaves = { ramp: ['g', 'G', 'j', 'h', 'H'], rim: ['g', 'G'] };
const SWAMP: Leaves = { ramp: ['Q', 'g', 'X', 'W', 'Z'], rim: ['Q', 'g'] };

/** Darkens the rim of a shape from the inside, so trees standing shoulder to shoulder still read as separate. */
function rim(img: Img, y0: number, y1: number, leaves: Leaves = FOREST): void {
  const src = clone(img);
  const out = (x: number, y: number): boolean => x < 0 || x >= img.w || y >= y1 || get(src, x, y) === '.';
  for (let y = y0; y < y1; y++) {
    for (let x = 0; x < img.w; x++) {
      if (get(src, x, y) === '.') continue;
      const below = out(x, y + 1);
      const side = out(x - 1, y) || out(x + 1, y);
      const above = y > 0 && get(src, x, y - 1) === '.';
      if (below || side) set(img, x, y, leaves.rim[0]);
      else if (above && get(src, x, y) !== leaves.ramp[4]) set(img, x, y, leaves.rim[1]);
    }
  }
}

function trunk(img: Img, x0: number, wide: number, top: number): void {
  const bark = wide >= 5 ? ['b', 'e', 'B', 'B', 'b'] : ['b', 'e', 'B', 'b'];
  for (let y = top; y <= 24; y++) {
    for (let i = 0; i < bark.length; i++) set(img, x0 + i, y, y < top + 3 ? 'b' : bark[i]); // the top of the trunk is in the leaves' shade
  }
  // roots spreading into the ground
  set(img, x0 - 1, 24, 'b');
  set(img, x0 + bark.length, 24, 'b');
  set(img, x0 + 1, 24, 'B');
  for (let i = 0; i < bark.length; i++) set(img, x0 + i, 25, 'b');
  set(img, x0 + 1, 25, '.');
}

/** Overlapping clumps of leaves, lit from the top left. Drawn back to front: the low right clumps first, the top left ones last. */
function crown(img: Img, clumps: Array<[number, number, number]>, bottom: number, leaves: Leaves): void {
  const [far, dark, mid, base, light] = leaves.ramp;
  for (const [cx, cy, rad] of clumps) {
    for (let y = 0; y < bottom; y++) {
      for (let x = 0; x < 16; x++) {
        const dx = x + 0.5 - cx;
        const dy = y + 0.5 - cy;
        const d = Math.hypot(dx, dy);
        if (d > rad) continue;
        const n = (-dx * 0.75 - dy) / (rad * 1.25); // +1 toward the light, -1 away from it
        let c = dark;
        if (n > 0.62) c = light;
        else if (n > 0.22) c = base;
        else if (n > -0.2) c = mid;
        else if (n < -0.62 && d > rad - 1.2) c = far;
        set(img, x, y, c);
      }
    }
  }
}

/** A round leafy tree. */
export function leafTree(seed: number): Img {
  const img = blank(16, TREE_H);
  const r = rng(seed);
  trunk(img, 6, 5, 16);
  const j = (): number => (r() - 0.5) * 0.9;
  crown(img, [
    [11.2 + j(), 13.0 + j(), 4.3],
    [4.6 + j(), 13.4 + j(), 4.1],
    [8.0 + j(), 14.6, 3.6],
    [12.0, 8.2 + j(), 3.9],
    [3.8, 8.6 + j(), 3.7],
    [8.2 + j(), 9.8 + j(), 4.4],
    [10.6 + j(), 4.8, 3.7],
    [5.4 + j(), 4.4, 3.9],
    [7.9 + j(), 6.6 + j(), 3.4],
  ], 19, FOREST);
  rim(img, 0, 19);
  return img;
}

/** A pine: three skirts of needles, each ragged along its hem and shading the one below. */
export function pineTree(): Img {
  const img = blank(16, TREE_H);
  trunk(img, 6, 4, 18);
  const tiers: Array<[number, number, number, number]> = [
    [10, 20, 2.5, 8], // top row, bottom row, half-width at the top, half-width at the bottom
    [5, 14, 1.5, 6.5],
    [0, 8, 0.5, 4.6],
  ];
  for (const [y0, y1, w0, w1] of tiers) {
    for (let y = y0; y <= y1; y++) {
      const k = (y - y0) / (y1 - y0);
      const hw = w0 + (w1 - w0) * k;
      for (let x = 0; x < 16; x++) {
        const dx = x + 0.5 - 8;
        if (Math.abs(dx) > hw) continue;
        if (y === y1 && (x + (y0 & 1)) % 3 === 0) continue; // notches in the hem
        if (y === y1 - 1 && Math.abs(dx) > hw - 1 && x % 2 === 0) continue;
        const edge = dx / hw; // -1 at the lit edge, +1 at the shaded one
        let c = 'G';
        if (y - y0 < 2 && y0 > 0) c = 'g'; // in the shade of the skirt above
        else if (edge < -0.45) c = k > 0.25 && (x + y) % 3 === 0 ? 'h' : 'j';
        else if (edge < 0.1) c = (x + y * 2) % 4 === 0 ? 'j' : 'G';
        else if (edge > 0.6) c = 'g';
        set(img, x, y, c);
      }
    }
  }
  set(img, 7, 0, 'j');
  rim(img, 0, 21);
  return img;
}

/** A swamp tree: a wide, sagging crown in sickly greens on a root-flared trunk, moss hanging from its hem. */
export function mireTree(): Img {
  const img = blank(16, TREE_H);
  trunk(img, 6, 5, 15);
  // the roots stand out of the mud like stilts
  for (const [x, y, c] of [[4, 23, 'b'], [4, 24, 'B'], [3, 25, 'b'], [4, 25, 'b'], [12, 23, 'b'], [12, 24, 'b'], [12, 25, 'b'], [13, 25, 'b'], [8, 25, 'B']] as Array<[number, number, string]>) set(img, x, y, c);
  crown(img, [
    [12.2, 12.2, 3.9],
    [3.8, 12.6, 3.9],
    [8.0, 13.4, 3.8],
    [12.6, 7.6, 3.5],
    [3.4, 8.0, 3.5],
    [8.2, 9.4, 4.6],
    [10.4, 4.6, 3.4],
    [5.6, 4.4, 3.6],
    [8.0, 6.2, 3.2],
  ], 18, SWAMP);
  rim(img, 0, 18, SWAMP);
  // strands of moss hang from the hem, each a different length
  for (const [x, len] of [[1, 3], [3, 5], [5, 2], [10, 3], [12, 5], [14, 3]]) {
    let y = 17;
    while (y > 0 && get(img, x, y) === '.') y--;
    for (let i = 1; i <= len; i++) if (get(img, x, y + i) === '.' || i === 1) set(img, x, y + i, i === len ? 'Z' : i % 2 ? 'X' : 'g');
  }
  return img;
}

/** A dead tree: a bare, dark trunk forking into broken limbs, a little moss still clinging to them. */
export function deadTree(): Img {
  const img = blank(16, TREE_H);
  // limbs first, so the trunk is drawn over where they join it
  const limbs: Array<[number, number, number, number]> = [
    [7, 13, 2, 6],
    [2, 6, 1, 3],
    [4, 9, 4, 4],
    [8, 11, 13, 4],
    [13, 4, 15, 2],
    [11, 6, 10, 2],
    [7, 9, 7, 1],
    [9, 15, 14, 11],
    [6, 16, 2, 13],
  ];
  for (const [x0, y0, x1, y1] of limbs) line(img, x0, y0 + 1, x1, y1 + 1, '0');
  for (const [x0, y0, x1, y1] of limbs) line(img, x0, y0, x1, y1, 'b');
  for (const [x, y] of [[2, 6], [4, 4], [13, 4], [7, 1], [14, 11], [2, 13], [10, 2]]) set(img, x, y, 'B'); // the broken ends catch the light
  for (let y = 8; y <= 25; y++) {
    const wide = y > 21 ? 5 : y > 13 ? 4 : 3;
    const x0 = y > 21 ? 5 : 6;
    for (let i = 0; i < wide; i++) set(img, x0 + i, y, i === 0 ? '0' : i === 1 ? (y % 4 === 1 ? 'e' : 'B') : i === wide - 1 ? '0' : 'b');
  }
  for (const [x, y] of [[8, 14], [7, 18], [8, 21]]) set(img, x, y, '0'); // splits in the bark
  set(img, 7, 8, 'b');
  // roots, and what is left of the moss
  for (const [x, y] of [[4, 24], [4, 25], [3, 25], [10, 24], [11, 25], [10, 25]]) set(img, x, y, '0');
  for (const [x, y, len] of [[3, 5, 3], [12, 6, 2], [13, 12, 3], [3, 14, 2]]) for (let i = 0; i < len; i++) set(img, x, y + i, i === len - 1 ? 'Z' : 'X');
  return img;
}

const YEW: Leaves = { ramp: ['0', 'Q', 'Q', 'g', 'X'], rim: ['0', 'Q'] };

/** A graveyard yew: a dense, near-black dome of needles hanging low over a short trunk, a few red berries in it. */
export function yewTree(): Img {
  const img = blank(16, TREE_H);
  trunk(img, 6, 4, 19);
  crown(img, [
    [11.4, 16.2, 3.9],
    [4.6, 16.4, 3.9],
    [8.0, 17.2, 3.6],
    [12.2, 11.2, 3.8],
    [3.8, 11.4, 3.8],
    [8.0, 12.6, 4.6],
    [11.0, 6.4, 3.9],
    [5.0, 6.2, 3.9],
    [8.0, 8.2, 3.8],
    [9.6, 3.9, 3.3],
    [6.4, 3.7, 3.3],
  ], 21, YEW);
  rim(img, 0, 21, YEW);
  for (const [x, y] of [[4, 12], [11, 9], [9, 16], [5, 5]]) set(img, x, y, 'r');
  return img;
}

/** A bare tree: a pale, twisted trunk and crooked limbs with not a leaf on them. */
export function bareTree(): Img {
  const img = blank(16, TREE_H);
  // each limb is a crooked run of short strokes; the trunk is drawn over where they join it
  const limbs: Array<[number, number, number, number]> = [
    [6, 14, 3, 11],
    [3, 11, 3, 8],
    [3, 8, 1, 5],
    [3, 9, 5, 6],
    [5, 6, 4, 3],
    [2, 10, 0, 10],
    [9, 13, 12, 11],
    [12, 11, 12, 7],
    [12, 7, 14, 4],
    [12, 8, 10, 5],
    [10, 5, 11, 2],
    [13, 10, 15, 9],
    [8, 12, 7, 8],
    [7, 8, 8, 5],
    [8, 5, 7, 1],
    [9, 17, 13, 15],
    [13, 15, 14, 13],
    [6, 18, 2, 16],
    [2, 16, 1, 14],
  ];
  for (const [x0, y0, x1, y1] of limbs) line(img, x0 + 1, y0 + 1, x1 + 1, y1 + 1, '0');
  for (const [x0, y0, x1, y1] of limbs) line(img, x0, y0, x1, y1, '2');
  for (const [x, y] of [[1, 5], [4, 3], [0, 10], [14, 4], [11, 2], [15, 9], [7, 1], [14, 13], [1, 14], [3, 9], [12, 9], [8, 6]]) set(img, x, y, '3'); // the ends and the elbows catch the light
  // the trunk leans one way and then the other, its bark wound round it
  for (let y = 11; y <= 25; y++) {
    const wide = y > 22 ? 5 : y > 15 ? 4 : 3;
    const x0 = y > 22 ? 5 : y > 18 ? 6 : y > 14 ? 7 : 6;
    for (let i = 0; i < wide; i++) {
      const groove = (x0 + i + y * 2) % 5 === 0;
      set(img, x0 + i, y, i === wide - 1 ? '0' : groove ? '1' : i === 0 ? '3' : '2');
    }
    set(img, x0 - 1, y, '0');
  }
  set(img, 8, 17, '0'); // a knot hole
  set(img, 8, 18, '0');
  for (const [x, y, c] of [[3, 25, '0'], [4, 24, '0'], [4, 25, '2'], [10, 24, '0'], [10, 25, '2'], [11, 25, '0']] as Array<[number, number, string]>) set(img, x, y, c);
  return img;
}

/** A bough's colours: the mass of it, the little light its top left catches, and the dark of its far side. */
export interface Gloom {
  body: string;
  lit: string;
  dark: string;
}
/**
 * Leaves in the forest and the swamp, and the needles of a yew. Each is darker than the darkest of the tree under it.
 * A yew's needles are already the darkest colour a thing in the world may be, so they have no darker hem: true black
 * is kept for the void.
 */
export const DUSK: Gloom = { body: 'Q', lit: 'g', dark: '0' };
export const PITCH: Gloom = { body: '0', lit: 'Q', dark: '0' };

/**
 * A leafy bough from just under it: clumps of leaves heaped round the middle, ragged at the rim. It is too near to be
 * in the light, so it is nearly flat: each clump keeps a sliver of light and a sliver of dark and no more.
 */
export function leafBough(seed: number, leaves: Gloom): Img {
  const { w, h } = SHEETS.boughs;
  const img = blank(w, h);
  const r = rng(seed);
  const clumps: Array<[number, number, number]> = [[w / 2, h / 2, 9.5]];
  const n = 9 + Math.floor(r() * 3);
  for (let i = 0; i < n; i++) {
    const a = r() * Math.PI * 2;
    const d = Math.sqrt(r());
    clumps.push([w / 2 + Math.cos(a) * d * (w / 2 - 12), h / 2 + Math.sin(a) * d * (h / 2 - 12), 5.5 + r() * 4]);
  }
  // back to front, as a tree's crown is: the low right clumps first
  clumps.sort((a, b) => b[0] * 0.75 + b[1] - (a[0] * 0.75 + a[1]));
  for (const [cx, cy, rad] of clumps) {
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const dx = x + 0.5 - cx;
        const dy = y + 0.5 - cy;
        const d = Math.hypot(dx, dy);
        if (d > rad) continue;
        const light = (-dx * 0.75 - dy) / (rad * 1.25);
        set(img, x, y, light > 0.7 ? leaves.lit : light < -0.55 && d > rad - 1.6 ? leaves.dark : leaves.body);
      }
    }
  }
  // the rim is leaves, not a line: some are bitten out of it and some stand out from it
  const src = clone(img);
  const bare = (x: number, y: number): boolean => get(src, x, y) === '.';
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      if (bare(x, y) || !(bare(x - 1, y) || bare(x + 1, y) || bare(x, y - 1) || bare(x, y + 1))) continue;
      const roll = r();
      if (roll < 0.26) set(img, x, y, '.');
      else if (roll > 0.8) {
        const sx = Math.sign(Math.round((x + 0.5 - w / 2) / 6));
        const sy = Math.sign(Math.round((y + 0.5 - h / 2) / 6));
        set(img, x + sx, y + sy, leaves.body);
        if (roll > 0.93) set(img, x + sx * 2, y + sy * 2, leaves.body);
      }
    }
  }
  // a dark hem under it and down its right side, where it turns away from the sky
  const cut = clone(img);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      if (get(cut, x, y) !== '.' && (get(cut, x, y + 1) === '.' || get(cut, x + 1, y) === '.')) set(img, x, y, leaves.dark);
    }
  }
  return img;
}

/** A bare bough from just under it: crooked limbs forking out from the head of the trunk, with not a leaf on them. */
export function bareBough(seed: number): Img {
  const { w, h } = SHEETS.boughs;
  const img = blank(w, h);
  const r = rng(seed);
  const cx = w / 2;
  const cy = h / 2;
  /** One limb: short crooked strokes, each a little off the line of the last. Thick ones fork as they go. */
  const limb = (x: number, y: number, a: number, len: number, thick: boolean): void => {
    let left = len;
    while (left > 0) {
      const step = Math.min(left, 4 + r() * 4);
      a += (r() - 0.5) * 0.9;
      const nx = Math.max(1, Math.min(w - 2, x + Math.cos(a) * step));
      const ny = Math.max(1, Math.min(h - 2, y + Math.sin(a) * step * 0.85));
      const p = [Math.round(x), Math.round(y), Math.round(nx), Math.round(ny)] as const;
      line(img, p[0], p[1], p[2], p[3], '0');
      if (thick && left > len * 0.45) {
        line(img, p[0] + 1, p[1], p[2] + 1, p[3], '0');
        line(img, p[0], p[1] - 1, p[2], p[3] - 1, '1'); // what light there is falls along the top of a thick limb
      }
      x = nx;
      y = ny;
      left -= step;
      if (thick && left > 3 && r() < 0.75) limb(x, y, a + (r() < 0.5 ? 1 : -1) * (0.5 + r() * 0.6), left * (0.5 + r() * 0.4), false);
    }
  };
  const limbs = 5 + Math.floor(r() * 2);
  const turn = r() * Math.PI * 2;
  for (let i = 0; i < limbs; i++) limb(cx, cy, turn + ((i + (r() - 0.5) * 0.5) / limbs) * Math.PI * 2, 15 + r() * 6, true);
  // the head of the trunk, where they all meet
  for (let y = -2; y <= 2; y++) for (let x = -2; x <= 2; x++) if (Math.abs(x) + Math.abs(y) < 4) set(img, cx + x, cy + y, x + y < -1 ? '1' : '0');
  return img;
}

/** A low bush, 16x16, with a few berries: the same leaves as the trees it grows under. */
export function bush(): Img {
  const img = blank(16, 16);
  crown(img, [
    [11.0, 9.6, 3.9],
    [5.0, 9.8, 3.9],
    [8.0, 7.8, 4.2],
  ], 14, FOREST);
  rim(img, 0, 14);
  for (const [x, y] of [[4, 9], [11, 8], [8, 11]]) {
    set(img, x, y, 'R');
    set(img, x, y + 1, 'r');
  }
  return img;
}

/** The part of a tree that stands over the tile behind it. */
export function treeTop(tree: Img): Img {
  const img = blank(16, 16);
  for (let y = 0; y < CANOPY_RISE; y++) for (let x = 0; x < 16; x++) set(img, x, 16 - CANOPY_RISE + y, get(tree, x, y));
  return img;
}

export interface Foot {
  /** The dark floor among the trees: mostly the first key, flecked with the second. */
  deep?: [string, string];
  /** The shade a tree throws on open ground: mostly the first key, flecked with the second. */
  shade: [string, string];
  /** False for a bare tree: only its trunk throws a shadow. */
  leafy?: boolean;
}
export const ON_GRASS: Foot = { shade: ['G', 'g'] };
export const IN_FOREST: Foot = { shade: ['G', 'g'], deep: ['g', 'G'] };
export const ON_MUD: Foot = { shade: ['N', '0'] };
export const IN_SWAMP: Foot = { shade: ['N', '0'], deep: ['Q', 'g'] };
export const ON_SOD: Foot = { shade: ['X', 'Q'] };
export const IN_GRAVES: Foot = { shade: ['X', 'Q'], deep: ['Q', '0'] };

/** A tree's own tile: its trunk and lower leaves, on open ground at the edge of the woods or on the dark floor inside them. */
export function treeFoot(tree: Img, ground: Img, foot: Foot): Img {
  const img = clone(ground);
  const leafy = foot.leafy !== false;
  if (foot.deep) {
    const [main, fleck] = foot.deep;
    for (let i = 0; i < img.px.length; i++) img.px[i] = (i * 7 + ((i >> 4) * 5)) % 11 === 0 ? fleck : main;
  } else {
    // everything under the leaves is in their shade, and the shade pools round the foot of the trunk
    const [main, fleck] = foot.shade;
    for (let y = 0; y < 16; y++) {
      for (let x = 0; x < 16; x++) {
        const dx = (x + 0.5 - 8) / 8.6;
        const dy = (y + 0.5 - 12.4) / 3.3;
        const d = dx * dx + dy * dy;
        const side = Math.min(x, 15 - x); // the shade thins out at the sides, so a tree alone on open ground has no square of dark round it
        const ragged = leafy && y < 10 && y > 3 && (side === 0 || (side === 1 && y > 7));
        if (ragged ? (x + y) % 2 === 0 : (leafy && y < 10) || d < (leafy ? 0.72 : 0.5)) set(img, x, y, (x * 3 + y * 5) % 7 === 0 ? fleck : main);
        else if (!ragged && d < (leafy ? 1 : 0.7) && (x + y) % 2 === 0) set(img, x, y, main);
      }
    }
  }
  for (let y = 0; y < 16; y++) {
    for (let x = 0; x < 16; x++) {
      const c = get(tree, x, y + CANOPY_RISE);
      if (c !== '.') set(img, x, y, c);
    }
  }
  return img;
}
