// The hour of the day over a map's open ground. Mood, not rules: nothing here is read by the simulation.
//
// Each frame a light map the size of the view is painted: white under a roof, the hour's colour under the open
// sky, and warm pools brushed in round every lit fire and round the hero. It is multiplied over the world, so
// what stands in a pool keeps its own colours, lit warm, and what stands outside it falls into the dusk. The
// additive glows in scenery.ts still go on top, as the bloom in the air.
import Phaser from 'phaser';
import { MAX_VIEW_H, MAX_VIEW_W, TILE } from '../types';
import type { Grade, MapDef } from '../world/mapdef';
import { DEPTH, type GameScene } from './scene';
import type { World } from './world';

type Img = Phaser.GameObjects.Image;

interface Hour {
  /** What the open ground is multiplied by, away from any light, unless the map sets its own. */
  ambient: number;
  /** How strong the additive glows over the fires and the hero are kept, against full day. */
  bloom: number;
  /** How far the hero's own pool reaches, in pixels, how strong it is and its colour. */
  hero: { r: number; peak: number; tint: number };
}

const HOURS: Record<Exclude<Grade, 'day'>, Hour> = {
  dusk: { ambient: 0x7c70a8, bloom: 0.45, hero: { r: 76, peak: 0.34, tint: 0xffd2a0 } },
  night: { ambient: 0x3c4378, bloom: 0.6, hero: { r: 70, peak: 0.5, tint: 0xffc890 } },
};

/** A light that falls on the ground: where, how far, how strong right now (0 to 1) and its colour. */
export interface Pool {
  x: number;
  y: number;
  r: number;
  strength: number;
  tint: number;
}

/** The pools of the lights scenery.ts knows, by what they are. */
export const POOLS: Record<'campfire' | 'brazier' | 'lamp', { r: number; peak: number; tint: number }> = {
  campfire: { r: 118, peak: 0.95, tint: 0xffa050 },
  brazier: { r: 72, peak: 0.85, tint: 0xffa860 },
  lamp: { r: 72, peak: 0.7, tint: 0x9fc8ff },
};

/** How far past the view the light map reaches, so a shake of the screen never shows its edge. */
const MARGIN = 32;
/** The pool texture's radius in its own pixels: it is scaled to each light's reach. */
const POOL_R = 64;
const BANDS = 10;
const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];

/** A debug aid: `?grade=off`, `?grade=dusk` or `?grade=night` in the address gives every map that hour. */
const FORCED = typeof location === 'undefined' ? null : new URLSearchParams(location.search).get('grade');

const FORCED_HOUR = FORCED === 'dusk' || FORCED === 'night' ? FORCED : null;

/** The hour a map is played at this time: its own, or the one forced on every map with `?grade=`. */
export function gradeOf(def: Pick<MapDef, 'grade'>): Grade {
  return FORCED === 'off' ? 'day' : FORCED_HOUR ?? def.grade ?? 'day';
}

export class Dusk {
  private hour: Hour | null = null;
  private map: Phaser.GameObjects.RenderTexture | null = null;
  private sky: Img | null = null;
  private pool: Img | null = null;
  /** The lights of the last frame the world ran, painted again on every frame drawn, the world running or not. */
  private pools: Pool[] = [];
  /** The camera has painted the light map since the world last ran. */
  private followed = false;

  constructor(private scene: GameScene) {}

  /** How strong the additive glows are kept: 1 in full day, less where the light map already lights the ground. */
  get bloom(): number {
    return this.hour?.bloom ?? 1;
  }

  /** The pool of light, painted once: it falls off in dithered bands like the game's other light. */
  static textures(scene: Phaser.Scene): void {
    const d = POOL_R * 2;
    const tex = scene.textures.createCanvas('dusk-pool', d, d)!;
    const ctx = tex.getContext();
    const image = ctx.createImageData(d, d);
    for (let y = 0; y < d; y++) {
      for (let x = 0; x < d; x++) {
        const i = (y * d + x) * 4;
        image.data.fill(255, i, i + 3);
        const k = Math.hypot(x + 0.5 - POOL_R, y + 0.5 - POOL_R) / POOL_R;
        if (k >= 1) continue;
        const v = (1 - k) ** 1.4 * BANDS;
        const th = (BAYER[(y & 3) * 4 + (x & 3)] + 0.5) / 16;
        image.data[i + 3] = Math.round((255 * (Math.floor(v) + (v - Math.floor(v) > th ? 1 : 0))) / BANDS);
      }
    }
    ctx.putImageData(image, 0, 0);
    tex.refresh();
  }

