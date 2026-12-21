// Small life, only to look at: what the air of a place can already be heard to hold, put where it can be seen. Frogs
// on the mud by the mire's water, moths round a soul lamp that is burning, an owl over the graves, water dripping
// from a roof into the pool under it, and butterflies where the monsters of a section stood once all of them are
// beaten. Each screen has its own, like the birds, and no rule reads any of it.
import Phaser from 'phaser';
import { F, T } from '../art/manifest';
import { audio } from '../audio/audio';
import { RAINED_OFF, type AirSound } from '../audio/manifest';
import { TILE } from '../types';
import { DEPTH, type GameScene } from './scene';
import type { WeatherLayer } from './weather';
import type { Obj, World } from './world';

type Img = Phaser.GameObjects.Image;

const tx = (px: number): number => Math.floor(px / TILE);
const center = (t: number): number => t * TILE + TILE / 2;
const between = (a: number, b: number): number => a + Math.random() * (b - a);

// ---------------------------------------------------------------- frogs

/** Ground a frog sits on, and the water it jumps into. */
const BANK = new Set<number>([T.Mud, T.Mud2, T.Mud3]);
const WATER = new Set<number>([T.Bog, T.Bog2, T.Murk]);
export const FROGS_MAX = 3;
/** Pixels: a hero this near sends a frog into the water. Less than a bird's, so a frog is seen to go. */
export const FROG_SCARE = 28;
const FROG_LEAP = 300; // ms from the bank to the water
const CROAK_MS = 340;

interface Frog {
  img: Img;
  x: number;
  y: number;
  face: number;
  /** The water it will jump into: the middle of a tile beside the one it sits on. */
  wx: number;
  wy: number;
  /** ms into its leap, or -1 while it sits. */
  leap: number;
  /** ms left of a croak, and until the next one. */
  croak: number;
  next: number;
}

// ---------------------------------------------------------------- moths and butterflies

/** How many moths a burning lamp gathers. */
export const MOTHS_A_LAMP = 3;
const MOTH_TINT = 0xd9d2f2;
const MOTH_GATHER = 2200; // ms for a moth to find its way in from the dark
/** What flies where a section's monsters stood, by the kind of open ground the map has. */
const FLUTTER_TINTS: Record<string, number[]> = {
  forest: [0xffe070, 0xff9ec8, 0x9fd0ff, 0xffffff],
  swamp: [0xd8f0b0, 0xf2f2d8],
  graveyard: [0xd8c8ff, 0xf0f0ff],
  pass: [0xf2f6ff, 0xcfe0f0],
  waste: [0xfff3a8, 0xd8f4ec, 0xffffff],
};
/** How many may be out at once on one screen, and how many round one spot. */
export const FLUTTERS_MAX = 7;
const FLUTTERS_A_SPOT = 2;
const FLUTTER_REACH = 26; // pixels one strays from the spot it came out at

interface Flutter {
  img: Img;
  /** What it keeps to: a lamp's flame, or the place a monster stood. */
  hx: number;
  hy: number;
  lamp: Obj | null;
  /** Where it is going next, and where it is. */
  x: number;
  y: number;
  gx: number;
  gy: number;
  age: number;
  seed: number;
  /** ms since it began to leave, or -1. */
  going: number;
}

// ---------------------------------------------------------------- the owl and the drips

const OWL_MS = 3400; // ms to cross the view
const OWL_EVERY: [number, number] = [26000, 60000];
const OWL_HIGH = 46; // pixels its shadow falls below it: it is well up
/** Water a drop can fall into, under a roof. */
const SEEP = new Set<number>([T.Pool, T.Flood]);
const DRIP_EVERY: [number, number] = [1800, 6000];
const DRIP_FALL = 280; // ms
const DRIP_HIGH = 44; // pixels

interface Passing {
  img: Img;
  t: number;
  life: number;
  /** A ripple or a splash plays its frames once; an owl and a drop are moved by `step`. */
  step?: (k: number) => void;
  frames?: F[];
  /** Something that goes with it and goes when it does: an owl's shadow. */
  with?: Img;
  /** What happens where it ends, if it gets there. */
  done?: () => void;
}

