import { T } from '../manifest';
import { TILE } from '../../types';
import { Rng } from '../../rng';
import { inCrossing } from '../../data/crossing';
import type { World } from '../../game/world';
import { clamp, oval } from './banks';

type Pen = CanvasRenderingContext2D;
type Source = (key: string) => HTMLImageElement;
const enum Surface { Grass, Trail, Leaves, Fallen, Slate, Wall, Ochre, Water, Chasm }
const S = 160; // Each material occupies a quadrant of one of the two sheets.
const tree = (t: T) => t === T.Tree || t === T.Tree2;
const grass = (t: T) => t >= T.Grass && t <= T.Dirt2;
const stone = (t: T) => (t >= T.CaveFloor && t <= T.Rubble) || t === T.Pool;
const wall = (t: T) => t === T.CaveWall || t === T.CaveWallFace || t === T.Cracked;
const gap = (t: T) => t === T.Pit || t === T.PitEdge;

function materials(source: Source): Uint8ClampedArray[] {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = S;
  const c = canvas.getContext('2d', { willReadFrequently: true })!;
  const layers = [];
  for (const key of ['woods-woodland', 'woods-cavern']) {
    for (let i = 0; i < 4; i++) {
      c.drawImage(source(key), -(i % 2) * S, -(i >> 1) * S);
      layers.push(c.getImageData(0, 0, S, S).data);
    }
  }
  return layers;
}

// Sample across tile centres, even on the borders of neighbouring canvases.
// A little unevenness breaks the straight edges while keeping the centre of
// every cell faithful to the tile you can stand on, hit or fall through.
function field(cells: Uint8Array, i: number, stride: number, x: number, y: number): number {
  return (cells[i] * (1 - x) + cells[i + 1] * x) * (1 - y)
    + (cells[i + stride] * (1 - x) + cells[i + stride + 1] * x) * y;
}

const fold = (u: number) => 2 + Math.abs((u + 310) % 310 - 155);
const wave = (n: number) => Math.sin(n * 0.18) + Math.cos(n * 0.061) + 0.6 * Math.sin(n * 0.79);
const hash = (x: number, y: number) => (Math.imul(x, 73856093) ^ Math.imul(y, 19349663)) >>> 0;

// Dirt thins out into broken patches where the paths cross open grass.
const worn = new Set([
  '32,44', '33,43', '34,43', '35,42', '36,42', '47,40', '48,40', '49,41', '50,41', '51,41',
  '66,30', '67,29', '68,29', '69,28', '73,28', '74,29', '75,29', '76,28',
  '89,23', '90,22', '91,22', '107,22', '108,23', '109,23', '110,23', '113,24', '114,25', '115,27', '116,28',
]);

export class Terrain {
  private layers: Uint8ClampedArray[];
  constructor(private world: World, private source: Source) {
    this.layers = materials(source);
  }

