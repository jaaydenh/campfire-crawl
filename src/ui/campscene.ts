// The camp scene: the fire in the middle of a clearing, seen from above and in front like the rest of the world,
// with the party sat round the far side of it so every face can be seen. Everything is lit by the fire and by
// nothing else: the ground falls away into the dark, each hero is bright on the side turned to the flames, and
// they throw their shadows away from it.
//
// CampPainter is pure: it paints game pixels into an array, so a script can make the same picture. mountCampScene
// puts it on the page and keeps it burning.

import type { HeroLook } from '../types';
import { dressedHero } from '../art/sprites';
import { BARK, type Trophy, trophyArt, type CampView, type Face, RING, bigTrunk, campCamel, campCat, campHeart, campHero, campLantern, campMerchant, campPortrait, cookPot, hearthLogs, hearthRing, packPile, railings, seatLog, seatStump } from '../art/camp';
import { dressing, dryingRack, supperBowl } from '../art/camp';
import { buildIcons } from '../art/icons';
import { ITEMS } from '../data/items';
import { type Img, mirror, rng } from '../art/draw';
import { O, T } from '../art/manifest';
import { CAT } from '../data/camp';
import { buildObjects } from '../art/objects';
import { PALETTE } from '../art/palette';
import { buildTiles } from '../art/tiles';
import { bush } from '../art/trees';
import { TICK_MS, bonfire as fire, claimFire, colour, fireGlow, paintFlame, stepFire, warmFire } from './flame';

/** The scene in its own pixels, each of them CAMP_SCALE pixels of the stage: a closer look than the world gets. */
export const CAMP_W = 288;
export const CAMP_H = 162;
export const CAMP_SCALE = 4;
/** Where the fire stands: its centre column, and the row of the ground under it. */
const FIRE = { x: 144, y: 116 };
/** The row where the ground ends and whatever stands round the clearing begins. */
const HORIZON = 46;
/** The ground is seen at a slant: a step toward us covers this much of a step across. */
/** How much of a wall at the back of a camp is its face, in scene pixels: the rest, above, is the top of it. */
const WALL_FACE = 32;
const SQUASH = 0.5;

export type Biome = 'forest' | 'cave' | 'swamp' | 'temple' | 'graveyard' | 'crypt' | 'pass' | 'fortress' | 'shore' | 'waste' | 'mausoleum';
/** Something in the scene that can be pressed. */
export type CampSpot = 'packs' | 'merchant' | 'pot' | 'cat';

export interface CampSetup {
  biome: Biome;
  /** Heroes in party order, each given as a preset sheet index or a custom look. */
  heroes: (number | HeroLook)[];
  scarves?: boolean[]; // by seat, since two heroes can wear the same colour
  trophies?: Trophy[];
  gear?: string[][];
  injured?: boolean[];
  wet?: boolean;
  merchant: boolean;
  /** The packs and the cook pot: left out of a story piece, where nothing is pressed. */
  props: boolean;
  /** How near the cat has come (see CAT in data/camp.ts). Missing or 0 is no cat. */
  cat?: number;
}

export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}
export interface Seat {
  /** The middle of the ground under the hero. */
  x: number;
  y: number;
  view: CampView;
  flip: boolean;
  /** The top of the hero's head. */
  top: number;
  /** Where their nameplate goes: the corner it hangs from, and which way it grows. */
  plate: { x: number; y: number; grow: 'left' | 'right' | 'up' };
}
export interface CampPlan {
  seats: Seat[];
  spots: Partial<Record<CampSpot, Rect>>;
}

// ---------------------------------------------------------------- where everything goes

const HERO_H = 27;

function seatsFor(n: number): Seat[] {
  const front = (x: number, y: number, lean: number): Seat => ({ x, y, view: 'front', flip: false, top: y - HERO_H, plate: { x: x + lean, y: y - HERO_H - 4, grow: 'up' } });
  const side = (x: number, y: number, flip: boolean): Seat => ({ x, y, view: 'quarter', flip, top: y - HERO_H, plate: { x: x + (flip ? 15 : -15), y: y - 16, grow: flip ? 'right' : 'left' } });
  // the left seat of two, beside the fire. A lone hero sits here too: in the fire's own column the flames would hide them.
  const left = front(116, 93, -9);
  if (n <= 1) return [left];
  if (n === 2) return [left, front(172, 93, 9)];
  if (n === 3) return [side(88, 123, false), front(144, 90, 0), side(200, 123, true)];
  return [side(88, 124, false), front(116, 93, -10), front(172, 93, 10), side(200, 124, true)];
}

const MERCHANT_AT = { x: 224, y: 86 };
const CAMEL_AT = { x: 262, y: 84 };
const LANTERN_AT = { x: 208, y: 80 };
const PACKS_AT = { x: 46, y: 90 };
/** The cook pot stands on the stones at the edge of the fire: the middle of its foot. */
const POT_AT = { x: FIRE.x + 31, y: FIRE.y + 3 };

/**
 * Where the cat is at each of its stages, by the middle of the ground under it: its eyes in the dark at the back
 * (among the trunks outdoors, at the foot of the wall indoors), sat at the edge of the light, sat nearer, and curled
 * up in front of the fire. It always faces the fire. Sat up, it is in the one strip of the ground that is free
 * whatever the party's size: below the nameplate of a hero sat at the fire's side, and above the camp's bar.
 */
const CAT_AT: Record<number, { x: number; y: number }> = {
  [CAT.eyes]: { x: 31, y: HORIZON - 7 },
  [CAT.edge]: { x: 22, y: 141 },
  [CAT.near]: { x: 60, y: 142 },
  [CAT.home]: { x: FIRE.x - 34, y: FIRE.y + 16 },
};
const CAT_EYES_INDOORS = { x: 9, y: HORIZON + 9 };
const CAT_SIZE = { sit: { w: 18, h: 18 }, curl: { w: 22, h: 12 } };
const catPose = (stage: number): 'sit' | 'curl' => (stage >= CAT.home ? 'curl' : 'sit');

/** Where the heroes sit and what can be pressed, for the page to hang nameplates and buttons on. */
export function planCamp(setup: CampSetup): CampPlan {
  const spots: CampPlan['spots'] = {};
  if (setup.props) {
    spots.packs = { x: PACKS_AT.x - 23, y: PACKS_AT.y - 27, w: 46, h: 29 };
    spots.pot = { x: POT_AT.x - 11, y: POT_AT.y - 15, w: 22, h: 17 };
    if (setup.merchant) spots.merchant = { x: LANTERN_AT.x - 9, y: MERCHANT_AT.y - 36, w: CAMP_W - LANTERN_AT.x + 8, h: 42 };
    // the cat can be stroked once it has come near enough to reach
    const cat = setup.cat ?? 0;
    if (cat >= CAT.reach) {
      const size = CAT_SIZE[catPose(cat)];
      spots.cat = { x: CAT_AT[cat].x - size.w / 2 - 3, y: CAT_AT[cat].y - size.h - 3, w: size.w + 6, h: size.h + 6 };
    }
  }
  return { seats: seatsFor(setup.heroes.length), spots };
}

