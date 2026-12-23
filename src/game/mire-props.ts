import type Phaser from 'phaser';
import { D, O, T } from '../art/manifest';
import { clamp, oval, prop, thicket, type Art, type Pen } from '../art/mire/atlas';
import { G } from '../core';
import { TILE } from '../types';
import { entDepth, type GameScene } from './scene';
import type { Obj } from './world';

export type Point = { x: number; y: number };
type Kind = 'willow' | 'snag' | 'twins' | 'mangrove' | 'hut' | 'lodge' | 'totem' | 'boat' | 'stump' | 'statue' | 'pillar' | 'niche';
type Placement = [x: number, y: number, kind: Kind, width: number, flip?: boolean];

// Feet, in tile coordinates. Leave gaps for the little beaches, offshoots,
// and the three different entrances hidden in the outcrops.
const TREES: Placement[] = [
  [7, 12, 'willow', 105], [13, 11, 'snag', 74, true], [18, 10, 'twins', 83],
  [6, 18, 'mangrove', 74, true], [11, 21, 'twins', 75], [17, 19, 'willow', 104, true],
  [23, 14, 'snag', 91], [24, 18, 'mangrove', 55, true], [30, 16, 'twins', 86],
  [32, 25, 'snag', 83], [25, 28, 'willow', 70, true], [30, 29, 'mangrove', 70],
  [22, 34, 'twins', 85], [31, 34, 'willow', 96, true],
  [35, 17, 'snag', 67], [38, 27, 'willow', 72, true], [46, 17, 'mangrove', 74],
  [50, 23, 'twins', 69], [52, 18, 'willow', 83], [60, 15, 'snag', 94],
  [61, 24, 'mangrove', 70], [66, 18, 'twins', 96], [66, 22, 'snag', 87],
  [78, 8, 'snag', 102, true], [86, 8, 'twins', 90], [98, 15, 'willow', 107, true],
  [98, 26, 'snag', 95], [102, 17, 'mangrove', 62, true], [109, 23, 'willow', 75],
  [114, 13, 'twins', 99], [119, 21, 'snag', 72], [124, 16, 'mangrove', 77],
  [127, 24, 'willow', 63, true], [132, 20, 'twins', 86], [139, 20, 'snag', 77],
  [130, 32, 'snag', 86], [136, 36, 'mangrove', 82, true], [148, 31, 'willow', 76],
  [146, 19, 'snag', 72], [149, 13, 'twins', 79], [158, 9, 'willow', 78, true],
  [156, 16, 'mangrove', 83], [142, 38, 'willow', 78], [138, 43, 'snag', 80, true],
  [143, 46, 'twins', 95], [137, 49, 'willow', 85, true],
];
const FURNITURE: Partial<Record<O, [Kind, number]>> = {
  [O.Hut]: ['hut', 54], [O.Boat]: ['boat', 36], [O.Statue]: ['statue', 37],
  [O.Totem]: ['totem', 33], [O.Stump]: ['stump', 31],
};
const frame = { hut: 0, lodge: 1, totem: 2, boat: 3, stump: 6, statue: 7, pillar: 8 };
const tree = { willow: 0, snag: 1, twins: 2, mangrove: 3 };
const pivot = [0.22, 0.73, 0.46, 0.28];

export function plant(s: GameScene, art: Art, replaced: Set<Obj>): Overhang[] {
  const w = s.world;
  const places = TREES.filter(([x, y]) => thicket(w.tile(x, y)));
  for (const o of w.objs) {
    // Only static, solid decorations. The moving ferry, bell and storm
    // cache still use their own sprites on both sides of a connection.
    if (o.def.type !== 'decor' || !o.def.solid || o.def.frame === undefined) continue;
    const f = FURNITURE[o.def.frame];
    if (!f) continue;
    replaced.add(o);
    if (o.def.frame === O.Hut && (o.x === 144 || o.x === 152)) places.push([o.x, o.y, 'lodge', o.x === 144 ? 53 : 62]);
    else places.push([o.x, o.y, ...f, o.x === 142 || o.x === 146]);
  }
  places.push([139, 50, 'pillar', 28], [141, 50, 'pillar', 28, true]);
  for (const x of [8, 18]) for (const y of [98, 108]) places.push([x + 0.5, y + 1, 'pillar', 49]);
  for (const [x, y] of [[136, 54], [144, 54], [135, 66], [147, 66], [101, 72], [80, 67],
    [91, 67], [48, 73], [55, 96], [65, 96], [13, 92]]) {
    if (w.tile(x, y) === T.TempleWallFace) places.push([x, y, 'niche', 48]);
  }
  return places.map((place, index) => new Overhang(s, art, place, index));
}

// A pinprick of fire on the cutout itself, so the windows fade with the
// walls and a lamp caught in the branches vanishes with its tree.
function ember(c: Pen, x: number, y: number, lamp = false): void {
  if (lamp) {
    c.fillStyle = '#251327';
    c.fillRect(x, y - 15, 1, 12);
    c.fillRect(x - 3, y - 4, 7, 9);
    c.fillRect(x - 4, y - 3, 9, 2);
    c.fillStyle = '#a0451b';
    c.fillRect(x - 2, y - 2, 5, 6);
  }
  for (let r = 12; r > 0; r -= 2) oval(c, x, y, r, r, '#ff6e0a22');
  oval(c, x, y, 2, 2, '#ffab20');
  c.fillStyle = '#fff4a0';
  c.fillRect(x - 1, y - 1, 3, 2);
  c.fillRect(x, y - 2, 1, 4);
}