  paint(c: Pen, left: number, top: number): void {
    const size = c.canvas.width;
    const stride = size / TILE + 2;
    const solid = new Uint8Array(stride * stride);
    const trail = solid.slice(), wet = solid.slice(), pit = solid.slice(), cave = solid.slice(), warm = solid.slice();
    for (let i = 0; i < solid.length; i++) {
      const x = left + i % stride - 1, y = top + Math.floor(i / stride) - 1;
      const t = this.world.tile(x, y);
      solid[i] = +(tree(t) || wall(t));
      trail[i] = t === T.Dirt || t === T.Dirt2 ? 3 : grass(t) && worn.has(x + ',' + y) ? 2 : 0;
      wet[i] = +(t === T.Water || t === T.Pool || t === T.Puddle);
      pit[i] = +gap(t);
      cave[i] = +(stone(t) || gap(t));
      // A carpet of last autumn's leaves in the den and camp. Copper-rich
      // rock around the vault, guard post and the final descent.
      warm[i] = +(cave[i] ? (x < 71 || (x >= 92 && x <= 103 && y >= 58 && y <= 69)) : x >= 107 && y <= 29);
    }
    const pixels = c.createImageData(size, size);
    const ink = pixels.data;
    const dx = Array.from({ length: size }, (_, i) => wave(left * TILE + i));
    for (let v = 0; v < size; v++) {
      const y = top * TILE + v;
      const dy = wave(y);
      for (let u = 0; u < size; u++) {
        const x = left * TILE + u;
        const speckle = (hash(x, y) % 19 - 9) / 10;
        const tx = (u + 8.5 + dy + speckle) / TILE, ty = (v + 8.5 + dx[u] + speckle) / TILE;
        const i = Math.floor(ty) * stride + Math.floor(tx);
        const a = tx % 1, b = ty % 1;
        const edge = field(solid, i, stride, a, b);
        const rock = field(cave, i, stride, a, b) > 0.5;
        const water = field(wet, i, stride, a, b);
        const path = field(trail, i, stride, a, b) / 3;
        const hole = field(pit, i, stride, a, b);
        let light = 1, green = 0, blue = 0;
        let material: Surface;
        const autumn = field(warm, i, stride, a, b) + 0.12 * (dx[u] + dy) > 0.5;
        if (hole > 0.49) {
          material = Surface.Chasm;
          light = 1 - clamp((hole - 0.49) * 2);
        } else if (edge > 0.49) {
          material = rock ? Surface.Wall : Surface.Leaves;
          light = edge < 0.58 ? 0.58 : 0.96;
        } else if (water > 0.39) {
          material = Surface.Water;
          light = water < 0.48 ? 1.48 : rock ? 0.84 : 1.48;
          green = rock ? 10 : 17;
          blue = rock ? 26 : 0;
        } else if (rock) {
          material = autumn ? Surface.Ochre : Surface.Slate;
          light = hole > 0.34 ? 1.46 : 1 - 0.52 * clamp(edge * 2) - water * 0.57;
          blue = 6;
        } else {
          material = path > 0.34 ? Surface.Trail : autumn ? Surface.Fallen : Surface.Grass;
          light = (path > 0.26 && path < 0.41 ? 0.87 : 1) - 0.62 * clamp(edge * 2) - water;
          green = edge * 17;
          blue = edge * 44;
        }
        const j = (v * size + u) * 4;
        if (material !== Surface.Chasm) {
          const layer = this.layers[material];
          const p = (fold(y + Math.round(dx[u])) * S + fold(x + Math.round(dy))) * 4;
          ink[j] = layer[p] * light;
          ink[j + 1] = layer[p + 1] * light + green;
          ink[j + 2] = layer[p + 2] * light + blue;
          if ((material === Surface.Trail && path < 0.71) || (material === Surface.Water && rock)) {
            // Shallow cave pools show the rock beneath them. Deep ponds stay opaque.
            const base = this.layers[rock ? Surface.Slate : autumn ? Surface.Fallen : Surface.Grass];
            const mix = rock ? 0.32 : clamp((0.71 - path) * 1.9 + 0.13 * speckle);
            for (let k = 0; k < 3; k++) ink[j + k] += (base[p + k] - ink[j + k]) * mix;
          }
        } else {
          // See a few pixels of the broken rock face beneath the far lip of a pit.
          const drop = (y + 16 - Math.round(dx[u])) % TILE;
          if (drop < 9 && field(pit, i, stride, a, 0) < 0.5) {
            const cliff = this.layers[Surface.Wall];
            const p = (fold(y) * S + fold(x)) * 4;
            for (let k = 0; k < 3; k++) ink[j + k] = cliff[p + k] * (1.1 - drop * 0.08);
          } else {
            ink[j] = 9 + light * 27;
            ink[j + 1] = 9 + light * 36;
            ink[j + 2] = 24 + light * 45;
          }
        }
        ink[j + 3] = 255;
      }
    }
    c.putImageData(pixels, 0, 0);
    c.save();
    c.translate(-left * TILE, -top * TILE);
    c.imageSmoothingEnabled = false;
    this.landmarks(c, left, top, size / TILE);
    c.restore();
  }