// ---------------------------------------------------------------- light

/** What the fire does to a colour, from the dark beyond its reach to right beside it. */
const BANDS: ReadonlyArray<readonly [number, number, number]> = [
  [0.13, 0.14, 0.25],
  [0.24, 0.21, 0.29],
  [0.4, 0.32, 0.33],
  [0.6, 0.47, 0.4],
  [0.82, 0.65, 0.48],
  [1.02, 0.85, 0.6],
  [1.18, 1.0, 0.7],
];
const TOP = BANDS.length - 1;
const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];

/** How brightly a light `r` wide and `top` bands strong lights a spot on the ground, as a band and a fraction. */
function glowOf(x: number, y: number, at: { x: number; y: number }, r: number, top: number): number {
  const dx = x - at.x;
  const dy = (y - at.y) / SQUASH;
  return (top + 0.6) * Math.pow(1 / (1 + (dx * dx + dy * dy) / (r * r)), 0.6) - 0.6;
}

const rgba = (key: string): number => colour(key);

function tint(c: number, band: number): number {
  const m = BANDS[band];
  const r = Math.min(255, (c & 255) * m[0]);
  const g = Math.min(255, ((c >>> 8) & 255) * m[1]);
  const b = Math.min(255, ((c >>> 16) & 255) * m[2]);
  return (0xff000000 | (b << 16) | (g << 8) | r) >>> 0;
}

// ---------------------------------------------------------------- what each place is made of

interface BiomeDef {
  ground: T[];
  /** Trodden earth round the fire, outdoors. */
  clearing?: T[];
  wall?: { face: T; top: T };
  trees?: keyof typeof BARK;
  /** The dark between the trunks, or with no trees the sea beyond the sand. */
  deep?: [string, string];
  /** Small lights adrift in the air. */
  motes?: string[];
}
/** What stands along the foot of the camp's back wall, by where the party has camped. Anywhere else: statues and a pot. */
const WALL_DECOR: Partial<Record<Biome, O[]>> = {
  cave: [O.Mushroom, O.Bones, O.Mushroom], crypt: [O.Skulls, O.Bones, O.Tomb], pass: [O.Cairn, O.Pot, O.Cairn], fortress: [O.Suit, O.Banner, O.Suit],
  waste: [O.Obelisk, O.Pot, O.Obelisk], mausoleum: [O.GlassFigure, O.Veil, O.GlassFigure],
};

const BIOMES: Record<Biome, BiomeDef> = {
  forest: { ground: [T.Grass, T.Grass, T.Grass, T.Grass, T.Grass2, T.Grass2, T.Grass3], clearing: [T.Dirt, T.Dirt, T.Dirt2], trees: 'forest', deep: ['g', '0'], motes: ['y', 'Y', 'H'] },
  cave: { ground: [T.CaveFloor, T.CaveFloor, T.CaveFloor, T.CaveFloor, T.CaveFloor2, T.CaveFloor3], wall: { face: T.CaveWallFace, top: T.CaveWall } },
  swamp: { ground: [T.Mud, T.Mud, T.Mud, T.Mud, T.Mud2, T.Mud2, T.Mud3], trees: 'swamp', deep: ['Q', '0'], motes: ['Z', 'y', 'H'] },
  temple: { ground: [T.TempleFloor, T.TempleFloor, T.TempleFloor, T.TempleFloor, T.TempleFloor2, T.TempleFloor3], wall: { face: T.TempleWallFace, top: T.TempleWall } },
  graveyard: { ground: [T.Sod, T.Sod, T.Sod, T.Sod, T.Sod2, T.Sod2, T.Sod3], clearing: [T.Dirt, T.Dirt, T.Dirt2], trees: 'graveyard', deep: ['Q', '0'], motes: ['T', 'c'] },
  crypt: { ground: [T.CryptFloor, T.CryptFloor, T.CryptFloor, T.CryptFloor, T.CryptFloor2, T.CryptFloor3], wall: { face: T.CryptWallFace, top: T.CryptWall } },
  // the pass has no trees to speak of: its fires are lit in the lee of a rock face
  pass: { ground: [T.Scree, T.Scree, T.Scree, T.Scree, T.Scree2, T.Scree2, T.Scree3], clearing: [T.Dirt, T.Dirt, T.Dirt2], wall: { face: T.CragWallFace, top: T.CragWall } },
  fortress: { ground: [T.FortFloor, T.FortFloor, T.FortFloor, T.FortFloor, T.FortFloor2, T.FortFloor3], wall: { face: T.FortWallFace, top: T.FortWall } },
  shore: { ground: [T.Sand, T.Sand, T.Sand, T.Sand, T.Sand2, T.Sand3], deep: ['J', 'l'], motes: ['c', '5'] },
  // the waste has nothing growing in it: its fires are lit in the lee of a glass dune
  waste: { ground: [T.Grit, T.Grit, T.Grit, T.Grit, T.Grit2, T.Grit2, T.Grit3], clearing: [T.Road, T.Road, T.Grit], wall: { face: T.GlassWallFace, top: T.GlassWall } },
  mausoleum: { ground: [T.MirrorFloor, T.MirrorFloor, T.MirrorFloor, T.MirrorFloor, T.MirrorFloor2, T.MirrorFloor3], wall: { face: T.MirrorWallFace, top: T.MirrorWall } },
};

/** The tiles a place's ground and walls are made of, by the place. A tile that belongs to none of them counts for nothing. */
const TILE_BIOME = new Map<T, Biome>();
for (const [biome, tiles] of [
  ['forest', [T.Grass, T.Grass2, T.Grass3, T.Tree, T.Tree2, T.Bush, T.Rock, T.Water]],
  ['cave', [T.CaveFloor, T.CaveFloor2, T.CaveFloor3, T.CaveWall, T.CaveWallFace, T.Cracked, T.Rubble, T.Pit, T.PitEdge]],
  ['swamp', [T.Mud, T.Mud2, T.Mud3, T.MireTree, T.MireTree2, T.Reeds, T.Bog, T.Bog2, T.Murk, T.Sinking]],
  ['temple', [T.TempleFloor, T.TempleFloor2, T.TempleFloor3, T.TempleWall, T.TempleWallFace, T.TempleCracked, T.TempleRubble, T.Flood, T.Drained, T.Raft, T.Crumble]],
  ['graveyard', [T.Sod, T.Sod2, T.Sod3, T.YewTree, T.BareTree, T.Fence, T.Puddle]],
  ['crypt', [T.CryptFloor, T.CryptFloor2, T.CryptFloor3, T.CryptWall, T.CryptWallFace, T.CryptCracked, T.CryptRubble]],
  ['pass', [T.Scree, T.Scree2, T.Scree3, T.Snow, T.CragPine, T.Tor, T.CragWall, T.CragWallFace, T.CragCracked, T.CragRubble]],
  ['fortress', [T.FortFloor, T.FortFloor2, T.FortFloor3, T.FortWall, T.FortWallFace, T.FortCracked, T.FortRubble]],
  ['shore', [T.Sand, T.Sand2, T.Sand3, T.Shoal, T.Sea, T.Swell, T.Roof, T.Roof2, T.Reef]],
  ['waste', [T.Grit, T.Grit2, T.Grit3, T.Glaze, T.Road, T.Spire, T.GlassWall, T.GlassWallFace, T.GlassCracked, T.GlassRubble]],
  ['mausoleum', [T.MirrorFloor, T.MirrorFloor2, T.MirrorFloor3, T.MirrorWall, T.MirrorWallFace, T.MirrorCracked, T.MirrorRubble]],
] as [Biome, T[]][]) {
  for (const t of tiles) TILE_BIOME.set(t, biome);
}

