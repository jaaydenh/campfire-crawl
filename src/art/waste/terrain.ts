import { T, sheetCols } from '../manifest';
import { TILE } from '../../types';
import type { World } from '../../game/world';
import { MIRROR, wallKind } from '../../world/mapdef';
import { SIDE, oval, type Atlas, type Pen } from './atlas';

const clamp = (a: number) => Math.max(0, Math.min(1, a));
export function hash(x: number, y: number): number {
  const h = Math.imul(x, 73856093) ^ Math.imul(y, 19349663);
  return Math.imul(h ^ (h >>> 13), 0x5bd1e995) >>> 0;
}
const wave = (x: number) => Math.sin(x * 0.083) + 0.5 * Math.sin(x * 0.22) + 0.35 * Math.cos(x * 0.49);
// Fold material at the edges and shift the grain in world space. A seam in
// the canvas cache must never become a seam in the paving.
function fold(x: number): number {
  const t = (Math.floor(x) % (SIDE * 2) + SIDE * 2) % (SIDE * 2);
  return t < SIDE ? t : SIDE * 2 - 1 - t;
}
function sample(x: number, y: number): number {
  return (fold(y) * SIDE + fold(x)) * 4;
}
function field(mask: Uint8Array, i: number, stride: number, u: number, v: number): number {
  return (mask[i] * (1 - u) + mask[i + 1] * u) * (1 - v)
    + (mask[i + stride] * (1 - u) + mask[i + stride + 1] * u) * v;
}

export class Terrain {
  constructor(private w: World, private art: Atlas, private tiles: HTMLCanvasElement) {}

  // Only change the colour of the existing veil. Unexplored ground is still
  // opaque, painted with windblown dunes or stone independent of what's there.
  mist(pixels: ImageData, left: number, top: number, scale: number): void {
    const { width, height, data } = pixels;
    const { distance, rock } = this.art;
    const dunes = distance.data;
    for (let j = 0; j < height; j++) {
      const y = top + j * scale;
      const drift = 9 * Math.sin(y * 0.035) + 17 * Math.cos(y * 0.013);
      const row = (y / scale + distance.height) % distance.height;
      for (let i = 0; i < width; i++) {
        const k = (j * width + i) * 4;
        if (!data[k + 3]) continue;
        const x = left + i * scale;
        const night = clamp((x / TILE - 104) / 6);
        const a = (data[k + 3] / 255) ** 3;
        const d = (row * distance.width + (x / scale + distance.width) % distance.width) * 4;
        const r = sample(x * 0.93 + drift, y * 0.92 + x * 0.08);
        data[k] += a * ((1 - night) * (dunes[d] * 0.78 - 28) + night * rock[r] * 0.45);
        data[k + 1] += a * ((1 - night) * (dunes[d + 1] * 0.75 - 4) + night * rock[r + 1] * 0.5);
        data[k + 2] += a * ((1 - night) * (dunes[d + 2] * 0.55 + 9) + night * rock[r + 2] * 0.53);
      }
    }
  }

