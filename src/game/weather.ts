// The weather over the outdoor half of a map: cloud shadows, leaves on the wind, rain, mist, fog, lightning. Like the rest of the
// scenery it is mood, not rules. Nothing here is read by the simulation, nothing is sent to the other screen, and a
// flash of lightning shows no more of the map than the hero could already see: it is all drawn under the fog.
import Phaser from 'phaser';
import { T } from '../art/manifest';
import { audio } from '../audio/audio';
import { run } from '../core';
import { seeded } from '../rng';
import { TILE } from '../types';
import { weatherOf, type Weather } from '../world/mapdef';
import { gradeOf } from './dusk';
import { DEPTH, type GameScene } from './scene';
import type { World } from './world';

type Img = Phaser.GameObjects.Image;

/** What a weather puts in the air. */
interface Sky {
  /** How hard the wind blows at the top of a gust, in pixels a second. */
  wind: number;
  /** Leaves carried on the wind: how many at the top of a gust, and their colours. */
  leaves?: { max: number; tints: number[] };
  /** Rain: how many drops are in view at its heaviest. A passing rain comes over, stops and comes back. */
  rain?: { max: number; passing?: boolean };
  /** Banks of mist: how many are in view, their colour, how thick and how large. Wet mist keeps to the water. */
  mist?: { max: number; tint: number; alpha: number; scale: number; wet?: boolean };
  /** A still tint over all open ground. */
  haze?: { tint: number; alpha: number };
  /** Broken cloud overhead: how fast its shadows cross the ground, pixels a second, and how dark they are. */
  clouds?: { speed: number; alpha: number };
  lightning?: boolean;
}

/** The woods' leaves are the yellows and rusts of ones that have let go: green ones are lost against the grass. */
const WOOD_LEAVES = [0xf0cc48, 0xe89a34, 0xd0642c, 0xd8e070];
const DEAD_LEAVES = [0xa87c4c, 0x8c6a50, 0xc09860];
/** Mist is grey-blue and fog a colder grey: never green, which is the colour of a gas vent's poison. */
const MIST = 0xc4d2dc;
const FOG = 0xb4bcd6;

const SKIES: Record<Weather, Sky> = {
  // the days with a sky to see have cloud crossing it; under mist, fog or steady rain the light is flat
  clear: { wind: 0, clouds: { speed: 5, alpha: 0.2 } },
  breeze: { wind: 58, leaves: { max: 16, tints: WOOD_LEAVES }, clouds: { speed: 10, alpha: 0.2 } },
  shower: { wind: 40, leaves: { max: 6, tints: WOOD_LEAVES }, rain: { max: 70, passing: true }, clouds: { speed: 13, alpha: 0.22 } },
  mist: { wind: 5, mist: { max: 12, tint: MIST, alpha: 0.34, scale: 1, wet: true }, haze: { tint: MIST, alpha: 0.07 } },
  drizzle: { wind: 14, mist: { max: 7, tint: MIST, alpha: 0.28, scale: 1, wet: true }, haze: { tint: MIST, alpha: 0.04 }, rain: { max: 38 } },
  fog: { wind: 9, mist: { max: 10, tint: FOG, alpha: 0.38, scale: 1.5 }, haze: { tint: FOG, alpha: 0.08 }, leaves: { max: 5, tints: DEAD_LEAVES } },
  storm: { wind: 78, leaves: { max: 14, tints: DEAD_LEAVES }, rain: { max: 90 }, mist: { max: 3, tint: FOG, alpha: 0.24, scale: 1.3 }, lightning: true },
};

/** Water and mire: where a wet mist lies thickest. */
const WET = new Set<number>([T.Water, T.Bog, T.Bog2, T.Murk, T.Sinking, T.Puddle, T.Shoal, T.Sea, T.Swell, T.Reef]);

/** How much of a wet mist gathers over dry ground, beside what gathers over water. */
const DRY_MIST = 0.4;