/** The kind of place a spot on a map is, from the tiles round it. */
export function biomeAt(map: { w: number; h: number; tiles: Uint8Array }, x: number, y: number): Biome {
  const votes = new Map<Biome, number>();
  for (let dy = -4; dy <= 4; dy++) {
    for (let dx = -4; dx <= 4; dx++) {
      const tx = x + dx;
      const ty = y + dy;
      if (tx < 0 || ty < 0 || tx >= map.w || ty >= map.h) continue;
      const b = TILE_BIOME.get(map.tiles[ty * map.w + tx]);
      // the tiles nearest the fire say most about where it is
      if (b) votes.set(b, (votes.get(b) ?? 0) + (Math.abs(dx) <= 1 && Math.abs(dy) <= 1 ? 4 : 1));
    }
  }
  let best: Biome = 'forest';
  let most = 0;
  for (const [b, n] of votes) {
    if (n > most) {
      most = n;
      best = b;
    }
  }
  return best;
}

// ---------------------------------------------------------------- the painter

/** A drawing as pixels, with the light it is under worked out as it is painted. */
interface Sprite {
  px: Uint32Array;
  w: number;
  h: number;
}
const toSprite = (img: Img): Sprite => {
  const px = new Uint32Array(img.w * img.h);
  for (let i = 0; i < px.length; i++) px[i] = img.px[i] === '.' ? 0 : rgba(img.px[i]);
  return { px, w: img.w, h: img.h };
};

let tileArt: Img[] | null = null;
let objectArt: Img[] | null = null;
let icons: Img[] | null = null;
const itemArt = (id: string) => (icons ??= buildIcons())[ITEMS[id].icon];
const bowls = [toSprite(supperBowl(false)), toSprite(supperBowl(true))];
const wrap = toSprite(dressing());
const MEAL_STEPS = 42;
const heroArt = new Map<string, Sprite>();
function heroSprite(index: number | HeroLook, view: CampView, flip: boolean, face: Face, blink: boolean, scarf: boolean): Sprite {
  const key = `${JSON.stringify(index)} ${view} ${flip} ${face} ${blink} ${scarf}`;
  let s = heroArt.get(key);
  if (!s) {
    const img = campHero(index, view, face, blink, scarf);
    if (heroArt.size >= 256) heroArt.delete(heroArt.keys().next().value!);
    heroArt.set(key, (s = toSprite(flip ? mirror(img) : img)));
  }
  return s;
}

/** What changes from one frame to the next. */
export interface CampFrame {
  /** 0 at the fire's dimmest flicker, 1 at its brightest. */
  glow: number;
  /** Steps of the fire so far. */
  time: number;
  /** Which heroes have their eyes shut. */
  blink?: boolean[];
  /** Each hero's face. */
  faces?: Face[];
  /** The thing under the pointer. */
  hot?: CampSpot | null;
  /** The meal has been eaten: the pot is empty. */
  fed?: boolean;
  meal?: number; // steps since the bowls were served
  elapsed?: number; // steps since this fire opened
  /** The cat's eyes are shut: a blink. */
  catBlink?: boolean;
  /** Steps of the fire since the cat was stroked, while that still shows. */
  pet?: number;
}

interface Prop {
  sprite: Sprite;
  x: number;
  y: number;
  /** The light at its foot, as a band and a fraction. */
  band: number;
  /** Which way its lit side faces, across and down. */
  lx: number;
  ly: number;
  spot?: CampSpot;
}

export class CampPainter {
  readonly px = new Uint32Array(CAMP_W * CAMP_H);
  readonly plan: CampPlan;
  /** Everything that never moves, unlit. */
  private base = new Uint32Array(CAMP_W * CAMP_H);
  /** The light on each of its pixels, as a band and a fraction. */
  private light = new Float32Array(CAMP_W * CAMP_H);
  /** 1 where the light is not dithered: a figure or a thing, not the ground. */
  private crisp = new Uint8Array(CAMP_W * CAMP_H);
  private front: Prop[] = [];
  private spots: Prop[] = [];
  private treasures: { x: number; y: number; sprite: Sprite }[] = [];
  private finds: (Sprite | undefined)[] = [];
  private coals: { i: number; phase: number; rate: number }[] = [];
  private motes: { x: number; y: number; rx: number; ry: number; rate: number; phase: number; c: number }[] = [];
  private halo: { i: number; a: number }[] = [];

  constructor(readonly setup: CampSetup) {
    this.plan = planCamp(setup);
    tileArt ??= buildTiles();
    objectArt ??= buildObjects();
    this.bakeGround();
    this.bakeSurround();
    this.bakeHearth();
    this.bakeProps();
    this.bakeHalo();
  }

  // -------------------------------------------------------------- baking

  /** How brightly a spot on the ground is lit: by the fire, and by the merchant's lantern where there is one. */
  private reach(x: number, y: number): number {
    const v = glowOf(x, y, FIRE, 48, 6.4);
    return this.setup.merchant ? Math.max(v, glowOf(x, y, LANTERN_AT, 17, 4.6)) : v;
  }

  /** Stamps a standing thing into the still picture, lit from the fire: bright on the side turned to it. */
  private stand(img: Img, x0: number, y0: number, opts: { dim?: number; flat?: boolean } = {}): void {
    const baseX = x0 + img.w / 2;
    const baseY = Math.max(HORIZON, y0 + img.h);
    const band = this.reach(baseX, baseY) - (opts.dim ?? 0);
    const dx = FIRE.x - baseX;
    const dy = (FIRE.y - baseY) / SQUASH;
    const d = Math.hypot(dx, dy) || 1;
    for (let y = 0; y < img.h; y++) {
      const py = y0 + y;
      if (py < 0 || py >= CAMP_H) continue;
      for (let x = 0; x < img.w; x++) {
        const key = img.px[y * img.w + x];
        const px = x0 + x;
        if (key === '.' || px < 0 || px >= CAMP_W) continue;
        const i = py * CAMP_W + px;
        const nx = (x - img.w / 2 + 0.5) / (img.w / 2);
        const ny = (y - img.h / 2 + 0.5) / (img.h / 2);
        // the side toward the fire, and the face we see when the fire is on our side of the thing
        const turn = opts.flat ? 0 : nx * (dx / d) * 1.3 + ny * 0.5 * (dy / d) + 0.7 * (dy / d);
        // light thins out up a tall thing
        const high = Math.max(0, baseY - py - 24) / 30;
        this.base[i] = rgba(key);
        this.light[i] = band + turn - high;
        this.crisp[i] = 1;
      }
    }
  }

