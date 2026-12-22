// Map data format and the small builder used to author maps in code.
// A map's layout comes from a fixed seed, so it is identical on every run.
import { O, T } from '../art/manifest';
import type { MusicTrack } from '../audio/manifest';
import { Rng, seeded } from '../rng';

export type ObjType =
  | 'campfire'
  | 'chest'
  | 'pot'
  | 'sign'
  | 'npc'
  | 'door' // needs a key
  | 'gate' // opened by a puzzle
  | 'hidden' // wall that turns into floor when its puzzle is solved
  | 'tree' // a marked tree: a few cuts with a blade fell it, which solves its puzzle and leaves open ground
  | 'plate'
  | 'block'
  | 'lever'
  | 'brazier'
  | 'spikes'
  | 'arrowtrap'
  | 'shrine'
  | 'pedestal'
  | 'sconce'
  | 'decor'
  | 'valve' // sluice wheel: turning it raises or lowers the water of its channel
  | 'vent' // gas vent: puffs a poison cloud on a timer
  | 'lamp' // soul lamp: burns for a while once lit. Its light bares shades; a puzzle's lamps must all burn at once
  | 'gust' // invisible zone: wind blows across it in bursts and pushes heroes along, off a ledge if there is one
  | 'bridge' // a gap in a drawbridge: a pit that turns into planks for good when its puzzle is solved
  | 'lens' // sun lens: a sunbeam leaves it along `dir` and runs until something solid stops it
  | 'mirror' // a mirror on a pivot: it turns a sunbeam a quarter turn, and a hero turns it between its two positions
  | 'seal' // sun seal: lit while a sunbeam rests on it. A puzzle's seals must all be lit at once, and then it is solved for good
  | 'glass' // looking-glass: a hero who comes near it is followed by a reflection, which moves as they do, mirrored
  | 'secret'; // invisible zone: entering it counts as finding the secret

export type Errand = 'rescue' | 'herbs' | 'arrows';
export type RoadOffer = 'wounded' | 'smith' | 'bargain';

export interface MapObject {
  id: string;
  type: ObjType;
  x: number; // tile
  y: number;
  section: number;
  index?: number; // campfire: checkpoint number
  merchant?: boolean; // campfire
  loot?: string; // chest: 'weapon' | 'common' | 'good' | 'rare' | 'chance' (rolled on the table of odds) | 'key:<colour>'
  text?: string; // sign
  controls?: boolean; // show the reader’s own controls
  encounter?: Errand | RoadOffer | 'quarrel' | 'hoard'; // encounters never block a path
  name?: string; // npc
  sprite?: number; // npc frame
  lines?: string[]; // npc
  key?: string; // door colour
  puzzle?: string; // gate, hidden, tree, plate, block, lever, brazier, sconce, lamp, seal
  epilogue?: boolean; // the brothers' lamp in the Charnel Vault
  burn?: number; // lamp: seconds it stays lit
  ambush?: string[]; // lever: a wrong one. Pulling it opens nothing and brings these monsters
  meta?: boolean; // lever/gate: a shortcut that stays open in later runs
  timed?: number; // lever: seconds the gate stays open
  order?: number; // brazier: position in the correct sequence
  period?: number; // traps, ms
  phase?: number; // traps, 0..1
  chance?: number; // traps: probability the trap exists in a given run
  dir?: number; // arrowtrap, gust, lens: 0 down, 1 left, 2 up, 3 right
  turned?: boolean; // mirror: it starts as a backslash, its top to the left. Missing is a forward slash
  flip?: 'x' | 'y' | 'both'; // glass: the way its reflection's steps are mirrored. 'x' swaps left and right, 'y' up and down
  twin?: boolean; // plate: only a reflection's weight presses it, and once pressed it stays down for good
  item?: string; // pedestal: the item it holds
  prize?: boolean; // pedestal without `item`: holds a rare or better item from the pool, picked per run
  secret?: string; // pedestal / secret zone
  w?: number; // secret zone, gust: size in tiles
  h?: number;
  frame?: O; // decor
  solid?: boolean; // decor
  channel?: string; // valve: the water channel it works
}

