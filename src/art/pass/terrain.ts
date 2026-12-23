// Stormwatch is painted in world pixels. Tile centres choose the materials, while
// the shore of a snowdrift, the trail and the grain of the rock cross tile seams.
import { T } from '../manifest';
import { TILE } from '../../types';
import type { World } from '../../game/world';
import { PIT_TILES } from '../../world/mapdef';

export type Paint = CanvasRenderingContext2D;
export type Art = Record<'stone' | 'alpine' | 'treeline' | 'abyss' | 'keep' | 'warden' | 'vault', HTMLImageElement>;
export const clamp = (n: number) => Math.min(1, Math.max(0, n));
export const hash = (x: number, y: number) => {
  let n = Math.imul(x, 73856093) ^ Math.imul(y, 19349663);
  n = Math.imul(n ^ (n >>> 16), 0x45d9f3b);
  return ((n ^ (n >>> 16)) >>> 0) / 4294967296;
};
const mix = (a: number, b: number, f: number) => a + (b - a) * f;
const road = (t: T) => t === T.Dirt || t === T.Dirt2;
const fort = (t: T) => t >= T.FortFloor && t <= T.FortRubble;
const wall = (t: T) => t === T.CragWall || t === T.CragWallFace || t === T.CragCracked ||
  t === T.FortWall || t === T.FortWallFace || t === T.FortCracked;
const cover = (t: T) => t === T.Snow ? -1 : road(t) ? 1 : 0;
const rock = (t: T) => wall(t) ? 1 : 0;
const edge = (t: T) => PIT_TILES.has(t) ? 1 : 0;

function pixels(img: HTMLImageElement): Uint8ClampedArray {
  const c = document.createElement('canvas');
  c.width = img.width;
  c.height = img.height;
  const ctx = c.getContext('2d')!;
  ctx.drawImage(img, 0, 0);
  return ctx.getImageData(0, 0, c.width, c.height).data;
}

// A frayed runner at the gatehouse, in the barracks and along the way to the Keep.
const carpets = [
  [96, 106, 114, 2], [119.5, 105, 116, 1.5], [121, 84, 98, 1.5],
  [180.5, 58, 71, 1.5], [180.5, 76, 85, 2.5], [180, 89, 95, 1.5], [180, 109, 115, 1.5],
];

export class PassTerrain {
  private stone: Uint8ClampedArray;
  private abyss: Uint8ClampedArray;
  private masonry: Uint8ClampedArray;

  constructor(private world: World, private art: Art) {
    this.stone = pixels(art.stone);
    this.abyss = pixels(art.abyss);
    this.masonry = pixels(art.keep);
  }

  // Interpolate across the four nearest tile centres. Keep hard edges close
  // to the real boundary, but let the different kinds of turf mix freely.
  private field(x: number, y: number, value: (t: T) => number): number {
    const u = x / TILE - 0.5, v = y / TILE - 0.5;
    const i = Math.floor(u), j = Math.floor(v), w = this.world;
    return mix(
      mix(value(w.tile(i, j)), value(w.tile(i + 1, j)), u - i),
      mix(value(w.tile(i, j + 1)), value(w.tile(i + 1, j + 1)), u - i), v - j);
  }

