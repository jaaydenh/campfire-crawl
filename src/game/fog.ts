// Local, world-anchored fog. The simulation owns both sight grids. Painting never writes to either.
import type Phaser from 'phaser';
import { TILE, VIEW_H, VIEW_W } from '../types';
import { WIDE_ZOOM } from './view';
import type { World } from './world';
import type { GameScene } from './scene';

const SCALE = 2;
const N = TILE / SCALE;
// sized for the view as it is now: the fog grows and shrinks with the window
const cols = (): number => Math.ceil(VIEW_W / WIDE_ZOOM / TILE) + 6;
const rows = (): number => Math.ceil(VIEW_H / WIDE_ZOOM / TILE) + 6;
const PEEL = 480;
const clamp = (x: number) => Math.max(0, Math.min(1, x));
const smooth = (k: number) => k * k * (3 - 2 * k);
const mix = (a: number, b: number, t: number) => a + (b - a) * t;

/** Sample the ground art once, before the scene starts. The cool grey veil keeps some
 * of its luminance so familiar paths still have contrast after their colours fade. */
export function groundLight(tiles: HTMLCanvasElement): Uint8Array {
  const out = new Uint8Array(tiles.width * tiles.height / (SCALE * SCALE));
  const pixels = tiles.getContext('2d')!.getImageData(0, 0, tiles.width, tiles.height).data;
  for (let y = 0; y < tiles.height; y += SCALE) for (let x = 0; x < tiles.width; x += SCALE) {
    const tile = Math.floor(y / TILE) * (tiles.width / TILE) + Math.floor(x / TILE);
    let light = 0;
    for (let j = 0; j < SCALE; j++) for (let i = 0; i < SCALE; i++) {
      const p = ((y + j) * tiles.width + x + i) * 4;
      light += (pixels[p] + 2 * pixels[p + 1] + pixels[p + 2]) / 4;
    }
    out[tile * N * N + (y % TILE) / SCALE * N + (x % TILE) / SCALE] = light / (SCALE * SCALE);
  }
  return out;
}

// Blur each mask separately. A bend between two known tiles can be softly lit,
// while no amount of light can make a tile outside the explored grid transparent.
function soften(src: Uint8Array, w: World, x: number, y: number): number {
  if (!w.inside(x, y)) return 0;
  const i = w.idx(x, y), d = w.w;
  if (x === 0 || y === 0 || x === d - 1 || y === w.h - 1) return src[i];
  const sides = src[i - 1] + src[i + 1] + src[i - d] + src[i + d];
  const corners = src[i - d - 1] + src[i - d + 1] + src[i + d - 1] + src[i + d + 1];
  return (12 * src[i] + 2 * sides + corners) / 24;
}

// Feather inward from unknown ground. An edge is clear only if both tiles are
// explored, and a corner only if all four are. The tile centre stays readable.
function edgeFog(explored: Uint8Array, j: number, side: number, next: number, u: number, v: number): number {
  if (!explored[j]) return 1;
  const across = explored[side], along = explored[j + next];
  const corner = across && along && explored[side + next];
  if (corner) return 0;
  const fx = smooth(2 * Math.abs(u)), fy = smooth(2 * Math.abs(v));
  return 1 - mix(mix(1, across, fx), mix(along, corner, fx), fy);
}

export class FogField {
  private previous: Uint8Array;
  private opened: Float64Array;
  private eye = -1;
  private explored = new Uint8Array(0);
  private known = new Float32Array(0);
  private sight = new Float32Array(0);
  private wisps = new Float32Array(0);
  private fires: World['objs'];

  constructor(private w: World, private light: Uint8Array) {
    this.previous = new Uint8Array(w.visible.length);
    this.opened = new Float64Array(w.visible.length).fill(-Infinity);
    this.fires = w.objs.filter(o => o.def.type === 'campfire' || o.def.type === 'brazier');
  }

  /** Only newly visible ground trails wisps. A cut to a different hero is immediate. */
  observe(eye: number, now: number): void {
    const seen = this.w.visible;
    if (eye !== this.eye) this.opened.fill(-Infinity);
    else for (let i = 0; i < seen.length; i++) if (seen[i] && !this.previous[i]) this.opened[i] = now;
    this.previous.set(seen);
    this.eye = eye;
  }

