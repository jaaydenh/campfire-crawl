// Mood, not rules: treetops and wall tops that stand over the tile behind them, grass spilling onto paths,
// shadows under everyone's feet and beside every wall, firelight and fireflies, the weather (in weather.ts), the
// wind in the trees and the grass (in stir.ts), what the water shows of the world over it (in reflect.ts) and the
// boughs nearest the eye (in foreground.ts).
// Nothing here is read by the simulation.
import Phaser from 'phaser';
import { D, F, T, hangingOf } from '../art/manifest';
import { RAINED_OFF } from '../audio/manifest';
import { PALETTE } from '../art/palette';
import { run } from '../core';
import { inCrossing } from '../data/crossing';
import { TILE } from '../types';
import { dressTile, isTreetop } from '../world/dress';
import { Critters } from './critters';
import { Crossing } from './crossing';
import { Firelight } from './firelight';
import { Foreground } from './foreground';
import { HollowGraves } from './hollow-graves';
import { Ocean } from './ocean';
import { Mire } from './mire';
import { RouteDetails } from './routes';
import { Reflections } from './reflect';
import { DEPTH, type GameScene } from './scene';
import { Stir } from './stir';
import type { Stormwatch } from './stormwatch';
import { Dusk, POOLS, type Pool } from './dusk';
import { WeatherLayer } from './weather';
import { Waste } from './waste';
import type { Obj, World } from './world';

type Img = Phaser.GameObjects.Image;
type Layer = Phaser.Tilemaps.TilemapLayer;

/** Treetops go over everything that walks, and under effects, numbers and the fog. */
const CANOPY_DEPTH = 40;
/** How see-through a treetop turns while something stands behind it. */
const CANOPY_FADE = 0.38;
// worked out when first needed: this module and the scene import each other
const shadowDepth = (): number => DEPTH.floor + 0.5;
const lightDepth = (): number => DEPTH.fog - 2;

/** How dark the shadow beside a wall is. */
const WALL_SHADE = 0.36;
/** Where fireflies fly. */
const GRASSY = new Set<number>([T.Grass, T.Grass2, T.Grass3, T.Tree, T.Tree2, T.Bush, T.Rock]);
const tx = (px: number): number => Math.floor(px / TILE);
const center = (t: number): number => t * TILE + TILE / 2;

const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];
const stillness = (): boolean => typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;

export type ShadowSize = 'small' | 'mid' | 'big';
const SHADOWS: Record<ShadowSize, [number, number]> = { small: [8, 3], mid: [12, 5], big: [22, 8] };

interface Shadow {
  owner: Img;
  /** Where the owner stands on the ground: its sprite may be drawn higher, mid-leap or hovering. */
  at: { x: number; y: number };
  dy: number;
  img: Img;
}

interface Light {
  img: Img;
  obj: Obj;
  seed: number;
}

/** A small bird on the grass. It pecks about until a hero comes near, then flies off. Each screen has its own. */
interface Bird {
  img: Img;
  x: number;
  y: number;
  /** Which way it faces and flies: 1 right, -1 left. */
  face: number;
  flying: boolean;
  /** ms in its present state. */
  t: number;
  /** ms until it next pecks or hops. */
  next: number;
  pecking: boolean;
  /** The beaten section it came down for, if it did: it leaves if that section's monsters come back. */
  calm?: number;
}

/** Ground a bird will land on. */
const LAWN = new Set<number>([T.Grass, T.Grass2, T.Grass3]);
const BIRDS_MAX = 4;
/**
 * Where a section's monsters stood, once all of them are beaten, the ground is theirs: this many more birds come
 * down within CALM_REACH pixels of those spots, on bare ground as well as grass, and fireflies rise there on any map.
 */
const CALM_BIRDS = 3;
const CALM_FLIES = 5;
const CALM_REACH = 44;
const PERCH = new Set<number>([T.Dirt, T.Dirt2, T.Mud, T.Mud2, T.Sod, T.Sod2, T.Sod3]);
const BIRD_SCARE = 34; // pixels: a hero this near puts a bird up
const BIRD_FLIGHT = 900; // ms from taking off to gone

interface Mote {
  img: Img;
  x: number;
  y: number;
  vx: number;
  vy: number;
  age: number;
  life: number;
  seed: number;
  ember: boolean;
  /** The beaten section a firefly rose for, if it did: it goes out if that section's monsters come back. */
  calm?: number;
}

