import { O, T } from '../manifest';
import { TILE } from '../../types';
import type { World } from '../../game/world';
import { oval, seed, wet, type Pen } from './atlas';
import { rushes } from './rushes';

// Little hanging lamps mark the ends of jetties and light the path through
// the swamp. Their glints are broken up on the water underneath.
const LAMPS = [[7, 14], [18, 17], [25, 15], [33, 18], [38, 17], [50, 22], [61, 17],
  [67, 20], [75, 20], [82, 19], [88, 19], [93, 20], [97, 20], [120, 17], [144, 21], [147, 18], [139, 46]];
const CANDLES = [[135, 57], [145, 57], [137, 61], [143, 61], [134, 71], [142, 71], [149, 71], [139, 75],
  [157, 70], [113, 77], [122, 81], [99, 74], [104, 81], [93, 74], [83, 76], [86, 83], [83, 89],
  [73, 78], [77, 89], [50, 75], [56, 87], [48, 82], [35, 84], [40, 78], [49, 99], [71, 99], [70, 109],
  [56, 110], [64, 110], [39, 101], [44, 106], [34, 98], [34, 109]];

function glow(c: Pen, x: number, y: number, t: number, radius: number, warm: boolean): void {
  const k = 0.91 + 0.05 * Math.sin(5 * t + x) + 0.04 * Math.cos(t * 12 + y);
  c.globalAlpha = k;
  for (let i = 10; i > 0; i--) {
    const r = Math.round(radius * i / 10);
    oval(c, x, y, r, Math.round(r * 0.73), warm ? '#ff901510' : '#43f7f00b');
  }
  c.globalAlpha = 1;
}

function lantern(c: Pen, w: World, x: number, y: number, t: number): void {
  c.fillStyle = '#211321';
  c.fillRect(x - 5, y - 22, 4, 23);
  c.fillRect(x - 6, y - 21, 13, 3);
  c.fillRect(x + 3, y - 19, 1, 6);
  c.fillRect(x, y - 15, 7, 10);
  c.fillRect(x - 1, y - 13, 9, 6);
  c.fillStyle = '#b26634';
  c.fillRect(x - 4, y - 19, 1, 18);
  c.fillRect(x - 5, y - 21, 11, 1);
  c.fillStyle = '#ecd075';
  c.fillRect(x - 5, y - 15, 4, 1);
  c.fillRect(x - 5, y - 17, 4, 1);
  glow(c, x + 3, y - 10, t, 32, true);
  c.fillStyle = '#e34813';
  c.fillRect(x, y - 13, 7, 6);
  c.fillStyle = '#ffae1a';
  c.fillRect(x + 1, y - 13, 5, 6);
  c.fillStyle = '#fffdb4';
  c.fillRect(x + 2, y - 12, 3, 4);
  reflection(c, w, x + 3, y, t);
}

function reflection(c: Pen, w: World, x: number, y: number, t: number): void {
  for (let j = 2; j <= 58; j++) {
    const v = y + j;
    if (!wet(w.tile(Math.floor(x / TILE), Math.floor(v / TILE)))) continue;
    const shift = Math.sin(v * 1.8 + t * 2 + x);
    if (shift < -0.67) continue;
    c.globalAlpha = (1 - j / 60) * 0.93;
    c.fillStyle = j % 3 ? '#ffac36' : '#ffff92';
    c.fillRect(x - 2 + Math.round(shift * 5), v, 1 + seed(x, v) % 9, 1);
  }
  c.globalAlpha = 1;
}

// Low groups of wax lights, distinct from the standing puzzle braziers.
function candles(c: Pen, w: World, x: number, y: number, t: number): void {
  oval(c, x, y + 1, 8, 3, '#17112eaa');
  glow(c, x, y, t, 24 + seed(x, y) % 16, true);
  for (const dx of seed(x, y) % 3 ? [-4, 0, 4] : [-2, 2]) {
    const u = x + dx, h = 3 + seed(u, y) % 5;
    c.fillStyle = '#462334';
    c.fillRect(u - 2, y - h, 4, h + 1);
    c.fillStyle = '#db9246';
    c.fillRect(u - 1, y - h, 2, h);
    c.fillStyle = '#ffcc69';
    c.fillRect(u - 1, y - h, 1, h - 1);
    c.fillStyle = '#ff7b0b';
    c.fillRect(u - 2, y - h - 3, 4, 3);
    c.fillStyle = '#ffffbc';
    c.fillRect(u - 1, y - h - 4 + Math.round(Math.sin(t * 7 + u)), 2, 3);
    c.fillStyle = '#ffbd6177';
    c.fillRect(u - 1, y + 3, 2, 1);
  }
  reflection(c, w, x, y, t);
}