  private bakeGround(): void {
    const def = BIOMES[this.setup.biome];
    const rand = rng(1000 + Object.keys(BIOMES).indexOf(this.setup.biome));
    const cols = Math.ceil(CAMP_W / 16);
    const rows = Math.ceil(CAMP_H / 16);
    const pick: T[] = [];
    const patch: T[] = [];
    for (let i = 0; i < cols * rows; i++) {
      pick.push(def.ground[Math.floor(rand() * def.ground.length)]);
      patch.push(def.clearing ? def.clearing[Math.floor(rand() * def.clearing.length)] : T.Void);
    }
    const casters = this.casters();
    for (let y = 0; y < CAMP_H; y++) {
      for (let x = 0; x < CAMP_W; x++) {
        const i = y * CAMP_W + x;
        const cell = (y >> 4) * cols + (x >> 4);
        let tile = pick[cell];
        if (def.clearing) {
          // the trodden patch round the fire has a ragged edge
          const ex = (x - FIRE.x) / 76;
          const ey = (y - FIRE.y - 3) / 33;
          const ragged = 0.1 * Math.sin(x * 0.31 + y * 0.17) + 0.08 * Math.sin(x * 0.13 - y * 0.41) + (BAYER[(y & 3) * 4 + (x & 3)] / 16 - 0.5) * 0.16;
          if (ex * ex + ey * ey + ragged < 1) tile = patch[cell];
        }
        this.base[i] = rgba(tileArt![tile].px[(y & 15) * 16 + (x & 15)]);
        let l = this.reach(x, y);
        for (const c of casters) l = Math.min(l, l * shadow(c, x, y) + 0.1);
        this.light[i] = l;
      }
    }
  }

  /** Whatever throws a shadow on the ground: its foot, how wide it is and how tall. */
  private casters(): { x: number; y: number; half: number; tall: number }[] {
    const out = this.plan.seats.map((s) => ({ x: s.x, y: s.y - 2, half: 9, tall: 22 }));
    if (this.setup.props) out.push({ x: PACKS_AT.x, y: PACKS_AT.y - 2, half: 11, tall: 12 });
    if (this.setup.merchant) out.push({ x: MERCHANT_AT.x, y: MERCHANT_AT.y - 1, half: 8, tall: 28 }, { x: CAMEL_AT.x + 4, y: CAMEL_AT.y - 3, half: 18, tall: 18 });
    const cat = this.setup.cat ?? 0;
    if (cat > CAT.eyes) out.push({ x: CAT_AT[cat].x, y: CAT_AT[cat].y - 1, half: 5, tall: cat >= CAT.home ? 4 : 9 });
    return out;
  }

  private bakeSurround(): void {
    const def = BIOMES[this.setup.biome];
    const rand = rng(2000 + Object.keys(BIOMES).indexOf(this.setup.biome));
    if (def.wall) {
      // a wall across the back: two courses of its face, and the top of it running off into the dark
      const face = tileArt![def.wall.face];
      const top = tileArt![def.wall.top];
      const foot = HORIZON;
      for (let y = 0; y < foot; y++) {
        const isFace = y >= foot - WALL_FACE;
        const tile = isFace ? face : top;
        for (let x = 0; x < CAMP_W; x++) {
          const i = y * CAMP_W + x;
          // both are laid up from the line where they meet, so a course is never cut short at the foot
          this.base[i] = rgba(tile.px[((y - (foot - WALL_FACE)) & 15) * 16 + (x & 15)]);
          // the wall is lit as the ground at its foot is, and less the higher up it
          this.light[i] = isFace ? this.reach(x, foot) + 0.6 - (foot - y) / 26 : this.reach(x, foot) - 2.6;
        }
      }
      // the wall's own shadow along its foot
      for (let y = foot; y < foot + 5; y++) for (let x = 0; x < CAMP_W; x++) this.light[y * CAMP_W + x] -= (foot + 5 - y) * 0.22;
      const decor = WALL_DECOR[this.setup.biome] ?? [O.Statue, O.Pot, O.Statue];
      [18, 92, 150].forEach((x, k) => this.stand(objectArt![decor[k]], x + Math.floor(rand() * 10), foot + 2 + Math.floor(rand() * 5)));
      return;
    }
    // outdoors: the dark between the trunks, then the trunks, far ones first
    const [deep, fleck] = def.deep!;
    for (let y = 0; y < HORIZON - 5; y++) {
      for (let x = 0; x < CAMP_W; x++) {
        const i = y * CAMP_W + x;
        this.base[i] = rgba((x * 7 + y * 13) % 11 === 0 ? fleck : deep);
        this.light[i] = this.reach(x, HORIZON) - 3.2 - (HORIZON - y) / 30;
      }
    }
    if (!def.trees) {
      // a beach: the sea out to the dark, a line of foam where it meets the sand, and what the tide left
      for (let y = HORIZON - 5; y < HORIZON + 2; y++) {
        for (let x = 0; x < CAMP_W; x++) {
          const edge = HORIZON - 2 + Math.round(1.5 * Math.sin(x * 0.21) + Math.sin(x * 0.057 + 2));
          if (y > edge) continue;
          const i = y * CAMP_W + x;
          this.base[i] = rgba(y === edge ? '5' : y === edge - 1 && (x * 5 + y) % 3 ? 'c' : 'l');
          this.light[i] = this.reach(x, HORIZON) - (y === edge ? 0.4 : 2.2);
        }
      }
      [O.Mast, O.CrabPot, O.Bollard, O.Anchor].forEach((o, k) => this.stand(objectArt![o], [10, 64, 148, 198][k] + Math.floor(rand() * 8), HORIZON - 4 + Math.floor(rand() * 8)));
      return;
    }
    const bark = BARK[def.trees];
    const trunks: { x: number; foot: number; w: number; far: boolean }[] = [];
    for (let x = -4; x < CAMP_W; x += 15 + Math.floor(rand() * 8)) trunks.push({ x, foot: HORIZON - 10 + Math.floor(rand() * 6), w: 6 + Math.floor(rand() * 4), far: true });
    for (let x = 6; x < CAMP_W; x += 34 + Math.floor(rand() * 24)) trunks.push({ x, foot: HORIZON + 1 + Math.floor(rand() * 8), w: 11 + Math.floor(rand() * 6), far: false });
    trunks.sort((a, b) => a.foot - b.foot);
    trunks.forEach((t, k) => this.stand(bigTrunk(t.w, t.foot, bark, 50 + k), t.x - 4, 0, { dim: t.far ? 1.2 : 0 }));
    if (this.setup.biome === 'forest') {
      for (let x = 8; x < CAMP_W; x += 26 + Math.floor(rand() * 34)) this.stand(bush(), x, HORIZON - 9 + Math.floor(rand() * 10));
    } else if (this.setup.biome === 'graveyard') {
      this.stand(railings(CAMP_W), 0, HORIZON - 22, { flat: true, dim: 0.4 });
      [14, 84, 150, 196].forEach((x, k) => this.stand(objectArt![[O.Headstone, O.Cross, O.Headstone2, O.Headstone][k]], x + Math.floor(rand() * 8), HORIZON - 6 + Math.floor(rand() * 10)));
    } else {
      // reeds at the water's edge
      for (let x = 4; x < CAMP_W; x += 5 + Math.floor(rand() * 20)) {
        const tall = 6 + Math.floor(rand() * 8);
        const foot = HORIZON - 2 + Math.floor(rand() * 10);
        for (let k = 0; k < tall; k++) {
          const i = (foot - k) * CAMP_W + x + (k > tall - 3 ? 1 : 0);
          this.base[i] = rgba(k > tall - 3 ? 'B' : k % 3 ? 'W' : 'Z');
          this.light[i] = this.reach(x, foot) - 0.3;
          this.crisp[i] = 1;
        }
      }
    }
  }

