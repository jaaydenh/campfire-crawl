import type Phaser from 'phaser';
import { D } from '../art/manifest';
import { CUT, type Prop } from '../art/hollow/props';
import { clamp } from '../art/hollow/terrain';
import { TILE } from '../types';
import { DEPTH, entDepth, type GameScene } from './scene';
import type { WeatherLayer } from './weather';

type Image = Phaser.GameObjects.Image;
export type Subject = { x: number; y: number };
const PAD = 4;

/** The foot sorts with the actors. The second frame contains only the tips
 * of this same sprite projecting into unexplored space above a known root.
 * Nothing cuts into the fog or samples the game framebuffer. */
export class GraveProp {
  private texture: Phaser.Textures.CanvasTexture;
  private image: Image;
  private tip: Image;
  private source: ImageData;
  private pose: ImageData;
  private bend = NaN;
  private fog = -1;
  private openings: Subject[] = [];
  private wind: boolean;
  private foot: number;
  private root: number;

  constructor(private scene: GameScene, p: Prop, yews: HTMLImageElement, stones: HTMLImageElement) {
    const [u, v, sw, sh, pivot] = CUT[p.kind];
    const h = Math.round(sh * p.width / sw), w = p.width + 2 * PAD;
    this.root = p.x * TILE + 8;
    this.foot = p.y * TILE + 8;
    const x = this.root - PAD - Math.round(p.width * (p.flip ? 1 - pivot / sw : pivot / sw));
    const y = this.foot + 7 - h;
    this.wind = sw > 48 && p.kind !== 'gate';
    const key = 'graves-' + p.x + '-' + p.y + '-' + p.kind;
    const tex = this.texture = scene.textures.createCanvas(key, w, h * 2)!;
    const c = tex.context;
    c.imageSmoothingEnabled = false;
    c.save();
    if (p.flip) { c.translate(w, 0); c.scale(-1, 1); }
    c.drawImage(sw > 48 ? yews : stones, u, v, sw, sh, PAD, 0, p.width, h);
    c.restore();
    if (p.x === 11 && p.y === 100) {
      const wreath = scene.textures.getFrame('detail', D.Wreath);
      c.drawImage(wreath.source.image as HTMLCanvasElement, wreath.cutX, wreath.cutY, TILE, TILE, this.root - x - 8, h - 22, TILE, TILE);
    }
    this.source = c.getImageData(0, 0, w, h);
    this.pose = c.createImageData(w, h * 2);
    const ink = this.source.data;
    for (let i = 3; i < ink.length; i += 4) ink[i] = ink[i] < 100 ? 0 : 255;
    if (p.kind === 'gate') {
      // The two small amber lights are set into the gateposts. Keep their
      // light on the wood so it cannot look like a lamp's playable radius.
      for (const post of [PAD + 25, PAD + 100]) {
        for (let j = -12; j <= 12; j++) for (let i = -12; i <= 12; i++) {
          const k = ((h - 30 + j) * w + post + i) * 4;
          const glow = 1 / (1 + (i * i + j * j) / 10);
          ink[k] += 188 * glow;
          ink[k + 1] += 107 * glow;
          ink[k + 2] += 37 * glow;
        }
      }
    }
    tex.add('body', 0, 0, 0, w, h);
    tex.add('tip', 0, 0, h, w, h);
    this.image = scene.add.image(x, y, key, 'body').setOrigin(0).setDepth(entDepth(this.foot));
    this.tip = scene.add.image(x, y, key, 'tip').setOrigin(0).setDepth(DEPTH.fog + this.foot / 4096);
    scene.localOnly.add(this.image).add(this.tip);
  }

  update(subjects: Subject[], eye: Subject | undefined, weather: WeatherLayer, still: boolean): boolean {
    const s = this.scene, w = s.world;
    const { x, y } = this.image;
    const { data: ink, width, height } = this.source;
    const bend = still || !this.wind ? 0 : Math.round(
      Math.sin(s.clock / 1220 + this.root) + 2.5 * weather.force * weather.wave(this.root, this.foot));
    // Work only inside this sprite. A bare branch with a gap over the
    // hero's head keeps its silhouette, even inside the bounding box.
    const holes: Subject[] = [];
    let covered = false;
    const shift = (j: number) => Math.max(-PAD, Math.min(PAD, Math.round(bend * clamp(1 - (j + 7) / height))));
    for (const p of subjects) {
      if (p.y > this.foot || p.y < y - 6 || p.x < x - 6 || p.x > x + width + 6) continue;
      const u = Math.round(p.x - x), v = Math.round(p.y - y) - 4;
      let overlap = 0;
      for (let j = Math.max(0, v - 7); j < Math.min(v + 8, height); j++) {
        const left = u - shift(j);
        for (let i = Math.max(0, left - 6); i < Math.min(left + 7, width); i++) {
          if (ink[(j * width + i) * 4 + 3]) overlap++;
        }
      }
      if (!overlap) continue;
      if (p === eye) covered = true;
      holes.push({ x: u, y: v });
    }
    if (this.bend === bend && this.fog === s.fogVersion && holes.length === this.openings.length
      && holes.every((p, i) => p.x === this.openings[i].x && p.y === this.openings[i].y)) return covered;
    this.openings = holes;
    this.bend = bend;
    this.fog = s.fogVersion;
    const out = this.pose.data;
    out.fill(0);
    for (let j = 0; j < height; j++) {
      const start = (j * width + PAD) * 4;
      out.set(ink.subarray(start, start + (width - PAD * 2) * 4), start + shift(j) * 4);
    }
    for (const { x: u, y: v } of holes) {
      for (let j = Math.max(0, v - 23); j < Math.min(v + 24, height); j++) {
        for (let i = Math.max(0, u - 23); i < Math.min(u + 24, width); i++) {
          const k = (j * width + i) * 4 + 3;
          const d2 = (u - i) ** 2 + (v - j) ** 2;
          const edge = clamp((d2 - 90) / 400);
          // Overlapping openings take the clearer alpha, never multiply it.
          out[k] = Math.min(out[k], 22 + Math.round(8 * edge) * 30);
        }
      }
    }
    const known = (tx: number, ty: number) => w.inside(tx, ty) ? w.explored[w.idx(tx, ty)] : 0;
    for (let j = 0; j < height; j++) for (let i = 0; i < width; i++) {
      const k = (j * width + i) * 4;
      if (!out[k + 3]) continue;
      const a = (x + i - 8) / TILE, b = (y + j - 8) / TILE;
      const tx = Math.floor(a), ty = Math.floor(b), dx = a - tx, dy = b - ty;
      const mask = (known(tx, ty) * (1 - dx) + known(tx + 1, ty) * dx) * (1 - dy)
        + (known(tx, ty + 1) * (1 - dx) + known(tx + 1, ty + 1) * dx) * dy;
      const tip = k + ink.length;
      out[tip] = out[k] * 0.66;
      out[tip + 1] = out[k + 1] * 0.78;
      out[tip + 2] = out[k + 2] * 0.94;
      out[tip + 3] = out[k + 3] * clamp(1.4 * (1 - mask));
    }
    this.texture.context.putImageData(this.pose, 0, 0);
    this.texture.refresh();
    return covered;
  }

  destroy(): void {
    this.image.destroy();
    this.tip.destroy();
    this.scene.textures.remove(this.texture.key);
  }
}
