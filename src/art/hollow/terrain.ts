import { T } from '../manifest';
import { TILE } from '../../types';
import type { World } from '../../game/world';

type Pen = CanvasRenderingContext2D;
export const tree = (t: T) => t === T.YewTree || t === T.BareTree;
export const stone = (t: T) => t === T.CryptWall || t === T.CryptWallFace || t === T.CryptCracked;
export const clamp = (v: number) => Math.max(0, Math.min(1, v));
export function hash(x: number, y: number): number {
  let z = Math.imul(x, 73856093) ^ Math.imul(y, 19349663);
  z = Math.imul(z ^ (z >>> 16), 0x45d9f3b);
  return (z ^ (z >>> 16)) >>> 0;
}

function pixels(img: HTMLImageElement): Uint8ClampedArray {
  const c = document.createElement('canvas');
  c.width = img.width;
  c.height = img.height;
  const pen = c.getContext('2d')!;
  pen.drawImage(img, 0, 0);
  return pen.getImageData(0, 0, c.width, c.height).data;
}

/** Wrap opposite margins into each other once, when a sheet is decoded. */
export function repeat(img: HTMLImageElement, overlap: number, column = 0): Uint8ClampedArray {
  const ink = pixels(img), width = img.width, size = img.height - overlap;
  const out = new Uint8ClampedArray(size * size * 4);
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const dx = clamp(1 - x / overlap), dy = clamp(1 - y / overlap);
    for (let j = 0; j < 3; j++) {
      const a = (y * width + x + column * img.height) * 4 + j;
      const b = a + (dy ? size * width * 4 : 0);
      const edge = dx ? size * 4 : 0;
      const row = ink[a] + dx * (ink[a + edge] - ink[a]);
      const wrap = ink[b] + dx * (ink[b + edge] - ink[b]);
      out[(y * size + x) * 4 + j] = row + dy * (wrap - row);
    }
  }
  return out;
}

export function oval(c: Pen, x: number, y: number, rx: number, ry: number, colour: string): void {
  c.fillStyle = colour;
  for (let i = -ry; i <= ry; i++) {
    const w = Math.round(rx * Math.sqrt(1 - i * i / ((ry + 0.5) ** 2)));
    c.fillRect(x - w, y + i, 2 * w + 1, 1);
  }
}

// A mask at tile centres. Only the turf, earth and water wander a few pixels
// either side of the line. Masonry and the lips of drops keep their real edges.
function sample(mask: Uint8Array, i: number, stride: number, u: number, v: number): number {
  const a = mask[i] + (mask[i + 1] - mask[i]) * u;
  const b = mask[i + stride] + (mask[i + stride + 1] - mask[i + stride]) * u;
  return a + (b - a) * v;
}

const wave = (x: number) => Math.sin(x * 0.127) + 0.7 * Math.cos(x * 0.456) + 0.9 * Math.sin(x * 0.057);
const fold = (x: number) => 2 + Math.abs((x + 342) % 342 - 171);
const S = 176; // each quarter of ground.webp
const HALL = 304;
const PAVING = 288;

/** Paint in world pixels, so a paving stone or patch of light can cross a canvas seam. */
export class BurialGround {
  private ink: Uint8ClampedArray;
  private hall: Uint8ClampedArray;
  private floor: Uint8ClampedArray;

  constructor(private w: World, ground: HTMLImageElement, hall: HTMLImageElement, paving: HTMLImageElement) {
    this.ink = pixels(ground);
    this.hall = pixels(hall);
    this.floor = repeat(paving, paving.width - PAVING);
  }