export class Scenery {
  private detail: Layer | null = null;
  private detail2: Layer | null = null;
  private shade: Layer | null = null;
  private canopy: Layer | null = null;
  private world: World | null = null;
  /** Treetops that are see-through right now, and how far each has faded. */
  private fading = new Map<number, number>();
  /** Treetops with something standing behind them for good: a chest, a sign. */
  private kept = new Set<number>();
  private shadows: Shadow[] = [];
  private lights: Light[] = [];
  private castLight: Firelight | null = null;
  private heroLight: Img | null = null;
  private motes: Mote[] = [];
  private birds: Bird[] = [];
  private emberT = 0;
  private still = false;
  /** What the sky is doing over the open ground. */
  readonly weather: WeatherLayer;
  /** The wind in the trees and the grass, and the water moving. */
  private stir: Stir;
  /** What the water shows of whatever stands over it. */
  private mirror: Reflections;
  /** The hour of the day over the open ground. */
  private dusk: Dusk;
  /** The boughs that hang over the edges of the view, nearer than everything else. */
  private foreground: Foreground;
  /** Frogs, moths, an owl, drips: the small life of a place. */
  private critters: Critters;
  /** The active map can colour the sight mask before it reaches the fog texture. */
  fogArt?: {
    fogDirty: boolean;
    paintFog(c: CanvasRenderingContext2D, pixels: ImageData, left: number, top: number, scale: number): void;
  };
  private route?: RouteDetails;
  mire?: Mire;
  private ocean?: Ocean;
  crossing?: Crossing;
  graves?: HollowGraves;
  stormwatch?: Stormwatch;
  waste?: Waste;

  constructor(private scene: GameScene) {
    this.critters = new Critters(scene);
    this.weather = new WeatherLayer(scene);
    this.stir = new Stir(scene);
    this.mirror = new Reflections(scene);
    this.dusk = new Dusk(scene);
    this.foreground = new Foreground(scene);
  }

  /** Textures that are painted rather than authored: soft shapes with no place on a sprite sheet. */
  static textures(scene: Phaser.Scene): void {
    const paint = (key: string, w: number, h: number, alpha: (x: number, y: number) => number, rgb: readonly number[]): void => {
      const tex = scene.textures.createCanvas(key, w, h)!;
      const ctx = tex.getContext();
      const image = ctx.createImageData(w, h);
      for (let y = 0; y < h; y++) {
        for (let x = 0; x < w; x++) {
          const i = (y * w + x) * 4;
          image.data[i] = rgb[0];
          image.data[i + 1] = rgb[1];
          image.data[i + 2] = rgb[2];
          image.data[i + 3] = Math.round(255 * Math.max(0, Math.min(1, alpha(x, y))));
        }
      }
      ctx.putImageData(image, 0, 0);
      tex.refresh();
    };
    for (const [size, [w, h]] of Object.entries(SHADOWS)) {
      paint(`shadow-${size}`, w, h, (x, y) => (((x + 0.5 - w / 2) / (w / 2)) ** 2 + ((y + 0.5 - h / 2) / (h / 2)) ** 2 <= 1 ? 0.34 : 0), PALETTE['0']);
    }
    // light falls off in bands, dithered where one band meets the next, like the fire on the title screen
    const glow = (key: string, r: number, bands: number, peak: number): void =>
      paint(key, r * 2, r * 2, (x, y) => {
        const d = Math.hypot(x + 0.5 - r, y + 0.5 - r) / r;
        if (d >= 1) return 0;
        const v = (1 - d) ** 1.7 * bands;
        const th = (BAYER[(y & 3) * 4 + (x & 3)] + 0.5) / 16;
        return ((Math.floor(v) + (v - Math.floor(v) > th ? 1 : 0)) / bands) * peak;
      }, [255, 255, 255]);
    glow('glow-hero', 52, 8, 0.22); // kept faint: it lies over the hero, and any stronger it washes the sprite out
    glow('glow-fire', 88, 12, 0.5);
    paint('mote', 3, 3, (x, y) => (x === 1 && y === 1 ? 1 : x === 1 || y === 1 ? 0.35 : 0), [255, 255, 255]);
    WeatherLayer.textures(scene);
    Dusk.textures(scene);
  }

  // ------------------------------------------------------------------ terrain

