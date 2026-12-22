// Local scenery throughout Whispering Woods. The map owns solid ground, sight and interactions.
import type Phaser from 'phaser';
import { F, HERO, O, T } from '../art/manifest';
import { HERO_COLORS } from '../art/palette';
import { banks, clamp, oval } from '../art/woods/banks';
import { clearingLight, current, sunlight } from '../art/woods/light';
import north from '../art/woods/crossing.webp';
import south from '../art/woods/grove.webp';
import oak from '../art/woods/oak.webp';
import trees from '../art/woods/trees.webp';
import woodland from '../art/woods/woodland.webp';
import cavern from '../art/woods/cavern.webp';
import fringe from '../art/woods/fringe.webp';
import arena from '../art/woods/arena.webp';
import { G, profileOf, run } from '../core';
import { inCrossing, TREES, VERGE_TREES } from '../data/crossing';
import { Rng } from '../rng';
import { TILE } from '../types';
import { gradeOf } from './dusk';
import { angDiff, type Hero } from './ents';
import { DEPTH, type GameScene } from './scene';
import type { WeatherLayer } from './weather';
import { WoodsGround } from './woods-ground';
import { WoodsTree, type Walker } from './woods-tree';

const TOP = 40 * TILE;
const WIDTH = 33 * TILE;
const HEIGHT = 25 * TILE;

export function loadCrossing(s: Phaser.Scene): void {
  s.load.image('woods-north', north);
  s.load.image('woods-south', south);
  s.load.image('woods-oak', oak);
  s.load.image('woods-trees', trees);
  s.load.image('woods-woodland', woodland);
  s.load.image('woods-cavern', cavern);
  s.load.image('woods-fringe', fringe);
  s.load.image('woods-arena', arena);
}

export class Crossing {
  private floor: Phaser.Textures.CanvasTexture;
  private light: Phaser.Textures.CanvasTexture;
  private lightImage: Phaser.GameObjects.Image;
  readonly ground: WoodsGround;
  private images: Phaser.GameObjects.Image[] = [];
  private trees: WoodsTree[];
  private covered = new Set<Walker>();
  private rims: Phaser.GameObjects.Image[] = [];
  private tufts: { x: number; y: number; bend: number }[] = [];
  private pools: { x: number; y: number }[] = [];
  private sconces: Walker[] = [];
  private butterflies = [[108, 175], [193, 191], [282, 140], [359, 196], [462, 345]]
    .map(([x, y]) => ({ x, y: y + TOP, flight: 0, dx: 0 }));
  private last = -Infinity;
  private day: boolean;
  private still = false;
  underLeaves = false;

  constructor(private scene: GameScene, private weather: WeatherLayer) {
    const sheet = (key: string, depth: number) => {
      const tex = scene.textures.createCanvas(key, WIDTH, HEIGHT)!;
      const img = scene.add.image(0, TOP, key).setOrigin(0).setDepth(depth);
      scene.localOnly.add(img);
      this.images.push(img);
      return { tex, img };
    };
    this.day = gradeOf(scene.def) === 'day';
    this.floor = sheet('woods-banks', 0.25).tex;
    const source = (key: string) => scene.textures.get(key).getSourceImage() as HTMLImageElement;
    banks(this.floor.context, source('woods-north'), source('woods-south'), source('woods-oak'), scene.def.tier === 2);
    this.trees = TREES.map(t => new WoodsTree(scene, t));
    this.floor.context.save();
    this.floor.context.translate(0, -TOP);
    for (const tree of this.trees) tree.paintShade(this.floor.context);
    this.floor.context.restore();
    this.floor.refresh();
    const verge = VERGE_TREES.map(t => new WoodsTree(scene, t));
    this.ground = new WoodsGround(scene, verge);
    this.trees.push(...verge);
    const light = sheet('woods-light', 1.5);
    this.light = light.tex;
    this.lightImage = light.img;
    for (const o of scene.world.objs) {
      if (o.def.type === 'sconce' && o.def.frame === O.Sconce) {
        this.sconces.push({ x: o.x * TILE + 8, y: o.y * TILE + 5 });
      }
    }

    const rng = new Rng(325);
    for (let i = 0; i < 62; i++) {
      const x = rng.int(53, 495), y = rng.int(106, 212);
      if (scene.world.tile(Math.floor(x / TILE), Math.floor((y + TOP) / TILE)) !== T.Grass) continue;
      const count = rng.int(2, 5);
      for (let j = 0; j < count; j++) this.tufts.push({ x: x + rng.int(-6, 6), y: TOP + y + rng.int(-3, 3), bend: 0 });
    }
    for (let ty = 0; ty < scene.world.h; ty++) for (let tx = 0; tx < scene.world.w; tx++) {
      if (inCrossing(tx, ty)) continue;
      const tile = scene.world.tile(tx, ty);
      const x = tx * TILE + 8, y = ty * TILE + 8;
      if (tile === T.Water || tile === T.Pool) this.pools.push({ x, y });
      if (tile === T.Grass3 && rng.int(0, 3) === 0) this.butterflies.push({ x, y, flight: 0, dx: 0 });
      if (tile !== T.Grass2 && tile !== T.Grass3) continue;
      const count = rng.int(3, 7);
      for (let j = 0; j < count; j++) this.tufts.push({ x: x + rng.int(-7, 7), y: y + rng.int(-4, 4), bend: 0 });
    }
  }