export interface MonsterSpawn {
  id: string;
  x: number;
  y: number;
  section: number;
  options: string[]; // one is chosen per run
  /** Roadside guards have a fixed starting behaviour, skip random chatter and stay dead for the run. */
  role?: 'quarrel' | 'sleep' | 'rescue';
  /** The lowest difficulty tier this monster appears on. Missing means every tier. */
  minTier?: number;
}

export interface Coast {
  /** Indices of the tidal sandbar and of the steps the sea reclaims during the fight. */
  bar: number[];
  steps: number[];
  /** An eastbound jet between two westbound streams. Half-width and centre line heights are in tiles. */
  race: { x: number; halfWidth: number; ys: number[] };
  /** Ridge centres and half-widths of roofs still above the water. */
  roofs: { x: number; y: number; r: number }[];
  /** Paired pools. Let the water take you from either end. */
  pools: [number, number][];
}

export interface MapDef {
  coast?: Coast;
  id: string;
  /** The difficulty tier this build of the map is for. */
  tier: number;
  number: number;
  name: string;
  w: number;
  h: number;
  tiles: Uint8Array;
  objects: MapObject[];
  spawns: MonsterSpawn[];
  /** Tile where a hero appears for each checkpoint; index 0 is the map start. */
  checkpoints: { x: number; y: number }[];
  sectionNames: string[];
  boss: {
    type: string;
    x: number;
    y: number;
    arena: { x0: number; y0: number; x1: number; y1: number };
    gate: string;
    /** Arena tiles that flood to shallow water as each phase breaks: one list of tile indexes per break. */
    flood?: number[][];
    /** Tiles a boss that moves by sinking and rising may come up on. */
    anchors?: { x: number; y: number }[];
    /** The arena is lit while the fight is on: the hero sees all of it, not only their own light. */
    lit?: boolean;
  };
  /** This tier's secrets. Ids are unique across the tiers of a map, so what a save has found is recorded per tier. */
  secrets: { id: string; name: string }[];
  /** Items added to the pool the first time the map is cleared on this tier. */
  clearUnlocks: string[];
  /** 1 where a tile is indoors: no daylight, and the indoor music plays. */
  indoor: Uint8Array;
  /** How much tougher this map's monsters are than the monster table says, before the tier's own multipliers. */
  scale: { hp: number; dmg: number };
  music: { outdoor: MusicTrack; indoor: MusicTrack };
  /** The weathers a run on this map may have over its outdoor half, and how likely each is. See `weatherOf`. */
  weather: { kind: Weather; weight: number }[];
  /** The hour over the outdoor half: its light, and how far fires carry against it. Missing is full day. */
  grade?: Grade;
  /**
   * The colour the hour lays over this map's open ground away from any light, so each place has its own: a forest's
   * violet dusk, a swamp's murky green. Missing is the hour's own colour. Only used at the map's own `grade`.
   */
  ambient?: number;
  /**
   * Water channels, by name. At high water a channel's `flood` tiles are deep water and its `float` tiles are
   * rafts to walk on; at low water the flood tiles are wet floor and the rafts lie at the bottom of their shafts.
   * Every channel starts each turn at high water unless `low` is set.
   */
  water: Record<string, WaterChannel>;
}

/**
 * What the sky is doing over the outdoor half of a map. It is mood and nothing else: no rule reads it, each screen
 * draws its own, and under a roof there is none.
 *
 * - `clear`: nothing in the air. The shadows of a few clouds cross the ground.
 * - `breeze`: leaves carried across on gusts, and cloud shadows with them.
 * - `shower`: rain that comes over, passes and comes back, with cloud shadows between.
 * - `mist`: low mist, thickest over water.
 * - `drizzle`: thin, steady rain through a little mist.
 * - `fog`: banks of fog drifting over everything, and a few dead leaves.
 * - `storm`: driving rain, leaves torn along, lightning and thunder.
 */
export type Weather = 'clear' | 'breeze' | 'shower' | 'mist' | 'drizzle' | 'fog' | 'storm';

/** The hour a map is played at, over its outdoor half only: `day` as drawn, or the darker `dusk` and `night`. */
export type Grade = 'day' | 'dusk' | 'night';

