// The live state of a map during a run: what is open, solved, explored and visible.
// No rendering here, so the rules can be reasoned about (and tested) on their own.
import { T } from '../art/manifest';
import { roadEvents } from '../data/encounters';
import { tierDef } from '../data/tiers';
import { hasFlag, setFlag, pedestalItem, prizeTaken } from '../run';
import { seeded } from '../rng';
import { TILE, type RunState, type SaveFile } from '../types';
import { traceBeam, type Beam } from '../world/beam';
import { BOG_TILES, BOUNCE_TILES, CRUMBLE_TILES, DEEP_TILES, JETTY_TILES, OPAQUE_TILES, SEA_TILES, PIT_TILES, ROCK, SOLID_OBJECTS, SOLID_TILES, TREE_TILES, opensForGood, wallKind, type MapDef, type MapObject } from '../world/mapdef';
import { TIDE } from './tides';
import { discoveries } from './discoveries';
import { unpackBits } from '../run';

export interface Obj {
  def: MapObject;
  x: number; // current tile (blocks move)
  y: number;
  open: boolean; // door/gate open, chest opened, pot broken, shrine used, pedestal taken
  item?: string; // pedestal: the item it holds in this run
  lit: boolean; // brazier, lamp, sun seal
  on: boolean; // lever. A mirror: it has been turned from the way it started
  pressed: boolean; // plate
  exists: boolean; // traps may be absent in a given run
  up: boolean; // spikes
  timer: number; // trap clock, ms. For a lit lamp, the ms it has left to burn
}

export const HERO_R = 4;

type TideHero = { x: number; y: number; dash?: { x0: number; y0: number; x1: number; y1: number } | null };

/** Test a hero's footprint, swept along the whole dash, against a tile centred at (cx, cy). */
function crossesTile(h: TideHero, cx: number, cy: number): boolean {
  const r = TILE / 2 + HERO_R;
  if (!h.dash) return Math.abs(h.x - cx) <= r && Math.abs(h.y - cy) <= r;
  const { x0, y0, x1, y1 } = h.dash;
  if (Math.max(x0, x1) < cx - r || Math.min(x0, x1) > cx + r ||
      Math.max(y0, y1) < cy - r || Math.min(y0, y1) > cy + r) return false;
  // The bounds overlap. Project onto the dash's normal to rule out a diagonal near miss.
  const dx = x1 - x0, dy = y1 - y0;
  return Math.abs(dx * (cy - y0) - dy * (cx - x0)) <= r * (Math.abs(dx) + Math.abs(dy));
}

export const FLOW_MAX = 30;
/** A soul lamp: how far its light reaches, in pixels, how many seconds it burns, and for how many seconds before the end it gutters. */
export const LAMP = { r: 46, burn: 14, gutter: 3 };
/** A floor that gives way: how long it shakes underfoot, and how long it stays gone. */
export const CRUMBLE = { shake: 600, gone: 4500 };
/** Wind across a ledge: how often it comes, how long it blows, how long it can be seen coming, how fast it carries a hero, and how long it takes to rise and to fall away. */
export const GUST = { period: 5200, blow: 1900, warn: 800, push: 58, ramp: 260 };

/**
 * A looking-glass: how near a hero must come for a reflection to step out, how long the glass stands empty after
 * one is gone, how far a reflection may stray from its glass and its hero from it before it fades, and how long
 * between the times its touch can hurt.
 */
export const GLASS = { near: 4.5 * TILE, rest: 2600, leash: 9 * TILE, far: 13 * TILE, touch: 900 };
/** A sunbeam: what it does to whoever stands in it (on top of what a trap does), and how often it burns a monster. */
export const BEAM = { dmg: 1, mon: 3, tick: 450 };

/** A tile that has to be redrawn. */
export interface TileChange {
  i: number;
  t: T;
}

export class World {
  w: number;
  h: number;
  tiles: Uint8Array;
  blocked: Uint8Array; // solid objects
  explored: Uint8Array;
  visible: Uint8Array;
  flow: Int16Array; // walking distance to the hero, FLOW_MAX+ = unknown
  objs: Obj[] = [];
  spawns: MapDef['spawns'];
  /** Seconds left on timed gates, by puzzle. */
  timers: Record<string, number> = {};
  bossLocked = false;
  /** Water channels standing at low water. */
  low = new Set<string>();
  /** Floors that are giving way or gone: ms left in that state, by tile. */
  crumbling = new Map<number, { t: number; gone: boolean; duration: number }>();
  /** How many of the boss arena's flood stages are under water. */
  flooded = 0;
  /** The sunbeams as they run now, and every open tile one of them crosses. */
  beams: Beam[] = [];
  beamTiles = new Set<number>();

