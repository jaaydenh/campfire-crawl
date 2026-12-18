// The world never stands quite still: treetops, reeds and tufts of grass lean as the wind's waves pass over them, and
// water slides its glints about. Under a roof there is no wind, only a draught: it stirs the roots and cobwebs that
// hang down the walls. It is done by changing which frame the tiles in view are drawn with. Mood, not rules: the
// world's own tiles are never touched, only the pictures of them, and each screen stirs its own.
import type Phaser from 'phaser';
import { RIPPLE_FRAMES, RIPPLING, SWAYING, hangFrame, hangingOf, rippleTile, swayTile, swayTop, treetopOf } from '../art/manifest';
import { TILE, VIEW_H, VIEW_W } from '../types';
import type { Hero } from './ents';
import type { GameScene } from './scene';
import type { WeatherLayer } from './weather';
import type { World } from './world';

type Layer = Phaser.Tilemaps.TilemapLayer;

/** How long water holds one frame of its loop, in ms: in still air, and in the hardest wind. */
const RIPPLE_MS = [340, 200];
/** How hard the wind must lean on a treetop to bend it a little, and a lot. */
const BEND = [0.22, 0.72];
/**
 * Grass and reeds bend while a crest of the wind is over them. In still air only the highest crests do it; each
 * unit of wind lowers the bar by as much, down to `least`, where a tuft is bent about half the time.
 */
const TUFT = { calm: 0.75, least: -0.1 };
/**
 * Under a roof there is a draught in place of the wind, and the weather outside makes no difference to it. It comes
 * through from the west at `pace` pixels a second, in waves like the wind's (see the weather's own), and blows what
 * hangs from a wall to the east while a crest higher than `crest` is over it.
 */
const DRAUGHT = {
  crest: 0.3,
  pace: 26,
  waves: [{ len: 150, pace: 1, slant: 0.3, part: 0.65 }, { len: 86, pace: 1.7, slant: -0.5, part: 0.35 }],
};
/** How far out of step with its neighbours one tile may be, as a part of a wave. */
const OWN = 0.5;

const SWAYS = new Set<number>(SWAYING);
const RIPPLES = new Set<number>(RIPPLING);
/** A number from 0 to 1 that is a tile's own. */
const own = (x: number, y: number): number => ((Math.imul(x, 73856093) ^ Math.imul(y, 19349663)) >>> 0) / 4294967296;

export class Stir {
  private ground: Layer | null = null;
  private canopy: Layer | null = null;
  private hangings: Layer | null = null;
  private world: World | null = null;
  // A brushed tuft leans away from the boot, then springs back before the wind takes it.
  private lastStep = new WeakMap<Hero, { x: number; y: number }>();
  private brushed = new Map<number, { dir: number; until: number }>();
  /** How far round its loop the water is, in frames. */
  private loop = 0;
  /** How far the draught has come through, in pixels. */
  private ran = 0;

  constructor(private scene: GameScene) {}

  /** Takes the layer the terrain is drawn on, the one the treetops are on, and the one with whatever hangs down the walls. */
  build(ground: Layer, canopy: Layer, hangings: Layer, world: World): void {
    this.ground = ground;
    this.canopy = canopy;
    this.hangings = hangings;
    this.world = world;
    this.loop = 0;
    this.ran = 0;
  }

  /** Where a place indoors is in the waves of the draught: 1 on a crest, -1 in a trough. */
  private draught(px: number, py: number): number {
    let v = 0;
    for (const w of DRAUGHT.waves) v += w.part * Math.sin(((px + py * w.slant - this.ran * w.pace) / w.len) * Math.PI * 2);
    return v;
  }