  // Swings are shown immediately on the controlling screen. A missed swing should not shake a tree.
  strike(h: Hero, reach: number, half: number): void {
    if (this.still || !h.spr.visible) return;
    for (const tree of this.trees) {
      const x = tree.x - h.x, y = tree.y - h.y;
      if (Math.hypot(x, y) > reach + 7 || angDiff(Math.atan2(y, x), h.aim) > half) continue;
      if (!this.scene.world.los(Math.floor(h.x / TILE), Math.floor(h.y / TILE), Math.floor(tree.x / TILE), Math.floor(tree.y / TILE))) continue;
      tree.rustle();
      for (let j = 0; j < 7; j++) {
        const dx = Math.random() * 34 - 17;
        this.scene.fleck(tree.x + dx, tree.y - 32, j % 2 ? 0x9dc944 : 0xf1d160,
          { dx: dx * 0.5 + this.weather.dir * 9, dy: 30, ms: 610 + j * 45, size: 1.45, rise: 4, local: true });
      }
    }
  }

  step(h: Hero): void {
    if (this.still) return;
    const img = this.scene.add.image(Math.round(h.x), Math.round(h.y) + 3, 'fx', F.Ripple0).setDepth(2.1);
    this.scene.localOnly.add(img);
    this.scene.tweens.add({ targets: img, scale: 1.6, alpha: 0, duration: 440, onComplete: () => img.destroy() });
  }

  private meadow(heroes: Hero[], t: number, dt: number): void {
    const c = this.light.context;
    for (const tuft of this.tufts) {
      const { x, y } = tuft;
      if (!this.scene.cameras.main.worldView.contains(x, y)) continue;
      const foot = heroes.find(h => Math.abs(h.x - x) < 10 && Math.abs(h.y + 3 - y) < 7);
      tuft.bend = foot ? (x > foot.x ? 1 : -1) : tuft.bend * Math.exp(-dt / 155);
      const dx = Math.round(tuft.bend * 3 + this.weather.wave(x, y) * this.weather.force * 1.55);
      const dy = 2 - Math.round(Math.abs(tuft.bend));
      c.fillStyle = '#2f693d99';
      c.fillRect(x - 1, y, 4, 1);
      c.fillStyle = '#94b845';
      c.fillRect(x + Math.round(dx / 2), y - 1, 2, 1);
      c.fillStyle = '#cada62';
      c.fillRect(x + dx, y - dy, 1, 1);
    }
    if (this.still || this.weather.rain > 0.35) return;
    for (const b of this.butterflies) {
      const foot = heroes.find(h => Math.hypot(h.x - b.x, h.y - b.y) < 28);
      if (foot && !b.flight) {
        b.flight = 1;
        b.dx = foot.x > b.x ? -1 : 1;
      }
      const lift = Math.sin(b.flight * Math.PI);
      const x = Math.round(b.x + b.dx * lift * 32 + 5 * Math.sin(t * 2 + b.x));
      const y = Math.round(b.y - lift * 21 - 4 * Math.cos(t * 2.5 + b.x));
      const spread = Math.sin(t * 29 + b.x) > 0 ? 2 : 1;
      c.fillStyle = '#60452a';
      c.fillRect(x, y, 1, 2);
      c.fillStyle = b.x % 2 ? '#ffb340' : '#ffefb5';
      c.fillRect(x - spread, y - 1, spread, 2);
      c.fillRect(x + 1, y - 1, spread, 2);
      b.flight = Math.max(0, b.flight - dt / 2400);
    }
  }

