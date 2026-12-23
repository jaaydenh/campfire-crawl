import type Phaser from 'phaser';
import { clamp, treeShade } from '../art/woods/banks';
import { TILE } from '../types';
import { entDepth, type GameScene } from './scene';
import type { WeatherLayer } from './weather';

type Tree = { x: number; y: number; kind: keyof typeof CUT };
export type Walker = { x: number; y: number };
// Sprite bounds in the source strip, then the root pivot relative to the cutout.
const CUT = {
  young: [8, 18, 52, 70, 25, 67],
  split: [62, 0, 114, 88, 51, 85],
  willow: [178, 11, 90, 77, 32, 74],
  oak: [0, 0, 118, 118, 57, 106],
} as const;
const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];
const REACH = 27;
const PAD = 5;

/** One root, sorted at the feet just like the actors. Only the upper branches move.
 * Work on the small sprite in memory, never read pixels back from the game frame. */
export class WoodsTree {
  readonly x: number;
  readonly y: number;
  private tex: Phaser.Textures.CanvasTexture;
  private shadow = document.createElement('canvas');
  private foot: number;
  private img: Phaser.GameObjects.Image;
  private source: ImageData;
  private frame: ImageData;
  private swaying: Uint8ClampedArray;
  private pivot: number;
  private bend = NaN;
  private fading = false;
  private shake = 0;

  constructor(private scene: GameScene, tree: Tree) {
    const [u, v, width, height, foot, pivot] = CUT[tree.kind];
    this.x = (tree.x + 0.5) * TILE;
    this.y = (tree.y + 0.5) * TILE;
    this.pivot = pivot;
    this.foot = foot + PAD;
    const key = 'bough-' + tree.x + '-' + tree.y;
    this.tex = scene.textures.createCanvas(key, width + PAD * 2, height)!;
    const c = this.tex.context;
    const sheet = scene.textures.get(tree.kind === 'oak' ? 'woods-oak' : 'woods-trees').getSourceImage();
    c.drawImage(sheet as HTMLImageElement, u, v, width, height, PAD, 0, width, height);
    this.source = c.getImageData(0, 0, width + PAD * 2, height);
    const ink = this.source.data;
    this.frame = c.createImageData(this.source.width, height);
    this.swaying = new Uint8ClampedArray(ink.length);
    const shadow = this.frame.data;
    for (let i = 0; i < ink.length; i += 4) {
      const px = i / 4, x = px % this.source.width, y = Math.floor(px / this.source.width);
      ink[i + 3] = ink[i + 3] > 120 ? 255 : 0;
      if (!ink[i + 3] || y > pivot - 13) continue;
      const light = Math.sin(x * 0.22 + y * 0.13) + 0.65 * Math.cos(y * 0.36 - x * 0.11);
      shadow[i] = 6;
      shadow[i + 1] = 46;
      shadow[i + 2] = 57;
      shadow[i + 3] = light > 1.32 ? 66 : light > 0.75 ? 154 : 255;
    }
    this.shadow.width = this.source.width;
    this.shadow.height = height;
    this.shadow.getContext('2d')!.putImageData(this.frame, 0, 0);
    c.putImageData(this.source, 0, 0);
    this.tex.refresh();
    this.img = scene.add.image(this.x - foot - PAD, this.y + 5 - pivot, key).setOrigin(0).setDepth(entDepth(this.y));
    scene.localOnly.add(this.img);
  }

  paintShade(ground: CanvasRenderingContext2D): void {
    treeShade(ground, this.shadow, this.x, this.y + 5, this.foot);
  }

  rustle(): void {
    this.shake = this.scene.clock;
  }

  update(still: boolean, weather: WeatherLayer, walkers: Walker[], covered: Set<Walker>): void {
    const { x, y } = this.img;
    const { width, height, data } = this.source;
    const view = this.scene.cameras.main.worldView;
    if (x > view.right || x + width < view.x || y > view.bottom || y + height < view.y) return;
    const t = this.scene.clock;
    const age = t - this.shake;
    const hit = this.shake && age < 580 ? 3 * Math.sin(age * 0.034) * (1 - age / 580) : 0;
    const wind = 1.05 * Math.sin(t / 1220 + x) + weather.wave(this.x, this.y) * weather.force * 2.7;
    const bend = still ? 0 : Math.max(-PAD, Math.min(PAD, Math.round(2 * (hit + wind)) / 2));
    const offset = (row: number) => Math.round(bend * clamp((this.pivot - 14 - row) / (this.pivot - 18)));
    const out = this.frame.data;
    let fading = false;
    // Wind changes in half-pixel steps. Reuse that pose across all the frames of a walk.
    const changed = this.bend !== bend;
    if (changed) {
      this.bend = bend;
      this.swaying.fill(0);
      for (let row = 0; row < height; row++) {
        const shift = offset(row);
        const from = (row * width + PAD) * 4;
        this.swaying.set(data.subarray(from, from + (width - 2 * PAD) * 4), from + shift * 4);
      }
    }
    // Keep the silhouette intact until leaves actually touch the standing sprite.
    for (const p of walkers) {
      if (p.y >= this.y || p.x < x - 6 || p.x > x + width + 6 || p.y < y - 5) continue;
      const u = Math.round(p.x - x), v = Math.round(p.y - y) - 4;
      let overlap = 0;
      for (let j = Math.max(0, v - 6); j <= Math.min(height - 1, v + 7); j++) {
        for (let i = Math.max(0, u - 5); i <= Math.min(width - 1, u + 5); i++) {
          if (this.swaying[(j * width + i) * 4 + 3]) overlap++;
        }
      }
      if (!overlap) continue;
      if (!fading) out.set(this.swaying);
      fading = true;
      covered.add(p);
      const amount = Math.min(1, overlap / 58);
      for (let j = Math.max(0, v - REACH); j <= Math.min(this.pivot - 4, v + REACH); j++) {
        const trunk = clamp((this.pivot - 4 - j) / 14);
        for (let i = Math.max(0, u - REACH); i <= Math.min(width - 1, u + REACH); i++) {
          const k = (j * width + i) * 4 + 3;
          if (!out[k]) continue;
          const d2 = (i - u) ** 2 + (j - v) ** 2;
          const edge = clamp((REACH * REACH - d2) / 590);
          const dither = BAYER[(j & 3) * 4 + (i & 3)] / 16;
          // The clearest opening wins. Two nearby heroes never punch a brighter hole.
          const wash = amount * trunk * (0.65 * edge + (edge > dither ? 0.24 : 0));
          out[k] = Math.min(out[k], 255 * (1 - wash));
        }
      }
    }
    if (!fading && !this.fading && !changed) return;
    if (!fading) out.set(this.swaying);
    this.fading = fading;
    this.tex.context.putImageData(this.frame, 0, 0);
    this.tex.refresh();
  }

  destroy(): void {
    this.img.destroy();
    this.scene.textures.remove(this.tex.key);
  }
}