/** How dark the heaviest rain makes the day. */
const GLOOM = 0.2;
const GLOOM_TINT = 0x141c34;
const RAIN_TINT = 0xb8cce4;
/** The shadow of a cloud: the same cold dark as the rain's. It is one picture laid edge to edge over the whole map. */
const CLOUD_TINT = GLOOM_TINT;
const CLOUD_W = 512;
const CLOUD_H = 256;
/** How much of the sky is cloud, and how far a cloud's shadow drifts down the map for each pixel it goes along it. */
const CLOUD_COVER = 0.4;
const CLOUD_SLANT = 0.3;
/** How fast rain falls, pixels a second, and how far it leans with the strongest wind. */
const RAIN_SPEED = 230;
const RAIN_LEAN = 0.4;
/** A wind this strong, pixels a second, drives the rain: its streaks lean. */
const DRIVING = 40;
const SPLASH_MS = 110;
/** Lightning: its colour, and how bright the sky is at each moment of a strike. It flickers twice and dies away. */
const FLASH_TINT = 0xcfe0ff;
const FLASH: [ms: number, alpha: number][] = [[0, 0.3], [60, 0.06], [140, 0.24], [220, 0.16], [520, 0]];
/** How many tiles into a doorway the rain and the thunder are still heard. */
const EARSHOT = 7;

/** The air is never quite still: on a clear day, and in mist and fog, this much wind (pixels a second) still stirs the trees. */
const LIGHT_AIR = 14;
/** The waves the wind comes over the map in: how long each is, in pixels, how much faster than the first the second runs, and how far each leans across the wind. */
const WAVES = [{ len: 150, pace: 1, slant: 0.3, part: 0.65 }, { len: 86, pace: 1.7, slant: -0.5, part: 0.35 }];

/** A debug aid: `?weather=storm` in the address gives every run that weather. */
const FORCED = typeof location === 'undefined' ? null : new URLSearchParams(location.search).get('weather');

const tx = (px: number): number => Math.floor(px / TILE);
const clamp01 = (v: number): number => Math.max(0, Math.min(1, v));
const between = (a: number, b: number): number => a + Math.random() * (b - a);
const stillness = (): boolean => typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];

interface Drop {
  img: Img;
  splash: Img;
  x: number;
  y: number;
  /** ms until it lands. */
  left: number;
  /** ms its splash has left to show. */
  wet: number;
  /** It falls over open ground: a drop that would land under a roof is not drawn. */
  shown: boolean;
}

interface Leaf {
  img: Img;
  x: number;
  y: number;
  /** How readily the wind takes it, and how fast it sinks. */
  speed: number;
  sink: number;
  age: number;
  seed: number;
}

interface Bank {
  img: Img;
  x: number;
  y: number;
  vx: number;
  age: number;
  life: number;
  peak: number;
  /** Fades it out where it has drifted under a roof. */
  open: number;
}

/** A white texture whose alpha alone is painted, a pixel at a time. */
function paintAlpha(scene: Phaser.Scene, key: string, w: number, h: number, alpha: (x: number, y: number) => number): void {
  const tex = scene.textures.createCanvas(key, w, h)!;
  const ctx = tex.getContext();
  const image = ctx.createImageData(w, h);
  for (let i = 0; i < w * h; i++) {
    image.data.fill(255, i * 4, i * 4 + 3);
    image.data[i * 4 + 3] = Math.round(255 * clamp01(alpha(i % w, Math.floor(i / w))));
  }
  ctx.putImageData(image, 0, 0);
  tex.refresh();
}

/**
 * Paints the cloud shadows, the first time a run has a sky that casts them. It is the one texture here that takes
 * real work to make, so a run without clouds, or a renderer that cannot draw them, never pays for it.
 */