  private bakeHearth(): void {
    const ring = hearthRing();
    const rx = FIRE.x - RING.w / 2;
    const ry = FIRE.y - 3 - RING.h / 2;
    // the bed and the far stones are as bright as anything gets
    this.flat(ring.back, rx, ry, TOP - 0.6);
    const logs = hearthLogs();
    // the logs are an odd number of pixels wide: whole pixels, or nothing of them is painted
    const mid = Math.floor(logs.w / 2);
    const lx = FIRE.x - mid;
    const ly = FIRE.y - (logs.h - 1);
    this.flat(logs, lx, ly, TOP);
    // the coal bed fills the gap under the crossed logs
    for (let y = logs.h - 7; y <= logs.h - 4; y++) {
      const half = (y - (logs.h - 9)) * 2;
      for (let x = mid - half; x <= mid + half; x++) {
        if (logs.px[y * logs.w + x] === '.') this.coals.push({ i: (ly + y) * CAMP_W + lx + x, phase: (x * 7 + y * 3) % 6.3, rate: 0.12 + ((x * 13 + y * 5) % 10) * 0.03 });
      }
    }
    // the near stones have their backs to us: dark, with the light on their tops
    this.front.push({ sprite: toSprite(ring.front), x: rx, y: ry, band: 3.2, lx: 0, ly: -1.6 });
  }

  private flat(img: Img, x0: number, y0: number, band: number): void {
    for (let y = 0; y < img.h; y++) {
      for (let x = 0; x < img.w; x++) {
        const key = img.px[y * img.w + x];
        if (key === '.') continue;
        const i = (y0 + y) * CAMP_W + x0 + x;
        this.base[i] = rgba(key);
        this.light[i] = band;
        this.crisp[i] = 1;
      }
    }
  }

  private bakeProps(): void {
    // what each hero sits on
    for (const s of this.plan.seats) {
      const seat = s.view === 'front' ? seatLog() : seatStump();
      this.stand(seat, Math.round(s.x - seat.w / 2), s.y - 2 - seat.h + (s.view === 'front' ? 0 : 2));
    }
    const prop = (img: Img, at: { x: number; y: number }, spot?: CampSpot): void => {
      const x = Math.round(at.x - img.w / 2);
      const y = at.y - img.h;
      this.stand(img, x, y);
      if (spot) this.spots.push({ sprite: toSprite(img), x, y, band: 0, lx: 0, ly: 0, spot });
    };
    if (this.setup.merchant) {
      prop(campCamel(), CAMEL_AT, 'merchant');
      prop(objectArt![O.Crate], { x: LANTERN_AT.x, y: LANTERN_AT.y + 5 }, 'merchant');
      prop(campMerchant(), MERCHANT_AT, 'merchant');
      // his lantern on the crate: a small light of his own at the edge of the fire's
      const lamp = campLantern();
      this.flat(lamp, LANTERN_AT.x - 3, LANTERN_AT.y - 11 - lamp.h + 3, TOP);
    }
    // the cat is painted afresh each frame, because it blinks and breathes: here only what rings it when it is pointed at
    const cat = this.setup.cat ?? 0;
    if (cat >= CAT.reach && this.setup.props) {
      const img = campCat(catPose(cat));
      this.spots.push({ sprite: toSprite(mirrorIf(img, CAT_AT[cat].x > FIRE.x)), x: Math.round(CAT_AT[cat].x - img.w / 2), y: CAT_AT[cat].y - img.h, band: 0, lx: 0, ly: 0, spot: 'cat' });
    }
    this.setup.trophies?.forEach((kind, i) => {
      const x = 64 + i * 13;
      this.flat(trophyArt(kind), x, 77, 4 + i * 0.5);
    });
    if (!this.setup.props) return;
    const gear = this.setup.gear ?? [];
    const bow = gear.flat().find(id => ITEMS[id]?.ammo);
    if (bow || this.setup.wet) {
      this.flat(dryingRack(!!bow, !!this.setup.wet), 26, 35, 3.8);
      if (bow) this.flat(itemArt(bow), 34, 44, 4.3);
    }
    gear.forEach((items, n) => {
      const seat = this.plan.seats[n];
      const side = seat.x > FIRE.x ? 1 : -1;
      const sword = items.find(id => ['sword', 'longsword', 'ember', 'dawn'].includes(id));
      const relic = items.find(id => ITEMS[id]?.rarity === 3);
      // The side nameplates hang beside the stumps. Lean the sword against the foot of those seats.
      const x = seat.x + side * 15 - 8;
      const y = seat.y - (seat.view === 'front' ? 15 : 4);
      if (sword && sword !== relic) {
        const art = itemArt(sword);
        this.flat(side > 0 ? mirror(art) : art, x, y, 5);
      }
      if (relic) {
        const img = itemArt(relic);
        const spare = sword && sword !== relic;
        this.treasures.push({ x: spare ? 24 + n * 14 : x, y: spare ? 89 : y, sprite: toSprite(side > 0 ? mirror(img) : img) });
      }
      if (items.includes('shield')) this.flat(itemArt('shield'), seat.x - side * 14 - 8, seat.y - 13, 4.5);
      const find = items.find(id => id !== sword && id !== 'shield' && id !== bow) ?? sword;
      if (find) this.finds[n] = toSprite(mirrorIf(itemArt(find), side > 0));
    });
    prop(packPile(), PACKS_AT, 'packs');
    // the pot, keeping warm on the stones at the fire's edge: bright on the side turned to the flames
    const pot = cookPot();
    this.front.push({ sprite: toSprite(pot), x: POT_AT.x - pot.w / 2, y: POT_AT.y - pot.h, band: 4.6, lx: -1.8, ly: 0.4, spot: 'pot' });
  }

  /** The glow in the air round the flames: painted once, and only its strength flickers. */
  private bakeHalo(): void {
    for (let y = 0; y < CAMP_H; y++) {
      for (let x = 0; x < CAMP_W; x++) {
        const hx = (x - FIRE.x + 0.5) / 58;
        const hy = (y - (FIRE.y - 26)) / 54;
        const d = Math.sqrt(hx * hx + hy * hy);
        if (d >= 1) continue;
        const th = (BAYER[(y & 3) * 4 + (x & 3)] + 0.5) / 16;
        const v = (1 - d) ** 1.8 * 6;
        const level = Math.floor(v) + (v - Math.floor(v) > th ? 1 : 0);
        if (level > 0) this.halo.push({ i: y * CAMP_W + x, a: level / 6 });
      }
    }
    const def = BIOMES[this.setup.biome];
    if (!def.motes) return;
    const rand = rng(31);
    for (let k = 0; k < 12; k++) {
      this.motes.push({ x: 12 + rand() * (CAMP_W - 24), y: 24 + rand() * (CAMP_H - 40), rx: 4 + rand() * 10, ry: 2 + rand() * 6, rate: 0.01 + rand() * 0.03, phase: rand() * 6.3, c: rgba(def.motes[k % def.motes.length]) });
    }
  }