  private poolsAndTorches(t: number): void {
    const c = this.light.context;
    const view = this.scene.cameras.main.worldView;
    for (const { x, y } of this.pools) {
      if (!view.contains(x, y)) continue;
      const phase = x * 0.17 + y * 0.53;
      c.fillStyle = '#a8fff1';
      c.globalAlpha = 0.58 * Math.max(0, Math.sin(t * 1.8 + phase)) ** 4;
      c.fillRect(x - 3 + Math.round(Math.cos(phase + t) * 3), y + Math.round(Math.sin(phase) * 4), 6, 1);
      c.fillRect(x + 2, y + 2, 2, 1);
    }
    for (const { x, y } of this.sconces) {
      if (!view.contains(x, y)) continue;
      c.globalAlpha = 0.8 + 0.12 * Math.sin(t * 3 + x) + 0.08 * Math.sin(t * 7 - x);
      oval(c, x, y + 7, 22, 21, '#ff862d12');
      oval(c, x, y + 5, 15, 17, '#ffac3620');
      oval(c, x, y + 2, 9, 10, '#ffbf4e33');
    }
    c.globalAlpha = 1;
  }

  private markPartners(heroes: Hero[]): void {
    const s = this.scene;
    let n = 0;
    for (const h of heroes) {
      if (h === s.me || !this.covered.has(h)) continue;
      const p = profileOf(s.rh(h));
      const look = p.cosmetics?.style ? 4 : p.cosmetics ? 0 : p.color;
      if (!this.rims[n]) {
        this.rims[n] = s.add.image(0, 0, 'heroRim', 0).setDisplayOrigin(9, 1 + 16 * 0.7).setDepth(DEPTH.fx - 2);
        s.localOnly.add(this.rims[n]);
      }
      this.rims[n++].setFrame(look * HERO.FRAMES + Number(h.spr.frame.name)).setFlipX(h.spr.flipX)
        .setPosition(h.spr.x, h.spr.y).setTint(parseInt(HERO_COLORS[p.color].slice(1), 16)).setVisible(true);
    }
    for (; n < this.rims.length; n++) this.rims[n].setVisible(false);
  }

  update(still: boolean): void {
    const s = this.scene;
    const view = s.cameras.main.worldView;
    this.underLeaves = false;
    this.ground.update(view);
    this.still = still;
    const heroes = s.heroes.filter(h => !h.dead && h.spr.visible);
    const walkers: Walker[] = [...heroes];
    for (const m of s.mons) if (!m.dead && m.spr.visible) walkers.push(m);
    if (G.role === 'guest') walkers.push(...s.net?.bodies() ?? []);
    for (const p of s.picks) if (p.spr.visible) walkers.push(p);
    for (const g of run().ground) if (s.world.visible[s.world.idx(Math.floor(g.x / TILE), Math.floor(g.y / TILE))]) walkers.push(g);
    // Treat visible props like standing actors. Never cut a hole for a concealed trigger.
    for (const o of s.world.objs) {
      if (!o.exists || o.open || o.def.type === 'hidden' || o.def.type === 'secret' || !s.world.visible[s.world.idx(o.x, o.y)]) continue;
      walkers.push({ x: o.x * TILE + 8, y: o.y * TILE + 8 });
      if (o.def.merchant) walkers.push({ x: o.x * TILE + 24, y: o.y * TILE + 8 });
    }
    this.covered.clear();
    for (const tree of this.trees) tree.update(still, this.weather, walkers, this.covered);
    this.underLeaves = !!s.me && this.covered.has(s.me);
    this.markPartners(heroes);

    // World light and water step more slowly than the occlusion mask following the hero.
    const elapsed = s.clock - this.last;
    if (elapsed >= 0 && elapsed < 1000 / 16 && this.lightImage.getBounds().contains(view.centerX, view.centerY)) return;
    this.last = s.clock;
    const t = still ? 0 : s.clock / 1000;
    const c = this.light.context;
    const left = Math.floor(view.centerX - WIDTH / 2), top = Math.floor(view.centerY - HEIGHT / 2);
    this.lightImage.setPosition(left, top);
    c.clearRect(0, 0, WIDTH, HEIGHT);
    c.save();
    c.translate(-left, -top);
    this.meadow(heroes, t, Math.max(0, Math.min(elapsed, 120)));
    this.poolsAndTorches(t);
    const cloud = 1 - 0.69 * Math.max(0, Math.sin(t / 5 - 1)) ** 4;
    const sun = this.day ? clamp(1 - this.weather.rain * 1.5) * cloud : 0;
    clearingLight(c, t, sun, left, top);
    if (left < WIDTH && top < TOP + HEIGHT && top + HEIGHT > TOP) {
      c.translate(0, TOP);
      current(c, t, this.floor.canvas);
      sunlight(c, t, sun);
    }
    c.restore();
    this.light.refresh();
  }

  destroy(): void {
    this.ground.destroy();
    for (const img of [...this.images, ...this.rims]) img.destroy();
    for (const tree of this.trees) tree.destroy();
    this.scene.textures.remove(this.floor.key);
    this.scene.textures.remove(this.light.key);
  }
}
