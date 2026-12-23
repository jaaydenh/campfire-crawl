// Tall silhouettes have a solid foot in the existing map. Only their upper
// parts can cover the road. The local screen owns the cutaway and the rim.
import type Phaser from 'phaser';
import { O, T } from '../art/manifest';
import { oval, type Atlas, type Pen, type Prop } from '../art/waste/atlas';
import { hash } from '../art/waste/terrain';
import { TILE } from '../types';
import { DEPTH, entDepth, type GameScene } from './scene';

export type Walker = { x: number; y: number };

// These rise out of the *north* bank, into the haze above the explored edge.
// Coordinates are feet, in tiles. The glass road, windward hollows, the
// broken wheel in the court and finally the intact winged sun over the gate.
const BANKS: [Prop, number, number, number][] = [
  ['arch', 13, 11, 64], ['aloe', 9, 13, 28], ['ledge', 17, 11, 42],
  ['bones', 22.5, 18, 34], ['aloe', 27, 17, 26],
  ['wheel', 33, 11, 45], ['ledge', 40, 11, 39], ['rubble', 47, 17, 24],
  ['aloe', 51, 14, 32], ['shard', 55, 14, 29], ['bones', 65, 22, 46],
  ['needle', 53, 31, 27], ['arch', 54.5, 31, 51], ['aloe', 62, 31, 38], ['ledge', 64, 32, 34],
  ['bones', 39, 36, 55], ['needle', 47, 36, 22],
  ['wheel', 57, 49, 54], ['ledge', 65, 49, 50], ['aloe', 78, 48, 34],
  ['shard', 55, 65, 25], ['bones', 61, 65, 49], ['ledge', 68, 66, 42],
  ['rubble', 35, 69, 29], ['aloe', 41, 69, 30], ['arch', 23, 72, 59],
  ['ledge', 33.5, 92, 33], ['needle', 41, 97, 25], ['aloe', 46, 107, 32],
  ['bones', 58, 92, 43], ['wheel', 66, 95, 43], ['ledge', 80, 98, 36],
  ['rubble', 90, 98, 29], ['veil', 96, 94, 20], ['sentinel', 99, 94, 31],
  ['veil', 129, 73, 19], ['sun', 136, 73, 68], ['veil', 143, 73, 19],
  ['sentinel', 171, 62, 26], ['sentinel', 183, 62, 26],
  ['sentinel', 172, 7, 30],
  ['sun', 177.5, 7, 78], ['sentinel', 183, 7, 30],
];

export function landmarks(s: GameScene, a: Atlas): WasteProp[] {
  const props: WasteProp[] = [];
  const w = s.world;
  const { arena } = w.def.boss;
  const put = (name: Prop, x: number, y: number, width: number, anchor?: number) => {
    props.push(new WasteProp(s, a.props[name], name, x, y, width, anchor));
  };
  for (const [name, x, y, width] of BANKS) put(name, x, y, width, w.idx(Math.floor(x), y));
  // The facade and the lock come into view together along the narrow road.
  put('gate', 108, 98, 66, w.idx(108, 99));
  for (let y = 0; y < w.h; y++) for (let x = 0; x < w.w; x++) {
    if (w.tile(x, y) === T.Spire) {
      const seed = hash(x, y);
      put(seed & 256 ? 'shard' : 'needle', x, y, 19 + seed % 8);
    }
    // Find the paired faces at the foot of each of the four mirror pillars.
    if (x >= arena.x0 && x < arena.x1 && y >= arena.y0 && y <= arena.y1
      && w.tile(x, y) === T.MirrorWallFace && w.tile(x + 1, y) === T.MirrorWallFace) {
      put('column', x + 0.5, y, 33);
    }
  }
  for (const o of w.objs) {
    if (o.def.frame === O.Obelisk) put('banner', o.x, o.y, 36);
  }
  return props;
}

export class WasteProp {
  private image: Phaser.GameObjects.Image;
  private texture: Phaser.Textures.CanvasTexture;
  private cutaway?: { ink: ImageData; frame: ImageData; source: HTMLCanvasElement };
  private faded = false;
  private x: number;
  private y: number;