export class Critters {
  private world: World | null = null;
  private frogs: Frog[] = [];
  private flutters: Flutter[] = [];
  private passing: Passing[] = [];
  private owlT = 0;
  private dripT = 0;
  /** Sounds the air has just made, waiting to be shown: ms until each is heard. */
  private heard: { what: AirSound; ms: number }[] = [];

  constructor(private scene: GameScene) {}

  build(world: World): void {
    this.clear();
    this.world = world;
    this.owlT = between(8000, 20000);
    this.dripT = between(...DRIP_EVERY);
    // what is heard is shown as it sounds; with the sound off, each still comes round in its own time
    audio.onAir((what, ms) => {
      if (this.heard.length < 6) this.heard.push({ what, ms });
    });
  }

  private seen(x: number, y: number): boolean {
    const w = this.world!;
    return w.inside(tx(x), tx(y)) && !!w.visible[w.idx(tx(x), tx(y))];
  }

  /** `still` is true for a player who has asked for less motion: nothing here moves, so nothing here is shown. */
  update(dt: number, weather: WeatherLayer, still: boolean): void {
    const w = this.world;
    if (!w) return;
    if (still) {
      if (this.frogs.length || this.flutters.length || this.passing.length) this.empty();
      this.heard = [];
      return;
    }
    const due: AirSound[] = [];
    for (const h of this.heard) if ((h.ms -= dt) <= 0) due.push(h.what);
    if (due.length) this.heard = this.heard.filter((h) => h.ms > 0);

    this.updateFrogs(dt, due.includes('frog'));
    this.updateFlutters(dt, weather);
    this.updateOwl(dt, due.includes('owl'));
    this.updateDrips(dt, due.includes('drip'));

    for (const p of this.passing) {
      p.t += dt;
      const k = Math.min(1, p.t / p.life);
      if (p.frames) p.img.setFrame(p.frames[Math.min(p.frames.length - 1, Math.floor(k * p.frames.length))]);
      p.step?.(k);
    }
    const over = this.passing.filter((p) => p.t >= p.life);
    if (over.length) {
      this.passing = this.passing.filter((p) => p.t < p.life);
      for (const p of over) {
        p.img.destroy();
        p.with?.destroy();
        p.done?.();
      }
    }
  }

  private add(frame: F, x: number, y: number, depth: number): Img {
    const img = this.scene.add.image(x, y, 'fx', frame).setDepth(depth);
    this.scene.localOnly.add(img);
    return img;
  }

  /** Something that plays once where it is, if the hero can see the ground there. */
  private once(frames: F[], x: number, y: number, life: number, alpha = 1): void {
    if (!this.seen(x, y)) return;
    this.passing.push({ img: this.add(frames[0], x, y, DEPTH.floor + 1).setAlpha(alpha), t: 0, life, frames });
  }

  // ------------------------------------------------------------------ frogs