  /** Lays the scenery layers over a freshly loaded map. `ground` is the layer its terrain is drawn on. */
  build(map: Phaser.Tilemaps.Tilemap, ground: Layer, world: World): void {
    this.clear();
    this.world = world;
    this.still = stillness();
    const detail = map.addTilesetImage('detail', 'detail', TILE, TILE, 0, 0)!;
    const shade = map.addTilesetImage('shade', 'shade', TILE, TILE, 0, 0)!;
    const canopy = map.addTilesetImage('canopy', 'canopy', TILE, TILE, 0, 0)!;
    this.detail = map.createBlankLayer('detail', detail, 0, 0)!.setDepth(1);
    this.detail2 = map.createBlankLayer('detail2', detail, 0, 0)!.setDepth(1.1);
    this.shade = map.createBlankLayer('shade', shade, 0, 0)!.setDepth(1.2).setAlpha(WALL_SHADE);
    this.canopy = map.createBlankLayer('canopy', canopy, 0, 0)!.setDepth(CANOPY_DEPTH);
    if (world.def.id === 'map1' && !run().flags.includes('practice')) this.crossing = new Crossing(this.scene, this.weather);
    if (world.def.id === 'map2' && !run().flags.includes('practice')) {
      this.fogArt = this.mire = new Mire(this.scene);
      this.canopy.setVisible(false);
    } else for (let y = 0; y < world.h; y++) for (let x = 0; x < world.w; x++) this.dress(x, y);
    for (const o of world.objs) {
      const t = o.def.type;
      if (t !== 'secret' && t !== 'hidden' && isTreetop(this.canopy.getTileAt(o.x, o.y)?.index ?? -1)) this.kept.add(world.idx(o.x, o.y));
      if (t === 'campfire' || t === 'brazier' || t === 'lamp') {
        const img = this.scene.add.image(center(o.x), center(o.y) - 2, 'glow-fire').setBlendMode(Phaser.BlendModes.ADD).setTint(t === 'campfire' ? 0xff9440 : t === 'lamp' ? 0x9fd0ff : 0xffa860).setDepth(lightDepth()).setVisible(false);
        if (t !== 'campfire') img.setScale(0.5);
        this.scene.localOnly.add(img);
        this.lights.push({ img, obj: o, seed: (o.x * 31 + o.y * 17) % 97 });
      }
    }
    for (const i of this.kept) this.canopy.getTileAt(i % world.w, Math.floor(i / world.w))?.setAlpha(CANOPY_FADE);
    this.heroLight = this.scene.add.image(0, 0, 'glow-hero').setBlendMode(Phaser.BlendModes.ADD).setTint(0xffb468).setDepth(lightDepth()).setVisible(false);
    this.scene.localOnly.add(this.heroLight);
    if (world.def.id === 'map3' && !run().flags.includes('practice')) this.fogArt = this.graves = new HollowGraves(this.scene, ground);
    this.weather.build(world);
    if (!this.mire) this.stir.build(ground, this.canopy, this.detail2, world);
    this.mirror.build(world);
    this.dusk.build(world);
    this.castLight = new Firelight(this.scene, world);
    if (!this.mire) this.foreground.build(world);
    this.critters.build(world);
    if (world.def.coast) this.ocean = new Ocean(this.scene, world, world.def.coast);
    if (world.def.id === 'map5' && !run().flags.includes('practice')) this.fogArt = this.waste = new Waste(this.scene, this.canopy);
    if (world.def.id === 'map4' && !run().flags.includes('practice')) {
      // Keep the tile layers available until the map-specific images are decoded.
      import('./stormwatch').then(async ({ passArt, Stormwatch }) => {
        const art = await passArt();
        if (this.world !== world) return;
        this.stormwatch = new Stormwatch(this.scene, art);
        this.canopy?.setVisible(false);
        for (const o of world.objs) if (o.def.type === 'decor') this.scene.refreshObjSprite(o);
      }).catch(error => console.error('Stormwatch artwork could not load', error));
    }
    this.route = new RouteDetails(this.scene, world, run().seed);
    this.firelight();
  }