  /** Tile-aligned patch, eight samples per tile. Unknown pixels stay opaque even at a moving edge. */
  paint(out: Uint8ClampedArray, width: number, x0: number, y0: number, now: number, still: boolean, checkpoint: number): void {
    const w = this.w;
    const t = still ? 0 : now / 1000;
    const drift = now / PEEL * 0.55;
    const height = out.length / (4 * width);
    const stride = width / N + 2;
    const size = stride * (height / N + 2);
    if (this.known.length !== size) {
      this.explored = new Uint8Array(size);
      this.known = new Float32Array(size);
      this.sight = new Float32Array(size);
      this.wisps = new Float32Array(size);
    }
    const { explored, known, sight, wisps } = this;
    for (let j = 0; j < known.length; j++) {
      const x = x0 + j % stride - 1, y = y0 + Math.floor(j / stride) - 1;
      known[j] = soften(w.explored, w, x, y);
      sight[j] = soften(w.visible, w, x, y);
      const i = w.idx(x, y);
      explored[j] = w.inside(x, y) ? w.explored[i] : 0;
      wisps[j] = !still && explored[j] && w.visible[i] ? 1 - clamp((now - this.opened[i]) / PEEL) : 0;
    }
    for (let y = 0; y < height; y++) {
      const ty = y0 + Math.floor(y / N);
      const v = (y % N + 0.5) / N - 0.5;
      const next = Math.sign(v) * stride;
      const fy = Math.abs(v);
      const wy = ty + v;
      for (let x = 0; x < width; x += N) {
        const tx = x0 + x / N;
        const i = w.idx(tx, ty);
        const j = (ty - y0 + 1) * stride + x / N + 1;
        const here = explored[j];
        const mid = mix(known[j], known[j + next], fy);
        const lit = mix(sight[j], sight[j + next], fy);
        const strength = mix(wisps[j], wisps[j + next], fy);
        const base = w.tiles[i] * N * N + (y % N) * N;
        for (let k = 0; k < N; k++) {
          const p = (y * width + x + k) * 4;
          const u = (k + 0.5) / N - 0.5;
          const wx = tx + u;
          const side = j + Math.sign(u);
          const cover = mix(mid, mix(known[side], known[side + next], fy), Math.abs(u));
          const seen = mix(lit, mix(sight[side], sight[side + next], fy), Math.abs(u));
          const wisp = mix(strength, mix(wisps[side], wisps[side + next], fy), Math.abs(u));
          if (cover === 0 || (seen === 1 && wisp === 0)) {
            out[p] = 9;
            out[p + 1] = 8;
            out[p + 2] = 22;
            out[p + 3] = cover === 0 ? 255 : 0;
            continue;
          }
          // Broad drifting lobes broken up by small, wind-swept curls.
          const wave = Math.sin(wx * 2.3 + wy * 1.7 + t * 1.1) + 0.6 * Math.sin(wy * 5.4 - wx * 3.2 - t * 0.8);
          const curl = Math.sin(wy * 10 + wx * 2 + wave * 2 + t);
          const noise = seen === 1 ? 0 : wave * 0.08 + curl * 0.04;
          // Let the wind move the feather without changing either endpoint.
          const feather = edgeFog(explored, j, side, next, u, v);
          const edge = feather + 2 * noise * feather * (1 - feather);
          const fade = smooth(clamp((0.95 - cover + noise * 0.74) / 0.42));
          const memory = smooth(clamp(1 - seen + noise * 0.65));
          // Even a lone visible tile at the end of a narrow passage must have a readable centre.
          const cap = here && w.visible[i] ? 0.3 + 3.5 * (u * u + v * v) : 1;
          const veil = mix(Math.min(mix(0.68 * memory, 1, fade), cap), 1, edge);
          // Neighbours can open at different times. Blend their strengths but keep one drifting wave.
          const trail = wisp * (0.55 + 0.42 * Math.sin(12 * (wy + drift) + wave * 3 + wx * 3));
          const grey = here ? (12 + this.light[base + k] * 0.24) * memory : 0;
          const rim = clamp(1 - Math.abs(cover - 0.52 + noise) * 2.2);
          const mist = rim * (13 + 4 * wave) + (grey + 56 * trail) * (1 - fade) * (1 - edge);
          out[p] = 9 + mist;
          out[p + 1] = 8 + mist * 1.12;
          out[p + 2] = 22 + mist * 1.12;
          out[p + 3] = 255 * (veil + (1 - veil) * 0.55 * trail);
        }
      }
    }
    // Put the ember in the fog itself. No hole is cut in the mask, even beside a hidden room.
    for (const o of this.fires) {
      const i = w.idx(o.x, o.y);
      if (!w.explored[i] || w.visible[i] || !(o.def.type === 'campfire' ? o.def.index! <= checkpoint : o.lit)) continue;
      const cx = (o.x - x0 + 0.5) * N, cy = (o.y - y0 + 0.5) * N - 2;
      const r = N * (1.5 + 0.09 * Math.sin(t * 3 + o.x));
      for (let y = Math.max(0, Math.floor(cy - r)); y < Math.min(height, cy + r); y++) {
        for (let x = Math.max(0, Math.floor(cx - r)); x < Math.min(width, cx + r); x++) {
          const dx = x0 + Math.floor(x / N), dy = y0 + Math.floor(y / N);
          if (!w.inside(dx, dy) || !w.explored[w.idx(dx, dy)]) continue;
          const heat = clamp(1 - Math.hypot(x - cx, y - cy) / r) ** 3;
          const p = (y * width + x) * 4;
          out[p] += heat * 232;
          out[p + 1] += heat * 120;
          out[p + 2] += heat * 28;
        }
      }
    }
  }
}