  private updateFrogs(dt: number, croaked: boolean): void {
    const s = this.scene;
    const w = this.world!;
    const cam = s.cameras.main;
    // the croak that was heard is the nearest frog's that can be seen
    if (croaked) {
      const eye = s.eye;
      const near = this.frogs.filter((f) => f.leap < 0 && this.seen(f.x, f.y)).sort((a, b) => (eye ? Math.hypot(a.x - eye.x, a.y - eye.y) - Math.hypot(b.x - eye.x, b.y - eye.y) : 0))[0];
      if (near) near.croak = CROAK_MS * 2;
    }
    for (const f of this.frogs) {
      if (f.leap >= 0) {
        f.leap += dt;
        const k = Math.min(1, f.leap / FROG_LEAP);
        const x = f.x + (f.wx - f.x) * k;
        const ground = f.y + (f.wy - f.y) * k; // where it is over the ground, which is what puts it in front of or behind things
        const y = ground - Math.sin(Math.PI * k) * 7;
        f.img.setFrame(F.FrogHop).setPosition(Math.round(x), Math.round(y)).setDepth(DEPTH.ent + ground / 100);
        if (k >= 1) {
          if (this.seen(f.wx, f.wy)) audio.sfx('stepWater', { vol: 0.4, pitch: 1.5 });
          this.once([F.Splash, F.Ripple0, F.Ripple1], f.wx, f.wy + 2, 420);
        }
        continue;
      }
      if (s.heroes.some((h) => !h.dead && Math.hypot(h.x - f.x, h.y - f.y) < FROG_SCARE)) {
        f.leap = 0;
        f.face = f.wx === f.x ? f.face : f.wx > f.x ? 1 : -1;
        f.img.setFlipX(f.face < 0);
        continue;
      }
      f.croak -= dt;
      if ((f.next -= dt) <= 0) {
        f.next = between(4000, 11000);
        f.croak = CROAK_MS;
      }
      // a croak is the throat out, in, and out again
      f.img.setFrame(f.croak > 0 && Math.floor(f.croak / (CROAK_MS / 2)) % 2 === 0 ? F.Frog1 : F.Frog0).setVisible(this.seen(f.x, f.y));
    }
    const gone = (f: Frog): boolean => (f.leap >= 0 ? f.leap >= FROG_LEAP : Math.abs(f.x - cam.midPoint.x) > cam.worldView.width || Math.abs(f.y - cam.midPoint.y) > cam.worldView.height);
    if (this.frogs.some(gone)) {
      for (const f of this.frogs) if (gone(f)) f.img.destroy();
      this.frogs = this.frogs.filter((f) => !gone(f));
    }
    // a new one is found already sat there: it comes out on mud by the water that the hero cannot see just now
    if (this.frogs.length >= FROGS_MAX || Math.random() > dt / 1200) return;
    const x = cam.worldView.x + (Math.random() * 1.3 - 0.15) * cam.worldView.width;
    const y = cam.worldView.y + (Math.random() * 1.3 - 0.15) * cam.worldView.height;
    const cx = tx(x);
    const cy = tx(y);
    if (!w.inside(cx, cy) || w.indoor(cx, cy) || !BANK.has(w.tile(cx, cy)) || w.visible[w.idx(cx, cy)] || w.objAt(cx, cy)) return;
    const sides = [[1, 0], [-1, 0], [0, 1], [0, -1]].filter(([dx, dy]) => WATER.has(w.tile(cx + dx, cy + dy)));
    if (!sides.length) return;
    if (s.heroes.some((h) => Math.hypot(h.x - x, h.y - y) < FROG_SCARE * 2) || this.frogs.some((f) => Math.hypot(f.x - x, f.y - y) < TILE)) return;
    const [dx, dy] = sides[Math.floor(Math.random() * sides.length)];
    // it sits at the water's edge, looking out over it
    const fx = center(cx) + dx * 4 + (dx ? 0 : between(-4, 4));
    const fy = center(cy) + dy * 4 + (dy ? 0 : between(-3, 3));
    const face = dx || (Math.random() < 0.5 ? 1 : -1);
    const img = this.add(F.Frog0, Math.round(fx), Math.round(fy), DEPTH.ent + fy / 100).setOrigin(0.5, 0.66).setFlipX(face < 0).setVisible(false);
    this.frogs.push({ img, x: fx, y: fy, face, wx: center(cx + dx), wy: center(cy + dy), leap: -1, croak: 0, next: between(1500, 9000) });
  }

  // ------------------------------------------------------------------ moths and butterflies