function cloudTexture(scene: Phaser.Scene): void {
  if (scene.textures.exists('cloud')) return;
  // The shadows of a sky of broken cloud: soft noise that meets itself at every edge, cut off at a level that leaves
  // CLOUD_COVER of it. A shadow is flat inside and thins in two dithered bands at its rim.
  const rng = seeded(7, 'cloud');
  const octaves = [[4, 1], [8, 0.5], [16, 0.25], [32, 0.12]].map(([across, weight]) => {
    const down = (across * CLOUD_H) / CLOUD_W;
    return { across, down, weight, at: Float32Array.from({ length: across * down }, () => rng.next()) };
  });
  const ease = (k: number): number => k * k * (3 - 2 * k);
  const noise = (x: number, y: number): number => {
    let sum = 0;
    for (const o of octaves) {
      const fx = (x / CLOUD_W) * o.across;
      const fy = (y / CLOUD_H) * o.down;
      const x0 = Math.floor(fx);
      const y0 = Math.floor(fy);
      const at = (cx: number, cy: number): number => o.at[(cy % o.down) * o.across + (cx % o.across)];
      const kx = ease(fx - x0);
      const top = at(x0, y0) + (at(x0 + 1, y0) - at(x0, y0)) * kx;
      const bottom = at(x0, y0 + 1) + (at(x0 + 1, y0 + 1) - at(x0, y0 + 1)) * kx;
      sum += (top + (bottom - top) * ease(fy - y0)) * o.weight;
    }
    return sum;
  };
  const field = Float32Array.from({ length: CLOUD_W * CLOUD_H }, (_v, i) => noise(i % CLOUD_W, Math.floor(i / CLOUD_W)));
  const level = Float32Array.from(field).sort()[Math.floor(field.length * (1 - CLOUD_COVER))];
  paintAlpha(scene, 'cloud', CLOUD_W, CLOUD_H, (x, y) => {
    const v = clamp01((field[y * CLOUD_W + x] - level) / 0.05) * 2;
    const th = (BAYER[(y & 3) * 4 + (x & 3)] + 0.5) / 16;
    return (Math.floor(v) + (v - Math.floor(v) > th ? 1 : 0)) / 2;
  });
}

export class WeatherLayer {
  /** The weather of the run that is loaded. */
  kind: Weather = 'clear';
  /** How hard it is raining right now, 0 to 1. The birds and the fireflies keep out of it. */
  rain = 0;
  private sky: Sky = SKIES.clear;
  private world: World | null = null;
  private still = false;
  /** Which way the wind blows: 1 to the right, -1 to the left. */
  dir = 1;
  /**
   * How hard the wind is blowing right now, for whatever it bends: about 1 at the top of a breeze's gust and half as
   * much again in a storm, a fifth of that on a clear day, and nothing for a player who asked for less motion.
   */
  force = 0;
  /** How far along the wind's waves have run, in pixels. */
  private ran = 0;
  /** Where this run's gusts and showers are in their cycles when it starts. */
  private phase = 0;
  private haze: Img | null = null;
  private gloom: Img | null = null;
  private flash: Img | null = null;
  /** The shadows of the clouds, the open sky they are cut to, and how far they have drifted. */
  private clouds: Phaser.GameObjects.TileSprite | null = null;
  private cloudCut: Img | null = null;
  private cloudX = 0;
  private cloudY = 0;
  private drops: Drop[] = [];
  private leaves: Leaf[] = [];
  private banks: Bank[] = [];
  /** ms until the next lightning, ms since the last began (or -1), and ms until its thunder is heard (or -1). */
  private strike = 0;
  private flashT = -1;
  private thunder = -1;
  /** How far off the last strike was, 0 to 1: the further, the later and the lower its thunder. */
  private farness = 0;
  /** The tile the listener stood on when the nearness of the open sky was last worked out, and what it came to. */
  private earTile = -1;
  private near = 1;

  constructor(private scene: GameScene) {}

  /** Textures that are painted rather than authored. */
  static textures(scene: Phaser.Scene): void {
    const paint = (key: string, w: number, h: number, alpha: (x: number, y: number) => number): void => paintAlpha(scene, key, w, h, alpha);
    // a streak, brightest at its foot: one that falls straight, and one leaning to the right for rain driven by the
    // wind, which is flipped for a wind from the other side
    paint('rain', 1, 6, (_x, y) => 0.3 + y * 0.14);
    paint('rain-driven', 3, 7, (x, y) => (x === (y < 2 ? 0 : y < 5 ? 1 : 2) ? 0.3 + y * 0.115 : 0));
    paint('splash', 3, 2, (x, y) => (y === 1 ? (x === 1 ? 0 : 0.8) : x === 1 ? 0.5 : 0));
    paint('leaf', 4, 3, (x, y) => (y === 1 ? 1 : y === 0 ? (x === 1 || x === 2 ? 1 : 0) : x === 2 ? 0.8 : 0));
    // a bank of mist: a long soft shape that thins in dithered bands, like the firelight
    const mw = 76;
    const mh = 30;
    paint('mist', mw, mh, (x, y) => {
      const d = Math.hypot((x + 0.5 - mw / 2) / (mw / 2), (y + 0.5 - mh / 2) / (mh / 2));
      if (d >= 1) return 0;
      const v = (1 - d) ** 0.9 * 6;
      const th = (BAYER[(y & 3) * 4 + (x & 3)] + 0.5) / 16;
      return (Math.floor(v) + (v - Math.floor(v) > th ? 1 : 0)) / 6;
    });
  }