  paint(c: Pen, left: number, top: number): void {
    const w = this.w, size = c.canvas.width, span = size / TILE;
    const stride = span + 2;
    const hedge = new Uint8Array(stride * stride);
    const trail = hedge.slice(), wet = hedge.slice(), pit = hedge.slice(), wall = hedge.slice();
    const indoor = hedge.slice(), face = hedge.slice();
    for (let i = 0; i < hedge.length; i++) {
      const x = left + i % stride - 1, y = top + Math.floor(i / stride) - 1;
      const t = w.tile(x, y);
      hedge[i] = +tree(t);
      trail[i] = +(t === T.Dirt || t === T.Dirt2);
      wet[i] = +(t === T.Puddle || t === T.Pool);
      wall[i] = +stone(t);
      face[i] = +(t === T.CryptWallFace);
      pit[i] = +w.pit(x, y);
      indoor[i] = +(w.indoor(x, y) || (t >= T.CryptFloor && t <= T.CryptRubble));
    }

    const image = c.createImageData(size, size), out = image.data;
    const ink = this.ink, floor = this.floor;
    const waves = Array.from({ length: size }, (_, i) => wave(left * TILE + i));
    const diagonals = Array.from({ length: 2 * size }, (_, i) => wave(((left - top) * TILE + i - size) * 0.08));
    const arena = w.def.boss.arena;
    const mx = ((arena.x0 + arena.x1) * TILE - HALL) / 2;
    const my = ((arena.y0 + arena.y1 + 1) * TILE - HALL) / 2;
    for (let v = 0; v < size; v++) {
      const y = top * TILE + v, dy = wave(y);
      const row = (Math.floor(v / TILE) + 1) * stride + 1;
      for (let u = 0; u < size; u++) {
        const x = left * TILE + u, dx = waves[u];
        const cell = row + Math.floor(u / TILE);
        const crypt = indoor[cell];
        const fleck = hash(x, y) % 17 / 8 - 1;
        const a = (u + 8.5 + dy + fleck) / TILE, b = (v + 8.5 + dx + fleck) / TILE;
        const i = Math.floor(b) * stride + Math.floor(a);
        const wood = sample(hedge, i, stride, a % 1, b % 1);
        const path = sample(trail, i, stride, a % 1, b % 1);
        const pool = sample(wet, i, stride, a % 1, b % 1);
        const shade = sample(wall, i, stride, a % 1, b % 1);

        const rock = ((S + fold(y)) * S * 2 + S + fold(x)) * 4;
        const drift = diagonals[size + u - v];
        const turf = (fold(y + Math.round(dx + 8 * drift)) * S * 2 + fold(x + Math.round(dy + 6 * drift))) * 4;
        let r: number, g: number, blue: number;
        if (crypt) {
          const slab = (((y + 60) % PAVING) * PAVING + (x + 135) % PAVING) * 4;
          const dusk = 0.9 + dx * 0.022 + dy * 0.025;
          r = floor[slab] * dusk + 10;
          g = floor[slab + 1] * dusk + 7;
          blue = floor[slab + 2] * dusk + 9;
          if (x >= mx && x < mx + HALL && y >= my && y < my + HALL) {
            const p = ((y - my) * HALL + x - mx) * 4;
            const ring = clamp((HALL / 2 - Math.hypot(x - mx - HALL / 2, y - my - HALL / 2)) / 6);
            r += (this.hall[p] * 0.84 - r) * ring;
            g += (this.hall[p + 1] * 0.87 - g) * ring;
            blue += (this.hall[p + 2] * 0.93 + 9 - blue) * ring;
          }
          if (wall[cell]) {
            const bed = y % 7, joint = (x + 11 * Math.floor(y / 7)) % 19;
            const cut = bed === 0 || joint === 0;
            const bevel = bed === 1 || joint === 1;
            let k = face[cell] ? (cut ? 0.35 : bevel ? 1.1 : 0.78) : 0.37;
            if (shade < 0.61) k = 1.15;
            else if (shade < 0.73) k = 0.44;
            r = ink[rock] * k;
            g = ink[rock + 1] * k;
            blue = ink[rock + 2] * k;
          } else {
            const shadow = 1 - clamp(shade * 1.7) * 0.65;
            r *= shadow;
            g *= shadow;
            blue *= shadow;
          }
        } else if (wood > 0.46) {
          const p = turf + S * S * 8;
          const light = wood < 0.54 ? 0.44 : 1.12;
          r = ink[p] * light;
          g = ink[p + 1] * light;
          blue = ink[p + 2] * light;
        } else {
          const blend = clamp((path - 0.16 + fleck * 0.07) * 2.5);
          const dirt = turf + S * 4;
          const moon = 1.05 + (dx + dy) * 0.04 - wood * 1.17 - shade * 1.26;
          r = (ink[turf] * (1 - blend) + (ink[dirt] * 1.13 + 13) * blend) * moon;
          g = (ink[turf + 1] * 1.17 * (1 - blend) + ink[dirt + 1] * 1.22 * blend) * moon;
          blue = (ink[turf + 2] * 0.98 * (1 - blend) + ink[dirt + 2] * 0.92 * blend) * moon + 6;
        }
        if (pool > 0.23 && !wall[cell]) {
          const ripple = wave(y * 2 + Math.floor(x / 13)) * 3;
          const mirror = clamp((pool - 0.23) * 5);
          const glint = pool > 0.42 && pool < 0.5 ? 41 : pool < 0.42 ? -26 : 0;
          r += (34 + glint + ripple - r) * mirror * 0.76;
          g += (76 + glint + ripple - g) * mirror * 0.76;
          blue += (108 + glint + ripple - blue) * mirror * 0.76;
        }

        // Look down the broken far face of each grave into blackness. Keep
        // even the single-tile islands in the plague pit and galleries intact.
        const hole = sample(pit, i, stride, a % 1, b % 1);
        if (hole > 0.25 || pit[cell]) {
          const inside = pit[cell];
          const lip = inside ? hole < 0.37 : hole > 0.43;
          if (inside && !lip) {
            const depth = y % TILE;
            const back = !pit[cell - stride] && depth < 10 + dx;
            const k = back ? (10 - depth) / 13 : 0;
            const side = clamp((0.77 - hole) * 4) * 0.25;
            const cut = (x + Math.floor(depth / 5) * 6) % 13 === 0 || depth === 5;
            const edge = (k + side) * (cut ? 0.44 : 1);
            r = 7 + edge * (crypt ? ink[rock] : ink[turf + S * 4]);
            g = 6 + edge * (crypt ? ink[rock + 1] : 80);
            blue = 19 + edge * (crypt ? ink[rock + 2] : 65);
          } else {
            const k = lip || hole > 0.35 ? 1.35 + fleck * 0.3 : 0.7;
            r = (crypt ? ink[rock] : 133) * k;
            g = (crypt ? ink[rock + 1] : 102) * k;
            blue = (crypt ? ink[rock + 2] : 79) * k;
          }
        }
        const p = (v * size + u) * 4;
        out[p] = r; out[p + 1] = g; out[p + 2] = blue; out[p + 3] = 255;
      }
    }
    c.putImageData(image, 0, 0);
    c.save();
    c.translate(-left * TILE, -top * TILE);
    this.dress(c, left, top, span);
    c.restore();
  }