  constructor(
    public def: MapDef,
    private run: RunState,
    private save: SaveFile,
  ) {
    this.w = def.w;
    this.h = def.h;
    this.tiles = def.tiles.slice();
    this.blocked = new Uint8Array(this.w * this.h);
    this.visible = new Uint8Array(this.w * this.h);
    this.flow = new Int16Array(this.w * this.h).fill(999);
    this.explored = unpackBits(run.explored, this.w * this.h);
    for (const f of run.flags) {
      // An older harbour save can have a breached wall where a well now stands.
      if (!def.coast && f.startsWith('crack:')) {
        const [x, y] = f.slice(6).split(',').map(Number);
        this.tiles[y * this.w + x] = (wallKind(this.tiles[y * this.w + x]) ?? ROCK).rubble;
      }
    }
    const road = run.flags.includes('practice') ? { spawns: [], objects: [] } : roadEvents(def.id, run.seed);
    this.spawns = [...def.spawns, ...road.spawns];
    for (const d of [...def.objects, ...road.objects]) {
      const o: Obj = { def: d, x: d.x, y: d.y, open: false, lit: false, on: false, pressed: false, exists: true, up: false, timer: 0 };
      if (d.encounter || d.type === 'chest' || d.type === 'pot' || d.type === 'door' || d.type === 'shrine' || d.type === 'pedestal') o.open = hasFlag(run, 'o:' + d.id);
      if (d.type === 'pedestal') o.item = pedestalItem(run, save, d);
      // a secret's prize is won once per save: in later runs its pedestal stands empty
      if (d.type === 'pedestal' && d.secret && prizeTaken(save, def.id, d.secret)) o.open = true;
      if (d.type === 'spikes' || d.type === 'arrowtrap' || d.type === 'vent') {
        // optional traps are there more often on higher tiers
        o.exists = d.chance === undefined || seeded(run.seed, d.id).next() < d.chance + tierDef(run.tier).trapChance;
        o.timer = (d.phase ?? 0) * (d.period ?? 2000);
      }
      if (d.type === 'gust') o.timer = (d.phase ?? 0) * (d.period ?? GUST.period);
      this.objs.push(o);
    }
    discoveries(this, run);
    for (const [ch, c] of Object.entries(def.water)) if (c.low) this.low.add(ch);
    for (const o of this.objs) if (o.def.type === 'valve') o.on = this.low.has(o.def.channel!);
    this.resetPuzzlePieces();
    this.syncGates();
    this.updateBeams();
  }