  /** Sets up the weather of the run over a freshly loaded map. */
  build(world: World): void {
    this.clear();
    const s = this.scene;
    const seed = run().seed;
    const rolled = weatherOf(world.def, seed);
    this.kind = FORCED && FORCED in SKIES ? (FORCED as Weather) : rolled;
    this.sky = SKIES[this.kind];
    this.world = world;
    this.still = stillness();
    const rng = seeded(seed, 'sky');
    this.dir = rng.chance(0.5) ? 1 : -1;
    this.phase = rng.range(0, Math.PI * 2);
    this.strike = between(5000, 12000);
    const { haze, rain, lightning } = this.sky;
    // cloud shadows belong to a day with a sky to see: at dusk or by night they would cross ground lit by the fires
    const clouds = gradeOf(world.def) === 'day' ? this.sky.clouds : undefined;
    if (!haze && !rain && !lightning && !clouds) return;

    // One texel a tile, white where the sky is open: stretched over the map and blended, it tints the outdoors and
    // leaves the dungeon alone, with a soft edge at the door.
    const tex = s.textures.createCanvas('sky', world.w, world.h)!;
    const image = tex.getContext().createImageData(world.w, world.h);
    for (let i = 0; i < world.w * world.h; i++) {
      image.data.fill(255, i * 4, i * 4 + 3);
      image.data[i * 4 + 3] = world.def.indoor[i] ? 0 : 255;
    }
    tex.getContext().putImageData(image, 0, 0);
    tex.refresh();
    tex.setFilter(Phaser.Textures.FilterMode.LINEAR);
    // No weather makes a fight harder to read. The tints go over whoever walks there, evenly, and under the red
    // circles that warn of a blow. Mist lies on the ground itself, under everyone's feet (see `drift`). What falls
    // or flies goes over everything, and under the fog.
    const ground = DEPTH.fx - 3;
    const air = DEPTH.fog - 3;
    const sheet = (depth: number): Img => {
      const img = s.add.image(0, 0, 'sky').setOrigin(0).setScale(TILE).setDepth(depth).setVisible(false);
      s.localOnly.add(img);
      return img;
    };
    // with nothing drifting, the still tint stands in for the banks of mist
    if (haze) this.haze = sheet(ground).setTint(haze.tint).setAlpha(haze.alpha * (this.still ? 1.8 : 1)).setVisible(true);
    if (rain) this.gloom = sheet(ground + 0.2).setTint(GLOOM_TINT);
    if (lightning && !this.still) this.flash = sheet(air).setTint(FLASH_TINT).setBlendMode(Phaser.BlendModes.ADD);
    // Cloud shadows cross everything under the open sky, treetops and heroes alike, and stop at the dungeon door: the
    // one picture covers the map and is cut to the sky's shape. They lie where they are for a player who asked for
    // less motion. Only WebGL can cut one picture to another's shape.
    if (clouds && s.renderer.type === Phaser.WEBGL) {
      cloudTexture(s);
      this.cloudX = rng.range(0, CLOUD_W);
      this.cloudY = rng.range(0, CLOUD_H);
      this.cloudCut = s.make.image({ x: 0, y: 0, key: 'sky' }, false).setOrigin(0).setScale(TILE);
      this.clouds = s.add.tileSprite(0, 0, world.w * TILE, world.h * TILE, 'cloud').setOrigin(0).setTint(CLOUD_TINT).setAlpha(clouds.alpha).setDepth(ground - 0.2);
      this.clouds.setMask(this.cloudCut.createBitmapMask());
      s.localOnly.add(this.clouds);
    }
    if (rain && !this.still) {
      for (let i = 0; i < rain.max; i++) {
        const img = s.add.image(0, 0, this.sky.wind >= DRIVING ? 'rain-driven' : 'rain').setOrigin(0.5, 1).setTint(RAIN_TINT).setAlpha(between(0.55, 0.9)).setFlipX(this.dir < 0).setDepth(air + 0.5).setVisible(false);
        const splash = s.add.image(0, 0, 'splash').setOrigin(0.5, 1).setTint(RAIN_TINT).setDepth(ground + 0.4).setVisible(false);
        s.localOnly.add(img).add(splash);
        // their first falls are spread out, so the rain does not arrive as one sheet
        this.drops.push({ img, splash, x: 0, y: 0, left: Math.random() * 300, wet: 0, shown: false });
      }
    }
  }

