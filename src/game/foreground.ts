// The foreground: the boughs of the tallest trees, nearer the eye than anything else in the world. They hang over the
// edges of the view and cross it a little faster than the ground does, which is what tells the eye that the ground is
// further off. Like the rest of the scenery this is mood, not rules: nothing here is read by the simulation, and
// nothing is sent to the other screen.
import Phaser from 'phaser';
import { BO, T } from '../art/manifest';
import { G } from '../core';
import { inCrossing } from '../data/crossing';
import { TILE, VIEW_H, VIEW_W } from '../types';
import { DEPTH, type GameScene } from './scene';
import type { World } from './world';

type Img = Phaser.GameObjects.Image;

/** How much faster than the ground a bough crosses the screen. */
const NEAR = 1.15;
/** One tree in this many holds a bough out over the view. */
const ONE_IN = 3;
/**
 * A bough is whole at the very edge of the view and gone this many pixels in from it. Nothing in the foreground ever
 * comes between the player and the middle of the screen, where the fight is.
 */
const REACH = 40;
/** How solid a bough is at its most. */
const SOLID = 0.94;
/** A bough's sprite is this far across and down from its middle: past that much off the screen, none of it shows. */
const HALF_W = 24;
const HALF_H = 20;
/** ms for the boughs to clear when the hero goes under a roof, and to come back. */
const CLEAR_MS = 350;
/** ms for a bough to come in over a tree the party has only now seen. */
const GROW_MS = 400;
/** How much of itself a bough keeps while a hero or a monster is under it, as a treetop does, and how fast it thins. */
const THIN = 0.35;
const THIN_MS = 140;
/** How near the middle of a bough, across and down, something has to stand to be under it. */
const UNDER_X = 17;
const UNDER_Y = 14;

const LEAVES = [BO.Leaf, BO.Leaf2, BO.Leaf3];
const BARE = [BO.Bare, BO.Bare2];
/** The trees tall enough to have a bough in the foreground, and the pictures each may wear. */
const BOUGHS = new Map<number, number[]>([
  [T.Tree, LEAVES],
  [T.Tree2, LEAVES],
  [T.MireTree, LEAVES],
  [T.MireTree2, BARE],
  [T.YewTree, [BO.Yew, BO.Yew2]],
  [T.BareTree, BARE],
]);

const tx = (px: number): number => Math.floor(px / TILE);
const clamp01 = (v: number): number => Math.max(0, Math.min(1, v));
const stillness = (): boolean => typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
/** A number that depends only on the tile: the same tree holds out the same bough on every screen and every run. */
const hash = (x: number, y: number): number => {
  let h = (Math.imul(x, 73856093) ^ Math.imul(y, 19349663)) >>> 0;
  h = Math.imul(h ^ (h >>> 15), 0x2c1b3c6d) >>> 0;
  return (h ^ (h >>> 13)) >>> 0;
};

export class Foreground {
  private world: World | null = null;
  /** The boughs in view, by the tile of the tree each belongs to: how far each has come in, and how far it has thinned. */
  private live = new Map<number, { img: Img; grown: number; thin: number }>();
  /** How far the boughs have cleared for a hero under a roof: 1 under the open sky, 0 well inside. */
  private out = 1;
  /** How much faster than the ground they move: for a player who asked for less motion, no faster. */
  private near = NEAR;
  /** True until the first frame over a map has been drawn. */
  private fresh = true;

  constructor(private scene: GameScene) {}

  /** Makes ready over a freshly loaded map. The boughs themselves come and go as the view moves. */
  build(world: World): void {
    this.clear();
    this.world = world;
    this.near = stillness() ? 1 : NEAR;
    this.fresh = true;
    const e = this.scene.eye;
    this.out = e && world.indoor(tx(e.x), tx(e.y)) ? 0 : 1;
  }

