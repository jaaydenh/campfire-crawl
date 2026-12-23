// Still water shows what stands over it: heroes, monsters, lamps and fires, and the trees and reeds on its bank, each
// drawn again upside down from its feet, faint, and wavering. Mood, not rules, and each screen draws its own.
//
// A reflection is the thing's own picture cut into thin strips, so that each strip can slide a pixel to one side
// and back. All of them are drawn straight on the terrain and under the scenery laid over it, so a bank hides the
// part of a reflection that falls behind it, and only where the terrain is water.
import Phaser from 'phaser';
import { M, MIRROR_H, O, SHEETS, T } from '../art/manifest';
import { inCrossing } from '../data/crossing';
import { TILE } from '../types';
import { TREES, treeTopAt } from '../world/dress';
import { DEPTH, type GameScene } from './scene';
import type { World } from './world';

type Img = Phaser.GameObjects.Image;

/** Water that shows a reflection. A raft covers its own tile. */
const GLASS = new Set<number>([T.Water, T.Bog, T.Bog2, T.Murk, T.Flood, T.Puddle, T.Pool, T.Shoal, T.Sea]);
/** What grows or lies on a bank, other than trees, and its picture in sheet 'mirror'. */
const BANKSIDE = new Map<number, number>([[T.Reeds, M.Reeds], [T.Bush, M.Bush], [T.Rock, M.Rock]]);
/** Sheets of things that lie flat or float: everything else stands on the ground, and is mirrored. */
const FLAT = new Set<string>(['tiles', 'detail', 'canopy', 'shade', 'mirror', 'boughs', 'fx', 'swing', 'icons', 'digits', 'skiff']);
const STANDING = new Set<string>(Object.keys(SHEETS).filter((k) => !FLAT.has(k)));
/** Fires: their reflections are brighter, and keep their own colours. */
const FIRES = new Set<number>([O.CampfireOn0, O.CampfireOn1, O.BrazierOn0, O.BrazierOn1, O.LampOn0, O.LampOn1]);

/** On the terrain, under the fringes, the shadows and everything that stands. */
const MIRROR_DEPTH = 0.5;
/** Whatever stands, stands below this: treetops and effects are drawn from here up. */
const OVERHEAD = 40;
/** How many rows of a picture go in one strip. */
const STRIP = 3;
/** How strong a reflection is at the feet, how much of that is lost by its far end, and the colour the water gives it. */
const ALPHA = 0.62;
const FIRE_ALPHA = 0.8;
const FADE = 0.5;
const TINT = 0xd0e0f8;
/** The rows under a sprite's feet that are empty or outline. */
const SOLE = 1;
/** How long one waver takes, in ms, and how far (in pixels) a strip can slide. */
const WAVER_MS = 380;
const WAVER = 1.4;

interface Bank {
  frame: number;
  x: number;
  foot: number;
  seed: number;
}

export class Reflections {
  private world: World | null = null;
  private box: Phaser.GameObjects.Container | null = null;
  private shape: Phaser.GameObjects.Graphics | null = null;
  private pool: Img[] = [];
  private used = 0;
  /** The trees and reeds in view that stand over water, and the corner tile of the view they were found for. */
  private banks: Bank[] = [];
  private at = { x: NaN, y: NaN, zoom: 1 };
  /** True while there is any water in view at all. */
  private wet = false;

  constructor(private scene: GameScene) {}

  build(world: World): void {
    this.clear();
    const s = this.scene;
    this.world = world;
    this.shape = s.make.graphics({}, false);
    this.box = s.add.container(0, 0).setDepth(MIRROR_DEPTH).setVisible(false);
    this.box.setMask(this.shape.createGeometryMask());
    s.localOnly.add(this.box);
  }

  /** Call when a tile's terrain has changed: the water may have risen, or a tree come down. */
  dirty(): void {
    this.at.x = NaN;
  }

  private glass(px: number, py: number): boolean {
    return GLASS.has(this.world!.tile(Math.floor(px / TILE), Math.floor(py / TILE)));
  }

  /** Finds the water in view, which is all a reflection may be drawn on, and what stands on its banks. */
  private survey(x0: number, y0: number): void {
    const w = this.world!;
    const g = this.shape!;
    const cam = this.scene.cameras.main;
    this.at = { x: x0, y: y0, zoom: cam.zoom };
    this.banks = [];
    this.wet = false;
    g.clear().fillStyle(0xffffff);
    const x1 = x0 + Math.ceil(cam.displayWidth / TILE);
    const y1 = y0 + Math.ceil(cam.displayHeight / TILE);
    // a tree two tiles above the view still reaches down into it
    for (let y = y0 - 2; y <= y1; y++) {
      let from = -1;
      for (let x = x0 - 1; x <= x1 + 1; x++) {
        const t = w.tile(x, y);
        const wet = x <= x1 && GLASS.has(t);
        if (wet && from < 0) from = x;
        if (!wet && from >= 0) {
          g.fillRect(from * TILE, y * TILE, (x - from) * TILE, TILE);
          this.wet = true;
          from = -1;
        }
        if (w.def.id === 'map1' && inCrossing(x, y)) continue; // painted cliff and bridge posts
        const frame = TREES.has(t) ? treeTopAt(t, x, y) : (BANKSIDE.get(t) ?? -1);
        // a tree's roots reach the bottom of its tile; reeds, a bush and a boulder stop a little short of it
        if (frame >= 0 && GLASS.has(w.tile(x, y + 1))) this.banks.push({ frame, x: x * TILE + TILE / 2, foot: (y + 1) * TILE - (TREES.has(t) ? 0 : 2), seed: (x * 31 + y * 17) % 97 });
      }
    }
  }

