// Still material for the Sunken Bell. All sampling happens when a bed first enters
// the ocean cache. The painter doesn't need a browser or access to the game scene.
import { TILE } from '../../types';
import { T } from '../manifest';
import { hash, ink, mix, vnoise } from '../map-ink';

export type Raster = { width: number; height: number; pixels: Uint32Array };
export type CoastPaint = { dunes: Raster; dial: Raster; hall: Raster; bed: Raster };
export const masonry = (t: T) => t === T.TempleFloor || t === T.TempleFloor2 || t === T.TempleFloor3;
export const wall = (t: T) => t === T.TempleWall || t === T.TempleWallFace;
export const pick = (colours: number[], n: number) => colours[Math.max(0, Math.min(colours.length - 1, Math.floor(n)))];

const SLATE = ['#0a1425', '#102136', '#182e41', '#234457', '#315868', '#426f79', '#619599', '#97beb0'].map(ink);
const BRASS = ['#4c3532', '#8d6242', '#b58654', '#ebbd70', '#ffdf9a'].map(ink);
const WOOD = ['#231c2a', '#372737', '#533437', '#78483d', '#975b41', '#b57548', '#d48c50', '#efae65', '#ffdc92'].map(ink);
const SALT = ink('#86d1cc');

function fold(n: number, size: number): number {
  const part = Math.abs(n) % (2 * size);
  return part < size ? part : 2 * size - part - 1;
}

export function seafloor(bed: Raster, x: number, y: number, bank: number) {
  const u = Math.floor(x + y * 0.24 + bank * 37);
  const v = Math.floor(y - x * 0.18 - bank * 15);
  return bed.pixels[fold(v, bed.height) * bed.width + fold(u, bed.width)];
}

/** Both the dry flagstones and the submerged fragments use the same painting. */
export function paving(hall: Raster, x: number, y: number) {
  const u = x - 93 * TILE, v = y - 69 * TILE;
  if (u >= 0 && u < hall.width && v >= 0 && v < hall.height) return hall.pixels[v * hall.width + u];
}

/** Change the crop and direction with the island. Wet sand takes over before
 * the painted grasses reach the breaker line. */
export function dune(dunes: Raster, x: number, y: number): number {
  let u: number, v: number;
  if (x < 27 * TILE) {
    u = x - 51;
    v = y - 103;
  } else if (y < 25 * TILE) {
    u = 1134 - x;
    v = 333 - y;
  } else if (x < 80 * TILE) {
    u = x - 780;
    v = y - 848;
  } else {
    u = 1920 - x;
    v = y - 1220;
  }
  return dunes.pixels[fold(v, dunes.height) * dunes.width + fold(u, dunes.width)];
}

// Distances to the four exposed edges, in pixels. A joint between two planks
// or two stones never sees the tile grid underneath it.
export function edging(tiles: Uint8Array, w: number, i: number, same: (t: T) => boolean) {
  return {
    l: same(tiles[i - 1]) ? TILE : 0, r: same(tiles[i + 1]) ? TILE : 0,
    n: same(tiles[i - w]) ? TILE : 0, s: same(tiles[i + w]) ? TILE : 0,
  };
}
type Edging = ReturnType<typeof edging>;
function edgeAt(e: Edging, x: number, y: number) {
  const u = x % TILE, v = y % TILE;
  return Math.min(u + e.l, 15 - u + e.r, v + e.n, 15 - v + e.s);
}

/** The jetty boards cross the direction of travel. Salvaged deck boards
 * follow the hull, with staggered butt joints, nail heads and wet ends. */