  private dress(c: Pen, left: number, top: number, span: number): void {
    const w = this.w;
    for (let y = top - 2; y < top + span + 2; y++) for (let x = left - 2; x < left + span + 2; x++) {
      const t = w.tile(x, y), px = x * TILE + 8, py = y * TILE + 8;
      const seed = hash(x, y);
      if (t === T.Fence) {
        const upright = w.tile(x, y - 1) === T.Fence || w.tile(x, y + 1) === T.Fence;
        if (upright) {
          c.fillStyle = '#1d172a';
          c.fillRect(px - 5, py - 8, 11, 16);
          c.fillStyle = '#69637a';
          c.fillRect(px - 4, py - 8, 2, 16);
          c.fillRect(px + 3, py - 8, 1, 16);
        } else {
          for (let i = -7; i < 8; i += 5) {
            const height = 11 + hash(x, i) % 6;
            c.fillStyle = '#161428';
            c.fillRect(px + i - 1, py + 6 - height, 3, height);
            c.fillStyle = '#a48a75';
            c.fillRect(px + i, py + 5 - height, 1, 3);
          }
          for (const d of [-4, 3]) {
            c.fillStyle = '#221a30';
            c.fillRect(px - 8, py + d, 16, 3);
            c.fillStyle = '#787787';
            c.fillRect(px - 8, py + d, 16, 1);
          }
        }
      } else if (t === T.Sod2 || t === T.CryptFloor3) {
        for (let j = 0; j < 6; j++) {
          const s = hash(j, seed), u = px + s % 13 - 6, v = py + (s >> 12 & 7) - 4;
          c.fillStyle = '#110f2955';
          c.fillRect(u, v, 3, 2);
          c.fillStyle = t === T.Sod2 ? ['#e8ac69', '#c0784d', '#d5af79'][s % 3] : '#b5afac8a';
          c.fillRect(u, v, 1 + s % 3, 1);
        }
      }
    }
    for (const o of w.objs) {
      if (o.x < left - 2 || o.x >= left + span + 2 || o.y < top - 2 || o.y >= top + span + 2) continue;
      const px = o.x * TILE + 8, py = o.y * TILE + 8;
      if (o.def.type === 'lamp') {
        oval(c, px, py + 5, 12, 7, '#16152e9a');
        oval(c, px, py + 4, 10, 5, '#a68963');
        oval(c, px, py + 4, 9, 4, '#37354e');
        for (const dx of [-10, 10]) oval(c, px + dx, py + 4, 2, 1, '#dcc18b');
      }
      if (o.def.type === 'campfire') {
        oval(c, px, py + 4, 18, 10, '#27192777');
        for (let i = 0; i < 12; i++) {
          const u = px + Math.round(14 * Math.cos(i * Math.PI / 6));
          const v = py + 4 + Math.round(8 * Math.sin(i * Math.PI / 6));
          oval(c, u, v, 3, 2, '#292232');
          oval(c, u, v - 1, 2, 1, i % 3 ? '#92747a' : '#675868');
        }
      }
    }
    // The existing crack is the bomb clue. The live tile layer also owns its rubble.
    for (let y = top; y < top + span; y++) for (let x = left; x < left + span; x++) {
      const t = w.tile(x, y);
      if (t === T.CryptCracked || t === T.CryptRubble) c.clearRect(x * TILE, y * TILE, TILE, TILE);
    }
  }
}