/** The weather of one run on a map. It depends only on the map and the run's seed, so both screens of a co-op run agree. */
export function weatherOf(def: Pick<MapDef, 'weather'>, seed: number): Weather {
  let roll = seeded(seed, 'weather').next() * def.weather.reduce((sum, w) => sum + w.weight, 0);
  for (const w of def.weather) if ((roll -= w.weight) < 0) return w.kind;
  return 'clear';
}

export interface WaterChannel {
  flood: number[];
  float: number[];
  low: boolean;
}

export const SOLID_TILES = new Set<number>([
  T.Void, T.Tree, T.Tree2, T.Bush, T.Rock, T.Water, T.CaveWall, T.CaveWallFace, T.Cracked,
  T.MireTree, T.MireTree2, T.Reeds, T.TempleWall, T.TempleWallFace, T.TempleCracked,
  T.YewTree, T.BareTree, T.Fence, T.CryptWall, T.CryptWallFace, T.CryptCracked,
  T.CragPine, T.Tor, T.CragWall, T.CragWallFace, T.CragCracked, T.FortWall, T.FortWallFace, T.FortCracked,
  T.Roof, T.Roof2, T.Reef,
  T.Spire, T.GlassWall, T.GlassWallFace, T.GlassCracked, T.MirrorWall, T.MirrorWallFace, T.MirrorCracked,
]);
export const OPAQUE_TILES = new Set<number>([
  T.Void, T.Tree, T.Tree2, T.CaveWall, T.CaveWallFace, T.Cracked, T.MireTree, T.MireTree2, T.TempleWall, T.TempleWallFace, T.TempleCracked,
  T.YewTree, T.BareTree, T.CryptWall, T.CryptWallFace, T.CryptCracked,
  T.CragPine, T.CragWall, T.CragWallFace, T.CragCracked, T.FortWall, T.FortWallFace, T.FortCracked,
  T.GlassWall, T.GlassWallFace, T.GlassCracked, T.MirrorWall, T.MirrorWallFace, T.MirrorCracked,
]);
/** Glass: a shot that meets one of these is thrown back off it instead of ending there. */
export const BOUNCE_TILES = new Set<number>([T.Spire, T.GlassWall, T.GlassWallFace, T.GlassCracked, T.MirrorWall, T.MirrorWallFace, T.MirrorCracked]);
export const PIT_TILES = new Set<number>([T.Pit, T.PitEdge]);
/** Deep water: nothing walks through it or dashes over it, but shots and flyers cross. */
export const DEEP_TILES = new Set<number>([T.Murk, T.Flood, T.Sea, T.Swell]);
/**
 * The sound: deep water calm enough to row on. A hero who steps off a jetty onto it is in a skiff until they
 * step back onto one; nothing else on foot can follow.
 */
export const SEA_TILES = new Set<number>([T.Sea]);
/** Where a skiff can be boarded and landed: the planks of a jetty. */
export const JETTY_TILES = new Set<number>([T.Planks]);
/** Shallow mire: walkable, slowly. */
export const BOG_TILES = new Set<number>([T.Bog, T.Bog2, T.Shoal]);
/** Floors that give way a moment after the hero steps on them, and what they leave behind until they come back. */
export const CRUMBLE_TILES = new Map<number, T>([[T.Sinking, T.Murk], [T.Crumble, T.Pit]]);
/** True for a tile nothing on foot can stand on. */
export const blocksWalk = (t: number): boolean => SOLID_TILES.has(t) || PIT_TILES.has(t) || DEEP_TILES.has(t);