  /** True over open ground: inside the map and under no roof. */
  private open(px: number, py: number): boolean {
    const w = this.world!;
    return w.inside(tx(px), tx(py)) && !w.indoor(tx(px), tx(py));
  }

  update(dt: number): void {
    const w = this.world;
    if (!w) return;
    const s = this.scene;
    const sky = this.sky;
    const t = s.clock;
    // the wind comes in gusts, and the leaves and the rain go with them
    const gust = this.still ? 0.5 : clamp01(0.5 + 0.34 * Math.sin(t / 2900 + this.phase) + 0.24 * Math.sin(t / 1130 + this.phase * 2.3));
    const wind = Math.max(sky.wind, LIGHT_AIR);
    this.force = this.still ? 0 : (wind / 80) * (0.5 + gust);
    this.ran += ((30 + wind * 0.6) * dt) / 1000;
    this.rain = !sky.rain ? 0 : sky.rain.passing ? clamp01(0.45 + 0.9 * Math.sin(t / 26000 + this.phase)) : 0.82 + 0.18 * Math.sin(t / 9000 + this.phase);
    this.gloom?.setVisible(this.rain > 0.01).setAlpha(this.rain * GLOOM);
    if (this.clouds && sky.clouds) {
      // they go the way the wind blows and a little down the map, and are lost in the grey when the rain comes over
      const step = this.still ? 0 : (sky.clouds.speed * dt) / 1000;
      this.cloudX += this.dir * step;
      this.cloudY += CLOUD_SLANT * step;
      this.clouds.setTilePosition(-Math.round(this.cloudX), -Math.round(this.cloudY)).setAlpha(sky.clouds.alpha * (1 - this.rain));
    }

    this.listen();
    audio.rain(this.rain * this.near, s.indoors);
    if (sky.lightning) this.storm(dt);
    if (this.still) return;
    if (sky.rain) this.fall(dt, gust, sky.rain.max);
    if (sky.leaves) this.blow(dt, gust, sky.leaves);
    if (sky.mist) this.drift(dt, sky.mist);
  }

  /**
   * Where a place is in the waves the wind crosses the map in: 1 on a crest, -1 in a trough. Trees and grass lean as a
   * crest passes over them, so a gust is seen to travel.
   */
  wave(px: number, py: number): number {
    let v = 0;
    for (const w of WAVES) v += w.part * Math.sin(((px * this.dir + py * w.slant - this.ran * w.pace) / w.len) * Math.PI * 2);
    return v;
  }