  idx(tx: number, ty: number): number {
    return ty * this.w + tx;
  }
  inside(tx: number, ty: number): boolean {
    return tx >= 0 && ty >= 0 && tx < this.w && ty < this.h;
  }
  tile(tx: number, ty: number): T {
    return this.inside(tx, ty) ? this.tiles[ty * this.w + tx] : T.Void;
  }
  solid(tx: number, ty: number): boolean {
    if (!this.inside(tx, ty)) return true;
    const i = ty * this.w + tx;
    return SOLID_TILES.has(this.tiles[i]) || this.blocked[i] === 1;
  }
  pit(tx: number, ty: number): boolean {
    return PIT_TILES.has(this.tile(tx, ty));
  }
  /** Deep water: no walking and no dashing across, but shots and flyers pass over. */
  deep(tx: number, ty: number): boolean {
    return DEEP_TILES.has(this.tile(tx, ty));
  }
  /** The sound: deep to everything on foot, but a hero can row on it, boarding and landing at a jetty. */
  sea(tx: number, ty: number): boolean {
    return SEA_TILES.has(this.tile(tx, ty));
  }
  /** The planks of a jetty: the one place a skiff can be stepped into or out of. */
  jetty(tx: number, ty: number): boolean {
    return JETTY_TILES.has(this.tile(tx, ty));
  }
  /**
   * A hero's own footing, for a square body `r` pixels across the half, centred at pixel (x, y). As for anything
   * on foot, except that the sound is open to them: they are in a skiff while they are on it. A skiff is boarded
   * and landed only at a jetty, so the body may lie across the water's edge only where everything dry under it
   * is a jetty's planks, or where they stand within a tile of one: a hero who walks a jetty along its edge still
   * steps ashore at its foot. Worked out from the tiles and the place alone, so every screen agrees about it.
   */
  heroBlocked(x: number, y: number, r: number): boolean {
    const t = (p: number): number => Math.floor(p / TILE);
    let sea = false;
    let dry = false;
    let jetty = true;
    for (let yy = t(y - r); yy <= t(y + r); yy++)
      for (let xx = t(x - r); xx <= t(x + r); xx++) {
        if (this.solid(xx, yy)) return true;
        if (this.sea(xx, yy)) {
          sea = true;
          continue;
        }
        if (this.pit(xx, yy) || this.deep(xx, yy)) return true;
        dry = true;
        if (!this.jetty(xx, yy)) jetty = false;
      }
    return sea && dry && !jetty && !this.byJetty(t(x), t(y));
  }
  /** True for a tile that is a jetty's planks or touches them, corners included: where a skiff is stepped into or out of. */
  byJetty(tx: number, ty: number): boolean {
    for (let yy = ty - 1; yy <= ty + 1; yy++) for (let xx = tx - 1; xx <= tx + 1; xx++) if (this.jetty(xx, yy)) return true;
    return false;
  }
  /** Shallow mire: it slows whoever wades through it. */
  bog(tx: number, ty: number): boolean {
    return BOG_TILES.has(this.tile(tx, ty));
  }
  walkable(tx: number, ty: number): boolean {
    return !this.solid(tx, ty) && !this.pit(tx, ty) && !this.deep(tx, ty);
  }
  /** Glass: a shot is thrown back off it. */
  glass(tx: number, ty: number): boolean {
    return BOUNCE_TILES.has(this.tile(tx, ty));
  }
  opaque(tx: number, ty: number): boolean {
    if (!this.inside(tx, ty)) return true;
    return OPAQUE_TILES.has(this.tiles[ty * this.w + tx]);
  }
  indoor(tx: number, ty: number): boolean {
    return this.inside(tx, ty) && this.def.indoor[ty * this.w + tx] === 1;
  }

  // ---------------------------------------------------------------- water levels

  /** What a channel's tiles are at a water level. A drained raft shaft shows its lip under the floor above it. */
  private waterTiles(ch: string, low: boolean): TileChange[] {
    const c = this.def.water[ch];
    if (!c) return [];
    const floats = new Set(c.float);
    return [
      ...c.flood.map((i) => ({ i, t: low ? T.Drained : T.Flood })),
      ...c.float.map((i) => ({ i, t: !low ? T.Raft : floats.has(i - this.w) || PIT_TILES.has(this.tiles[i - this.w]) ? T.Pit : T.PitEdge })),
    ];
  }

  private put(changes: TileChange[]): TileChange[] {
    const out = changes.filter((c) => this.tiles[c.i] !== c.t);
    for (const c of out) this.tiles[c.i] = c.t;
    return out;
  }

  /** The bar shows on the ebb. Never take it from under a party crossing on foot or dashing.
   * The entrance to the belfry is washed away as the first hero reaches the hall. */
  tide(clock: number, heroes: readonly TideHero[]): TileChange[] {
    const coast = this.def.coast;
    if (!coast) return [];
    const { bar, steps } = coast;
    const changes: TileChange[] = [];
    const high = clock % TIDE.period >= TIDE.low;
    if (high !== (this.tiles[bar[0]] === T.Swell)) {
      const crossing = high && heroes.some(h => bar.some(i =>
        crossesTile(h, (i % this.w + 0.5) * TILE, (Math.floor(i / this.w) + 0.5) * TILE)));
      if (!crossing) {
        for (const i of bar) changes.push({ i, t: high ? T.Swell : T.Shoal });
      }
    }
    if (this.bossLocked !== (this.tiles[steps[0]] === T.Swell)) {
      for (const i of steps) changes.push({ i, t: this.bossLocked ? T.Swell : this.def.tiles[i] });
    }
    return changes.length ? this.put(changes) : changes;
  }