  private updateFlutters(dt: number, weather: WeatherLayer): void {
    const s = this.scene;
    const w = this.world!;
    const cam = s.cameras.main;
    const sec = dt / 1000;
    const wet = weather.rain > RAINED_OFF;
    for (const f of this.flutters) {
      f.age += dt;
      // one whose lamp has gone out, or that the rain has found, drifts off
      if (f.going < 0 && (f.lamp ? !f.lamp.lit : wet || !s.settled.has(f.seed | 0))) f.going = 0;
      if (f.going >= 0) f.going += dt;
      const reach = f.lamp ? 9 : FLUTTER_REACH;
      if (Math.hypot(f.gx - f.x, f.gy - f.y) < 2) {
        const a = Math.random() * Math.PI * 2;
        const r = (0.3 + 0.7 * Math.random()) * reach * (f.going >= 0 ? 4 : 1);
        f.gx = f.hx + Math.cos(a) * r;
        f.gy = f.hy + Math.sin(a) * r * 0.6;
      }
      const d = Math.hypot(f.gx - f.x, f.gy - f.y) || 1;
      const speed = f.lamp ? 30 : 17;
      // never straight: a moth's path is all small turns
      f.x += ((f.gx - f.x) / d) * speed * sec + Math.sin(f.age / 90 + f.seed * 7) * 9 * sec;
      f.y += ((f.gy - f.y) / d) * speed * sec + Math.cos(f.age / 70 + f.seed * 5) * 9 * sec;
      const came = Math.min(1, f.age / (f.lamp ? MOTH_GATHER : 900));
      const left = f.going < 0 ? 1 : Math.max(0, 1 - f.going / 1200);
      f.img
        .setFrame(Math.floor(f.age / (f.lamp ? 70 : 130)) % 2 ? F.Flutter1 : F.Flutter0)
        .setPosition(Math.round(f.x), Math.round(f.y))
        .setAlpha(came * left)
        .setVisible(this.seen(f.x, f.y));
    }
    const gone = (f: Flutter): boolean => f.going >= 1200 || Math.abs(f.x - cam.midPoint.x) > cam.worldView.width || Math.abs(f.y - cam.midPoint.y) > cam.worldView.height;
    if (this.flutters.some(gone)) {
      for (const f of this.flutters) if (gone(f)) f.img.destroy();
      this.flutters = this.flutters.filter((f) => !gone(f));
    }
    const onScreen = (x: number, y: number): boolean => Math.abs(x - cam.midPoint.x) < cam.worldView.width * 0.6 && Math.abs(y - cam.midPoint.y) < cam.worldView.height * 0.6;
    const fly = (hx: number, hy: number, lamp: Obj | null, tint: number, seed: number): void => {
      // it comes in from a little way off, out of the dark
      const a = Math.random() * Math.PI * 2;
      const far = lamp ? 34 : 6;
      const x = hx + Math.cos(a) * far;
      const y = hy + Math.sin(a) * far * 0.6;
      const img = this.add(F.Flutter0, x, y, DEPTH.fx - 1).setTint(tint).setAlpha(0);
      this.flutters.push({ img, hx, hy, lamp, x, y, gx: hx, gy: hy, age: 0, seed, going: -1 });
    };
    // moths round every soul lamp that burns
    for (const o of w.objs) {
      if (o.def.type !== 'lamp' || !o.lit || !onScreen(center(o.x), center(o.y))) continue;
      const have = this.flutters.filter((f) => f.lamp === o && f.going < 0).length;
      if (have < MOTHS_A_LAMP && Math.random() < dt / 500) fly(center(o.x), center(o.y) - 9, o, MOTH_TINT, Math.random());
    }
    // butterflies where a beaten section's monsters stood, out of the rain
    if (wet || Math.random() > dt / 700) return;
    const free = this.flutters.filter((f) => !f.lamp);
    if (free.length >= FLUTTERS_MAX) return;
    const spots = s.settledAt.filter((p) => onScreen(p.x, p.y) && !w.indoor(tx(p.x), tx(p.y)) && free.filter((f) => f.hx === p.x && f.hy === p.y - 4).length < FLUTTERS_A_SPOT);
    if (!spots.length) return;
    const p = spots[Math.floor(Math.random() * spots.length)];
    const tints = FLUTTER_TINTS[s.def.music.outdoor] ?? FLUTTER_TINTS.forest;
    // the whole part of its seed is the section it belongs to, so it leaves if the monsters come back
    fly(p.x, p.y - 4, null, tints[Math.floor(Math.random() * tints.length)], p.section + Math.random() * 0.99);
  }

  // ------------------------------------------------------------------ the owl

