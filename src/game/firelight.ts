// Each screen uses the fire it can actually see, including a guest's predicted firebolts.
// The light map brightens outdoor ground at dusk. Smaller additive glows work indoors too.
import Phaser from 'phaser';
import { F, T } from '../art/manifest';
import { TILE } from '../types';
import { TREES } from '../world/dress';
import type { Pool } from './dusk';
import { DEPTH, type GameScene } from './scene';
import type { Obj, World } from './world';

const tile = (v: number) => Math.floor(v / TILE);
const MAX_GLOWS = 12;
const CHEST_MS = 580;

export class Firelight {
  private shadows: Phaser.GameObjects.Graphics;
  private glows: Phaser.GameObjects.Image[] = [];
  private used = 0;
  private chests: { o: Obj; open: boolean; until: number }[];

  constructor(private scene: GameScene, private world: World) {
    this.shadows = scene.add.graphics().setDepth(DEPTH.floor + 0.4);
    scene.localOnly.add(this.shadows);
    this.chests = world.objs.filter(o => o.def.type === 'chest').map(o => ({ o, open: o.open, until: 0 }));
  }

  update(pools: Pool[], still: boolean): void {
    const s = this.scene;
    const w = this.world;
    this.shadows.clear();
    let count = 0;
    const light = (x: number, y: number, tint: number, r: number, strength: number) => {
      if (count >= MAX_GLOWS || !w.visible[w.idx(tile(x), tile(y))]) return;
      let glow = this.glows[count++];
      if (!glow) {
        glow = s.add.image(0, 0, 'glow-fire').setDepth(DEPTH.fx - 4).setBlendMode(Phaser.BlendModes.ADD);
        s.localOnly.add(glow);
        this.glows.push(glow);
      }
      glow.setVisible(true).setPosition(Math.round(x), Math.round(y)).setTint(tint)
        .setDisplaySize(r * 2, r * 2).setAlpha(strength);
      pools.push({ x, y, tint, r, strength });
    };

    for (const c of this.chests) {
      if (c.o.open && !c.open && w.visible[w.idx(c.o.x, c.o.y)]) c.until = s.clock + CHEST_MS;
      c.open = c.o.open;
      if (!still && c.open && c.until > s.clock) {
        const t = (c.until - s.clock) / CHEST_MS;
        light((c.o.x + 0.5) * TILE, (c.o.y + 0.5) * TILE, 0xffd467, 48, t * 0.94);
      }
    }
    for (const o of s.children.list) {
      if (count >= MAX_GLOWS) break;
      if (o.type !== 'Image' || !o.active) continue;
      const im = o as Phaser.GameObjects.Image;
      if (!im.visible || im.texture.key !== 'fx') continue;
      const frame = Number(im.frame.name);
      if (frame === F.Firebolt0 || frame === F.Firebolt1) {
        light(im.x, im.y, 0xff8734, 42, 0.82 * im.alpha);
      } else if (frame === F.Flame0 || frame === F.Flame1) {
        light(im.x, im.y, 0xff9b44, 34, (still ? 0.55 : 0.55 + 0.08 * Math.sin(s.clock / 85)) * Math.min(1, im.scaleX));
      }
    }
    for (let i = count; i < this.used; i++) this.glows[i].setVisible(false);
    this.used = count;

    for (const p of pools) {
      const cx = tile(p.x), cy = tile(p.y);
      if (!w.visible[w.idx(cx, cy)]) continue;
      for (const h of s.heroes) {
        if (!h.dead && h.spr.visible) this.cast(p, h.x, h.y + 3, 4, 13);
      }
      const reach = Math.ceil(p.r / TILE);
      for (let y = Math.max(0, cy - reach); y <= Math.min(w.h - 1, cy + reach); y++) {
        for (let x = Math.max(0, cx - reach); x <= Math.min(w.w - 1, cx + reach); x++) {
          if (!w.visible[w.idx(x, y)]) continue;
          const t = w.tile(x, y);
          if (TREES.has(t)) this.cast(p, (x + 0.5) * TILE, (y + 0.7) * TILE, 5, 26);
          else if (t === T.TempleWallFace || t === T.TempleWall) this.cast(p, (x + 0.5) * TILE, (y + 0.5) * TILE, 8, 22);
        }
      }
    }
  }

  /** A short tapered shadow on the far side of a lit foot, trunk or stone. */
  private cast(p: Pool, x: number, y: number, width: number, height: number): void {
    const dx = x - p.x, dy = y - p.y;
    const d = Math.hypot(dx, dy);
    if (d < 5 || d >= p.r) return;
    const w = this.world;
    if (!w.visible[w.idx(tile(x), tile(y))] || !w.los(tile(p.x), tile(p.y), tile(x), tile(y))) return;
    const strength = (1 - d / p.r) * p.strength;
    const length = height * (0.55 + 0.45 * d / p.r);
    const ox = Math.round(-dy * width / d), oy = Math.round(dx * width / d);
    x = Math.round(x);
    y = Math.round(y);
    const ex = x + Math.round(dx * length / d), ey = y + Math.round(dy * length / d);
    const g = this.shadows;
    g.fillStyle(0x150f25, 0.48 * strength);
    g.beginPath().moveTo(x + ox, y + oy).lineTo(x - ox, y - oy)
      .lineTo(ex - Math.round(ox * 0.6), ey - Math.round(oy * 0.6))
      .lineTo(ex + Math.round(ox * 0.6), ey + Math.round(oy * 0.6)).closePath().fillPath();
  }

  clear(): void {
    this.shadows.destroy();
    for (const im of this.glows) im.destroy();
  }
}