  /** Raises or lowers a channel. Returns the tiles that changed. */
  setWater(ch: string, low: boolean): TileChange[] {
    if (low) this.low.add(ch);
    else this.low.delete(ch);
    for (const o of this.objs) if (o.def.type === 'valve' && o.def.channel === ch) o.on = low;
    return this.put(this.waterTiles(ch, low));
  }

  /** Every channel back to the level it starts a turn at. */
  resetWater(): TileChange[] {
    return Object.entries(this.def.water).flatMap(([ch, c]) => this.setWater(ch, c.low));
  }

  // ---------------------------------------------------------------- floors that give way

  /** The hero has stepped on a tile: a rotten raft or a cracked slab starts to go. Returns true if it did. */
  stepCrumble(tx: number, ty: number, shake = CRUMBLE.shake): boolean {
    const i = this.idx(tx, ty);
    if (!CRUMBLE_TILES.has(this.tiles[i]) || this.crumbling.has(i)) return false;
    this.crumbling.set(i, { t: shake, gone: false, duration: shake });
    return true;
  }

  /** Runs the clocks of floors that are giving way. Returns the tiles that fell or came back. */
  updateCrumble(dt: number, keep?: (i: number) => boolean): TileChange[] {
    const out: TileChange[] = [];
    for (const [i, c] of this.crumbling) {
      c.t -= dt;
      if (c.t > 0) continue;
      if (!c.gone) {
        c.gone = true;
        c.t = CRUMBLE.gone;
        // a slab that falls leaves a hole, with its lip showing under the floor above it
        const left = CRUMBLE_TILES.get(this.def.tiles[i])!;
        out.push({ i, t: left === T.Pit && !PIT_TILES.has(this.tiles[i - this.w]) ? T.PitEdge : left });
      } else if (!keep?.(i)) {
        this.crumbling.delete(i);
        out.push({ i, t: this.def.tiles[i] });
      }
    }
    return this.put(out);
  }

  /** Every fallen floor back in place. */
  resetCrumble(): TileChange[] {
    const out = [...this.crumbling.keys()].map((i) => ({ i, t: this.def.tiles[i] as T }));
    this.crumbling.clear();
    return this.put(out);
  }

  // ---------------------------------------------------------------- the boss arena's rising water

  /** Floods the boss arena up to a stage (0 drains it). Returns the tiles that changed. */
  floodArena(stage: number): TileChange[] {
    const lists = this.def.boss.flood ?? [];
    this.flooded = Math.min(stage, lists.length);
    const out: TileChange[] = [];
    lists.forEach((list, n) => {
      for (const i of list) out.push({ i, t: n < this.flooded ? T.Bog : (this.def.tiles[i] as T) });
    });
    return this.put(out);
  }

  // ---------------------------------------------------------------- soul lamps

  /**
   * Lights a lamp, or feeds one already burning. Returns the lamp's puzzle when that was the last of its lamps to
   * catch while the others still burn, which solves it.
   */
  lightLamp(o: Obj): string | null {
    const p = o.def.puzzle;
    if (p && this.solved(p)) return null;
    o.lit = true;
    o.timer = (o.def.burn ?? LAMP.burn) * 1000;
    return p && this.ofPuzzle(p, 'lamp').every((l) => l.lit) ? p : null;
  }

  /** Runs the lamps down. Returns the ones that went out. A solved puzzle's lamps burn for good. */
  updateLamps(dt: number): Obj[] {
    const out: Obj[] = [];
    for (const o of this.objs) {
      if (o.def.type !== 'lamp' || !o.lit || (o.def.puzzle && this.solved(o.def.puzzle))) continue;
      o.timer -= dt;
      if (o.timer > 0) continue;
      o.lit = false;
      out.push(o);
    }
    return out;
  }

  /** True when a point lies in the light of a burning lamp. */
  lampLight(px: number, py: number): boolean {
    for (const o of this.objs) {
      if (o.def.type !== 'lamp' || !o.lit) continue;
      if (Math.hypot((o.x + 0.5) * TILE - px, (o.y + 0.5) * TILE - py) < LAMP.r) return true;
    }
    return false;
  }

  // ---------------------------------------------------------------- sunbeams