// One cutout per rooted object, sorted by its foot. Keep an untouched copy
// and only upload a new frame while the cutout actually overlaps something.
export class Overhang {
  readonly x: number;
  readonly y: number;
  readonly i: number;
  readonly kind: Kind;
  private img: Phaser.GameObjects.Image;
  private tex: Phaser.Textures.CanvasTexture;
  private source: ImageData;
  private frame: ImageData;
  private faded = false;

  constructor(private s: GameScene, art: Art, [tx, ty, kind, width, flip]: Placement, index: number) {
    this.kind = kind;
    this.x = tx * TILE + 8;
    this.y = ty * TILE + 8;
    this.i = s.world.idx(Math.floor(tx), ty);
    const height = kind in tree ? Math.round(width * 2 / 3) : width;
    this.tex = s.textures.createCanvas('mire-prop-' + index, width, height)!;
    const c = this.tex.context;
    c.save();
    c.imageSmoothingEnabled = false;
    if (flip) { c.translate(width, 0); c.scale(-1, 1); }
    let foot = 0.5;
    if (kind === 'niche') c.drawImage(art.temple, 0, 0, 96, 96, 0, 0, width, height);
    else if (kind in tree) {
      const n = tree[kind as keyof typeof tree];
      foot = pivot[n];
      c.drawImage(art.willows, n % 2 * 120, (n >> 1) * 80, 120, 80, 0, 0, width, height);
    } else prop(c, art, frame[kind as keyof typeof frame], width >> 1, height, width);
    if (kind === 'niche') ember(c, 24, 29);
    if (kind === 'pillar') ember(c, Math.round(width * 0.45), Math.round(height * 0.49));
    if (kind === 'hut') { ember(c, 18, 31); ember(c, 39, 31); }
    if (kind === 'lodge') {
      ember(c, Math.round(width * 0.34), Math.round(height * 0.63));
      ember(c, Math.round(width * 0.6), Math.round(height * 0.63));
    }
    if (kind === 'willow' && (tx === 7 || tx === 98 || tx === 148)) {
      ember(c, Math.round(width * 0.68), Math.round(height * 0.73), true);
    }
    c.restore();
    if (tx === 13 && ty === 11) {
      // Keep the ferryman's original net hanging on the fork of the snag.
      const net = s.textures.getFrame('detail', D.FishingNet);
      c.drawImage(G.art.detail, net.cutX, net.cutY, TILE, TILE, 19, height - 22, TILE, TILE);
    }
    this.source = c.getImageData(0, 0, width, height);
    this.frame = c.createImageData(width, height);
    this.tex.refresh();
    const x = this.x - Math.round((flip ? 1 - foot : foot) * width);
    this.img = s.add.image(x, this.y + 8 - height, this.tex.key).setOrigin(0).setDepth(entDepth(this.y));
    s.localOnly.add(this.img);
  }

  /** Returns whether the fringe drawn into the fog needs repainting. */
  update(walkers: Point[], covered: Set<Point>): boolean {
    const { x, y, width, height } = this.img;
    const view = this.s.cameras.main.worldView;
    const show = !!this.s.world.explored[this.i] && x < view.right + TILE && x + width > view.x - TILE &&
      y < view.bottom + TILE && y + height > view.y - TILE;
    const changed = this.img.visible !== show;
    this.img.setVisible(show);
    if (!show) return changed;
    const ink = this.source.data, out = this.frame.data;
    let fading = false;
    for (const p of walkers) {
      if (p.y >= this.y || p.x < x - 7 || p.x > x + width + 7 || p.y < y - 4) continue;
      const u = Math.round(p.x - x), v = Math.round(p.y - y) - 4;
      let overlap = 0;
      for (let j = Math.max(0, v - 7); j <= Math.min(height - 1, v + 7); j++) {
        for (let i = Math.max(0, u - 6); i <= Math.min(width - 1, u + 6); i++) {
          if (ink[(j * width + i) * 4 + 3] > 80) overlap++;
        }
      }
      if (!overlap) continue;
      if (!fading) out.set(ink);
      fading = true;
      covered.add(p);
      const strength = Math.min(1, overlap / 28);
      for (let j = Math.max(0, v - 19); j <= Math.min(height - 1, v + 19); j++) {
        for (let i = Math.max(0, u - 19); i <= Math.min(width - 1, u + 19); i++) {
          const k = (j * width + i) * 4 + 3;
          if (!out[k]) continue;
          const d = (i - u) ** 2 + (j - v) ** 2;
          const fade = clamp((360 - d) / 244) * strength;
          out[k] = Math.min(out[k], 255 * (1 - fade * (0.9 + ((i + j) % 2 ? 0.06 : 0))));
        }
      }
    }
    if (!fading && !this.faded) return changed;
    this.tex.context.putImageData(fading ? this.frame : this.source, 0, 0);
    this.tex.refresh();
    this.faded = fading;
    return true;
  }

  // Show the crown of a visible tree against the mist, even when the ground
  // beyond it is unknown. No part of the terrain under it is sampled.
  fringe(c: Pen): void {
    if (!this.img.visible) return;
    c.globalAlpha = this.s.world.visible[this.i] ? 0.9 : 0.22;
    c.drawImage(this.tex.canvas, this.img.x, this.img.y);
  }

  destroy(): void {
    this.img.destroy();
    this.s.textures.remove(this.tex.key);
  }
}