  private updateOwl(dt: number, hooted: boolean): void {
    const s = this.scene;
    const w = this.world!;
    const eye = s.eye;
    if (s.def.music.outdoor !== 'graveyard' || !eye || w.indoor(tx(eye.x), tx(eye.y))) return;
    this.owlT -= dt;
    // it goes over a breath after it is heard: one in three of its calls, or it would be overhead all night
    if (hooted && this.owlT < OWL_EVERY[0] * 0.6 && Math.random() < 0.34) this.owlT = 0;
    if (this.owlT > 0) return;
    this.owlT = between(...OWL_EVERY);
    const cam = s.cameras.main;
    const dir = Math.random() < 0.5 ? 1 : -1;
    const x0 = cam.midPoint.x - dir * (cam.worldView.width / 2 + 24);
    const y0 = cam.worldView.y + between(cam.worldView.height * 0.15, cam.worldView.height * 0.55);
    const drop = between(-24, 24);
    // over everything, the dark included: it is in the air, not on the ground the hero can or cannot see
    const img = this.add(F.Owl0, x0, y0, DEPTH.fog + 1).setFlipX(dir < 0);
    const shade = s.add.image(x0, y0 + OWL_HIGH, 'shadow-mid').setDepth(DEPTH.floor + 0.6).setAlpha(0.7);
    s.localOnly.add(shade);
    this.passing.push({
      img,
      with: shade,
      t: 0,
      life: OWL_MS,
      step: (k) => {
        const x = x0 + dir * (cam.worldView.width + 48) * k;
        const y = y0 + drop * k + Math.sin(k * Math.PI * 5) * 2;
        const t = k * OWL_MS;
        // three beats of the wings, then a glide
        img.setFrame(t % 900 < 540 && Math.floor(t / 180) % 2 ? F.Owl1 : F.Owl0).setPosition(Math.round(x), Math.round(y));
        shade.setPosition(Math.round(x), Math.round(y) + OWL_HIGH);
      },
    });
  }

  // ------------------------------------------------------------------ drips

  private updateDrips(dt: number, dripped: boolean): void {
    const s = this.scene;
    const w = this.world!;
    const eye = s.eye;
    if (!eye || !w.indoor(tx(eye.x), tx(eye.y))) return;
    this.dripT -= dt;
    if (!dripped && this.dripT > 0) return;
    this.dripT = between(...DRIP_EVERY);
    // a pool the hero can see, on the screen
    const cam = s.cameras.main;
    const pools: number[] = [];
    for (let y = tx(cam.worldView.y); y <= tx(cam.worldView.bottom); y++) {
      for (let x = tx(cam.worldView.x); x <= tx(cam.worldView.right); x++) {
        if (w.inside(x, y) && SEEP.has(w.tile(x, y)) && w.indoor(x, y) && w.visible[w.idx(x, y)]) pools.push(w.idx(x, y));
      }
    }
    if (!pools.length) return;
    const i = pools[Math.floor(Math.random() * pools.length)];
    const x = center(i % w.w) + Math.round(between(-4, 4));
    const y = center(Math.floor(i / w.w)) + Math.round(between(-3, 4));
    const img = this.add(F.Drop, x, y - DRIP_HIGH, DEPTH.fx);
    this.passing.push({
      img,
      t: 0,
      life: DRIP_FALL,
      // it falls faster as it falls
      step: (k) => img.setY(Math.round(y - DRIP_HIGH * (1 - k * k))),
      done: () => this.once([F.Ripple0, F.Ripple1], x, y, 380, 0.8),
    });
  }

  // ------------------------------------------------------------------ taking down

  private empty(): void {
    for (const f of this.frogs) f.img.destroy();
    for (const f of this.flutters) f.img.destroy();
    for (const p of this.passing) {
      p.img.destroy();
      p.with?.destroy();
    }
    this.frogs = [];
    this.flutters = [];
    this.passing = [];
  }

  clear(): void {
    this.empty();
    this.heard = [];
    this.world = null;
    audio.onAir(null);
  }
}
