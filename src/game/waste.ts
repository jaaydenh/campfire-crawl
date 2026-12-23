import type Phaser from 'phaser';
import { O, T } from '../art/manifest';
import { loadAtlas } from '../art/waste/atlas';
import { Terrain, hash } from '../art/waste/terrain';
import { HERO_COLORS } from '../art/palette';
import { G, profileOf, run } from '../core';
import { TILE } from '../types';
import { DEPTH, type GameScene } from './scene';
import { landmarks, type Walker, type WasteProp } from './waste-props';

const SPAN = 12;
const SIZE = SPAN * TILE;
type Patch = { texture: Phaser.Textures.CanvasTexture; image: Phaser.GameObjects.Image; dirty: boolean };

/** Local art only. A guest reads the same terrain changes as the host but
 * uses the poses, sight and reduced-motion preference on this screen. */
export class Waste {
  readonly outfitRims = new Map<string, Phaser.Textures.CanvasTexture>();
  private terrain?: Terrain;
  private patches = new Map<string, Patch>();
  private props: WasteProp[] = [];
  private arches: { image: Phaser.GameObjects.Image; index: number }[] = [];
  private rims: Phaser.GameObjects.Image[] = [];
  private light: Phaser.GameObjects.Graphics;
  private covered = new Set<Walker>();

  constructor(private s: GameScene, canopy: Phaser.Tilemaps.TilemapLayer) {
    this.light = s.add.graphics().setDepth(1.7);
    s.localOnly.add(this.light);
    // Don't delay the title or other maps. Until the paintings arrive the
    // game's existing sheets still draw the complete, playable level.
    loadAtlas().then(art => {
      if (s.scenery.waste !== this) return;
      this.arcades(art.arcade);
      this.props = landmarks(s, art);
      this.terrain = new Terrain(s.world, art, G.art.tiles);
      canopy.setVisible(false);
      this.fogDirty = true;
      if (s.paused) this.update(true);
    }).catch(error => console.warn('Could not load Scoured Waste paintings', error));
  }

  // In the high halls, continue the mirror upwards into the haze. Only
  // use the cleared stretch of wall above each hall, keeping the original
  // brackets (including the tilted one) in front of their panels.
  private arcades(sheet: HTMLCanvasElement): void {
    const s = this.s;
    const w = s.world;
    const tex = s.textures.addCanvas('waste-arcade', sheet)!;
    for (let i = 0; i < 6; i++) tex.add(i, 0, i * 32, 0, 32, sheet.height);
    for (const y of [7, 9, 13, 62, 73, 79, 89, 94]) for (let x = 110; x < w.w; x++) {
      if (w.tile(x, y) !== T.MirrorWallFace || w.tile(x, y - 1) !== T.MirrorWall) continue;
      if (w.tile(x, y - 2) !== T.MirrorWall) continue;
      const image = s.add.image(x * TILE, (y - 1) * TILE, tex, (x + y) % 6)
        .setOrigin(0).setDisplaySize(TILE, TILE * 2).setDepth(DEPTH.fog + 0.05).setVisible(false);
      // Leave the bottom of the panel in the ground painting, behind
      // sprites that stand against the wall and behind the sconces.
      image.setCrop(0, 0, 32, sheet.height * (w.objAt(x, y, 'sconce') ? 0.5 : 0.75));
      s.localOnly.add(image);
      this.arches.push({ image, index: w.idx(x, y) });
    }
  }

  fogDirty = false;

  invalidate(x: number, y: number): void {
    for (const patch of this.patches.values()) {
      const { image } = patch;
      const dx = x - image.x / TILE, dy = y - image.y / TILE;
      if (dx >= -2 && dx < SPAN + 2 && dy >= -2 && dy < SPAN + 2) {
        patch.dirty = this.fogDirty = true;
      }
    }
  }