  update(dt: number, weather: WeatherLayer): void {
    const w = this.world;
    if (!w || !this.ground || !this.canopy || !this.hangings) return;
    const now = this.scene.clock;
    for (const [i, brush] of this.brushed) if (brush.until <= now) this.brushed.delete(i);
    for (const h of this.scene.heroes) {
      // Remote heroes are interpolated on guests, where the host's movement flag is unavailable.
      const last = this.lastStep.get(h);
      if (!last) {
        this.lastStep.set(h, { x: h.x, y: h.y });
        continue;
      }
      const distance = Math.hypot(h.x - last.x, h.y - last.y);
      last.x = h.x;
      last.y = h.y;
      if (h.dead || !h.spr.visible || h.dash || distance < 0.01 || distance > TILE) continue;
      const cx = Math.floor(h.x / TILE), cy = Math.floor(h.y / TILE);
      for (let x = cx - 1; x <= cx + 1; x++) {
        const i = w.idx(x, cy);
        const dx = x * TILE + TILE / 2 - h.x;
        if (Math.abs(dx) > 12 || !w.visible[i] || !SWAYS.has(w.tiles[i])) continue;
        this.brushed.set(i, { dir: dx < 0 ? -1 : 1, until: now + 220 });
      }
    }
    const force = weather.force;
    this.loop += dt / (RIPPLE_MS[0] + (RIPPLE_MS[1] - RIPPLE_MS[0]) * Math.min(1, force));
    const frame = Math.floor(this.loop) % RIPPLE_FRAMES;
    this.ran += (DRAUGHT.pace * dt) / 1000;
    const crest = Math.max(TUFT.least, TUFT.calm - force);
    const cam = this.scene.cameras.main;
    const x0 = Math.max(0, Math.floor(cam.scrollX / TILE) - 1);
    const x1 = Math.min(w.w - 1, Math.floor((cam.scrollX + VIEW_W) / TILE) + 1);
    const y0 = Math.max(0, Math.floor(cam.scrollY / TILE) - 1);
    const y1 = Math.min(w.h - 1, Math.floor((cam.scrollY + VIEW_H) / TILE) + 1);
    const ground = this.ground.layer.data;
    const tops = this.canopy.layer.data;
    const hung = this.hangings.layer.data;
    for (let y = y0; y <= y1; y++) {
      for (let x = x0; x <= x1; x++) {
        const i = y * w.w + x;
        const t = w.tiles[i];
        const sways = SWAYS.has(t);
        const top = tops[y][x];
        const kind = top ? treetopOf(top.index) : -1; // a tile the scenery took away leaves a gap
        // the wind stops at the dungeon door, and so does everything it bends
        const wave = (sways || kind >= 0) && !w.def.indoor[i] ? weather.wave(x * TILE + 8, y * TILE + 8) + (own(x, y) - 0.5) * OWN : -9;
        // any other tile is left as the scene drew it
        const brush = sways ? this.brushed.get(i) : undefined;
        const lean = brush ? (brush.until - now > 65 ? brush.dir : -brush.dir) : wave > crest ? weather.dir : 0;
        const want = sways ? swayTile(t, lean) : RIPPLES.has(t) ? rippleTile(t, frame) : -1;
        const tile = ground[y][x];
        if (want >= 0 && tile && tile.index !== want) tile.index = want;
        const hang = hung[y][x];
        const what = hang ? hangingOf(hang.index) : -1;
        if (hang && what >= 0) {
          const blown = hangFrame(what, this.draught(x * TILE + 8, y * TILE + 8) + (own(x, y) - 0.5) * OWN > DRAUGHT.crest ? 1 : 0);
          if (hang.index !== blown) hang.index = blown;
        }
        if (!top || kind < 0) continue;
        const push = force * (0.5 + 0.5 * wave);
        const bent = swayTop(kind, (push >= BEND[1] ? 2 : push >= BEND[0] ? 1 : 0) * weather.dir);
        if (top.index !== bent) top.index = bent;
      }
    }
  }

  clear(): void {
    this.ground = this.canopy = this.hangings = null;
    this.world = null;
    this.brushed.clear();
  }
}
