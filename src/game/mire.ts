// Map-local rendering. The host and each guest paint from their own view,
// including the host's tile changes, without adding scenery to snapshots.
import type Phaser from 'phaser';
import { HERO, T } from '../art/manifest';
import { HERO_COLORS } from '../art/palette';
import { clamp, inSanctum, loadMarsh, oval, type Pen } from '../art/mire/atlas';
import { facade } from '../art/mire/banks';
import { Terrain } from '../art/mire/terrain';
import { waterlight } from '../art/mire/waterlight';
import { G, profileOf, run } from '../core';
import { MAX_VIEW_H, MAX_VIEW_W, TILE } from '../types';
import { plant, type Overhang, type Point } from './mire-props';
import { DEPTH, type GameScene } from './scene';
import type { Obj } from './world';

const SPAN = 10;
const SIZE = SPAN * TILE;
type Layer = { texture: Phaser.Textures.CanvasTexture; image: Phaser.GameObjects.Image; dirty: boolean };

// Join opposite edges with a short cross-fade. The silhouettes stay upright
// and still in world space as the camera follows the party.
function mistPattern(img: HTMLImageElement): CanvasPattern {
  const canvas = document.createElement('canvas');
  const width = canvas.width = img.width - 32;
  canvas.height = img.height;
  const height = img.height - 32;
  const c = canvas.getContext('2d')!;
  c.drawImage(img, 0, 0);
  for (let i = 0; i < 32; i++) {
    c.globalAlpha = 1 - i / 32;
    c.drawImage(img, width + i, 0, 1, img.height, i, 0, 1, img.height);
  }
  for (let i = 0; i < 32; i++) {
    c.globalAlpha = 1 - i / 32;
    c.drawImage(canvas, 0, height + i, width, 1, 0, i, width, 1);
  }
  const repeat = document.createElement('canvas');
  repeat.width = width;
  repeat.height = height;
  repeat.getContext('2d')!.drawImage(canvas, 0, 0);
  const p = c.createPattern(repeat, 'repeat')!;
  p.setTransform(new DOMMatrix().translate(-24, 88).scale(1.5));
  return p;
}

export class Mire {
  private mask = document.createElement('canvas');
  private lower?: CanvasPattern;
  private upper?: CanvasPattern;
  private art = loadMarsh();
  private ground?: Terrain;
  private patches = new Map<string, Layer>();
  private props: Overhang[] = [];
  private replaced = new Set<Obj>();
  private rims: Phaser.GameObjects.Image[] = [];
  private light?: Layer;
  private last = -Infinity;

  constructor(private scene: GameScene) {}

  // A stationary camera still needs new fringes when a walker moves behind a prop.
  fogDirty = false;

  private layer(key: string, x: number, y: number, width: number, height: number, depth: number): Layer {
    const s = this.scene;
    const texture = s.textures.createCanvas(key, width, height)!;
    const image = s.add.image(x, y, key).setOrigin(0).setDepth(depth);
    s.localOnly.add(image);
    return { texture, image, dirty: true };
  }

  invalidate(x: number, y: number): void {
    // A whole channel may change in one tick. Repaint each affected patch
    // once, after the last tile has changed, including banks across a seam.
    for (const p of this.patches.values()) {
      const dx = x - p.image.x / TILE, dy = y - p.image.y / TILE;
      if (dx >= -2 && dx < SPAN + 2 && dy >= -2 && dy < SPAN + 3) p.dirty = true;
    }
    if (this.light) this.light.dirty = true;
  }

  private terrain(view: Phaser.Geom.Rectangle): void {
    const w = this.scene.world;
    for (let y = Math.max(0, Math.floor((view.y - TILE) / SIZE) * SIZE); y < Math.min(w.h * TILE, view.bottom + TILE); y += SIZE) {
      for (let x = Math.max(0, Math.floor((view.x - TILE) / SIZE) * SIZE); x < Math.min(w.w * TILE, view.right + TILE); x += SIZE) {
        const key = 'mire-ground-' + x + '-' + y;
        let p = this.patches.get(key);
        if (!p) {
          p = this.layer(key, x, y, SIZE, SIZE, 0.2);
          this.patches.set(key, p);
        }
        if (!p.dirty) continue;
        const c = p.texture.context;
        this.ground!.paint(c, x / TILE, y / TILE);
        for (const o of this.props) {
          if (o.x < x - 35 || o.x > x + SIZE + 35 || o.y < y - 20 || o.y > y + SIZE + 20) continue;
          const size = o.kind === 'totem' || o.kind === 'statue' ? 9 : 20;
          oval(c, o.x - x, o.y - y + 4, size, 6, '#0a0d2755');
          oval(c, o.x - x, o.y - y + 5, size - 3, 4, '#100c2390');
        }
        p.texture.refresh();
        p.dirty = false;
      }
    }
  }

