// Paint in world pixels, including the margins of a patch. Only the material
// boundaries wander. The world still owns every footstep, trap and water level.
import { T } from '../manifest';
import { TILE } from '../../types';
import type { World } from '../../game/world';
import { clamp, inSanctum, seed, thicket, type Art, type Pen } from './atlas';
import { dress } from './banks';

const bog = (t: T) => t === T.Bog || t === T.Bog2;
const deep = (t: T) => t === T.Murk || t === T.Flood || t === T.Sinking || t === T.Raft;
const pit = (t: T) => t === T.Pit || t === T.PitEdge || t === T.Crumble;
const wall = (t: T) => t === T.TempleWall || t === T.TempleWallFace || t === T.CaveWall || t === T.CaveWallFace || t === T.Cracked;
const path = (t: T) => t === T.Dirt || t === T.Dirt2;
const wave = (x: number) => Math.sin(x * 0.074) + 0.64 * Math.sin(x * 0.27) + 0.38 * Math.sin(x * 0.53);
const fold = (x: number, size: number) => Math.abs((x + 2 * size) % (2 * size) - size);

function pixels(img: HTMLImageElement): Uint8ClampedArray {
  const canvas = document.createElement('canvas');
  canvas.width = img.width;
  canvas.height = img.height;
  const c = canvas.getContext('2d')!;
  c.drawImage(img, 0, 0);
  return c.getImageData(0, 0, img.width, img.height).data;
}

function field(a: Uint8Array, i: number, n: number, u: number, v: number): number {
  return (a[i] * (1 - u) + a[i + 1] * u) * (1 - v) + (a[i + n] * (1 - u) + a[i + n + 1] * u) * v;
}

export class Terrain {
  private marsh: Uint8ClampedArray;
  private temple: Uint8ClampedArray;
  private paving: Uint8ClampedArray;
  private ossuary: Uint8ClampedArray;
  private lotus: Uint8ClampedArray;
  constructor(private world: World, private art: Art) {
    this.marsh = pixels(art.marsh); // 2×2 swatches, 160px each
    this.temple = pixels(art.temple); // three horizontal strips, 96px high
    this.paving = pixels(art.paving);
    this.ossuary = pixels(art.ossuary);
    this.lotus = pixels(art.sanctum);
  }