  // -------------------------------------------------------------- painting

  private sprite(s: Sprite, x0: number, y0: number, band: number, lx: number, ly: number, flick: number, sink = 0, gold = false): void {
    const px = this.px;
    for (let y = 0; y < s.h; y++) {
      // a breath: everything above the lap sinks a pixel
      const py = y0 + y + (y < sink ? 1 : 0);
      if (py < 0 || py >= CAMP_H) continue;
      const ny = (y - s.h / 2 + 0.5) / (s.h / 2);
      for (let x = 0; x < s.w; x++) {
        const c = s.px[y * s.w + x];
        const qx = x0 + x;
        if (!c || qx < 0 || qx >= CAMP_W) continue;
        if (gold) {
          // only the line round the outside of it
          const edge = x === 0 || y === 0 || x === s.w - 1 || y === s.h - 1 || !s.px[y * s.w + x - 1] || !s.px[y * s.w + x + 1] || !s.px[(y - 1) * s.w + x] || !s.px[(y + 1) * s.w + x];
          if (c === OUTLINE && edge) px[py * CAMP_W + qx] = GOLD;
          continue;
        }
        const nx = (x - s.w / 2 + 0.5) / (s.w / 2);
        const b = Math.round((band + nx * lx + ny * ly) * flick);
        px[py * CAMP_W + qx] = tint(c, b < 0 ? 0 : b > TOP ? TOP : b);
      }
    }
  }

  /** The cat, wherever it has got to: its eyes in the dark, or all of it, lit by the fire like everything else. */
  private paintCat(f: CampFrame, flick: number): void {
    const stage = this.setup.cat ?? 0;
    if (!stage) return;
    const px = this.px;
    const curious = f.meal !== undefined && f.meal > 2 && f.meal < 38;
    if (stage <= CAT.eyes && !curious) {
      // nothing of it but its eyes, and they are their own light
      const at = BIOMES[this.setup.biome].wall ? CAT_EYES_INDOORS : CAT_AT[CAT.eyes];
      if (!f.catBlink) px[at.y * CAMP_W + at.x] = px[at.y * CAMP_W + at.x + 2] = CAT_EYE;
      return;
    }
    const at = stage === CAT.eyes ? { x: 20, y: 64 } : CAT_AT[stage];
    const pose = curious ? 'sit' : catPose(stage);
    if (curious) {
      const i = (at.y - 25 - Math.round(Math.sin(f.meal! * 0.4))) * CAMP_W + at.x + 5;
      for (const dy of [0, 1, 2, 4]) px[i + dy * CAMP_W] = GOLD;
    }
    const stroked = f.pet !== undefined;
    const sp = catSprite(pose, !!f.catBlink || stroked, at.x > FIRE.x);
    const dx = FIRE.x - at.x;
    const dy = (FIRE.y - at.y) / SQUASH;
    const d = Math.hypot(dx, dy) || 1;
    // asleep, its back rises and falls
    const breath = pose === 'curl' && Math.sin(f.time * 0.09) > 0.2 ? 4 : 0;
    const x0 = Math.round(at.x - sp.w / 2);
    this.sprite(sp, x0, at.y - sp.h, Math.max(curious ? 4 : 0, this.reach(at.x, at.y) + 0.5), (dx / d) * 1.5, 0.5 * (dy / d), flick, breath);
    if (stroked) {
      const heart = (heartArt ??= toSprite(campHeart()));
      const up = Math.floor((f.pet! / PET_STEPS) * 9);
      const hx = Math.round(at.x - heart.w / 2);
      const hy = at.y - sp.h - 7 - up;
      // it thins out as it goes: fewer of its pixels each step of the way
      for (let y = 0; y < heart.h; y++) {
        for (let x = 0; x < heart.w; x++) {
          const c = heart.px[y * heart.w + x];
          const i = (hy + y) * CAMP_W + hx + x;
          if (c && hy + y >= 0 && (f.pet! < PET_STEPS * 0.7 || (x + y + up) % 2 === 0)) px[i] = (c | 0xff000000) >>> 0;
        }
      }
    }
  }

  private hands(seat: Seat, n: number, f: CampFrame): void {
    const side = seat.flip ? -1 : 1;
    const x = seat.x + (seat.view === 'front' ? 0 : side * 4);
    const y = seat.y - 10;
    if (f.meal !== undefined) {
      const t = f.meal - n * 2;
      if (t < 0 || t > 35) return;
      const bite = t < 24 ? Math.sin(Math.PI * (t % 12) / 12) ** 2 : 0;
      const by = y - Math.round(5 * bite);
      this.sprite(bowls[Number(t >= 21)], x - 5, by, 5, 0, 0.4, 1);
      for (const dx of [-2, 2]) {
        const i = (by + 2) * CAMP_W + x + dx * 2;
        this.px[i] = this.px[i + CAMP_W] = rgba('s');
        if (t < 21) {
          const step = (t + dx + 8) % 8;
          this.px[(by - 1 - step) * CAMP_W + x + dx + Math.round(Math.sin(step))] = STEAM[Math.floor(step / 3)];
        }
      }
      if (t >= 20) this.sprite(heartArt ??= toSprite(campHeart()), x + 7, y - t + 9, TOP, 0, 0, 1);
      return;
    }
    const t = (f.time + n * 39) % 158;
    if (t >= 40) return;
    const bandage = this.setup.injured?.[n] && Math.floor((f.time + n * 39) / 158) % 2 === 0;
    const img = bandage ? wrap : this.finds[n];
    if (!img) return;
    const lift = Math.round(Math.sin(Math.PI * t / 40) * 4);
    const offset = bandage ? Math.round(2 * Math.sin(t * 0.5)) : side * 10;
    this.sprite(img, x + offset - Math.floor(img.w / 2), y + 3 - lift - Math.floor(img.h / 2), 5, 0, 0.6, 1);
    const hand = (y + 3 - lift) * CAMP_W + x + offset - side * 2;
    this.px[hand] = this.px[hand + side] = this.px[hand + CAMP_W] = rgba('s');
  }