  private overhangs(): void {
    const s = this.scene, w = s.world;
    const heroes = s.heroes.filter(h => !h.dead && h.spr.visible);
    const walkers: Point[] = [...heroes];
    for (const m of s.mons) if (!m.dead && m.spr.visible) walkers.push(m);
    if (G.role === 'guest') walkers.push(...s.net?.bodies() ?? []);
    for (const p of s.picks) if (p.spr.visible) walkers.push(p);
    for (const item of run().ground) if (w.visible[w.idx(Math.floor(item.x / TILE), Math.floor(item.y / TILE))]) walkers.push(item);
    for (const o of w.objs) {
      if (this.replaced.has(o)) {
        s.objSpr.get(o)?.setVisible(false);
        continue;
      }
      if (!o.exists || o.open || o.def.type === 'secret' || o.def.type === 'hidden' || !w.visible[w.idx(o.x, o.y)]) continue;
      walkers.push({ x: o.x * TILE + 8, y: o.y * TILE + 8 });
      if (o.def.merchant) walkers.push({ x: o.x * TILE + 24, y: o.y * TILE + 8 });
    }
    const covered = new Set<Point>();
    for (const prop of this.props) if (prop.update(walkers, covered)) this.fogDirty = true;
    // Same per-frame silhouette as the ordinary local player marker. Put it
    // underneath that marker so its damage and invulnerability flashes win.
    let n = 0;
    for (const h of heroes) {
      if (!covered.has(h)) continue;
      const p = profileOf(s.rh(h));
      const look = p.cosmetics?.style ? 4 : p.cosmetics ? 0 : p.color;
      if (!this.rims[n]) {
        this.rims[n] = s.add.image(0, 0, 'heroRim', 0).setDisplayOrigin(9, 1 + 16 * 0.7).setDepth(DEPTH.fx - 2.1);
        s.localOnly.add(this.rims[n]);
      }
      this.rims[n++].setFrame(look * HERO.FRAMES + Number(h.spr.frame.name))
        .setFlipX(h.spr.flipX).setPosition(h.spr.x, h.spr.y)
        .setTint(parseInt(HERO_COLORS[p.color].slice(1), 16)).setVisible(true);
    }
    for (; n < this.rims.length; n++) this.rims[n].setVisible(false);
  }

  update(still: boolean): void {
    const s = this.scene;
    if (!this.ground) {
      if (!Object.values(this.art).every(i => i.complete && i.naturalWidth)) return;
      this.ground = new Terrain(s.world, this.art);
      this.lower = mistPattern(this.art.depths);
      this.upper = mistPattern(this.art.veil);
      this.props = plant(s, this.art, this.replaced);
      this.fogDirty = true;
      this.light = this.layer('mire-waterlight', 0, 0, MAX_VIEW_W + 64, MAX_VIEW_H + 64, 1.5);
    }
    const view = s.cameras.main.worldView;
    this.terrain(view);
    this.overhangs();
    const { image, texture, dirty } = this.light!;
    const left = Math.floor(view.centerX - texture.width / 2), top = Math.floor(view.centerY - texture.height / 2);
    if (!dirty && s.clock >= this.last && s.clock - this.last < 65 && Math.abs(left - image.x) < 25 && Math.abs(top - image.y) < 25) return;
    this.last = s.clock;
    this.light!.dirty = false;
    image.setPosition(left, top);
    const c = texture.context;
    c.clearRect(0, 0, texture.width, texture.height);
    c.save();
    c.translate(-left, -top);
    waterlight(c, s.world, left, top, still ? 0 : s.clock / 1000);
    c.restore();
    texture.refresh();
  }

  // Source-atop can only colour the existing fog. Its alpha, line of sight
  // and exploration remain entirely the FogField's, even at a hidden door.
  paintFog(c: Pen, pixels: ImageData, x: number, y: number): void {
    this.fogDirty = false;
    const mask = this.mask;
    if (mask.width !== pixels.width || mask.height !== pixels.height) {
      mask.width = pixels.width;
      mask.height = pixels.height;
    }
    mask.getContext('2d')!.putImageData(pixels, 0, 0);
    c.save();
    c.imageSmoothingEnabled = false;
    c.globalCompositeOperation = 'copy';
    c.drawImage(mask, 0, 0, c.canvas.width, c.canvas.height);
    if (this.ground) {
      const { eye, world } = this.scene;
      // The only descent is the flight of steps below the village.
      const indoor = eye ? clamp((eye.y / TILE - 48) / 6) : 0;
      c.globalCompositeOperation = 'source-atop';
      c.translate(-x, -y);
      if (indoor < 1) {
        c.globalAlpha = 0.65 * (1 - indoor);
        c.fillStyle = this.upper!;
        c.fillRect(x, y, c.canvas.width, c.canvas.height);
      }
      if (indoor) {
        c.globalAlpha = 0.42 * indoor;
        c.fillStyle = this.lower!;
        c.fillRect(x, y, c.canvas.width, c.canvas.height);
        c.globalAlpha = 0.8;
        for (let ty = y / TILE; ty <= (y + c.canvas.height) / TILE + 1; ty++) {
          for (let tx = x / TILE; tx < (x + c.canvas.width) / TILE; tx++) {
            if (world.tile(tx, ty) !== T.TempleWallFace || !world.visible[world.idx(tx, ty)]) continue;
            if (inSanctum(tx, ty)) continue;
            facade(c, this.art, world, tx, ty);
          }
        }
      }
      for (const p of this.props) p.fringe(c);
    }
    c.restore();
  }

  destroy(): void {
    for (const p of this.props) p.destroy();
    for (const rim of this.rims) rim.destroy();
    const layers = [...this.patches.values()];
    if (this.light) layers.push(this.light);
    for (const layer of layers) {
      layer.image.destroy();
      this.scene.textures.remove(layer.texture.key);
    }
  }
}