/** A kind of wall: its top, its face, the cracked face a bomb opens, and the floor it opens into. */
export interface WallKind {
  wall: T;
  face: T;
  cracked: T;
  rubble: T;
  floor: T;
}
export const ROCK: WallKind = { wall: T.CaveWall, face: T.CaveWallFace, cracked: T.Cracked, rubble: T.Rubble, floor: T.CaveFloor };
export const MASONRY: WallKind = { wall: T.TempleWall, face: T.TempleWallFace, cracked: T.TempleCracked, rubble: T.TempleRubble, floor: T.TempleFloor };
export const CRYPT: WallKind = { wall: T.CryptWall, face: T.CryptWallFace, cracked: T.CryptCracked, rubble: T.CryptRubble, floor: T.CryptFloor };
export const CRAG: WallKind = { wall: T.CragWall, face: T.CragWallFace, cracked: T.CragCracked, rubble: T.CragRubble, floor: T.Scree };
export const FORT: WallKind = { wall: T.FortWall, face: T.FortWallFace, cracked: T.FortCracked, rubble: T.FortRubble, floor: T.FortFloor };
export const GLASS: WallKind = { wall: T.GlassWall, face: T.GlassWallFace, cracked: T.GlassCracked, rubble: T.GlassRubble, floor: T.Grit };
export const MIRROR: WallKind = { wall: T.MirrorWall, face: T.MirrorWallFace, cracked: T.MirrorCracked, rubble: T.MirrorRubble, floor: T.MirrorFloor };
const WALL_KINDS = [ROCK, MASONRY, CRYPT, CRAG, FORT, GLASS, MIRROR];
/** The kind of wall a tile belongs to, or null for a tile that is not a wall. */
export function wallKind(t: number): WallKind | null {
  for (const k of WALL_KINDS) if (t === k.wall || t === k.face || t === k.cracked) return k;
  return null;
}

/** Trees, of the woods, the swamp, the graveyard and the pass. */
export const TREE_TILES = new Set<number>([T.Tree, T.Tree2, T.MireTree, T.MireTree2, T.YewTree, T.BareTree, T.CragPine]);
/** What opens for good when its puzzle is solved: a slab in the rock, a tree that can be felled, or a drawbridge that comes down. */
export const opensForGood = (type: ObjType): boolean => type === 'hidden' || type === 'tree' || type === 'bridge';

/** Object types the hero cannot walk through. */
export const SOLID_OBJECTS = new Set<ObjType>(['campfire', 'chest', 'pot', 'sign', 'npc', 'door', 'gate', 'block', 'lever', 'brazier', 'shrine', 'pedestal', 'valve', 'lamp', 'lens', 'mirror', 'seal', 'glass']);

export type Zone = 'forest' | 'cave' | 'swamp' | 'temple' | 'graveyard' | 'crypt' | 'pass' | 'fortress' | 'shore' | 'waste' | 'mausoleum';
const INDOOR: Record<Zone, boolean> = { forest: false, swamp: false, graveyard: false, pass: false, shore: false, waste: false, cave: true, temple: true, crypt: true, fortress: true, mausoleum: true };
/**
 * What a zone is cut out of without a roll of the dice: the wall of a zone under a roof, the crags of the pass,
 * which runs between them under the sky, the open sea round a shore, and the glass dunes of the waste.
 */
const ZONE_WALL: Partial<Record<Zone, T>> = { cave: T.CaveWall, temple: T.TempleWall, crypt: T.CryptWall, pass: T.CragWall, fortress: T.FortWall, shore: T.Swell, waste: T.GlassWall, mausoleum: T.MirrorWall };

/** The plain ground of each zone that standing water may lie on, and the water that lies there. */
const POOL_GROUND: Partial<Record<Zone, { from: Set<number>; to: T }>> = {
  graveyard: { from: new Set<number>([T.Sod, T.Sod2, T.Sod3]), to: T.Puddle },
  cave: { from: new Set<number>([T.CaveFloor, T.CaveFloor2, T.CaveFloor3]), to: T.Pool },
  crypt: { from: new Set<number>([T.CryptFloor, T.CryptFloor2, T.CryptFloor3]), to: T.Pool },
};

export class MapBuilder {
  tiles: Uint8Array;
  objects: MapObject[] = [];
  spawns: MonsterSpawn[] = [];
  checkpoints: { x: number; y: number }[] = [];
  water: Record<string, WaterChannel> = {};
  private sec = 0;
  private n = 0;
  private extras = 0;
  private rng: Rng;