export function timber(x: number, y: number, e: Edging) {
  const across = !e.n && !e.s;
  const u = across ? y : x, v = across ? x : y;
  const row = Math.floor(v / 6);
  const start = u + Math.floor(hash(row, 5, 38) * 41);
  const board = Math.floor(start / 39);
  const k = start % 39, h = v % 6;
  const n = hash(row, board, 702);
  const grain = vnoise(u / 9, v * 0.9, 703);
  const salt = vnoise(x / 18, y / 11, 704);
  // Chamfer the exposed ends of the hull and the corners of the jetties.
  const uEdge = Math.min(x % TILE + e.l, 15 - x % TILE + e.r);
  const vEdge = Math.min(y % TILE + e.n, 15 - y % TILE + e.s);
  const edge = Math.min(uEdge, vEdge, uEdge + vEdge - 4);
  const light = n * 1.9 + grain * 2.2 + hash(x, y, 706) * 0.6;
  if (edge < 0) return SLATE[edge < -2 ? 3 : 2];
  if (edge === 0) return WOOD[0];
  if (edge < 3) {
    if (edge === 1 && (x + y) % 13 < 2) return BRASS[4];
    return pick(WOOD, (edge === 1 ? 4.3 : 1.5) + light);
  }
  if (!h || !k) return pick(WOOD, light * 0.62);
  if ((k === 2 || k === 37) && h === 3) return WOOD[1];
  const tone = 2.4 + light + (h === 1 ? 1.3 : h === 5 ? -1 : 0);
  const colour = pick(WOOD, tone);
  if (salt < 0.36) return mix(colour, h === 1 && grain > 0.6 ? SALT : SLATE[2], 0.52);
  return colour;
}

/** Pitted blue ashlar, steps and verdigris. The compass is centred on the
 * actual striking point. Its soft brass stays below the warning colours. */
export function stone(x: number, y: number, e: Edging, t: T, bx: number, by: number, art?: CoastPaint) {
  const closed = wall(t);
  const edge = edgeAt(e, x, y);
  const age = vnoise(x / 13, y / 9, 716);
  const grain = hash(x, y, 717);
  const dx = x - bx, dy = y - by;
  const stair = !closed && ((Math.abs(dx) < 33 && dy > 100 && dy < 229)
    || (Math.abs(dx) < 56 && dy >= 376 && dy < 392));
  const height = stair ? 6 : closed ? 7 : 13;
  const row = Math.floor(y / height);
  const u = x + Math.floor(27 * hash(row, 2, 719));
  const v = y % height, seam = u % (stair ? 57 : closed ? 19 : 25);
  const course = hash(u - seam, row, 720);
  const tone = (closed ? 0.7 : 2.3) + 1.8 * age + course * 1.45 + grain * 0.85;
  let c = pick(SLATE, tone + (!v || !seam ? -2.3 : v === 1 || seam === 1 ? 1 : 0));
  if (closed) {
    if (t === T.TempleWallFace) {
      const h = y % TILE;
      if (h < 4) return h === 1 ? pick(BRASS, age * 4 + grain) : SLATE[h === 3 ? 0 : 3];
      if (h >= 14) return SLATE[h === 14 ? 4 : 0];
      if (age > 0.74) return mix(c, SALT, 0.19);
    }
    if (edge === 0) return SLATE[0];
    if (edge === 1) return pick(SLATE, tone + 1.8);
    return c;
  }
  const slab = art && paving(art.hall, x, y);
  if (art && Math.abs(dx) <= 136 && Math.abs(dy) <= 96) {
    // The inlaid hub in the painting sits slightly north of centre.
    c = art.dial.pixels[(dy + 131) * art.dial.width + dx + 140];
  } else if (stair) {
    if (v === 0 || v === 5) return SLATE[v === 0 ? 1 : 2];
    if (v === 1) return pick(BRASS, course * 2 + age + grain);
  } else if (slab !== undefined) {
    c = slab;
  } else if (age < 0.26) {
    c = mix(c, age > 0.24 ? SALT : SLATE[1], 0.42);
  }
  if (edge < 4 && !stair) c = mix(c, SLATE[0], 0.52 - edge * 0.1);
  return c;
}