  paint(c: Paint, ox: number, oy: number): void {
    const { width, height } = c.canvas;
    const data = c.createImageData(width, height);
    const out = data.data;
    const w = this.world, stone = this.stone;
    const flags = 4 * (224 * 448 + 224), crags = 4 * 224 * 448;
    const hall = w.def.boss.arena;
    const runners = carpets.filter(([mid, top, end, half]) =>
      (mid - half) * TILE < ox + width && (mid + half) * TILE >= ox && top * TILE < oy + height && end * TILE > oy);
    for (let x = ox; x < ox + width; x++) {
      // Start above the patch so a cliff face continues into the next patch.
      let drop = Infinity;
      let bridge = false, battlement = false;
      const cliffHeight = Math.floor(28 + 7 * Math.sin(x / 13) + 4 * Math.sin(x / 5) + hash(x >> 2, 7) * 6);
      for (let y = oy - 48; y < oy + height; y++) {
        const tx = x >> 4, ty = y >> 4, t = w.tile(tx, ty);
        const p = 4 * ((y - oy) * width + x - ox);
        const grain = hash(x, y) - 0.5;
        const ripple = Math.sin(x * 0.27 + y * 0.18) + Math.cos(x * 0.39 - y * 0.13) * 0.6;
        const air = this.field(x + 0.5, y + 0.5, edge);
        const lip = air + (ripple + grain) * 0.06;
        const pit = t !== T.Planks && (lip > 0.5 || (air === 0.5 && PIT_TILES.has(t)));
        if (pit) drop++;
        else {
          drop = 0;
          bridge = t === T.Planks;
          battlement = fort(t);
        }
        if (y < oy) continue;
        // Opposite edges overlap in each of the four seamless materials.
        const u = (x + 75) % 224, v = (y + 43) % 224;
        const at = (u + v * 448) * 4;
        const face = at + crags;
        let r: number, g: number, b: number;
        if (pit) {
          // A lip, a cut face, then the mountains far below. A plank casts
          // only a small shadow. The other bank always wins, even at a dash gap.
          // Give each chasm one uninterrupted vista, including the long
          // north-south stretch of the wall-walk. The spires stay upright.
          const wallWalk = tx >= 130 && ty < 80;
          const moat = ty > 82 && tx < 118;
          const keep = ty >= 88 && tx >= 162;
          const zoom = wallWalk ? 0.75 : keep || moat ? 1 : 0.9;
          const ax = x - TILE * (wallWalk ? 131 : moat ? 82 : keep ? 164 : 71);
          const ay = y - TILE * (wallWalk ? 33 : moat ? 84 : keep ? 87 : 11);
          const j = (Math.floor(ax * zoom) + Math.floor(ay * zoom) * 512) * 4;
          const distance = clamp((0.76 - air) * 3);
          const dim = 0.78 - distance * 0.46;
          r = this.abyss[j] * dim; g = this.abyss[j + 1] * dim; b = this.abyss[j + 2] * dim + 8;
          if (drop < cliffHeight && !bridge && air > 0.55) {
            const tex = battlement ? this.masonry : stone;
            const sample = battlement ? 4 * ((x % 320) + (79 + drop % 37) * 320) : face;
            const k = clamp((cliffHeight - drop) / 15);
            const shade = 0.85 - 0.58 * drop / cliffHeight;
            r = mix(r, tex[sample] * shade, k);
            g = mix(g, tex[sample + 1] * shade, k);
            b = mix(b, tex[sample + 2] * shade + 10, k);
          }
        } else if (fort(t)) {
          // Smaller slabs inside the galleries.
          const a = flags + 4 * (Math.floor(x * 1.44) % 224 + Math.floor(y * 1.4) % 224 * 448);
          const pillar = tx > hall.x0 && tx < hall.x1 && ty > hall.y0 && ty < hall.y1;
          if (wall(t) && !pillar) {
            const j = ((x % 320) + (72 + y % 46) * 320) * 4;
            r = this.masonry[j] * 0.68; g = this.masonry[j + 1] * 0.68; b = this.masonry[j + 2] * 0.72;
          } else {
            const cold = w.indoor(tx, ty) ? 0.73 : 1.27;
            const shade = cold * (0.91 + 0.14 * Math.cos(x / 20 - y / 38) + 0.07 * Math.sin(y / 9 + x / 37));
            r = stone[a] * shade * 0.95;
            g = stone[a + 1] * shade;
            b = stone[a + 2] * shade + 9;
            for (const [mid, top, end, half] of runners) {
              if (ty < top || ty >= end) continue;
              const dx = Math.abs(x - mid * TILE), d = half * TILE - dx;
              if (d < 0 || Math.min(y - top * TILE, end * TILE - y) < hash(x, top) * 4) continue;
              const braid = d === 1 || d === 4 || (d === 3 && y % 5 === 0) || Math.abs(y % 18 - 9) + dx === 7;
              const wear = (0.74 + 0.16 * Math.cos(y / 11 + x / 3) + grain * 0.2) * (braid ? 1 : 0.92);
              r = mix(r, braid ? 188 : 115, wear); g = mix(g, braid ? 131 : 28, wear); b = mix(b, braid ? 64 : 55, wear);
            }
            if (!pillar && w.tile(tx, ty - 1) === T.FortWallFace) {
              const k = 0.54 + 0.46 * Math.sqrt((y % TILE) / 15);
              r *= k; g *= k; b *= k;
            }
          }
        } else {
          const slope = this.field(x + 0.5, y + 0.5, rock);
          const teeth = slope + (ripple + grain) * 0.095;
          if (teeth > 0.5 || (wall(t) && slope < 0.25)) {
            const k = teeth < 0.57 ? 0.35 : 0.83;
            r = stone[face] * k; g = stone[face + 1] * k; b = stone[face + 2] * k;
          } else {
            const wave = Math.sin(x / 13 + y / 23) + Math.cos(y / 8 - x / 23);
            const rough = ripple * 0.09 + grain * 0.24 + wave * 0.1;
            const path = this.field(x, y, cover);
            const snow = clamp((-path + rough - 0.4) * 6);
            const high = clamp((920 - y) / 385 + (x - 650) / 570);
            const track = clamp((path + rough - 0.46) * 6);
            const wild = clamp((0.34 + high * 0.55 + rough - path * 0.65) * 2 - 0.38);
            const turf = Math.max(wild, track);
            const k = (1 - clamp((teeth + slope) * 0.86) * 0.56) * (1 + 0.07 * wave);
            const dirt = at + 224 * 4;
            const grey = stone[dirt] * 0.44 + stone[dirt + 1] * 0.34 + stone[at + flags] * 0.2;
            const grass = at;
            const chalk = 182 + 12 * wave + grain * 10 - 44 * (1 - snow) + (stone[face + 2] - 70) * 0.24;
            r = k * mix(mix(stone[grass] * 0.95, mix(grey * 0.85, stone[dirt], track), turf), chalk, snow);
            g = k * mix(mix(stone[grass + 1] * 1.12, mix(grey * 0.91, stone[dirt + 1], track), turf), chalk + 21, snow);
            b = k * mix(mix(stone[grass + 2] * 1.32, mix(grey * 0.96, stone[dirt + 2], track), turf), chalk + 49, snow);
          }
        }
        if (air > 0.17 && !pit && t !== T.Planks && !wall(t)) {
          // A narrow warm rim on the safe side and a dark break beneath it.
          const rim = lip > 0.43 ? 0.87 : lip > 0.31 ? 0.38 : 0;
          r = mix(r, 255, rim); g = mix(g, 224, rim); b = mix(b, 154, rim);
        }
        out[p] = r; out[p + 1] = g; out[p + 2] = b; out[p + 3] = 255;
      }
    }
    c.putImageData(data, 0, 0);
    c.save();
    c.imageSmoothingEnabled = false;
    c.translate(-ox, -oy);
    const mx = (hall.x0 + hall.x1 + 1) * 8, my = (hall.y0 + hall.y1) * 8;
    // Sink the seal into the floor along its diamond-shaped brass border.
    c.save();
    c.translate(mx, my);
    c.beginPath();
    c.moveTo(0, -120);
    c.lineTo(120, 0);
    c.lineTo(0, 120);
    c.lineTo(-120, 0);
    c.closePath();
    c.lineWidth = 5;
    c.strokeStyle = '#171828';
    c.stroke();
    c.lineWidth = 3;
    c.strokeStyle = '#a77747';
    c.stroke();
    c.clip();
    c.drawImage(this.art.warden, -120, -120);
    c.restore();
    for (let y = oy / TILE; y < (oy + height) / TILE; y++) for (let x = ox / TILE; x < (ox + width) / TILE; x++) {
      const t = w.tile(x, y);
      const px = x * TILE, py = y * TILE;
      if (t === T.FortWallFace && !(x >= hall.x0 && x <= hall.x1 && y >= hall.y0 && y <= hall.y1)) {
        this.arch(c, x, y, TILE);
      }
      if (t === T.CragCracked || t === T.FortCracked) {
        const splits = [[6, 8, 7, 5, 6, 7, 10, 9, 8, 9, 7, 6, 6, 4, 3], [13, 12, 12, 11, 10, 9], [9, 10, 11, 11, 13, 14]];
        splits.forEach((line, i) => line.forEach((u, v) => {
          c.fillStyle = '#f2c579';
          c.fillRect(px + u, py + v + i * 4, 3, 1);
          c.fillStyle = '#110f22';
          c.fillRect(px + u, py + v + i * 4, 2, 1);
        }));
      }
      if (t === T.FortRubble || t === T.CragRubble) {
        for (let i = 0; i < 18; i++) {
          c.fillStyle = i % 2 ? '#443c4e' : '#b3ac9c';
          c.fillRect(px + Math.floor(hash(i, x) * 13), py + Math.floor(hash(i, y) * 15), 3, 2);
        }
      }
    }
    this.bridges(c);
    c.restore();
  }