  paint(f: CampFrame): Uint32Array {
    const { px, base, light, crisp } = this;
    const flick = 0.9 + 0.2 * f.glow;
    for (let i = 0; i < px.length; i++) {
      const v = light[i] * flick;
      const whole = Math.floor(v);
      const th = crisp[i] ? 0.5 : (BAYER[(((i / CAMP_W) | 0) & 3) * 4 + ((i % CAMP_W) & 3)] + 0.5) / 16;
      const b = whole + (v - whole > th ? 1 : 0);
      px[i] = tint(base[i], b < 0 ? 0 : b > TOP ? TOP : b);
    }

    if (this.setup.wet) {
      // The cloth lightens from the shoulders down, leaving the hem to dry last.
      const age = f.elapsed ?? 0;
      const dryRows = Math.min(11, Math.floor(age / 12));
      for (let y = 39; y < 39 + dryRows; y++) for (let x = 58; x <= 72; x++) {
        const i = y * CAMP_W + x;
        if (base[i] === rgba('U') || base[i] === rgba('u') || base[i] === rgba('c')) px[i] = tint(base[i], 5);
      }
      const drop = age % 19;
      if (age < 144 && drop < 12) px[(50 + drop) * CAMP_W + 63] = rgba('c');
    }
    for (const t of this.treasures) {
      const pulse = Math.sin(f.time * 0.16 + t.x);
      for (let dy = -11; dy <= 11; dy++) for (let dx = -11; dx <= 11; dx++) {
        const a = (1 - (dx * dx + dy * dy) / 121) * (0.32 + pulse * 0.09);
        if (a <= 0) continue;
        const i = (t.y + 8 + dy) * CAMP_W + t.x + 8 + dx;
        const c = px[i];
        const red = (c & 255) + (255 - (c & 255)) * a;
        const green = ((c >>> 8) & 255) + (178 - ((c >>> 8) & 255)) * a;
        px[i] = (c & 0xffff0000) | (green << 8) | red;
      }
      this.sprite(t.sprite, t.x, t.y, TOP, 0, 0, 1);
      if (pulse > -0.5) this.sprite(t.sprite, t.x, t.y, 0, 0, 0, 1, 0, true);
      const i = (t.y - 1 + Math.round(pulse * 2)) * CAMP_W + t.x + 12;
      px[i] = rgba('Y');
      if (pulse > 0.5) for (const delta of [-1, 1, -CAMP_W, CAMP_W]) px[i + delta] = GOLD;
    }
    const heroes = this.plan.seats.map((s, n) => ({ s, n })).sort((a, b) => a.s.y - b.s.y);
    const hero = ({ s, n }: { s: Seat; n: number }): void => {
      const sp = heroSprite(this.setup.heroes[n], s.view, s.flip, f.faces?.[n] ?? 'neutral', !!f.blink?.[n] || (f.meal !== undefined && [6, 18].includes(f.meal - n * 2)), !!this.setup.scarves?.[n]);
      const dx = FIRE.x - s.x;
      const dy = (FIRE.y - s.y) / SQUASH;
      const d = Math.hypot(dx, dy) || 1;
      const breath = Math.sin(f.time * 0.15 + n * 1.9) > 0.55 ? 19 : 0;
      // the fire is below a hero sat behind it, and beside one sat at its side
      this.sprite(sp, Math.round(s.x - sp.w / 2), s.y - sp.h, this.reach(s.x, s.y) + 0.4 + 0.5 * (dy / d), (dx / d) * 1.5, 0.9 + 0.5 * (dy / d), flick, breath);
      this.hands(s, n, f);
    };
    for (const h of heroes) if (h.s.y < FIRE.y) hero(h);

    // the glow in the air, over everything behind the fire
    const strength = 0.3 + 0.12 * f.glow;
    for (const h of this.halo) {
      const c = px[h.i];
      const a = h.a * strength;
      const r = (c & 255) + (236 - (c & 255)) * a;
      const g = ((c >>> 8) & 255) + (122 - ((c >>> 8) & 255)) * a;
      const b = ((c >>> 16) & 255) + (38 - ((c >>> 16) & 255)) * a;
      px[h.i] = (0xff000000 | (b << 16) | (g << 8) | r) >>> 0;
    }
    for (const c of this.coals) {
      const v = 0.5 + 0.5 * Math.sin(f.time * c.rate + c.phase) + fire.flare * 0.5;
      px[c.i] = COALS[Math.min(COALS.length - 1, Math.floor(v * COALS.length))];
    }
    paintFlame(px, CAMP_W, CAMP_H, FIRE.x, FIRE.y, fire);

    for (const p of this.front) {
      if (p.spot === 'pot' && f.fed) this.sprite(emptyPot(), p.x, p.y, p.band, p.lx, p.ly, flick);
      else this.sprite(p.sprite, p.x, p.y, p.band, p.lx, p.ly, flick);
    }
    for (const h of heroes) if (h.s.y >= FIRE.y) hero(h);
    this.paintCat(f, flick);

    // steam off the stew, until it has been eaten
    const pot = this.front.find((p) => p.spot === 'pot');
    if (pot && !f.fed) {
      for (let k = 0; k < 3; k++) {
        const t = (f.time * 0.22 + k * 3.1) % 9;
        const x = pot.x + 5 + k * 4 + Math.round(Math.sin(t * 1.3 + k) * 1.2);
        const y = pot.y + 3 - Math.floor(t);
        if (t < 7 && y >= 0) px[y * CAMP_W + x] = STEAM[t < 3 ? 0 : t < 5 ? 1 : 2];
      }
    }
    for (const m of this.motes) {
      const lit = Math.sin(f.time * m.rate * 2.3 + m.phase * 3);
      if (lit < 0.2) continue;
      const x = Math.round(m.x + Math.sin(f.time * m.rate + m.phase) * m.rx);
      const y = Math.round(m.y + Math.cos(f.time * m.rate * 0.7 + m.phase) * m.ry);
      if (x >= 0 && x < CAMP_W && y >= 0 && y < CAMP_H) px[y * CAMP_W + x] = m.c;
    }
    // whatever the pointer is on is ringed in gold
    if (f.hot) {
      for (const p of [...this.spots, ...this.front]) if (p.spot === f.hot) this.sprite(p.sprite, p.x, p.y, 0, 0, 0, 1, 0, true);
    }
    return px;
  }
}

const mirrorIf = (img: Img, flip: boolean): Img => (flip ? mirror(img) : img);
const catArt = new Map<string, Sprite>();
function catSprite(pose: 'sit' | 'curl', shut: boolean, flip: boolean): Sprite {
  const key = `${pose} ${shut} ${flip}`;
  let s = catArt.get(key);
  if (!s) catArt.set(key, (s = toSprite(mirrorIf(campCat(pose, shut), flip))));
  return s;
}
let heartArt: Sprite | null = null;
const CAT_EYE = (rgba('y') | 0xff000000) >>> 0;
/** How long a stroke shows, in steps of the fire: the cat's eyes stay shut and a heart rises off it. */
export const PET_STEPS = 46;

const OUTLINE = rgba('0');
const GOLD = rgba('O');
const COALS = [rgba('r'), rgba('R'), rgba('o'), rgba('O')];
const STEAM = [colour('5', 200), colour('4', 150), colour('3', 90)].map((c) => (c | 0xff000000) >>> 0);

let emptied: Sprite | null = null;
/** The pot after the meal: the stew is gone from it. */
function emptyPot(): Sprite {
  if (emptied) return emptied;
  const img = cookPot();
  emptied = toSprite({ ...img, px: img.px.map((c) => ('deO'.includes(c) ? '1' : c)) });
  return emptied;
}