  /** True for a mirror standing as a backslash, its top to the left. */
  mirrorBack(o: Obj): boolean {
    return !!o.def.turned !== o.on;
  }

  /**
   * Traces every beam again from where the mirrors stand now, and lights the seals they rest on. A solved puzzle's
   * seals hold their light for good. Returns the seals that lit or went dark, and the puzzles whose seals have just
   * all been lit at once.
   */
  updateBeams(): { changed: Obj[]; solved: string[] } {
    const lenses = this.objs.filter((o) => o.def.type === 'lens');
    if (!lenses.length) return { changed: [], solved: [] };
    const at = new Map<number, Obj>();
    for (const o of this.objs) if (o.def.type === 'mirror' || o.def.type === 'seal') at.set(this.idx(o.x, o.y), o);
    this.beams = lenses.map((l) =>
      traceBeam(this.w, this.h, l.x, l.y, l.def.dir ?? 0, (x, y) => {
        const i = this.idx(x, y);
        if (SOLID_TILES.has(this.tiles[i])) return 'stop';
        if (!this.blocked[i]) return 'open';
        const o = at.get(i);
        return !o ? 'stop' : o.def.type === 'seal' ? 'seal' : this.mirrorBack(o) ? 'back' : 'slash';
      }),
    );
    this.beamTiles.clear();
    const rests = new Set<number>();
    for (const b of this.beams) {
      for (const i of b.tiles) this.beamTiles.add(i);
      if (b.seal >= 0) rests.add(b.seal);
    }
    const changed: Obj[] = [];
    const open = new Map<string, boolean>();
    for (const [i, o] of at) {
      if (o.def.type !== 'seal') continue;
      const p = o.def.puzzle;
      const lit = rests.has(i) || (!!p && this.solved(p));
      if (lit !== o.lit) {
        o.lit = lit;
        changed.push(o);
      }
      if (p && !this.solved(p)) open.set(p, (open.get(p) ?? true) && lit);
    }
    return { changed, solved: [...open].filter(([, all]) => all).map(([p]) => p) };
  }

  solve(puzzle: string): void {
    setFlag(this.run, 'pz:' + puzzle);
    delete this.timers[puzzle];
  }

  solved(puzzle: string): boolean {
    return hasFlag(this.run, 'pz:' + puzzle) || !!this.save.knowledge[this.def.id]?.shortcuts.includes(puzzle);
  }

  ofPuzzle(puzzle: string, type: string): Obj[] {
    return this.objs.filter((o) => o.def.puzzle === puzzle && o.def.type === type);
  }

  objAt(tx: number, ty: number, type?: string): Obj | undefined {
    return this.objs.find((o) => o.x === tx && o.y === ty && (!type || o.def.type === type) && o.def.type !== 'secret');
  }

  /** Puts blocks, levers and braziers into the state their puzzle implies. Unsolved puzzles start over. */
  resetPuzzlePieces(): void {
    for (const o of this.objs) {
      const p = o.def.puzzle;
      // a lamp that belongs to no puzzle has burnt out by the next turn
      if (o.def.type === 'lamp') o.lit = false;
      // every mirror swings back to where it started
      if (o.def.type === 'mirror') o.on = false;
      if (!p) continue;
      const done = this.solved(p);
      if (o.def.type === 'lever') o.on = done;
      if (o.def.type === 'brazier') o.lit = done;
      if (o.def.type === 'lamp') o.lit = done;
      if (o.def.type === 'block') {
        const plate = done ? this.ofPuzzle(p, 'plate')[0] : undefined;
        o.x = plate ? plate.x : o.def.x;
        o.y = plate ? plate.y : o.def.y;
      }
    }
    this.timers = {};
    this.updatePlates([]);
  }