  paint(c: Pen, left: number, top: number): void {
    const { w, art } = this;
    const size = c.canvas.width;
    const stride = size / TILE + 2;
    const wall = new Uint8Array(stride * stride);
    const pit = wall.slice(), glaze = wall.slice(), road = wall.slice(), tomb = wall.slice();
    for (let i = 0; i < wall.length; i++) {
      const x = left + i % stride - 1, y = top + Math.floor(i / stride) - 1;
      const t = w.tile(x, y);
      const kind = wallKind(t);
      wall[i] = +!!kind;
      tomb[i] = +(kind === MIRROR || w.indoor(x, y));
      pit[i] = +w.pit(x, y);
      glaze[i] = +(t === T.Glaze);
      road[i] = +(t === T.Road);
    }

    const pixels = c.createImageData(size, size);
    const ink = pixels.data;
    const dx = Array.from({ length: size }, (_, i) => wave(left * TILE + i));
    for (let j = 0; j < size; j++) {
      const y = top * TILE + j;
      const dy = wave(y);
      for (let k = 0; k < size; k++) {
        const x = left * TILE + k;
        const grain = (hash(x, y) % 67) / 67 - 0.5;
        const tx = (k + 8.5) / TILE, ty = (j + 8.5) / TILE;
        const i = Math.floor(ty) * stride + Math.floor(tx);
        const u = tx % 1, v = ty % 1;
        const inside = field(tomb, i, stride, u, v) >= 0.5;
        const wobble = 0.084 * (dx[k] + dy + grain);
        const edge = field(wall, i, stride, u, v);
        const ridge = edge + wobble * 0.62;
        const hole = field(pit, i, stride, u, v);
        const wet = field(glaze, i, stride, u, v) + wobble;
        const path = field(road, i, stride, u, v) + wobble;
        const p = (j * size + k) * 4;
        const q = sample(x + dy * 1.5 + y * 0.17, y + dx[k] * 0.95);
        let red = 0, green = 0, blue = 0, light = 1;
        let source: Uint8ClampedArray;
        let at = q;
        if (hole > (inside ? 0.5 : 0.5 - wobble * 0.42)) {
          // A broken far lip gives way to vertical fluting, then empty dark.
          const drop = y % TILE;
          const farLip = v >= 0.5 && pit[i] * (1 - u) + pit[i + 1] * u < 0.5;
          source = art.rock;
          at = sample(x, y * 0.35);
          light = farLip ? (1 - drop / 11) * (inside ? 1.1 : 1.75) : 0.12;
          red = 6; green = 3; blue = 16;
          if (!inside && hole < 0.7 + wobble) {
            source = art.glass;
            at = sample(x * 2, y * 1.7);
            light = hole < 0.56 ? 0.48 : 0.19;
            red = 42; blue = 48;
          }
        } else if (inside) {
          if (edge >= 0.5) {
            source = art.rock;
            // The side and south walls catch a thin, polished return of blue.
            if (edge < 0.57) {
              red = 105 + grain * 32; green = 66; blue = 16;
            } else if (edge < 0.87) {
              light = 0.6;
              const slant = (x + y * 2) % 37;
              const reflected = (slant < 6 || slant === 9 ? 1.4 : 0.55) * (1.5 - edge);
              red = 44 * reflected; green = 88 * reflected; blue = 128 * reflected;
            }
          } else {
            source = art.floor;
            at = sample(x * 1.12 + y * 0.34, y * 1.09 - x * 0.15);
            light = 1.04 - 1.44 * edge - hole;
            // Traces of brass a little way in from a wall. Leave the central
            // floor dark for shots, the reflected hero and the mirror line.
            if (edge > 0.15 && edge < 0.22 && grain > -0.32) {
              red = 105 + 42 * grain; green = 65 + 25 * grain; blue = 20;
            }
            if (hole > 0.4) { red = 108; green = 125; blue = 129; }
          }
        } else if (ridge > 0.49) {
          // A continuous band of cut glass breaks through the dune face. Show
          // more on its steep south slope, almost none along the back lip.
          const slope = (wall[i] - wall[i + stride]) * (1 - u) + (wall[i + 1] - wall[i + stride + 1]) * u;
          const crest = 0.86 + 0.14 * slope + 0.08 * dx[k];
          if (ridge < crest) {
            source = art.glass;
            at = sample(1.62 * x + y * 0.32, 1.55 * y + dx[k] * 2);
            light = ridge < 0.57 ? 0.34 : 0.79 + 0.25 * dx[k];
            if (ridge > crest - 0.062) { red = 93; green = 82; blue = 66; }
          } else {
            source = art.dune;
            light = ridge < crest + 0.055 ? 1.24 : 0.87;
          }
        } else if (wet > 0.41 && edge < 0.38) {
          // Flat, clear glaze: sand seen through it, with the sky lying in
          // long streaks. A much paler value than the standing shards.
          source = art.glass;
          at = sample(x * 1.12 + y * 0.52, y * 1.86);
          const streak = (x + y * 1.42 + dx[k]) % 43;
          const shine = streak < 3 || streak > 37 ? 33 : 0;
          light = 0.36;
          red = 111 + shine; green = 134 + shine; blue = 121 + shine;
          if (wet < 0.5) { red += 63; green += 44; blue += 42; }
        } else {
          source = art.sand;
          if (path > 0.28 && edge < 0.36) {
            source = art.road;
            at = sample(x * 1.65 + dy * 1.6, y * 1.78 + dx[k]);
            const drift = clamp((0.58 - path) * 3 + grain * 0.39);
            light = 0.95 - drift;
            red = art.sand[q] * drift; green = art.sand[q + 1] * drift; blue = art.sand[q + 2] * drift;
          }
          if (hole > 0.32 + wobble * 0.38) {
            source = art.road;
            light = hole > 0.43 ? 0.64 : 1.08;
          }
        }
        const shade = !inside && ridge <= 0.49 && hole < 0.4 ? clamp(edge * 1.38) : 0;
        ink[p] = (source[at] * light + red) * (1 - shade) + 66 * shade;
        ink[p + 1] = (source[at + 1] * light + green) * (1 - shade) + 33 * shade;
        ink[p + 2] = (source[at + 2] * light + blue) * (1 - shade) + 65 * shade;
        ink[p + 3] = 255;
      }
    }
    c.putImageData(pixels, 0, 0);
    c.save();
    c.imageSmoothingEnabled = false;
    c.translate(-left * TILE, -top * TILE);
    this.details(c, left, top, size / TILE);
    c.restore();
  }