/** How much of the fire's light reaches a spot on the ground past something standing in the way: 1 for all of it. */
function shadow(c: { x: number; y: number; half: number; tall: number }, x: number, y: number): number {
  const gx = c.x - FIRE.x;
  const gy = (c.y - FIRE.y) / SQUASH;
  const dist = Math.hypot(gx, gy) || 1;
  const ux = gx / dist;
  const uy = gy / dist;
  const qx = x - c.x;
  const qy = (y - c.y) / SQUASH;
  const along = qx * ux + qy * uy;
  // a low fire throws long shadows, longer the further off the thing stands
  const len = Math.min(70, (c.tall * dist) / 24);
  if (along < -2 || along > len) return 1;
  const across = Math.abs(qx * uy - qy * ux);
  const half = c.half * (1 + Math.max(0, along) / dist);
  if (across > half) return 1;
  const edge = Math.min(1, (half - across) / 3);
  const fade = Math.max(0, along) / len;
  return 1 - edge * (0.62 * (1 - fade * fade));
}

// ---------------------------------------------------------------- on the page

/** Camp art as pictures for the page, each made once. */
const pictures = new Map<string, string>();
function picture(key: string, make: () => Img): string {
  let url = pictures.get(key);
  if (!url) {
    const img = make();
    const cv = document.createElement('canvas');
    cv.width = img.w;
    cv.height = img.h;
    const ctx = cv.getContext('2d')!;
    const image = ctx.createImageData(img.w, img.h);
    img.px.forEach((k, i) => image.data.set(PALETTE[k], i * 4));
    ctx.putImageData(image, 0, 0);
    // Trying many combinations in the editor shouldn't retain every preview forever.
    if (pictures.size >= 256) pictures.delete(pictures.keys().next().value!);
    pictures.set(key, (url = cv.toDataURL()));
  }
  return url;
}
/** The same seated and walking art used in play, for the appearance preview. */
export const seatedUrl = (look: HeroLook): string => picture(`seat${JSON.stringify(look)}`, () => campHero(look, 'front'));
export const heroUrl = (look: HeroLook, side = false): string => picture(`icon${JSON.stringify(look)}-${side}`, () => dressedHero(look)[side ? 12 : 0]);
/** A hero's head and shoulders for their nameplate. */
export const portraitUrl = (index: number | HeroLook, scarf = false): string => picture(`hero${JSON.stringify(index)}-${scarf}`, () => campPortrait(index, 'neutral', scarf));
export const trophyUrl = (kind: Trophy): string => picture(kind, () => trophyArt(kind));
/** The merchant as he stands in the scene, unlit: 20 pixels wide and 31 high. */
export const merchantUrl = (): string => picture('merchant', campMerchant);

const still = (): boolean => typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;

export interface CampScene {
  host: HTMLElement;
  plan: CampPlan;
  /** The setup changed: the same fire, a new picture round it. */
  set(setup: CampSetup): void;
  /** What only the page knows: the thing under the pointer, and whether the meal has been eaten. */
  hot: CampSpot | null;
  fed: boolean;
  eat(): void;
  /** Strokes the cat: its eyes shut and a heart rises off it. */
  pet(): void;
}

/**
 * Lights the scene inside `host`. It burns until the host leaves the page or another fire is lit. `onPop` is called
 * when a log pops.
 */
export function mountCampScene(host: HTMLElement, setup: CampSetup, onPop: () => void): CampScene {
  warmFire(fire);
  const cv = document.createElement('canvas');
  cv.width = CAMP_W;
  cv.height = CAMP_H;
  cv.className = 'camppix';
  cv.setAttribute('aria-hidden', 'true');
  host.append(cv);
  const ctx = cv.getContext('2d')!;
  const image = ctx.createImageData(CAMP_W, CAMP_H);
  const out = new Uint32Array(image.data.buffer);

  let painter = new CampPainter(setup);
  let key = JSON.stringify(setup);
  const blink: boolean[] = [];
  const nextBlink: number[] = [];
  let catBlink = false;
  let nextCatBlink = 0;
  /** The step of the fire at which the cat was last stroked. */
  let petAt = -Infinity;
  let mealAt = -Infinity;
  const opened = fire.time;
  let pets = 0;
  const scene: CampScene = {
    host,
    plan: painter.plan,
    hot: null,
    fed: false,
    eat() { mealAt = fire.time; },
    pet() {
      petAt = fire.time;
      pets++;
    },
    set(next) {
      const k = JSON.stringify(next);
      if (k === key) return;
      key = k;
      painter = new CampPainter(next);
      scene.plan = painter.plan;
      draw();
    },
  };
  const draw = (): void => {
    // with less motion asked for, a stroke shows for as long as the pointer stays on the cat
    const pet = still() ? (pets && scene.hot === 'cat' ? PET_STEPS * 0.3 : undefined) : fire.time - petAt < PET_STEPS ? fire.time - petAt : undefined;
    const meal = !still() && fire.time - mealAt < MEAL_STEPS ? fire.time - mealAt : undefined;
    out.set(painter.paint({ meal, elapsed: fire.time - opened, glow: still() ? 0.5 : fireGlow(fire), time: fire.time, blink, hot: scene.hot, fed: scene.fed, catBlink, pet }));
    ctx.putImageData(image, 0, 0);
  };
  draw();

  const mine = claimFire();
  // For anyone who has asked for less motion the scene is a still picture, redrawn only when something on it changes.
  if (still()) {
    let seen = '';
    const watch = (): void => {
      if (!mine() || !host.isConnected) return;
      const now = `${scene.hot} ${scene.fed} ${pets}`;
      if (now !== seen) {
        seen = now;
        draw();
      }
      requestAnimationFrame(watch);
    };
    requestAnimationFrame(watch);
    return scene;
  }

  let last = performance.now();
  let owed = 0;
  const frame = (now: number): void => {
    if (!mine() || !host.isConnected) return;
    owed = Math.min(owed + now - last, TICK_MS * 3);
    last = now;
    if (owed >= TICK_MS) {
      while (owed >= TICK_MS) {
        if (stepFire(fire)) onPop();
        owed -= TICK_MS;
        // everyone blinks now and then, each in their own time
        for (let n = 0; n < painter.setup.heroes.length; n++) {
          nextBlink[n] ??= fire.time + 20 + Math.random() * 60;
          blink[n] = fire.time >= nextBlink[n];
          if (fire.time >= nextBlink[n] + 2) nextBlink[n] = fire.time + 30 + Math.random() * 70;
        }
        // and so does the cat, slowly
        nextCatBlink ||= fire.time + 30 + Math.random() * 60;
        catBlink = fire.time >= nextCatBlink;
        if (fire.time >= nextCatBlink + 3) nextCatBlink = fire.time + 50 + Math.random() * 110;
      }
      draw();
      host.style.setProperty('--fire', fireGlow(fire).toFixed(3));
    }
    requestAnimationFrame(frame);
  };
  requestAnimationFrame(frame);
  return scene;
}
