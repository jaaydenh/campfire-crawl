import { T } from '../manifest';
import { TILE } from '../../types';
import type { World } from '../../game/world';
import { Rng } from '../../rng';
import { oval, seed, type Pen } from './atlas';

// Sweeps of cattails in Leechwater, interrupted by the ferry, storm route,
// and isolated islands. Each triple is a start, bend, and end in tile units.
const BEDS = [
  [67.2, 14, 67.7, 17.1, 70.5, 16.7], [73.7, 16.4, 76.2, 16.2, 76.5, 18.7],
  [67.3, 24.7, 69.4, 26.2, 70.2, 25.6], [72.6, 25.9, 76.6, 23.7, 76.4, 27.7],
  [75.8, 31, 74.3, 33.2, 79, 33.5], [82.5, 29.9, 84.8, 31.2, 82.8, 32.2],
  [82.6, 26.8, 81.6, 23, 84.5, 23], [80.5, 16.7, 82.1, 18.8, 84.9, 17.6],
  [86.4, 12.4, 87.8, 10, 89.7, 9.7], [93.4, 12.5, 93.2, 14.6, 91.5, 14.4],
  [86.3, 17, 87.7, 16, 89.3, 17.4], [94.4, 19.2, 97.5, 18.7, 97.4, 16.5],
  [88.3, 23.4, 91.4, 24.5, 92.2, 22.7], [96, 24, 98, 23.9, 98, 21.9],
];
const curve = (a: number, b: number, c: number, k: number) => Math.round(TILE * (a * (1 - k) ** 2 + 2 * b * k * (1 - k) + c * k * k));

function tuft(c: Pen, x: number, y: number, size: number, t: number): void {
  const r = new Rng(seed(x, y));
  const wave = Math.sin(x / 17 + y / 28 + t * 1.5);
  for (let j = 0; j < 8; j++) {
    const h = r.int(3, size);
    const u = x + r.int(-4, 4), lean = j === 0 ? wave * 2 : r.int(-6, 6) + wave;
    const tint = r.pick(['#4a7b3b', '#809938', '#358875', '#9dba43']);
    for (let k = 0; k < h; k++) {
      const v = Math.round(u + lean * (k / h) ** 2);
      c.fillStyle = k < h * 0.42 ? '#124644' : k === h - 1 ? '#ecdb6f' : tint;
      c.fillRect(v, y - k, k < h * 0.75 ? 2 : 1, 1);
    }
    if (!j && h > 7) {
      const tip = Math.round(u + lean);
      c.fillStyle = '#652736';
      c.fillRect(tip - 1, y - h - 4, 3, 5);
      c.fillStyle = '#ee8943';
      c.fillRect(tip - 1, y - h - 4, 2, 3);
      c.fillStyle = '#ffd16d';
      c.fillRect(tip - 1, y - h - 4, 1, 1);
    }
  }
}

export function rushes(c: Pen, w: World, left: number, top: number, t: number): void {
  const right = left + c.canvas.width, bottom = top + c.canvas.height;
  const near = (x: number, y: number) => x >= left - 12 && x <= right + 12 && y >= top - 12 && y <= bottom + 22;
  if (top <= 35 * TILE && left <= 99 * TILE && right >= 66 * TILE) {
    for (const [x0, y0, x1, y1, x2, y2] of BEDS) {
      const r = new Rng(seed(x0 * TILE, y0 * TILE));
      for (let j = 0; j <= 10; j++) {
        const x = curve(x0, x1, x2, j / 10) + r.int(-2, 2);
        const y = curve(y0, y1, y2, j / 10) + r.int(-3, 3);
        if (!near(x, y) || w.tile(Math.floor(x / TILE), Math.floor(y / TILE)) !== T.Murk) continue;
        const size = 5 + Math.round(11 * Math.sin(j * Math.PI / 10));
        oval(c, x, y + 1, 7, 2, '#081124');
        for (let k = 2; k < size; k += 2) {
          c.fillStyle = k === 2 ? '#6ec7a688' : '#59976655';
          c.fillRect(x - 4 + Math.round(3 * Math.sin(k * 1.8 + x + t * 2)), y + k, 7, 1);
        }
        tuft(c, x, y, size, t);
      }
    }
  }
  // The wreck lies in a bed of flattened reeds. A handful have sprung back.
  for (const [x, y, h] of [[111, 300, 14], [116, 305, 10], [128, 309, 7], [152, 290, 14], [156, 293, 8],
    [283, 220, 9], [322, 235, 7], [449, 359, 10], [520, 343, 12], [694, 390, 10],
    [2152, 508, 13], [2158, 511, 9], [2107, 540, 11], [2190, 527, 9]]) {
    if (near(x, y)) tuft(c, x, y, h, t);
  }
}