  /** Lays the scenery for one tile, from what the terrain is there and round it. */
  private dress(x: number, y: number): void {
    const w = this.world!;
    if (!w.inside(x, y) || !this.detail || !this.detail2 || !this.shade || !this.canopy) return;
    if (this.crossing && inCrossing(x, y)) return;
    const d = dressTile((tx, ty) => w.tile(tx, ty), x, y, !!w.def.coast);
    const lay = (layer: Layer, frame: number): Phaser.Tilemaps.Tile | null => {
      if (frame >= 0) return layer.putTileAt(frame, x, y);
      layer.removeTileAt(x, y);
      return null;
    };
    if (this.crossing) {
      // Keep the hanging roots, seams, crystals and mushrooms above the paint.
      lay(this.detail2, d.over);
      return;
    }
    lay(this.detail, d.under);
    lay(this.detail2, !this.graves?.ready || d.over === D.Web ? d.over : -1);
    lay(this.shade, d.shade);
    const top = lay(this.canopy, d.canopy);
    if (top && isTreetop(d.canopy)) top.setAlpha(this.fading.get(w.idx(x, y)) ?? (this.kept.has(w.idx(x, y)) ? CANOPY_FADE : 1));
  }

  /** Call when a tile's terrain has changed: it and its neighbours may need different scenery. */
  retile(x: number, y: number): void {
    if (!this.world) return;
    this.crossing?.ground.invalidate(x, y);
    this.graves?.invalidate(x, y);
    if (this.stormwatch) return this.stormwatch.retile(x, y);
    if (this.mire) this.mire.invalidate(x, y);
    else for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) this.dress(x + dx, y + dy);
    this.mirror.dirty();
    this.ocean?.dirty(x, y);
    this.waste?.invalidate(x, y);
  }

  // ------------------------------------------------------------------ shadows

  /** Puts a shadow on the ground under a sprite. It goes when the sprite does. */
  shadow(owner: Img, size: ShadowSize, at: { x: number; y: number } = owner, dy = 5): Img {
    const img = this.scene.add.image(0, 0, `shadow-${size}`).setDepth(shadowDepth()).setVisible(false);
    this.shadows.push({ owner, at, dy, img });
    return img;
  }

  /** Every shadow and what casts it, for a host sending its sprites to a guest. */
  shadowList(): ReadonlyArray<{ owner: Img; at: { x: number; y: number }; dy: number; img: Img }> {
    return this.shadows;
  }

  // ------------------------------------------------------------------ every frame

  update(dt: number): void {
    const s = this.scene;
    const w = this.world;
    const h = s.eye;
    if (!w) return;

    // shadows follow their owners, and stay on the ground when the owner leaves it
    let gone = false;
    for (const sh of this.shadows) {
      const o = sh.owner;
      if (!o.active) {
        sh.img.destroy();
        gone = true;
        continue;
      }
      const show = o.visible && o.depth >= DEPTH.ent && o.texture.key !== 'fx' && o.scaleY > 0.5;
      sh.img.setVisible(show);
      if (show) sh.img.setPosition(Math.round(sh.at.x), Math.round(sh.at.y) + sh.dy);
    }
    if (gone) this.shadows = this.shadows.filter((sh) => sh.owner.active);

    if (this.graves?.ready && this.detail?.visible) {
      this.foreground.clear();
      this.detail.setVisible(false);
      this.shade?.setVisible(false);
      this.canopy?.setVisible(false);
      // Only the animated webs still belong above the painted terrain.
      this.detail2?.forEachTile(tile => {
        if (hangingOf(tile.index) !== D.Web) tile.index = -1;
      });
    }

    // treetops turn see-through while something worth seeing stands behind them
    if (this.canopy?.visible && !this.stormwatch) {
      const want = new Set<number>(this.kept);
      const behind = (px: number, py: number): void => {
        for (const cx of [tx(px - 6), tx(px + 6)]) {
          for (const cy of [tx(py), tx(py) - 1]) if (isTreetop(this.canopy!.getTileAt(cx, cy)?.index ?? -1)) want.add(w.idx(cx, cy));
        }
      };
      if (h && !h.dead) behind(h.x, h.y);
      for (const m of s.mons) if (!m.dead && m.spr.visible) behind(m.x, m.y);
      for (const p of s.picks) behind(p.x, p.y);
      for (const g of run().ground) behind(g.x, g.y);
      const step = this.still ? 1 : dt / 140;
      for (const i of want) if (!this.fading.has(i)) this.fading.set(i, 1);
      for (const [i, a] of this.fading) {
        const to = want.has(i) ? CANOPY_FADE : 1;
        const next = a > to ? Math.max(to, a - step) : Math.min(to, a + step);
        const top = this.canopy.getTileAt(i % w.w, Math.floor(i / w.w));
        if (top && isTreetop(top.index)) top.setAlpha(next);
        if (next === 1 && to === 1) this.fading.delete(i);
        else this.fading.set(i, next);
      }
    }

    const lit = this.firelight();

    this.weather.update(dt);
    this.crossing?.update(this.still);
    this.mire?.update(this.still);
    if (!this.still && !this.ocean && !this.stormwatch) this.stir.update(dt, this.weather);
    this.stormwatch?.update(this.still, this.weather, dt);
    this.graves?.update(this.still, this.weather);
    this.ocean?.update(this.still);
    this.waste?.update(this.still);
    this.mirror.update(this.still);
    this.foreground.update(dt);
    if (!this.still) this.drift(dt, lit);
    this.flock(dt);
    this.critters.update(dt, this.weather, this.still);
    this.route?.update(dt, this.still);
  }

  /** Firelight: a steady pool round the hero, and a breathing one round every fire that is lit. Returns the lit ones. */
  private firelight(): Light[] {
    const s = this.scene;
    const h = s.eye;
    const flicker = (seed: number): number => (this.still ? 0.5 : 0.5 + 0.3 * Math.sin(s.clock / 130 + seed) + 0.2 * Math.sin(s.clock / 47 + seed * 3));
    // where the hour already lights the ground, the glow in the air is kept soft, or it washes out who stands in it
    const bloom = this.dusk.bloom;
    if (this.heroLight) {
      this.heroLight.setVisible(!!h && !h.dead).setAlpha(bloom);
      if (h) this.heroLight.setPosition(Math.round(h.x), Math.round(h.y) - 4);
    }
    const lit: Light[] = [];
    const pools: Pool[] = [];
    for (const l of this.lights) {
      const d = l.obj.def;
      const discovered = !!s.world.explored[s.world.idx(l.obj.x, l.obj.y)];
      const on = discovered && (d.type === 'campfire' ? d.index! <= run().checkpoint : l.obj.lit);
      l.img.setVisible(on);
      if (!on) continue;
      const f = 0.78 + 0.22 * flicker(l.seed);
      l.img.setAlpha(f * bloom);
      lit.push(l);
      const p = POOLS[d.type as keyof typeof POOLS];
      pools.push({ x: l.img.x, y: l.img.y, r: p.r, strength: p.peak * f, tint: p.tint });
    }
    this.castLight?.update(pools, this.still);
    this.dusk.update(pools);
    return lit;
  }

  /** Birds on the grass: they come down out of sight, peck about, and fly from any hero who walks up. */
  private flock(dt: number): void {
    const s = this.scene;
    const w = this.world!;
    const cam = s.cameras.main;
    const F0 = F.Bird0;
    // the spots on or near the screen where a beaten section's monsters stood
    const calm = this.calmSpots();
    const calmAt = (x: number, y: number): boolean => calm.some((p) => Math.abs(p.x - x) < CALM_REACH && Math.abs(p.y - y) < CALM_REACH);
    const lands = (x: number, y: number): boolean => LAWN.has(w.tile(tx(x), tx(y))) || (PERCH.has(w.tile(tx(x), tx(y))) && calmAt(x, y));
    for (const b of this.birds) {
      b.t += dt;
      if (b.flying) {
        const sec = dt / 1000;
        b.x += b.face * (46 + b.t * 0.05) * sec;
        b.y -= (30 + b.t * 0.09) * sec;
        b.img.setFrame(Math.floor(b.t / 90) % 2 ? F.BirdFly1 : F.BirdFly0).setAlpha(Math.max(0, 1 - (b.t / BIRD_FLIGHT) ** 2)).setDepth(DEPTH.fx);
      } else {
        const hero = s.heroes.find((h) => !h.dead && Math.hypot(h.x - b.x, h.y - b.y) < BIRD_SCARE);
        // a failed attempt has brought back the monsters it came down in place of
        const unsettled = b.calm !== undefined && !s.settled.has(b.calm);
        if (hero || unsettled || this.weather.rain > RAINED_OFF) {
          b.flying = true;
          b.t = 0;
          if (hero) b.face = hero.x > b.x ? -1 : 1; // away from whoever came; from the rain, whichever way it faced
        } else if ((b.next -= dt) <= 0) {
          // mostly it pecks; now and then it hops a little way along, if that is still grass
          b.next = 350 + Math.random() * 900;
          if (b.pecking || Math.random() < 0.6) b.img.setFrame((b.pecking = !b.pecking) ? F.Bird1 : F0);
          else {
            if (Math.random() < 0.3) b.face = -b.face;
            const nx = b.x + b.face * 3;
            if (lands(nx, b.y) && !w.objAt(tx(nx), tx(b.y))) b.x = nx;
          }
        }
        b.img.setDepth(DEPTH.ent + b.y / 100).setAlpha(1);
      }
      // a bird is seen only where the hero can see the ground it stands on
      b.img.setPosition(Math.round(b.x), Math.round(b.y)).setFlipX(b.face < 0).setVisible(w.inside(tx(b.x), tx(b.y)) && !!w.visible[w.idx(tx(b.x), tx(b.y))]);
    }
    const gone = (b: Bird): boolean => (b.flying ? b.t >= BIRD_FLIGHT : Math.abs(b.x - cam.midPoint.x) > cam.worldView.width || Math.abs(b.y - cam.midPoint.y) > cam.worldView.height);
    if (this.birds.some(gone)) {
      for (const b of this.birds) if (gone(b)) b.img.destroy();
      this.birds = this.birds.filter((b) => !gone(b));
    }
    // a new one comes down on grass the hero cannot see just now, on the screen or a little way off it, so it is
    // found already there and never seen to arrive
    if (this.still || this.weather.rain > RAINED_OFF || this.birds.length >= BIRDS_MAX + (calm.length ? CALM_BIRDS : 0) || Math.random() > dt / (calm.length ? 700 : 1500)) return;
    // more often than not it comes down where the monsters were
    const spot = calm.length && (this.birds.length >= BIRDS_MAX || Math.random() < 0.6) ? calm[Math.floor(Math.random() * calm.length)] : null;
    const x = spot ? spot.x + (Math.random() * 2 - 1) * CALM_REACH : cam.worldView.x + (Math.random() * 1.3 - 0.15) * cam.worldView.width;
    const y = spot ? spot.y + (Math.random() * 2 - 1) * CALM_REACH : cam.worldView.y + (Math.random() * 1.3 - 0.15) * cam.worldView.height;
    if (!w.inside(tx(x), tx(y)) || w.indoor(tx(x), tx(y)) || !lands(x, y) || w.visible[w.idx(tx(x), tx(y))]) return;
    if (w.objAt(tx(x), tx(y))) return; // not on a tile with a fire, a chest or anything else standing on it
    if (s.heroes.some((h) => Math.hypot(h.x - x, h.y - y) < BIRD_SCARE * 2)) return;
    if (isTreetop(this.canopy?.getTileAt(tx(x), tx(y))?.index ?? -1)) return; // not under the top of a tree, where it would be half hidden
    const img = s.add.image(x, y, 'fx', F0).setOrigin(0.5, 0.72).setVisible(false);
    s.localOnly.add(img);
    this.birds.push({ img, x, y, face: Math.random() < 0.5 ? 1 : -1, flying: false, t: 0, next: 400 + Math.random() * 800, pecking: false, calm: spot?.section });
  }

  /** Where a beaten section's monsters stood, for the spots that are on the screen or a little way off it. */
  private calmSpots(): { x: number; y: number; section: number }[] {
    const cam = this.scene.cameras.main;
    const mid = cam.midPoint;
    return this.scene.settledAt.filter((p) => Math.abs(p.x - mid.x) < cam.worldView.width * 0.65 && Math.abs(p.y - mid.y) < cam.worldView.height * 0.65);
  }

  /** Fireflies over the grass and sparks off the fires. */
  private drift(dt: number, lit: Light[]): void {
    const s = this.scene;
    const w = this.world!;
    const cam = s.cameras.main;
    const sec = dt / 1000;
    let flies = 0;
    // fireflies dim as rain comes on and are gone by the time the birds leave; they come back as it clears
    const dry = Math.max(0, 1 - this.weather.rain / RAINED_OFF);
    for (const m of this.motes) {
      m.age += dt;
      if (m.ember) {
        m.x += (m.vx + Math.sin(m.age / 180 + m.seed) * 5) * sec;
        m.y += m.vy * sec;
      } else {
        flies++;
        // the monsters it rose in place of are back: it goes out over the next half second
        if (m.calm !== undefined && !s.settled.has(m.calm)) m.life = Math.min(m.life, m.age + 500);
        m.x += (m.vx + Math.cos(m.age / 900 + m.seed) * 5) * sec;
        m.y += (m.vy + Math.sin(m.age / 700 + m.seed * 2) * 4) * sec;
      }
      const k = m.age / m.life;
      const glow = m.ember ? 1 - k : Math.sin(Math.PI * k) * (0.55 + 0.45 * Math.sin(m.age / 260 + m.seed));
      m.img.setPosition(Math.round(m.x), Math.round(m.y)).setAlpha(Math.max(0, glow) * (m.ember ? 1 : dry));
      if (!m.ember) m.img.setVisible(!w.indoor(tx(m.x), tx(m.y)));
    }
    if (this.motes.some((m) => m.age >= m.life)) {
      for (const m of this.motes) if (m.age >= m.life) m.img.destroy();
      this.motes = this.motes.filter((m) => m.age < m.life);
    }
    const add = (x: number, y: number, vx: number, vy: number, life: number, ember: boolean, calm?: number): void => {
      const img = s.add.image(x, y, 'mote').setBlendMode(Phaser.BlendModes.ADD).setTint(ember ? 0xffa040 : 0xd8f070).setDepth(lightDepth() + 1).setAlpha(0);
      s.localOnly.add(img);
      this.motes.push({ img, x, y, vx, vy, age: 0, life, seed: Math.random() * 100, ember, calm });
    };
    const calm = this.calmSpots();
    if (flies < 9 + (calm.length ? CALM_FLIES : 0) && this.weather.rain <= RAINED_OFF && Math.random() < dt / 420) {
      // over the grass anywhere, and over any open ground where a beaten section's monsters stood: not a pit or deep water
      const spot = calm.length && (flies >= 9 || Math.random() < 0.5) ? calm[Math.floor(Math.random() * calm.length)] : null;
      const x = spot ? spot.x + (Math.random() * 2 - 1) * CALM_REACH : cam.worldView.x + Math.random() * cam.worldView.width;
      const y = spot ? spot.y + (Math.random() * 2 - 1) * CALM_REACH : cam.worldView.y + Math.random() * cam.worldView.height;
      if (w.inside(tx(x), tx(y)) && !w.indoor(tx(x), tx(y)) && (spot ? w.walkable(tx(x), tx(y)) && !w.opaque(tx(x), tx(y)) : GRASSY.has(w.tile(tx(x), tx(y))))) add(x, y, (Math.random() - 0.5) * 6, (Math.random() - 0.5) * 4 - 1, 4500 + Math.random() * 4000, false, spot?.section);
    }
    this.emberT -= dt;
    if (this.emberT <= 0) {
      this.emberT = 260 + Math.random() * 300;
      for (const l of lit) {
        if (l.obj.def.type !== 'campfire' || !w.visible[w.idx(l.obj.x, l.obj.y)]) continue;
        add(l.img.x + (Math.random() - 0.5) * 6, l.img.y - 2, (Math.random() - 0.5) * 8, -14 - Math.random() * 10, 900 + Math.random() * 700, true);
      }
    }
  }

  /** Takes everything down, ready for another map or none. */
  clear(): void {
    for (const sh of this.shadows) sh.img.destroy();
    for (const l of this.lights) l.img.destroy();
    for (const m of this.motes) m.img.destroy();
    for (const b of this.birds) b.img.destroy();
    this.fogArt = undefined;
    this.weather.clear();
    this.stir.clear();
    this.mirror.clear();
    this.castLight?.clear();
    this.castLight = null;
    this.dusk.clear();
    this.foreground.clear();
    this.critters.clear();
    this.mire?.destroy();
    this.mire = undefined;
    this.ocean?.destroy();
    this.ocean = undefined;
    this.graves?.destroy();
    this.graves = undefined;
    this.stormwatch?.destroy();
    this.stormwatch = undefined;
    this.waste?.destroy();
    this.waste = undefined;
    this.route?.destroy();
    this.route = undefined;
    this.crossing?.destroy();
    this.crossing = undefined;
    this.birds = [];
    this.heroLight?.destroy();
    this.detail?.destroy();
    this.detail2?.destroy();
    this.shade?.destroy();
    this.canopy?.destroy();
    this.shadows = [];
    this.lights = [];
    this.motes = [];
    this.heroLight = null;
    this.detail = null;
    this.detail2 = null;
    this.shade = null;
    this.canopy = null;
    this.world = null;
    this.fading.clear();
    this.kept.clear();
  }
}