  constructor(private s: GameScene, source: HTMLCanvasElement, private name: Prop,
    x: number, y: number, width: number, private anchor?: number) {
    this.x = x * TILE + 8;
    this.y = y * TILE + 8;
    const bank = anchor !== undefined;
    const height = name === 'column' ? 52 : Math.round(width * source.height / source.width);
    const key = 'waste-' + name + '-' + x + '-' + y;
    const ox = this.x - Math.round(width * (name === 'banner' ? 0.32 : 0.5));
    const oy = this.y + (bank ? 3 : 8) - height;
    const tex = this.texture = s.textures.createCanvas(key, width, height)!;
    const c = tex.context;
    c.imageSmoothingEnabled = false;
    if (bank && name === 'arch' && x > 30) c.setTransform(-1, 0, 0, 1, width, 0);
    c.drawImage(source, 0, 0, width, height);
    c.resetTransform();
    // The silhouettes along the skyline may extend into opaque fog. Never
    // place them over a path, an object, a cracked face or a hidden slab.
    if (bank) {
      for (let ty = Math.floor(oy / TILE); ty * TILE < oy + height; ty++) {
        for (let tx = Math.floor(ox / TILE); tx * TILE < ox + width; tx++) {
          const t = s.world.tile(tx, ty);
          if ((t !== T.GlassWall && t !== T.GlassWallFace && t !== T.MirrorWall && t !== T.MirrorWallFace)
            || s.world.objAt(tx, ty)) c.clearRect(tx * TILE - ox, ty * TILE - oy, TILE, TILE);
        }
      }
    } else {
      this.cutaway = { ink: c.getImageData(0, 0, width, height), frame: c.createImageData(width, height), source };
    }
    tex.refresh();
    this.image = s.add.image(ox, oy, key).setOrigin(0).setVisible(false)
      .setDepth(bank ? DEPTH.fog + 0.1 : entDepth(this.y) + 0.001);
    s.localOnly.add(this.image);
  }

  shade(c: Pen): void {
    if (!this.cutaway) return;
    const { x, y } = this;
    const column = this.name === 'column';
    const r = column ? 18 : 10;
    oval(c, x + 3, y + 7, r + 3, 5, '#210e244a');
    oval(c, x, y + 6, r, 4, '#130f3099');
    c.save();
    c.translate(x, y + 8);
    c.globalAlpha = column ? 0.28 : 0.13;
    c.transform(1, 0, -0.12, -0.54, 0, 0);
    c.drawImage(this.cutaway.source, this.image.x - x, -this.image.height, this.image.width, this.image.height);
    c.restore();
  }

  update(walkers: Walker[], covered: Set<Walker>): void {
    const { x, y, width, height } = this.image;
    const view = this.s.cameras.main.worldView;
    if (x + width < view.x - TILE || y + height < view.y - TILE || x > view.right + TILE || y > view.bottom + TILE) return;
    if (this.anchor !== undefined) {
      this.image.setVisible(!!this.s.world.explored[this.anchor]).setTint(this.s.world.visible[this.anchor] ? 0xffffff : 0x766893);
      return;
    }
    this.image.setVisible(true);
    const { ink, frame } = this.cutaway!;
    const { data } = ink;
    const out = frame.data;
    let fade = false;
    for (const p of walkers) {
      if (p.y > this.y || p.x < x - 7 || p.x > x + width + 7 || p.y < y - 6) continue;
      const u = Math.round(p.x - x), v = Math.round(p.y - y) - 4;
      let overlap = 0;
      for (let j = Math.max(0, v - 7); j <= Math.min(height - 1, v + 8); j++) {
        for (let i = Math.max(0, u - 6); i <= Math.min(width - 1, u + 6); i++) {
          if (data[(j * width + i) * 4 + 3]) overlap++;
        }
      }
      if (!overlap) continue;
      covered.add(p);
      if (!fade) out.set(data);
      fade = true;
      const amount = Math.min(1, overlap / 39);
      // Keep a solid foot. Where openings overlap use the clearer one,
      // independent of which player the camera is following.
      for (let j = Math.max(0, v - 19); j <= Math.min(height - 5, v + 19); j++) {
        for (let i = Math.max(0, u - 19); i <= Math.min(width - 1, u + 19); i++) {
          const d2 = (i - u) ** 2 + (j - v) ** 2;
          const edge = Math.max(0, Math.min(1, (361 - d2) / 243));
          const k = (j * width + i) * 4 + 3;
          out[k] = Math.min(out[k], 255 * (1 - 0.9 * edge * amount));
        }
      }
    }
    if (!fade && !this.faded) return;
    this.texture.context.putImageData(fade ? frame : ink, 0, 0);
    this.texture.refresh();
    this.faded = fade;
  }

  destroy(): void {
    this.image.destroy();
    this.s.textures.remove(this.texture.key);
  }
}