  /**
   * Lays one reflection, from the pool, starting at strip `n`. The picture is frame `frame` of sheet `key`, `fw` by
   * `fh` with `sole` empty rows under its feet; its feet are on the line `foot`, `x` is where its own origin `ox` is.
   */
  private lay(n: number, key: string, frame: string | number, x: number, foot: number, fw: number, fh: number, sole: number, ox: number, sx: number, sy: number, flip: boolean, alpha: number, tint: number, seed: number, still: boolean): number {
    const s = this.scene;
    const rows = fh - sole;
    const count = Math.ceil(rows / STRIP);
    for (let k = 0; k < count; k++, n++) {
      let img = this.pool[n];
      if (!img) {
        img = this.pool[n] = s.make.image({ key, frame }, false);
        this.box!.add(img);
      }
      if (img.texture.key !== key || img.frame.name !== frame) img.setTexture(key, frame);
      const r1 = rows - k * STRIP;
      const r0 = Math.max(0, r1 - STRIP);
      // further from the feet a strip wavers more: the one at the feet does not move at all
      const slide = still ? 0 : Math.round(Math.sin(s.clock / WAVER_MS + k * 1.1 + seed) * Math.min(WAVER, k * 0.45));
      // Drawn upside down from the line of the feet: row `r` of the picture lies `rows - 1 - r` rows below it.
      img.setOrigin(ox, 0).setScale(sx, -sy).setFlipX(flip).setCrop(0, r0, fw, r1 - r0).setPosition(x + slide, foot + rows * sy).setTint(tint).setAlpha(alpha * (1 - (FADE * k) / Math.max(1, count - 1))).setVisible(true);
    }
    return n;
  }

  update(still: boolean): void {
    const w = this.world;
    const box = this.box;
    if (!w || !box) return;
    const s = this.scene;
    const cam = s.cameras.main;
    const x0 = Math.floor(cam.worldView.x / TILE);
    const y0 = Math.floor(cam.worldView.y / TILE);
    if (x0 !== this.at.x || y0 !== this.at.y || cam.zoom !== this.at.zoom) this.survey(x0, y0);
    let n = 0;
    if (this.wet) {
      for (const b of this.banks) n = this.lay(n, 'mirror', b.frame, b.x, b.foot, TILE, MIRROR_H, 0, 0.5, 1, 1, false, ALPHA, TINT, b.seed, still);
      for (const o of s.children.list) {
        if (o.type !== 'Image') continue;
        const im = o as Img;
        if (!im.visible || !im.active || im.depth < DEPTH.ent || im.depth >= OVERHEAD || (!STANDING.has(im.texture.key) && !im.texture.key.startsWith('outfit'))) continue;
        // not what is fading out, squashed flat or thrown spinning
        if (im.alpha < 0.3 || im.scaleY < 0.3 || Math.abs(im.rotation) > 0.7) continue;
        if (im.x < cam.worldView.x - TILE || im.x > cam.worldView.right + TILE || im.y < cam.worldView.y - TILE * 3 || im.y > cam.worldView.bottom + TILE) continue;
        const fw = im.frame.width;
        const fh = im.frame.height;
        const foot = Math.round(im.y + (1 - im.originY) * fh * im.scaleY) - SOLE;
        const reach = (fh - SOLE) * im.scaleY;
        // only if some of it would fall on water
        if (!this.glass(im.x, foot + 2) && !this.glass(im.x, foot + reach / 2) && !this.glass(im.x, foot + reach - 1)) continue;
        const fire = (im.texture.key === 'objects' || im.texture.key === 'woodsObjects') && FIRES.has(Number(im.frame.name));
        n = this.lay(n, im.texture.key, im.frame.name, im.x, foot, fw, fh, SOLE, im.originX, Math.abs(im.scaleX), im.scaleY, im.flipX !== im.scaleX < 0, (fire ? FIRE_ALPHA : ALPHA) * im.alpha, fire ? 0xffffff : TINT, (im.x * 0.37) % 7, still);
      }
    }
    for (let i = n; i < this.used; i++) this.pool[i].setVisible(false);
    this.used = n;
    box.setVisible(n > 0);
  }

  clear(): void {
    this.box?.destroy(true);
    this.shape?.destroy();
    this.box = null;
    this.shape = null;
    this.pool = [];
    this.used = 0;
    this.banks = [];
    this.world = null;
    this.dirty();
  }
}