// Dyed scraps strung between the rafters of the village. Keep the line
// beneath actors, so a fight behind the huts still reads clearly.
function pennants(c: Pen): void {
  const x = 135 * TILE, y = 23 * TILE;
  for (let i = 0; i <= 112; i++) {
    const v = y + Math.round(14 * Math.sin(Math.PI * i / 112));
    c.fillStyle = '#2b192a';
    c.fillRect(x + i, v, 1, 2);
    c.fillStyle = '#c29558';
    c.fillRect(x + i, v, 1, 1);
    const j = i % 12;
    if (j >= 7) continue;
    const h = 9 - Math.abs(3 - j) * 2;
    c.fillStyle = '#17142e';
    c.fillRect(x + i, v + 1, 1, h + 1);
    c.fillStyle = i % 24 < 12 ? '#c94c27' : '#228f99';
    c.fillRect(x + i, v + 1, 1, h - 1);
    c.fillStyle = '#eeb745';
    c.fillRect(x + i, v + h - 2, 1, 1);
  }
}

// Wisps slide sideways over the reed beds, below all the action. Each
// bank has its own speed and phase, fixed in the world as the camera pans.
function mist(c: Pen, left: number, top: number, t: number): void {
  const bottom = Math.min(50 * TILE, top + c.canvas.height + 20);
  for (let j = Math.floor((top - 20) / 64); j * 64 < bottom; j++) {
    const drift = t * (3 + seed(0, j) % 4);
    for (let i = Math.floor((left - drift - 190) / 180); i * 180 + drift < left + c.canvas.width + 100; i++) {
      const n = seed(i, j);
      const x = Math.round(i * 180 + drift + n % 112), y = j * 64 + n % 49;
      const opacity = 0.55 + 0.35 * Math.sin(t * 0.45 + n);
      for (let k = 0; k < 9; k++) {
        const u = x + 13 * k - 52, v = y + Math.round(Math.sin(t * 0.4 + n + k) * 3);
        c.globalAlpha = opacity * Math.sin(k * Math.PI / 9);
        oval(c, u, v, 30, 3 + (n + k) % 6, '#92efe911');
        oval(c, u + 7, v + 1, 23, 2, '#bbf7ff0b');
      }
    }
  }
  c.globalAlpha = 1;
}

export function waterlight(c: Pen, w: World, left: number, top: number, t: number): void {
  const right = left + c.canvas.width, bottom = top + c.canvas.height;
  for (let ty = Math.floor(top / TILE); ty <= bottom / TILE; ty++) for (let tx = Math.floor(left / TILE); tx <= right / TILE; tx++) {
    const tile = w.tile(tx, ty);
    if (!wet(tile)) continue;
    const n = seed(tx, ty);
    const x = tx * TILE + 7, y = ty * TILE + 3 + n % 10;
    const phase = x * 0.17 + y * 0.29;
    const u = x + Math.round(3 * Math.sin(t * 1.3 + phase));
    c.fillStyle = tile === T.Murk || tile === T.Flood ? '#70e3ff' : '#d1ffb0';
    c.globalAlpha = 0.55 * Math.max(0, Math.sin(phase + t * 2)) ** 3;
    c.fillRect(u - 3, y, 4 + n % 5, 1);
    c.fillRect(u + 2, y + 2, 2, 1);
  }
  c.globalAlpha = 1;
  rushes(c, w, left, top, t);
  const near = (x: number, y: number) => x > left - 38 && x < right + 38 && y > top - 64 && y < bottom + 64;
  if (near(135 * TILE, 23 * TILE) || near(142 * TILE, 23 * TILE)) pennants(c);
  for (const [tx, ty] of LAMPS) {
    const x = tx * TILE + 5, y = (ty + 1) * TILE - 2;
    if (near(x, y)) lantern(c, w, x, y, t);
  }
  for (const [tx, ty] of CANDLES) {
    const x = tx * TILE + 9, y = ty * TILE + 11;
    if (near(x, y) && w.visible[w.idx(tx, ty)] && w.walkable(tx, ty)) candles(c, w, x, y, t);
  }
  for (const tx of [9, 19]) for (const ty of [100, 110]) {
    const x = tx * TILE, y = ty * TILE;
    if (near(x, y)) {
      glow(c, x, y - 1, t, 38, true);
      reflection(c, w, x, y, t);
    }
  }
  for (const o of w.objs) {
    const x = o.x * TILE + 8, y = o.y * TILE + 8;
    if (!o.exists || !near(x, y) || !w.visible[w.idx(o.x, o.y)]) continue;
    const d = o.def;
    // Give the tilted flame the same light as its neighbours. Its angle is the clue.
    if (d.frame === O.Hut || d.type === 'sconce') glow(c, x, y - 4, t, 36, true);
    if (d.type === 'valve') {
      oval(c, x, y + 6, 11, 4, '#09132b9d');
      glow(c, x, y, t, 26, o.on);
    }
    if (d.type === 'vent') {
      oval(c, x, y + 1, 9, 6, '#1c112b88');
      if (o.up) glow(c, x, y, t, 18, false);
    }
  }
  if (top < 50 * TILE) mist(c, left, top, t);
}