  /**
   * How much of the weather the listener hears: all of it under the open sky, half of it in a doorway, and less with
   * every tile further in, counted the way a hero would walk and never through a wall.
   */
  private listen(): void {
    const w = this.world!;
    const e = this.scene.eye;
    if (!e) return;
    const from = w.idx(tx(e.x), tx(e.y));
    if (from === this.earTile) return;
    this.earTile = from;
    if (!w.indoor(tx(e.x), tx(e.y))) {
      this.near = 1;
      return;
    }
    this.near = 0;
    const steps = new Map<number, number>([[from, 0]]);
    const queue = [from];
    for (let q = 0; q < queue.length; q++) {
      const i = queue[q];
      const n = steps.get(i)!;
      if (!w.def.indoor[i]) {
        this.near = 0.5 * (1 - (n - 1) / EARSHOT);
        return;
      }
      if (n >= EARSHOT) continue;
      const x = i % w.w;
      const y = Math.floor(i / w.w);
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const j = w.idx(x + dx, y + dy);
        if (!w.inside(x + dx, y + dy) || steps.has(j) || w.solid(x + dx, y + dy)) continue;
        steps.set(j, n + 1);
        queue.push(j);
      }
    }
  }

  /** Lightning, and its thunder a moment after. */
  private storm(dt: number): void {
    if (this.flashT >= 0) {
      this.flashT += dt;
      const at = FLASH.findIndex(([ms]) => ms > this.flashT);
      if (at < 0) this.flashT = -1;
      else {
        const [m0, a0] = FLASH[at - 1];
        const [m1, a1] = FLASH[at];
        // the flickers are sudden; only the last of the light dies away
        this.flash?.setAlpha(at === FLASH.length - 1 ? a0 + ((a1 - a0) * (this.flashT - m0)) / (m1 - m0) : a0);
      }
      this.flash?.setVisible(this.flashT >= 0);
    }
    if (this.thunder >= 0 && (this.thunder -= dt) < 0) {
      // a strike close by is loud and sharp, one far off is a low roll
      const far = this.farness;
      if (this.near > 0) audio.sfx('thunder', { vol: this.near * (1 - far * 0.6), pitch: 1.15 - far * 0.4 });
    }
    if ((this.strike -= dt) > 0) return;
    this.strike = between(7000, 21000);
    this.flashT = 0;
    this.farness = Math.random();
    this.thunder = 250 + this.farness * 1500;
  }

  /** Rain: each drop falls a little way to the spot where it lands, leaves a fleck of spray there, and starts again. */
  private fall(dt: number, gust: number, max: number): void {
    const cam = this.scene.cameras.main;
    const sec = dt / 1000;
    const vx = this.dir * RAIN_SPEED * RAIN_LEAN * (this.sky.wind / 80) * (0.6 + 0.4 * gust);
    const falling = Math.round(this.rain * max);
    this.drops.forEach((d, i) => {
      if (d.wet > 0) {
        d.wet -= dt;
        d.splash.setVisible(d.wet > 0).setAlpha(clamp01(d.wet / SPLASH_MS) * 0.6);
      }
      d.left -= dt;
      if (d.left > 0) {
        d.x += vx * sec;
        d.y += RAIN_SPEED * sec;
      } else {
        if (d.shown) {
          d.splash.setPosition(Math.round(d.x), Math.round(d.y));
          d.wet = SPLASH_MS;
        }
        // a drop the rain has no use for just now waits out of sight
        d.shown = false;
        if (i < falling) {
          const lx = cam.worldView.x + between(-16, cam.worldView.width + 16);
          const ly = cam.worldView.y + between(-8, cam.worldView.height + 16);
          d.left = between(130, 240);
          d.x = lx - (vx * d.left) / 1000;
          d.y = ly - (RAIN_SPEED * d.left) / 1000;
          d.shown = this.open(lx, ly) && this.open(d.x, d.y);
        }
      }
      d.img.setVisible(d.shown).setPosition(Math.round(d.x), Math.round(d.y));
    });
  }

  /** Leaves on the wind: they come in at the windward edge with each gust, tumble across and are gone. */
  private blow(dt: number, gust: number, o: { max: number; tints: number[] }): void {
    const s = this.scene;
    const cam = s.cameras.main;
    const sec = dt / 1000;
    const wind = this.sky.wind * (0.35 + gust);
    for (const l of this.leaves) {
      l.age += dt;
      l.x += this.dir * wind * l.speed * sec;
      l.y += (l.sink + Math.sin(l.age / 280 + l.seed) * 16) * sec;
      l.img.setPosition(Math.round(l.x), Math.round(l.y)).setAngle((Math.floor(l.age / 150 + l.seed) % 4) * 90).setVisible(this.open(l.x, l.y));
    }
    const gone = (l: Leaf): boolean => (l.x - cam.worldView.centerX) * this.dir > cam.worldView.width / 2 + 24 || Math.abs(l.y - cam.worldView.centerY) > cam.worldView.height / 2 + 40 || (l.x - cam.worldView.centerX) * this.dir < -cam.worldView.width / 2 - 60;
    if (this.leaves.some(gone)) {
      for (const l of this.leaves) if (gone(l)) l.img.destroy();
      this.leaves = this.leaves.filter((l) => !gone(l));
    }
    if (this.leaves.length >= Math.round(o.max * gust * gust) || Math.random() > dt / 90) return;
    const x = cam.worldView.x + (this.dir > 0 ? -8 : cam.worldView.width + 8);
    const y = cam.worldView.y + between(-20, cam.worldView.height - 10);
    const img = s.add.image(x, y, 'leaf').setTint(o.tints[Math.floor(Math.random() * o.tints.length)]).setDepth(DEPTH.fog - 2.5).setVisible(false);
    s.localOnly.add(img);
    this.leaves.push({ img, x, y, speed: between(0.7, 1.3), sink: between(3, 16), age: 0, seed: Math.random() * 100 });
  }

  /**
   * Banks of mist: each gathers somewhere in view, drifts a little way downwind and thins away again. They lie on the
   * ground, over the shadows and under everything that stands on it: a hero or a monster in the mist is as plain to
   * see as one out of it.
   */
  private drift(dt: number, o: NonNullable<Sky['mist']>): void {
    const s = this.scene;
    const w = this.world!;
    const cam = s.cameras.main;
    const sec = dt / 1000;
    for (const b of this.banks) {
      b.age += dt;
      b.x += b.vx * sec;
      b.open = clamp01(b.open + (this.open(b.x, b.y) ? 1 : -1) * (dt / 500));
      b.img.setPosition(Math.round(b.x), Math.round(b.y)).setAlpha(b.peak * b.open * Math.sin(Math.PI * clamp01(b.age / b.life)));
    }
    const gone = (b: Bank): boolean => b.age >= b.life || Math.abs(b.x - cam.worldView.centerX) > cam.worldView.width / 2 + 110 || Math.abs(b.y - cam.worldView.centerY) > cam.worldView.height / 2 + 70;
    if (this.banks.some(gone)) {
      for (const b of this.banks) if (gone(b)) b.img.destroy();
      this.banks = this.banks.filter((b) => !gone(b));
    }
    if (this.banks.length >= o.max || Math.random() > dt / 300) return;
    const x = cam.worldView.x + between(-40, cam.worldView.width + 40);
    const y = cam.worldView.y + between(-20, cam.worldView.height + 20);
    const half = 26 * o.scale;
    if (!this.open(x, y) || !this.open(x - half, y) || !this.open(x + half, y)) return;
    // only over ground the party has seen: the rest is black, and a bank there would be one fewer in sight
    if (!w.explored[w.idx(tx(x), tx(y))]) return;
    if (o.wet && !WET.has(w.tile(tx(x), tx(y))) && Math.random() > DRY_MIST) return;
    const size = o.scale * between(0.8, 1.25);
    const img = s.add.image(x, y, 'mist').setTint(o.tint).setScale(size, size * between(0.8, 1.1)).setFlipX(Math.random() < 0.5).setDepth(DEPTH.floor + 0.8 + Math.random() * 0.1).setAlpha(0);
    s.localOnly.add(img);
    const life = between(9000, 16000);
    // it is already part of the way in, so mist is not long in coming to ground the hero has just reached
    this.banks.push({ img, x, y, vx: this.dir * (this.sky.wind * between(0.4, 0.9) + 1.5), age: life * between(0, 0.2), life, peak: o.alpha * between(0.65, 1), open: 1 });
  }

  /** Takes the weather down, ready for another map or none. */
  clear(): void {
    for (const d of this.drops) {
      d.img.destroy();
      d.splash.destroy();
    }
    for (const l of this.leaves) l.img.destroy();
    for (const b of this.banks) b.img.destroy();
    this.haze?.destroy();
    this.gloom?.destroy();
    this.flash?.destroy();
    this.clouds?.clearMask(true);
    this.clouds?.destroy();
    this.cloudCut?.destroy();
    this.haze = this.gloom = this.flash = null;
    this.clouds = this.cloudCut = null;
    if (this.scene.textures.exists('sky')) this.scene.textures.remove('sky');
    this.drops = [];
    this.leaves = [];
    this.banks = [];
    this.world = null;
    this.kind = 'clear';
    this.sky = SKIES.clear;
    this.rain = 0;
    this.force = 0;
    this.flashT = this.thunder = -1;
    this.earTile = -1;
    this.near = 1;
    audio.rain(0, false);
  }
}