  update(dt: number): void {
    const w = this.world;
    if (!w) return;
    const s = this.scene;
    const cam = s.cameras.main;
    const e = s.eye;
    const roofed = !!e && w.indoor(tx(e.x), tx(e.y));
    this.out = clamp01(this.out + ((roofed ? -1 : 1) * dt) / CLEAR_MS);

    const near = this.near;
    const midX = cam.scrollX + VIEW_W / 2;
    const midY = cam.scrollY + VIEW_H / 2;
    const view = cam.worldView;
    const seen = new Set<number>();
    // whoever a bough must not hide: every hero standing, and every monster this screen shows
    const under: { x: number; y: number }[] = [];
    for (const h of s.heroes) if (!h.dead) under.push({ x: h.x, y: h.y - 6 });
    for (const m of s.mons) if (!m.dead && m.spr.visible) under.push({ x: m.x, y: m.y - 6 });
    // a guest has no monsters of its own: the ones it shows are the host's
    if (G.role === 'guest') for (const m of s.net?.bodies() ?? []) under.push({ x: m.x, y: m.y - 6 });
    if (this.out > 0) {
      // a bough stands further from the middle of the view than its tree does, so only trees in view can have one in view
      for (let y = tx(view.y) - 1; y <= tx(view.bottom) + 2; y++) {
        for (let x = tx(view.x) - 2; x <= tx(view.right) + 2; x++) {
          if (!w.inside(x, y)) continue;
          if (w.def.id === 'map1' && inCrossing(x, y)) continue;
          const frames = BOUGHS.get(w.tile(x, y));
          if (!frames) continue;
          const h = hash(x, y);
          if (h % ONE_IN) continue;
          // only a tree the party has seen: a bough over one they have not would draw the woods on the dark
          const i = w.idx(x, y);
          if (!w.explored[i]) continue;
          // the crown is over the trunk, a little up the screen from the tree's foot, and no two sit quite alike
          const wx = x * TILE + TILE / 2 + (((h >>> 8) % 9) - 4);
          const wy = y * TILE + (((h >>> 12) % 7) - 3);
          const bx = midX + (wx - midX) * near;
          const by = midY + (wy - midY) * near;
          const sx = VIEW_W / 2 + (bx - midX) * cam.zoom;
          const sy = VIEW_H / 2 + (by - midY) * cam.zoom;
          if (sx < -HALF_W || sx > VIEW_W + HALF_W || sy < -HALF_H || sy > VIEW_H + HALF_H) continue;
          const inset = Math.min(sx, VIEW_W - sx, sy, VIEW_H - sy);
          const alpha = clamp01(1 - inset / REACH) * this.out * SOLID;
          if (alpha <= 0) continue;
          seen.add(i);
          let b = this.live.get(i);
          if (!b) {
            // It keeps one place and lets the camera slide it: with a scroll factor of `near`, it is drawn as far from
            // the middle of the view as its tree is, times `near`. It is over the fog as it is over everything: a
            // bough is no part of the ground the hero's light falls on, and under the fog one that reaches out from a
            // tree at the edge of the light would be cut off where the light ends.
            const img = s.add
              .image(wx * near - (near - 1) * (VIEW_W / 2), wy * near - (near - 1) * (VIEW_H / 2), 'boughs', frames[(h >>> 16) % frames.length])
              .setScrollFactor(near)
              .setFlipX(((h >>> 20) & 1) === 1)
              .setDepth(DEPTH.fog + 1);
            s.localOnly.add(img);
            // one that the view has come to, or that is there when the map is loaded, is whole from the first; only one
            // whose tree has just been seen has to come in
            this.live.set(i, (b = { img, grown: this.fresh || inset < 0 ? 1 : 0, thin: 0 }));
          }
          b.grown = Math.min(1, b.grown + dt / GROW_MS);
          const hides = under.some((u) => Math.abs(u.x - bx) < UNDER_X && Math.abs(u.y - by) < UNDER_Y);
          b.thin = clamp01(b.thin + ((hides ? 1 : -1) * dt) / THIN_MS);
          b.img.setAlpha(alpha * b.grown * (1 - b.thin * (1 - THIN)));
        }
      }
    }
    for (const [i, b] of this.live) {
      if (seen.has(i)) continue;
      b.img.destroy();
      this.live.delete(i);
    }
    this.fresh = false;
  }

  /** Takes the boughs down, ready for another map or none. */
  clear(): void {
    for (const b of this.live.values()) b.img.destroy();
    this.live.clear();
    this.world = null;
    this.out = 1;
  }
}