  // The visible lower course and the recessed arch above it share the same alignment.
  arch(c: Paint, x: number, y: number, h: number): void {
    const outer = !this.world.indoor(x, y);
    const end = outer ? 120 : 64;
    c.drawImage(this.art.keep, (x % 20) * TILE, end - h, TILE, h, x * TILE, (y + 1) * TILE - h, TILE, h);
  }

  private bridges(c: Paint): void {
    const w = this.world;
    for (const o of w.objs) {
      if (o.def.type !== 'bridge') continue;
      const { x, y } = o;
      const left = !w.objAt(x - 1, y, 'bridge');
      const px = x * TILE, py = y * TILE;
      const down = w.tile(x, y) === T.Planks;
      const top = !w.objAt(x, y - 1, 'bridge'), bottom = !w.objAt(x, y + 1, 'bridge');
      const post = left ? px : px + 12;
      if (down) {
        for (let j = 0; j < 16; j += 4) {
          c.fillStyle = '#392332';
          c.fillRect(px, py + j, 16, 4);
          c.fillStyle = hash(y, j) > 0.5 ? '#b46638' : '#c88044';
          c.fillRect(px, py + j, 16, 3);
          c.fillStyle = '#ffbf69';
          c.fillRect(px, py + j, 16, 1);
          c.fillStyle = '#83402e';
          c.fillRect(px + Math.floor(hash(x, y + j) * 9), py + j + 2, 7, 1);
        }
        c.fillStyle = '#30233a';
        c.fillRect(post, py, 4, 16);
        c.fillStyle = '#8481a0';
        c.fillRect(post + 1, py, 2, 16);
        c.fillStyle = '#ffd876';
        for (const j of [1, 9]) c.fillRect(post + 1, py + j, 2, 2);
      } else if (bottom) {
        // The upright leaf sits against the far bank. Leave the gap open.
        c.fillStyle = '#21192d';
        c.fillRect(px, py, 16, 16);
        for (let j = 1; j < 16; j += 4) {
          c.fillStyle = '#874533';
          c.fillRect(px + j, py + 1, 3, 15);
          c.fillStyle = '#c57a40';
          c.fillRect(px + j, py + 1, 1, 15);
        }
        for (const j of [0, 11]) {
          c.fillStyle = '#252138';
          c.fillRect(px, py + j, 16, 4);
          c.fillStyle = '#b4b3bd';
          c.fillRect(px, py + j, 16, 1);
          c.fillStyle = '#ffb946';
          c.fillRect(px + 6, py + j + 1, 2, 2);
        }
      }
      if (top && !down) {
        // A slack chain and its brass clasp across the approach are readable
        // even when the far bank is outside the hero's sight.
        for (let i = 0; i < 16; i += 3) {
          const u = left ? px + i : px + 12 - i;
          const v = py - 6 + Math.round(Math.sin(i / 10) * 5);
          c.fillStyle = '#19182b';
          c.fillRect(u, v, 5, 4);
          c.fillStyle = i % 2 ? '#a5aec9' : '#656584';
          c.fillRect(u + 1, v + 1, 3, 2);
          c.fillStyle = '#262739';
          c.fillRect(u + 2, v + 2, 1, 1);
        }
        if (!left) {
          c.fillStyle = '#25172a';
          c.fillRect(px - 5, py - 5, 10, 9);
          c.fillStyle = '#ffc05b';
          c.fillRect(px - 4, py - 4, 8, 7);
          c.fillStyle = '#fff0a4';
          c.fillRect(px - 4, py - 4, 8, 1);
          c.fillStyle = '#651f29';
          c.fillRect(px - 2, py - 2, 4, 2);
          c.fillRect(px - 1, py, 2, 2);
        }
      }
      if (top || bottom) {
        const by = top ? py - 7 : py + 9;
        c.fillStyle = '#201c31';
        c.fillRect(post - 1, by, 6, 7);
        c.fillStyle = '#a66337';
        c.fillRect(post, by + 1, 4, 4);
        c.fillStyle = '#ffca6b';
        c.fillRect(post, by, 4, 2);
      }
    }
  }
}