  constructor(
    public w: number,
    public h: number,
    private zone: (x: number, y: number) => Zone,
    seed: number,
  ) {
    this.rng = new Rng(seed);
    this.tiles = new Uint8Array(w * h);
    for (let y = 0; y < h; y++)
      for (let x = 0; x < w; x++) {
        // Only trees draw from the seeded stream: walls of rock and masonry must not, or every layout
        // built after them (map 1's included) would shift.
        const z = this.zone(x, y);
        this.tiles[y * w + x] = ZONE_WALL[z] ?? (z === 'swamp' ? (this.rng.chance(0.3) ? T.MireTree2 : T.MireTree) : z === 'graveyard' ? (this.rng.chance(0.35) ? T.BareTree : T.YewTree) : this.rng.chance(0.3) ? T.Tree2 : T.Tree);
      }
  }

  section(n: number): void {
    this.sec = n;
  }

  private floorTile(x: number, y: number): T {
    const r = this.rng.next();
    const z = this.zone(x, y);
    if (z === 'cave') return r < 0.7 ? T.CaveFloor : r < 0.85 ? T.CaveFloor2 : T.CaveFloor3;
    if (z === 'temple') return r < 0.86 ? T.TempleFloor : r < 0.92 ? T.TempleFloor2 : T.TempleFloor3;
    if (z === 'swamp') return r < 0.74 ? T.Mud : r < 0.9 ? T.Mud2 : T.Mud3;
    if (z === 'graveyard') return r < 0.72 ? T.Sod : r < 0.9 ? T.Sod2 : T.Sod3;
    if (z === 'crypt') return r < 0.8 ? T.CryptFloor : r < 0.9 ? T.CryptFloor2 : T.CryptFloor3;
    if (z === 'pass') return r < 0.7 ? T.Scree : r < 0.88 ? T.Scree2 : T.Scree3;
    if (z === 'fortress') return r < 0.82 ? T.FortFloor : r < 0.91 ? T.FortFloor2 : T.FortFloor3;
    if (z === 'shore') return r < 0.84 ? T.Sand : r < 0.95 ? T.Sand2 : T.Sand3;
    if (z === 'waste') return r < 0.74 ? T.Grit : r < 0.88 ? T.Grit2 : T.Grit3;
    if (z === 'mausoleum') return r < 0.89 ? T.MirrorFloor : r < 0.97 ? T.MirrorFloor2 : T.MirrorFloor3;
    return r < 0.7 ? T.Grass : r < 0.9 ? T.Grass2 : T.Grass3;
  }

  set(x: number, y: number, t?: T): void {
    if (x < 2 || y < 2 || x >= this.w - 2 || y >= this.h - 2) return;
    this.tiles[y * this.w + x] = t ?? this.floorTile(x, y);
  }

  get(x: number, y: number): T {
    return this.tiles[y * this.w + x];
  }

