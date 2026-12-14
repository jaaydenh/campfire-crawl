// The world never stands quite still: treetops, reeds and tufts of grass lean as the wind's waves pass over them, and
// water slides its glints about. Under a roof there is no wind, only a draught: it stirs the roots and cobwebs that
// hang down the walls. It is done by changing which frame the tiles in view are drawn with. Mood, not rules: the
// world's own tiles are never touched, only the pictures of them, and each screen stirs its own.
import type Phaser from 'phaser';
import { RIPPLE_FRAMES, RIPPLING, SWAYING, hangFrame, hangingOf, rippleTile, swayTile, swayTop, treetopOf } from '../art/manifest';
import { TILE, VIEW_H, VIEW_W } from '../types';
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
/** Indoors: how high a crest of the draught must be to blow what hangs from a wall to one side. The weather outside makes no difference to it. */
const DRAUGHT = 0.3;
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
  /** How far round its loop the water is, in frames. */
  private loop = 0;

  constructor(private scene: GameScene) {}

  /** Takes the layer the terrain is drawn on, the one the treetops are on, and the one with whatever hangs down the walls. */
  build(ground: Layer, canopy: Layer, hangings: Layer, world: World): void {
    this.ground = ground;
    this.canopy = canopy;
    this.hangings = hangings;
    this.world = world;
    this.loop = 0;
  }

  update(dt: number, weather: WeatherLayer): void {
    const w = this.world;
    if (!w || !this.ground || !this.canopy || !this.hangings) return;
    const force = weather.force;
    this.loop += dt / (RIPPLE_MS[0] + (RIPPLE_MS[1] - RIPPLE_MS[0]) * Math.min(1, force));
    const frame = Math.floor(this.loop) % RIPPLE_FRAMES;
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
        const want = sways ? swayTile(t, wave > crest ? weather.dir : 0) : RIPPLES.has(t) ? rippleTile(t, frame) : -1;
        const tile = ground[y][x];
        if (want >= 0 && tile && tile.index !== want) tile.index = want;
        const hang = hung[y][x];
        const what = hang ? hangingOf(hang.index) : -1;
        if (hang && what >= 0) {
          const blown = hangFrame(what, weather.wave(x * TILE + 8, y * TILE + 8) + (own(x, y) - 0.5) * OWN > DRAUGHT ? weather.dir : 0);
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
  }
}