  private details(c: Pen, left: number, top: number, span: number): void {
    const { w, art } = this;
    const { arena } = w.def.boss;
    const cx = (arena.x0 + arena.x1 + 1) / 2, cy = (arena.y0 + arena.y1 + 1) / 2;
    // Processional inlays, from buried fragments in the sun court to the
    // complete dial centred on the Regent's two axes of reflection.
    const dial = (x: number, y: number, radius: number, strength: number) => {
      const r = radius / TILE;
      if (x + r < left || x - r > left + span || y + r < top || y - r > top + span) return;
      c.save();
      c.translate(x * TILE, y * TILE);
      c.globalAlpha = strength;
      c.beginPath();
      c.arc(0, 0, radius * 0.96, 0, 2 * Math.PI);
      c.clip();
      c.drawImage(art.mosaic, -radius, -radius, radius * 2, radius * 2);
      c.restore();
    };
    dial(62, 54.5, 51, 0.17);
    dial(116.5, 98.5, 44, 0.5);
    dial(136.5, 99.5, 98, 0.38);
    dial(158.5, 18.5, 51, 0.46);
    dial(cx, cy, 126, 0.64);

    for (let y = top - 2; y < top + span + 2; y++) for (let x = left - 2; x < left + span + 2; x++) {
      const t = w.tile(x, y);
      const px = x * TILE, py = y * TILE;
      const seed = hash(x, y);
      if (t === T.MirrorWallFace) {
        const pane = (x + y) % 6;
        const below = w.tile(x, y + 1);
        if (below === T.MirrorFloor || below === T.MirrorFloor2 || below === T.MirrorFloor3) {
          c.save();
          c.translate(px, py + TILE);
          c.scale(1, -1);
          c.globalAlpha = 0.2;
          c.drawImage(art.arcade, pane * 32, 0, 32, 190, 0, 0, TILE, 13);
          c.restore();
        }
        if (w.tile(x, y - 1) === T.MirrorWall) {
          c.drawImage(art.arcade, pane * 32, 0, 32, 190, px, py - TILE, TILE, TILE * 2);
        } else {
          c.drawImage(art.arcade, pane * 32, 0, 32, 190, px, py, TILE, TILE);
        }
        c.fillStyle = '#03051e69';
        c.fillRect(px, py + 16, TILE, 3);
      }
      if (t === T.Grit2 || t === T.Grit3 || t === T.MirrorFloor3) {
        // Wind rows of chips, brightest at their broken ends.
        const core = px + 3 + seed % 10, row = py + 3 + (seed >> 8 & 7);
        for (let j = 0; j < seed % 6 + 2; j++) {
          const n = hash(core, row + j);
          const u = core + n % 11 - 5, v = row + (n >> 6 & 3) - 2;
          c.fillStyle = t === T.MirrorFloor3 ? '#07071ba0' : '#a74c377a';
          c.fillRect(u, v + 1, 2, 1);
          c.fillStyle = t === T.MirrorFloor3 ? '#bb99797d' : j === 1 ? '#6fb9b8' : '#fff2b0';
          c.fillRect(u + 1, v, 1 + n % 2, 1);
        }
      }
      // Retain the authored crack, rubble and lowered bridge at their
      // exact, mutable tile positions, including in a guest's copy.
      if (t === T.GlassCracked || t === T.MirrorCracked || t === T.GlassRubble || t === T.MirrorRubble || t === T.Planks) {
        const cols = sheetCols('tiles');
        c.drawImage(this.tiles, t % cols * TILE, Math.floor(t / cols) * TILE, TILE, TILE, px, py, TILE, TILE);
      }
    }

    for (const { x, y, type, twin } of w.def.objects) {
      if (x < left - 2 || x > left + span + 1 || y < top - 2 || y > top + span + 1) continue;
      const u = x * TILE + 8, v = y * TILE + 8;
      if (type === 'lens' || type === 'mirror' || type === 'seal' || type === 'glass') {
        const cool = type === 'glass' || type === 'mirror';
        oval(c, u, v + 6, 10, 4, '#160f2692');
        oval(c, u, v + 5, 8, 3, cool ? '#6aa6bf' : '#ab7640');
        oval(c, u, v + 5, 7, 2, '#222338');
      } else if (type === 'plate' && twin) {
        oval(c, u, v, 12, 8, '#151428ad');
        oval(c, u, v, 10, 7, '#70cddd');
        oval(c, u, v, 9, 6, '#293259');
        for (const offset of [-11, 11]) {
          c.fillStyle = '#d3ffff';
          c.fillRect(u + offset, v - 2, 1, 5);
          c.fillRect(u + offset - 1, v, 3, 1);
        }
      } else if (type === 'campfire') {
        oval(c, u, v + 4, 16, 7, '#25152760');
        oval(c, u, v + 4, 12, 5, '#2f182979');
        for (let a = 0; a < Math.PI * 2; a += Math.PI / 6) {
          const sx = u + Math.round(Math.cos(a) * 12), sy = v + 4 + Math.round(Math.sin(a) * 6);
          oval(c, sx, sy, 2, 2, '#271c30');
          oval(c, sx, sy - 1, 2, 1, '#835556');
          c.fillStyle = '#ebb17d';
          c.fillRect(sx - 1, sy - 2, 2, 1);
        }
      }
    }
  }
}