  /** Inclusive rectangle. */
  rect(x0: number, y0: number, x1: number, y1: number, t?: T): void {
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) this.set(x, y, t);
  }

  /** An organic clearing: an ellipse with a wobbly edge. With `t` it is filled with that tile instead of ground. */
  blob(cx: number, cy: number, rx: number, ry: number, t?: T | (() => T)): void {
    const wob = Array.from({ length: 12 }, () => this.rng.range(0.86, 1.12));
    for (let y = Math.floor(cy - ry - 2); y <= cy + ry + 2; y++)
      for (let x = Math.floor(cx - rx - 2); x <= cx + rx + 2; x++) {
        const dx = (x - cx) / rx;
        const dy = (y - cy) / ry;
        const a = ((Math.atan2(dy, dx) + Math.PI) / (Math.PI * 2)) * 12;
        const i = Math.floor(a) % 12;
        const f = a - Math.floor(a);
        const m = wob[i] * (1 - f) + wob[(i + 1) % 12] * f;
        if (Math.sqrt(dx * dx + dy * dy) < m) this.set(x, y, typeof t === 'function' ? t() : t);
      }
  }

  /** Fills a rectangle with the wall of its zone: solid rock, masonry or trees. Used to seal what a tier does not have. */
  seal(x0: number, y0: number, x1: number, y1: number): void {
    for (let y = y0; y <= y1; y++)
      for (let x = x0; x <= x1; x++) {
        const z = this.zone(x, y);
        this.set(x, y, ZONE_WALL[z] ?? (z === 'swamp' ? T.MireTree : z === 'graveyard' ? T.YewTree : T.Tree));
      }
  }

  /** A pool of shallow mire, with the odd lily pad. */
  bog(cx: number, cy: number, rx: number, ry: number): void {
    this.blob(cx, cy, rx, ry, () => (this.rng.chance(0.18) ? T.Bog2 : T.Bog));
  }

  /** A rectangle of shallow mire. */
  bogRect(x0: number, y0: number, x1: number, y1: number): void {
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) this.set(x, y, this.rng.chance(0.18) ? T.Bog2 : T.Bog);
  }

  /**
   * Makes a rectangle part of a water channel. 'flood' tiles are deep at high water and floor at low water;
   * 'float' tiles are rafts at high water and an empty shaft at low water.
   */
  channel(ch: string, kind: 'flood' | 'float', x0: number, y0: number, x1: number, y1: number): void {
    const c = (this.water[ch] ??= { flood: [], float: [], low: false });
    for (let y = y0; y <= y1; y++)
      for (let x = x0; x <= x1; x++) {
        const i = y * this.w + x;
        for (const other of Object.values(this.water)) for (const list of [other.flood, other.float]) if (list.includes(i)) list.splice(list.indexOf(i), 1);
        c[kind].push(i);
        this.set(x, y, kind === 'flood' ? T.Flood : T.Raft);
      }
  }

  /**
   * Standing water, only to look at: rain on the graveyard's sod, a seep on the floor of a cave or a crypt. It is
   * walked through like the ground it lies on. Call it when everything else is placed. It takes only the plain
   * ground of its zone, where nothing stands and no monster starts, and where the same ground lies all round, so
   * every pool has a whole bank and no pool touches a path, a wall or a pit. It draws nothing from the seeded stream.
   */
  pool(cx: number, cy: number, rx: number, ry: number): void {
    const { w } = this;
    const ground = POOL_GROUND[this.zone(Math.round(cx), Math.round(cy))];
    if (!ground) return;
    const taken = new Set<number>();
    for (const o of this.objects) taken.add(o.y * w + o.x);
    for (const m of this.spawns) taken.add(m.y * w + m.x); // a ghoul lies under heaped earth where it starts
    for (const c of this.checkpoints) if (c) taken.add(c.y * w + c.x);
    // an ellipse with an edge that wanders, the same way every time
    const wob = Array.from({ length: 8 }, (_, i) => 0.84 + ((((Math.imul(Math.round(cx * 4) + i * 7, 73856093) ^ Math.imul(Math.round(cy * 4) + i * 3, 19349663)) >>> 0) % 100) / 100) * 0.3);
    const wet = new Set<number>();
    for (let y = Math.floor(cy - ry - 1); y <= cy + ry + 1; y++)
      for (let x = Math.floor(cx - rx - 1); x <= cx + rx + 1; x++) {
        if (x < 3 || y < 3 || x >= w - 3 || y >= this.h - 3) continue;
        const dx = (x - cx) / rx;
        const dy = (y - cy) / ry;
        const a = ((Math.atan2(dy, dx) + Math.PI) / (Math.PI * 2)) * 8;
        const f = a - Math.floor(a);
        const m = wob[Math.floor(a) % 8] * (1 - f) + wob[(Math.floor(a) + 1) % 8] * f;
        if (Math.hypot(dx, dy) < m && ground.from.has(this.get(x, y)) && !taken.has(y * w + x)) wet.add(y * w + x);
      }
    // looked at before any of it is laid, so the pool's own tiles still count as ground
    const whole = (i: number): boolean => {
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) if (!ground.from.has(this.tiles[i + dy * w + dx])) return false;
      return true;
    };
    for (const i of [...wet].filter(whole)) this.tiles[i] = ground.to;
  }

  /** A channel that stands at low water when a turn begins. */
  startLow(ch: string): void {
    (this.water[ch] ??= { flood: [], float: [], low: false }).low = true;
  }

  /** A trail through the points. Outdoors the middle is trodden dirt, or in the waste the slabs of the old road. */
  path(pts: [number, number][], width: number): void {
    const r = width / 2;
    for (let i = 0; i < pts.length - 1; i++) {
      const [ax, ay] = pts[i];
      const [bx, by] = pts[i + 1];
      const steps = Math.ceil(Math.hypot(bx - ax, by - ay) * 2);
      for (let s = 0; s <= steps; s++) {
        const px = ax + ((bx - ax) * s) / steps;
        const py = ay + ((by - ay) * s) / steps;
        for (let y = Math.floor(py - r); y <= Math.ceil(py + r); y++)
          for (let x = Math.floor(px - r); x <= Math.ceil(px + r); x++) {
            const d = Math.hypot(x - px, y - py);
            if (d > r + 0.2) continue;
            const cur = this.get(x, y);
            const z = this.zone(x, y);
            if (z === 'shore') {
              // a spit of sand through the sea: no trodden middle, and the sea is what it is cut through
              if (SOLID_TILES.has(cur) || DEEP_TILES.has(cur)) this.set(x, y);
            } else if (z === 'waste' && d < 0.8) this.set(x, y, T.Road);
            else if (!INDOOR[z] && d < 0.8) this.set(x, y, this.rng.chance(0.25) ? T.Dirt2 : T.Dirt);
            else if (SOLID_TILES.has(cur)) this.set(x, y);
          }
      }
    }
  }

  obj(type: ObjType, x: number, y: number, props: Partial<MapObject> = {}): MapObject {
    const o: MapObject = { id: `${type}${this.n++}`, type, x, y, section: this.sec, ...props };
    this.objects.push(o);
    return o;
  }

  decor(frame: O, x: number, y: number, solid = false): void {
    this.obj('decor', x, y, { frame, solid });
  }

  spawn(x: number, y: number, ...options: string[]): void {
    this.spawns.push({ id: `m${this.spawns.length - this.extras}`, x, y, section: this.sec, options });
  }

  /**
   * A monster that is only there from a difficulty tier upward. It has its own id series, so adding one
   * never renumbers the monsters every tier shares.
   */
  extra(minTier: number, x: number, y: number, ...options: string[]): void {
    this.spawns.push({ id: `x${this.extras++}`, x, y, section: this.sec, options, minTier });
  }

  /** Places a campfire and records where heroes appear beside it. */
  campfire(index: number, x: number, y: number, merchant = false): void {
    this.obj('campfire', x, y, { index, merchant });
    this.checkpoints[index] = { x, y: y + 1 };
  }

  /** 1 for every tile that lies indoors. */
  indoorMask(): Uint8Array {
    const out = new Uint8Array(this.w * this.h);
    for (let y = 0; y < this.h; y++) for (let x = 0; x < this.w; x++) out[y * this.w + x] = INDOOR[this.zone(x, y)] ? 1 : 0;
    return out;
  }

  /** Derives wall faces and pit lips from the finished layout, and sets channels that start at low water. */
  finalize(): void {
    const { w, h, tiles } = this;
    for (const c of Object.values(this.water)) {
      c.flood = c.flood.filter((i) => tiles[i] === T.Flood);
      c.float = c.float.filter((i) => tiles[i] === T.Raft);
      if (!c.low) continue;
      for (const i of c.flood) tiles[i] = T.Drained;
      for (const i of c.float) tiles[i] = T.Pit;
    }
    for (let y = 0; y < h - 1; y++)
      for (let x = 0; x < w; x++) {
        const i = y * w + x;
        const below = tiles[i + w];
        if (SOLID_TILES.has(below) || PIT_TILES.has(below)) continue;
        if (tiles[i] === T.CaveWall) tiles[i] = T.CaveWallFace;
        if (tiles[i] === T.TempleWall) tiles[i] = T.TempleWallFace;
        if (tiles[i] === T.CryptWall) tiles[i] = T.CryptWallFace;
        if (tiles[i] === T.CragWall) tiles[i] = T.CragWallFace;
        if (tiles[i] === T.FortWall) tiles[i] = T.FortWallFace;
        if (tiles[i] === T.GlassWall) tiles[i] = T.GlassWallFace;
        if (tiles[i] === T.MirrorWall) tiles[i] = T.MirrorWallFace;
      }
    for (let y = 1; y < h; y++)
      for (let x = 0; x < w; x++) {
        const i = y * w + x;
        if (tiles[i] === T.Pit && !PIT_TILES.has(tiles[i - w])) tiles[i] = T.PitEdge;
      }
  }
}