/** Keep a small border beyond the widest camera, including during a shake or a spectator pan. */
export class Fog {
  private field: FogField;
  private tex: Phaser.Textures.CanvasTexture;
  private image: Phaser.GameObjects.Image;
  private pixels: ImageData;
  // The Mire composites native-pixel branches into the fog after sampling
  // the same sight grid as every other map.
  private resolution: number;
  private dirty = true;
  private last = -Infinity;
  private still = false;
  private checkpoint = -1;

  constructor(private scene: GameScene, light: Uint8Array, depth: number) {
    this.field = new FogField(scene.world, light);
    this.resolution = scene.scenery.mire ? SCALE : 1;
    this.tex = scene.textures.createCanvas('fog', cols() * N * this.resolution, rows() * N * this.resolution)!;
    this.pixels = this.tex.context.createImageData(cols() * N, rows() * N);
    this.image = scene.add.image(0, 0, 'fog').setOrigin(0).setScale(SCALE / this.resolution).setDepth(depth);
    scene.localOnly.add(this.image);
  }

  observe(eye: number): void {
    this.field.observe(eye, this.scene.clock);
    this.dirty = true;
  }

  /** Follows the window: a view that grew or shrank since the last paint gets fog of its own size. */
  private resize(): void {
    const w = cols() * N;
    const h = rows() * N;
    if (this.pixels.width === w && this.pixels.height === h) return;
    this.tex.setSize(w * this.resolution, h * this.resolution);
    this.pixels = this.tex.context.createImageData(w, h);
    this.image.setSizeToFrame();
    this.dirty = true;
  }

  paint(still: boolean, checkpoint: number): void {
    this.resize();
    const cam = this.scene.cameras.main;
    const x = Math.floor((cam.scrollX + VIEW_W / 2) / TILE) - Math.floor(cols() / 2);
    const y = Math.floor((cam.scrollY + VIEW_H / 2) / TILE) - Math.floor(rows() / 2);
    const now = this.scene.clock;
    const pass = this.scene.scenery.stormwatch;
    const art = this.scene.scenery.fogArt;
    if (art?.fogDirty) this.dirty = true;
    if (!this.dirty && this.image.visible === !pass && this.still === still && this.checkpoint === checkpoint && this.image.x === x * TILE && this.image.y === y * TILE && (still || now - this.last < 70)) {
      pass?.follow(this.tex.canvas, SCALE);
      return;
    }
    this.still = still;
    this.checkpoint = checkpoint;
    this.last = now;
    this.dirty = false;
    this.image.setPosition(x * TILE, y * TILE);
    this.field.paint(this.pixels.data, this.pixels.width, x, y, now, still, checkpoint);
    if (art) art.paintFog(this.tex.context, this.pixels, x * TILE, y * TILE, SCALE);
    else this.tex.context.putImageData(this.pixels, 0, 0);
    this.image.setVisible(!pass);
    if (pass) pass.backdrop(this.tex.canvas, x * TILE, y * TILE, SCALE);
    else this.tex.refresh();
  }

  destroy(): void {
    this.image.destroy();
    this.scene.textures.remove('fog');
  }
}