  // The veil is repainted as the camera settles, even on a teleport or
  // while paused. Use its padded bounds for the terrain cache as well.
  paintFog(c: CanvasRenderingContext2D, pixels: ImageData, left: number, top: number, scale: number): void {
    this.fogDirty = false;
    this.terrain?.mist(pixels, left, top, scale);
    c.putImageData(pixels, 0, 0);
    if (!this.terrain) return;
    const s = this.s;
    const right = Math.min(s.world.w * TILE, left + pixels.width * scale);
    const bottom = Math.min(s.world.h * TILE, top + pixels.height * scale);
    // Retain one extra row and column around the padded view so stepping
    // back across a patch boundary does not immediately repaint it.
    for (const [key, { image }] of this.patches) {
      if (image.x + SIZE <= left - SIZE || image.x >= right + SIZE ||
          image.y + SIZE <= top - SIZE || image.y >= bottom + SIZE) {
        image.destroy();
        s.textures.remove(key);
        this.patches.delete(key);
      }
    }
    for (let y = Math.max(0, Math.floor(top / SIZE)) * SIZE; y < bottom; y += SIZE) {
      for (let x = Math.max(0, Math.floor(left / SIZE)) * SIZE; x < right; x += SIZE) {
        const key = 'waste-patch-' + x + '-' + y;
        let patch = this.patches.get(key);
        if (!patch) {
          const texture = s.textures.createCanvas(key, SIZE, SIZE)!;
          const image = s.add.image(x, y, key).setOrigin(0).setDepth(1.3);
          s.localOnly.add(image);
          patch = { texture, image, dirty: true };
          this.patches.set(key, patch);
        }
        if (!patch.dirty) continue;
        const c = patch.texture.context;
        this.terrain.paint(c, x / TILE, y / TILE);
        c.save();
        c.translate(-x, -y);
        c.imageSmoothingEnabled = false;
        for (const prop of this.props) prop.shade(c);
        c.restore();
        patch.texture.refresh();
        patch.dirty = false;
      }
    }
  }

  update(still: boolean): void {
    if (!this.terrain) return;
    const s = this.s;
    const w = s.world;
    const heroes = s.heroes.filter(h => !h.dead && h.spr.visible);
    const walkers: Walker[] = [...heroes];
    for (const m of s.mons) if (!m.dead && m.spr.visible) walkers.push(m);
    if (G.role === 'guest') walkers.push(...s.net?.bodies(true) ?? []);
    for (const pick of s.picks) if (pick.spr.visible) walkers.push(pick);
    for (const item of run().ground) {
      if (w.visible[w.idx(Math.floor(item.x / TILE), Math.floor(item.y / TILE))]) walkers.push(item);
    }
    for (const o of w.objs) {
      if (!o.exists || o.open || o.def.type === 'secret' || o.def.type === 'hidden' || o.def.frame === O.Obelisk) continue;
      if (w.visible[w.idx(o.x, o.y)]) walkers.push({ x: o.x * TILE + 8, y: o.y * TILE + 8 });
    }
    this.covered.clear();
    for (const prop of this.props) prop.update(walkers, this.covered);
    for (const { image, index } of this.arches) {
      image.setVisible(!!w.explored[index]).setTint(w.visible[index] ? 0xffffff : 0x766893);
    }
    let n = 0;
    for (const h of heroes) {
      if (!this.covered.has(h)) continue;
      if (!this.rims[n]) {
        this.rims[n] = s.add.image(0, 0, 'heroRim').setDisplayOrigin(9, 1 + 16 * 0.7).setDepth(DEPTH.fx - 2.1);
        s.localOnly.add(this.rims[n]);
      }
      const rim = this.rims[n++];
      s.alignHeroRim(h, rim);
      rim.setTint(parseInt(HERO_COLORS[profileOf(s.rh(h)).color].slice(1), 16));
    }
    for (; n < this.rims.length; n++) this.rims[n].setVisible(false);
    this.glints(still);
  }

  private glints(still: boolean): void {
    const { world: w, clock, cameras } = this.s;
    const view = cameras.main.worldView;
    const g = this.light.clear();
    if (still) return;
    for (let y = Math.floor(view.y / TILE) - 1; y <= view.bottom / TILE + 1; y++) {
      for (let x = Math.floor(view.x / TILE) - 1; x <= view.right / TILE + 1; x++) {
        const t = w.tile(x, y);
        if (t !== T.Glaze && t !== T.GlassWallFace && t !== T.MirrorWallFace) continue;
        if (!w.visible[w.idx(x, y)]) continue;
        const seed = hash(x, y);
        const phase = ((clock + seed) % 5800) / 1200;
        if (phase > 1) continue;
        const u = x * TILE + 4 + seed % 6 + Math.round(phase * 5);
        const v = y * TILE + 6 + (seed >> 8 & 3) - Math.round(phase * 3);
        const alpha = Math.sin(phase * Math.PI) ** 2;
        g.fillStyle(0xd3ffff, alpha * 0.73).fillRect(u - 2, v, 5, 1).fillRect(u + 2, v - 1, 2, 1);
      }
    }
  }

  destroy(): void {
    this.light.destroy();
    for (const { image } of this.arches) image.destroy();
    if (this.arches.length) this.s.textures.remove('waste-arcade');
    for (const prop of this.props) prop.destroy();
    for (const rim of this.rims) rim.destroy();
    for (const texture of this.outfitRims.values()) this.s.textures.remove(texture.key);
    for (const { texture, image } of this.patches.values()) {
      image.destroy();
      this.s.textures.remove(texture.key);
    }
  }
}