  /** Recomputes plate states; returns puzzles that just became permanently solved. */
  updatePlates(heroes: ReadonlyArray<{ x: number; y: number }>): string[] {
    const newlySolved: string[] = [];
    const byPuzzle = new Map<string, Obj[]>();
    for (const o of this.objs) {
      if (o.def.type !== 'plate') continue;
      // a twin plate answers only to a reflection, which settles it for good: see `pressTwin`
      const hasBlock = o.def.twin ? this.solved(o.def.puzzle!) : this.objs.some((b) => b.def.type === 'block' && b.x === o.x && b.y === o.y);
      o.pressed = hasBlock || (!o.def.twin && heroes.some((h) => h.x === o.x && h.y === o.y));
      const list = byPuzzle.get(o.def.puzzle!) ?? [];
      list.push(o);
      byPuzzle.set(o.def.puzzle!, list);
      (o as Obj & { hasBlock?: boolean }).hasBlock = hasBlock;
    }
    for (const [p, plates] of byPuzzle) {
      if (!this.solved(p) && plates.every((pl) => (pl as Obj & { hasBlock?: boolean }).hasBlock)) newlySolved.push(p);
    }
    return newlySolved;
  }

  /** The twin plate a reflection standing on this tile would press: one whose puzzle is still unsolved. */
  twinAt(tx: number, ty: number): Obj | undefined {
    return this.objs.find((o) => o.def.type === 'plate' && o.def.twin && o.x === tx && o.y === ty && !this.solved(o.def.puzzle!));
  }

  gateOpen(puzzle: string): boolean {
    if (puzzle === this.def.boss.gate) return !this.bossLocked;
    if (this.solved(puzzle) || (this.timers[puzzle] ?? 0) > 0) return true;
    const plates = this.ofPuzzle(puzzle, 'plate');
    return plates.length > 0 && plates.every((p) => p.pressed);
  }

  /** Applies puzzle state to gates and hidden walls, then rebuilds the collision grid. Returns gates that changed. */
  syncGates(keepShut?: (o: Obj) => boolean): Obj[] {
    const changed: Obj[] = [];
    for (const o of this.objs) {
      if (o.def.type !== 'gate' && !opensForGood(o.def.type)) continue;
      let open = this.gateOpen(o.def.puzzle!);
      if (!open && o.open && keepShut && !keepShut(o)) open = true; // someone is standing in it: wait
      if (open !== o.open) {
        o.open = open;
        changed.push(o);
        if (opensForGood(o.def.type)) this.tiles[this.idx(o.x, o.y)] = this.hiddenTile(o, open);
      }
    }
    this.refreshBlocked();
    return changed;
  }

  /**
   * What a hidden wall is drawn as: the floor of its kind of wall once open, the wall it was authored as while shut.
   * A felled tree leaves the ground of its wood: mud for a mire tree, sod for a yew or a bare tree, scree for a crag
   * pine, grass for any other. A lowered drawbridge is planks.
   */
  hiddenTile(o: Obj, open: boolean): T {
    const shut = this.def.tiles[this.idx(o.x, o.y)] as T;
    if (!open) return shut;
    if (o.def.type === 'bridge') return T.Planks;
    if (shut === T.CragPine) return T.Scree;
    if (TREE_TILES.has(shut)) return shut === T.MireTree || shut === T.MireTree2 ? T.Mud : shut === T.YewTree || shut === T.BareTree ? T.Sod : (o.x + o.y) % 2 ? T.Grass2 : T.Grass;
    return (wallKind(shut) ?? ROCK).floor;
  }

  refreshBlocked(): void {
    this.blocked.fill(0);
    for (const o of this.objs) {
      const t = o.def.type;
      let solid = SOLID_OBJECTS.has(t) || (t === 'decor' && !!o.def.solid);
      if (o.def.encounter) solid = false;
      if ((t === 'door' || t === 'gate' || t === 'pot') && o.open) solid = false;
      if (solid) this.blocked[this.idx(o.x, o.y)] = 1;
    }
  }

  /** True when nothing opaque lies between two tiles. */
  los(x0: number, y0: number, x1: number, y1: number): boolean {
    let dx = Math.abs(x1 - x0);
    let dy = Math.abs(y1 - y0);
    const sx = x0 < x1 ? 1 : -1;
    const sy = y0 < y1 ? 1 : -1;
    let err = dx - dy;
    let x = x0;
    let y = y0;
    for (let guard = 0; guard < 200; guard++) {
      if (x === x1 && y === y1) return true;
      if ((x !== x0 || y !== y0) && this.opaque(x, y)) return false;
      const e2 = err * 2;
      if (e2 > -dy) {
        err -= dy;
        x += sx;
      }
      if (e2 < dx) {
        err += dx;
        y += sy;
      }
    }
    return false;
  }