  /** Sets up the hour of a freshly loaded map. A map in daylight gets nothing. */
  build(world: World): void {
    this.clear();
    const grade = gradeOf(world.def);
    if (grade === 'day') return;
    this.hour = HOURS[grade];
    // the map's own colour for its own hour; an hour forced for a look, even the map's own, gets that hour's colour
    const ambient = FORCED_HOUR ? this.hour.ambient : (world.def.ambient ?? this.hour.ambient);
    const s = this.scene;

    // One texel a tile, opaque where the sky is open: stretched over the map and blended, the hour falls on the
    // outdoors and leaves the dungeon alone, with a soft edge at the door.
    const tex = s.textures.createCanvas('dusk-sky', world.w, world.h)!;
    const image = tex.getContext().createImageData(world.w, world.h);
    for (let i = 0; i < world.w * world.h; i++) {
      image.data.fill(255, i * 4, i * 4 + 3);
      image.data[i * 4 + 3] = world.def.indoor[i] ? 0 : 255;
    }
    tex.getContext().putImageData(image, 0, 0);
    tex.refresh();
    tex.setFilter(Phaser.Textures.FilterMode.LINEAR);

    // the stamps are drawn into the light map only, never on their own
    this.sky = s.make.image({ key: 'dusk-sky', origin: 0 }, false).setScale(TILE).setTint(ambient);
    this.pool = s.make.image({ key: 'dusk-pool' }, false).setBlendMode(Phaser.BlendModes.ADD);
    // Under the warning circles and the effects, as the weather's tints are: the dusk never hides a blow coming.
    this.map = s.add.renderTexture(0, 0, MAX_VIEW_W + MARGIN * 2, MAX_VIEW_H + MARGIN * 2).setOrigin(0).setDepth(DEPTH.fx - 3.5).setBlendMode(Phaser.BlendModes.MULTIPLY);
    s.localOnly.add(this.map);
    s.cameras.main.on(Phaser.Cameras.Scene2D.Events.FOLLOW_UPDATE, this.follow, this);
    s.events.on(Phaser.Scenes.Events.PRE_RENDER, this.settle, this);
  }

  /** Takes the lights of a frame of the world. */
  update(pools: Pool[]): void {
    this.pools = pools;
    // a camera that follows nobody (as a map loads) sends no word, so the light map is painted from here instead
    if (!this.followed) this.paint();
    this.followed = false;
  }

  private follow(): void {
    this.followed = true;
    this.paint();
  }

  /**
   * Before the frame is drawn: a camera that follows nobody is already where it will look, and sends no word as it is
   * moved (centred on a checkpoint as a map loads, with the world stood still for the ready screen). If it has moved
   * since the light map was painted, the map is painted again where the camera is. A following camera has not settled
   * yet here; it paints when it has.
   */
  private settle(): void {
    const map = this.map;
    if (!map) return;
    const cam = this.scene.cameras.main;
    if (map.x !== Math.floor(cam.scrollX) - MARGIN || map.y !== Math.floor(cam.scrollY) - MARGIN) this.paint();
  }

  /**
   * Paints the light map: the hour, then every pool of light in or near the view. It is painted as the camera
   * settles where it looks for the frame, just before it draws, so the two never part. The camera moves on while the
   * world stands still (a turn passing to a hero elsewhere, the pause menu, the pack), and a light map painted only
   * while the world runs would be left behind, its edge showing as a line with the full day past it.
   */
  private paint(): void {
    const { map, sky, pool, hour } = this;
    if (!map || !sky || !pool || !hour) return;
    // the hero the camera follows, read as it is painted: when a turn passes, their pool is already round them
    const eye = this.scene.eye;
    const hero = eye && !eye.dead ? { x: Math.round(eye.x), y: Math.round(eye.y) - 4 } : null;
    const cam = this.scene.cameras.main;
    const ox = Math.floor(cam.scrollX) - MARGIN;
    const oy = Math.floor(cam.scrollY) - MARGIN;
    map.setPosition(ox, oy);
    map.fill(0xffffff, 1);
    // The sky and every pool each have a pass of their own, never one batch. Batched, the light does not add up as
    // it should: a change of blend mode redraws what is already batched in the new mode (the hour would be added on
    // instead of laid down), and in Chrome a pool batched after another wipes out the light under its own empty
    // corners, so where two pools overlap a straight line shows along the edge of the later one's square.
    map.draw(sky, -ox, -oy);
    const brush = (x: number, y: number, r: number, alpha: number, tint: number): void => {
      if (alpha <= 0 || x + r < ox || y + r < oy || x - r > ox + map.width || y - r > oy + map.height) return;
      pool.setScale(r / POOL_R).setAlpha(alpha).setTint(tint);
      map.draw(pool, Math.round(x - ox), Math.round(y - oy));
    };
    if (hero) brush(hero.x, hero.y, hour.hero.r, hour.hero.peak, hour.hero.tint);
    for (const p of this.pools) brush(p.x, p.y, p.r, p.strength, p.tint);
  }

  clear(): void {
    this.scene.cameras.main?.off(Phaser.Cameras.Scene2D.Events.FOLLOW_UPDATE, this.follow, this);
    this.scene.events.off(Phaser.Scenes.Events.PRE_RENDER, this.settle, this);
    this.map?.destroy();
    this.sky?.destroy();
    this.pool?.destroy();
    this.map = this.sky = this.pool = null;
    this.hour = null;
    this.pools = [];
    this.followed = false;
    if (this.scene.textures.exists('dusk-sky')) this.scene.textures.remove('dusk-sky');
  }
}