  private landmarks(c: Pen, left: number, top: number, span: number): void {
    const w = this.world;
    const props = this.source('woods-fringe');
    const place = (cut: number, x: number, y: number, size: number) => {
      oval(c, x, y - 2, Math.floor(size * 0.39), 3, '#07173166');
      c.drawImage(props, cut % 3 * 80, Math.floor(cut / 3) * 80, 80, 80, x - (size >> 1), y - size, size, size);
    };
    if (left < 25 && top + span >= 71) {
      // Let the paving meet the corridor in a worn threshold.
      const floor = this.source('woods-arena');
      c.drawImage(floor, 0, 0, 304, 320, 5 * TILE, 71 * TILE, 304, 320);
      for (let i = 0; i < TILE; i++) {
        c.globalAlpha = 1 - i / TILE;
        c.drawImage(floor, 304 + i, 0, 1, 320, 24 * TILE + i, 71 * TILE, 1, 320);
      }
      c.globalAlpha = 1;
      for (const x of [10, 20]) for (const y of [76, 86]) {
        oval(c, x * TILE, y * TILE + 8, 17, 8, '#110e2190');
        place(4, x * TILE, y * TILE + 17, 42);
      }
    }
    if (left < 103 && left + span >= 93 && top < 69 && top + span >= 58) this.vault(c);
    for (const { type, x, y } of w.def.objects) {
      if (type !== 'campfire') continue;
      if (x < left - 2 || x >= left + span + 2 || y < top - 2 || y >= top + span + 2) continue;
      this.fireRing(c, x * TILE + 8, y * TILE + 8);
    }
    // Include a margin so props crossing a canvas edge are painted on both sides.
    for (let y = top - 2; y < top + span + 3; y++) for (let x = left - 2; x < left + span + 2; x++) {
      const tile = w.tile(x, y), below = w.tile(x, y + 1);
      const px = x * TILE + 8, py = y * TILE + 16;
      const seed = hash(x, y);
      if (tree(tile) && grass(below) && !inCrossing(x, y)) {
        if (x === 92 && y === 17) {
          place(0, px, py + 5, 38);
          // A dark strip of bark behind the original two-pixel woodcutter's nick.
          c.fillStyle = '#522f28';
          c.fillRect(px - 1, py - 8, 4, 6);
        } else if (Math.abs(x - 92) <= 1 && y === 17) continue;
        else if (seed % 4 === 0) place(0, px, py + 5, 36 + seed % 9);
        else if (seed % 3 === 0) place(1, px, py + 6, 22 + seed % 10);
        else if (seed % 7 === 0) place(2, px, py + 6, 28);
      } else if (tile === T.CaveWallFace && !w.objAt(x, y) && (x >= 25 || y < 71 || y >= 90)) {
        if (grass(below)) place(3, px, py + 2, 24 + seed % 9);
        else if (seed % 10 === 0) {
          oval(c, px, py, 18, 12, '#36e6cd10');
          oval(c, px, py, 12, 8, '#4fffd416');
          place(5, px, py + 4, 26);
        } else if (seed % 7 === 0) place(4, px, py + 3, 26);
      }
      if (tile === T.CaveFloor3 || tile === T.CaveFloor2) {
        if (x >= 5 && x < 25 && y >= 71 && y <= 90) continue;
        const rng = new Rng(seed);
        for (let i = 0; i < 5; i++) {
          const u = px + rng.int(-5, 5), v = py - rng.int(3, 11);
          const width = rng.int(1, 3);
          c.fillStyle = '#19193075';
          c.fillRect(u - 1, v, width + 1, 1);
          c.fillStyle = '#eab8897d';
          c.fillRect(u, v - 1, width, 1);
        }
      }
    }
    // Keep the level's exact bomb clue and the broken stones left after it opens.
    for (let y = top; y < top + span; y++) for (let x = left; x < left + span; x++) {
      const tile = w.tile(x, y);
      if (tile === T.Cracked || tile === T.Rubble) c.clearRect(x * TILE, y * TILE, TILE, TILE);
    }
  }

  private fireRing(c: Pen, x: number, y: number): void {
    const rng = new Rng(x + y);
    oval(c, x, y + 3, 18, 10, '#512d3342');
    oval(c, x, y + 3, 12, 7, '#2a183674');
    for (let i = 0; i < 50; i++) {
      const u = x + rng.int(-22, 22), v = y + rng.int(-10, 15);
      c.fillStyle = rng.pick(['#51283071', '#f6d68c6c', '#a654326f']);
      c.fillRect(u, v, rng.int(1, 4), 1);
    }
    for (let i = 0; i < 12; i++) {
      const u = x + Math.round(14 * Math.cos(i * Math.PI / 6));
      const v = y + 3 + Math.round(8 * Math.sin(i * Math.PI / 6));
      oval(c, u, v, 3, 2, '#302335b5');
      oval(c, u, v - 1, 2, 1, rng.pick(['#88705c', '#785650', '#856365']));
      c.fillStyle = '#ffd49cbb';
      c.fillRect(u - Math.sign(u - x), v - 2, 2, 1);
    }
  }

  // Four compass points inlaid around the sunwise puzzle. Leave the reflecting pool clear.
  private vault(c: Pen): void {
    const x = 98 * TILE, y = 64 * TILE;
    for (let i = 0; i < 720; i++) {
      const angle = i * Math.PI / 360;
      const u = Math.cos(angle), v = Math.sin(angle);
      for (const r of [50, 54, 60]) {
        if (r === 54 && i % 15 !== 0) continue;
        const px = x + Math.round(u * r), py = y + Math.round(v * r);
        c.fillStyle = '#32203994';
        c.fillRect(px, py + 1, 1, 1);
        c.fillStyle = '#d69a5899';
        c.fillRect(px, py, 1, 1);
      }
    }
    for (const fire of this.world.ofPuzzle('vault', 'brazier')) {
      oval(c, fire.x * TILE + 8, fire.y * TILE + 12, 10, 5, '#2719308c');
    }
  }
}