  /** Marks what a hero can see from a tile, in `out`: each hero has a grid of their own. Returns true if anything new was explored. */
  computeVisible(hx: number, hy: number, radius: number, out: Uint8Array = this.visible): boolean {
    out.fill(0);
    let found = false;
    const r = Math.ceil(radius);
    for (let y = hy - r; y <= hy + r; y++)
      for (let x = hx - r; x <= hx + r; x++) {
        if (!this.inside(x, y)) continue;
        if ((x - hx) * (x - hx) + (y - hy) * (y - hy) > radius * radius) continue;
        if (!this.los(hx, hy, x, y)) continue;
        const i = this.idx(x, y);
        out[i] = 1;
        if (!this.explored[i]) {
          this.explored[i] = 1;
          found = true;
        }
      }
    // a lit arena shows all of itself while the fight is on
    const b = this.def.boss;
    if (b.lit && this.bossLocked) {
      for (let y = b.arena.y0 - 1; y <= b.arena.y1 + 1; y++)
        for (let x = b.arena.x0 - 1; x <= b.arena.x1 + 1; x++) {
          const i = this.idx(x, y);
          out[i] = 1;
          if (!this.explored[i]) {
            this.explored[i] = 1;
            found = true;
          }
        }
    }
    return found;
  }

  revealAround(hx: number, hy: number, radius: number): void {
    for (let y = hy - radius; y <= hy + radius; y++)
      for (let x = hx - radius; x <= hx + radius; x++) {
        if (this.inside(x, y) && (x - hx) ** 2 + (y - hy) ** 2 <= radius * radius) this.explored[this.idx(x, y)] = 1;
      }
  }

  /** Breadth-first walking distances from a hero, in `out`: monsters hunting that hero use it to path around walls. */
  computeFlow(hx: number, hy: number, out: Int16Array = this.flow): void {
    out.fill(999);
    if (!this.inside(hx, hy)) return;
    const q: number[] = [this.idx(hx, hy)];
    out[q[0]] = 0;
    for (let head = 0; head < q.length; head++) {
      const i = q[head];
      const d = out[i];
      if (d >= FLOW_MAX) continue;
      const x = i % this.w;
      const y = (i - x) / this.w;
      for (let k = 0; k < 4; k++) {
        const nx = x + (k === 0 ? 1 : k === 1 ? -1 : 0);
        const ny = y + (k === 2 ? 1 : k === 3 ? -1 : 0);
        if (!this.walkable(nx, ny)) continue;
        const j = this.idx(nx, ny);
        if (out[j] <= d + 1) continue;
        out[j] = d + 1;
        q.push(j);
      }
    }
  }
}

/** How often a shot is thrown back off glass before it stops there: a hero's, and a monster's or a trap's. */
export const REBOUNDS = { hero: 3, monster: 2 };

/**
 * A shot has just flown into something solid: throws it back if that is glass, or any wall at all for a shot that
 * still has a skip in it. `px`, `py` is where the shot was before this step, and it is put back there, turned.
 * Returns false when it was not thrown back: the shot ends where it is. The host's shots and a guest's own
 * pictures of theirs both go by this, so they turn alike.
 */
export function rebound(w: World, p: { x: number; y: number; vx: number; vy: number; bounces: number; skips: number }, px: number, py: number): boolean {
  const nx = Math.floor(p.x / TILE);
  const ny = Math.floor(p.y / TILE);
  // an object stops a shot dead, whatever it stands on
  if (!SOLID_TILES.has(w.tile(nx, ny))) return false;
  const glass = w.glass(nx, ny);
  if (glass ? p.bounces <= 0 : p.skips <= 0) return false;
  const ox = Math.floor(px / TILE);
  const oy = Math.floor(py / TILE);
  if (ox === nx && oy === ny) return false; // it began inside the wall
  if (glass) p.bounces--;
  else p.skips--;
  // which face it met: the one it crossed, or at a corner the one that is really there
  const sideX = ox !== nx && (oy === ny || w.solid(nx, oy));
  const sideY = oy !== ny && (ox === nx || w.solid(ox, ny));
  if (sideX || !sideY) p.vx = -p.vx;
  if (sideY || !sideX) p.vy = -p.vy;
  p.x = px;
  p.y = py;
  return true;
}