  paint(c: Pen, left: number, top: number): void {
    const w = this.world;
    const size = c.canvas.width, span = size / TILE, n = span + 2;
    const woods = new Uint8Array(n * n);
    const slow = woods.slice(), dark = woods.slice(), trail = woods.slice(), stone = woods.slice(), ledge = woods.slice();
    for (let i = 0; i < woods.length; i++) {
      const t = w.tile(left + i % n - 1, top + Math.floor(i / n) - 1);
      woods[i] = +thicket(t);
      slow[i] = +bog(t);
      dark[i] = +deep(t);
      trail[i] = +path(t);
      stone[i] = +wall(t);
      ledge[i] = +pit(t);
    }
    const page = c.createImageData(size, size);
    const ink = page.data;
    const dx = Array.from({ length: size }, (_, u) => wave(left * TILE + u));
    const tide = Array.from({ length: size }, (_, u) => Math.round(11 * Math.sin((left * TILE + u) * 0.013)));
    const { marsh, temple, paving, lotus, ossuary } = this;
    for (let v = 0; v < size; v++) {
      const y = top * TILE + v, ty = Math.floor(y / TILE), dy = wave(y);
      const ripple = Math.round(2 * dy + 8 * Math.sin(y * 0.05) + 27 * Math.sin(y * 0.011));
      for (let u = 0; u < size; u++) {
        const x = left * TILE + u, tx = Math.floor(x / TILE), t = w.tile(tx, ty);
        const indoors = w.indoor(tx, ty);
        const fleck = (seed(x, y) % 29 - 14) / 15;
        const rim = indoors ? 0.42 : 1.25;
        const a = (u + 8.5 + rim * (dy + fleck)) / TILE;
        const b = (v + 8.5 + rim * (dx[u] + fleck)) / TILE;
        const i = Math.floor(b) * n + Math.floor(a);
        const tree = field(woods, i, n, a % 1, b % 1);
        const shallow = field(slow, i, n, a % 1, b % 1);
        const black = field(dark, i, n, a % 1, b % 1);
        const cliff = field(ledge, i, n, a % 1, b % 1);
        const block = field(stone, i, n, a % 1, b % 1);
        // The ring and islands in the boss room match the Priest's surge line exactly.
        const hall = inSanctum(tx, ty);
        const water = hall ? bog(t) : t === T.Flood || shallow + black > 0.49;
        const p = (fold(y + Math.round(dx[u]), 156) * 320 + fold(x + Math.round(dy), 156) + 322) * 4;
        const q = (fold(y + 227, 351) * 352 + fold(x + 69, 351)) * 4;
        let r: number, g: number, blue: number;

        if (wall(t) && !hall) {
          const k = (block < 0.64 ? 0.48 : 0.22) + 0.02 * fleck;
          r = paving[q] * k; g = paving[q + 1] * k; blue = paving[q + 2] * k + 7;
        } else if (pit(t)) {
          const drop = y % TILE, side = w.tile(tx, ty - 1);
          if (!pit(side) && drop < 10) {
            const j = ((139 + drop * 4) * 288 + x % 288) * 4;
            const k = 1.2 - 0.1 * drop;
            r = temple[j] * k; g = temple[j + 1] * k; blue = temple[j + 2] * k;
          } else {
            const k = clamp((1 - cliff) * 2.3) + wave(x) * 0.04;
            r = 9 + 17 * k; g = 7 + 23 * k; blue = 23 + 31 * k;
          }
        } else if (tree >= 0.49) {
          const j = p + 160 * 320 * 4;
          const k = tree < 0.57 ? 0.46 : 0.83;
          r = marsh[j] * k; g = marsh[j + 1] * k; blue = marsh[j + 2] * k + 8;
        } else if (water) {
          // Cool, broken reflections across the whole pool. Eel-black depths
          // have a blue lip. Shallows carry a band of floating green duckweed.
          const j = ((160 + fold(y + tide[u], 156)) * 320 + 161 + fold(x + ripple, 156)) * 4;
          const edge = shallow + black;
          const shallows = hall || (shallow > black && t !== T.Flood);
          if (shallows) {
            const k = hall ? 0.86 + 0.16 * edge : edge < 0.61 || black > 0.35 ? 1.33 : edge < 0.76 ? 0.87 : 1;
            const under = indoors ? paving[q + 1] * 0.12 : marsh[p + 641] * 0.18;
            r = (22 + under + marsh[j] * 0.7) * k;
            g = (87 + under + marsh[j + 1] * 0.78) * k;
            blue = (31 + under + marsh[j + 2] * 0.53) * k;
            if (indoors) {
              // Cold light through the drowned floor. Keep the raised islands
              // exactly on the surge boundary, with broken foam just inside.
              const cell = (ty - top + 1) * n + tx - left + 1;
              const bank = Math.min(
                slow[cell - 1] ? TILE : u % TILE, slow[cell + 1] ? TILE : TILE - 1 - u % TILE,
                slow[cell - n] ? TILE : v % TILE, slow[cell + n] ? TILE : TILE - 1 - v % TILE,
              );
              const foam = hall && bank < 1.3 + dy * 0.6 + dx[u] * 0.6 + fleck * 0.8 ? 1 : 0;
              r += 75 * foam - 8;
              g += 54 * foam - 24;
              blue += 48 * foam + 4;
            }
          } else {
            const k = edge < 0.59 ? 1.32 : edge < 0.79 ? 0.65 : 0.86;
            r = marsh[j] * k + 4; g = marsh[j + 1] * k + 9; blue = marsh[j + 2] * k + 12;
            if (edge < 0.57 || (shallow > 0 && black < 0.58)) { g += 56; blue += 48; }
          }
          if (!indoors && edge < 0.93) {
            // Project the near side of a bank down into the water. Reuse the
            // shoreline field so the sod, exposed roots and shadow turn with it.
            const above = Math.max(0, b - 0.27 - 0.06 * dx[u]);
            const m = Math.floor(above) * n + Math.floor(a);
            const bank = field(slow, m, n, a % 1, above % 1) + field(dark, m, n, a % 1, above % 1);
            if (bank < 0.5) {
              const root = Math.sin(x * 0.63 + edge * 3) * 12 + fleck * 8;
              const k = edge < 0.57 ? 1.35 : bank > 0.4 ? 0.47 : 0.85;
              r = (87 + root) * k;
              g = (57 + root + (edge < 0.57 ? 39 : 0)) * k;
              blue = 40 + root * 0.48;
            } else if (bank < 0.65) {
              r *= 0.55; g *= 0.57; blue *= 0.68;
              if (bank < 0.58 && dy > 0.47) { g += 45; blue += 46; }
            }
          }
        } else if (indoors) {
          const edge = Math.max(block, shallow, black);
          const k = (1 - 0.76 * edge) * (cliff > 0.38 ? 0.92 : 0.59);
          const ebb = t === T.Drained, crypt = ty >= 96 && tx >= 48 && tx <= 72;
          r = paving[q] * k + (ebb ? 52 : crypt ? 14 : 0);
          g = paving[q + 1] * k + (ebb ? 11 : crypt ? -13 : 0);
          blue = paving[q + 2] * k - (ebb ? 23 : 0);
          // The bronze inlay belongs to the floor. Flooding covers it in place.
          const ax = x - 14 * TILE, ay = y - 104 * TILE;
          const d = ax * ax + ay * ay;
          if (hall && d < 112 * 112) {
            const j = ((ay + 112) * 224 + ax + 112) * 4;
            const mix = clamp((112 * 112 - d) / 2600) * 0.84;
            r += (lotus[j] - r) * mix;
            g += (lotus[j + 1] - g) * mix;
            blue += (lotus[j + 2] - blue) * mix;
          }
          if (crypt) {
            const ox = x - (60 * TILE + 8), oy = y - (104 * TILE + 8);
            const ellipse = ox * ox + 2.25 * oy * oy;
            if (ellipse < 108 * 108) {
              const j = ((oy + 72) * 216 + ox + 108) * 4;
              const mix = clamp((108 * 108 - ellipse) / 950) * 0.92;
              r += (ossuary[j] - r) * mix;
              g += (ossuary[j + 1] - g) * mix;
              blue += (ossuary[j + 2] - blue) * mix;
            }
          }
        } else {
          const road = field(trail, i, n, a % 1, b % 1);
          // A sandy line through patches of moss and rain-dark clay. Let the
          // trodden centre ebb away into broad clearings and around the huts.
          const scuff = Math.sin(x * 0.052 + y * 0.041) + Math.sin(y * 0.088 - x * 0.021);
          const earth = clamp(0.44 + scuff * 0.38 + 0.22 * dx[u] + fleck * 0.15 + road * 2 - tree);
          const k = 1.09 - 0.92 * tree - 0.63 * (shallow + black) - 0.64 * block;
          const j = p + 640;
          r = (marsh[j] * (1 - earth) * 0.74 + earth * (marsh[p] * 0.95 + 19) + road * 63) * k;
          g = (marsh[j + 1] * (1 - earth) * 1.09 + earth * (marsh[p + 1] * 0.83 + 37) + road * 43) * k;
          blue = (marsh[j + 2] * (1 - earth) + earth * marsh[p + 2] + 17 + road * 15) * k + tree * 42;
          if (shallow + black > 0.34) { r += 66; g += 48; blue += 11; }
        }
        const j = (v * size + u) * 4;
        ink[j] = r; ink[j + 1] = g; ink[j + 2] = blue; ink[j + 3] = 255;
      }
    }
    c.putImageData(page, 0, 0);
    c.save();
    c.translate(-left * TILE, -top * TILE);
    c.imageSmoothingEnabled = false;
    dress(c, this.art, w, left, top, span);
    c.restore();
  }
}
