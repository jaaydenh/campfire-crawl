// The world scene: draws the map and runs the real-time simulation for the active hero.
import Phaser from 'phaser';
import { COMBAT_SHEETS, F, HERO, IC, O, SHEETS, T, sheetCols, type SheetKey } from '../art/manifest';
import { dressedHero, heroRimFrame } from '../art/sprites';
import { heroLook } from '../art/looks';
import { toSheet, type Img as ArtFrame } from '../art/draw';
import { HERO_COLORS } from '../art/palette';
import { vigil } from '../art/hollow/light';
import { audio } from '../audio/audio';
import { RAINED_OFF, type Mood, type SfxName } from '../audio/manifest';
import { takeRoadOffer } from '../run';
import { ERRANDS, offerOf } from '../data/encounters';
import { G, andList, isTemporarySession, profileOf, run, seatOf } from '../core';
import { BLADES, ITEMS } from '../data/items';
import { SECRETS as MIRE_SECRETS } from '../data/map2';
import { flies } from '../data/monsters';
import { getMap } from '../data/maps';
import { TIERS, spawnOn, tierDef, tierForParty, tierOnMap, type TierDef } from '../data/tiers';
import { SECOND_KEYS, SLOT_KEYS, controlSign, idleInput, input, readHeroInput, readSecondInput, type HeroInput } from '../input';
import { ARROW_MAX, ARROW_PILE, PALE_LIGHT, RESCUE_REACH, spendActivity, addArrows, coopRegroup, discoverItem, fallenOf, fillMissingCharges, giveItem, heroDown, isCoop, knowledgeOf, outfit, hasFlag, remember, heroStats, isBow, packBits, reviveDown, takePrize, rescueFallen, rollChanceChest, rollChest, setFlag, type LootTier } from '../run';
import { TILE, controlsOf, type Fallen, type GroundItem, type ItemStack, type RunHero } from '../types';
import { CRUMBLE_TILES, ROCK, opensForGood, wallKind, type MapDef } from '../world/mapdef';
import { MELEE_CONE, MELEE_SLACK, RANGED_CONE, leadAngle, pickTarget, type AimTarget } from './aim';
import { SHOT_LOOKS, SWING_LOOKS, dropHand, hitPause, poseWind, pullWisps, shedTrail, showHit, showShot, showSwing, type ShotLook, type SwingLook } from './arms';
import { angDiff, type Bomb, type Hero, type Huddle, type Mon, type Pickup, type Proj, type Wind } from './ents';
import { afterStrike, attackCooldown, nextBeat, sequenceSwing, SWORD_STEP, type Beat } from './sequence';
import { finish } from './finish';
import { drawPoison } from './status';
import { clearMon, damageMon, drawTelegraphs, jolt, paneFaces, spawnMonsters, summon, updateMonsters } from './monsters';
import { TREES } from '../world/dress';
import { heardChest } from './chatter';
import { clearing } from './practice';
import { current, driftThrough } from './tides';
import { Scenery } from './scenery';
import { loadCrossing } from './crossing';
import { ferry } from './discoveries';
import { gustForce } from './warnings';
import { Fog, groundLight } from './fog';
import { gradeOf } from './dusk';
import { viewZoom, worldPoint } from './view';
import { Echo } from './echo';
import { Guard } from './guard';
import { stripVeil } from './sexton';
import { REBOUNDS, glanceOff, handBack, rebound, showRebound, sunLens, throwBack, updateBeams, updateGlasses } from './glass';
import { splitDisc } from './regent';
import { updateGlassfolk, type Shard, type Spot } from './glassfolk';
import { CRUMBLE, HERO_R, LAMP, World, type Obj, type TileChange, GUST } from './world';

type Img = Phaser.GameObjects.Image;

export const DEPTH = { floor: 2, ent: 10, fx: 60, fog: 100, top: 110 };
export const entDepth = (y: number) => DEPTH.ent + y / 100;
const DUST_STRIDE = 18; // pixels a hero walks between puffs of dust at their heels
/** Grass with something growing in it, to brush through. */
const LEAFY = new Set<T>([T.Grass2, T.Grass3, T.Sod2, T.Sod3, T.Scree3]);
/** The colour of the dust a hero kicks up from each kind of dry ground. Nothing rises from the rest. */
const DUST: Partial<Record<T, number>> = {
  [T.Dirt]: 0xdab274, [T.Dirt2]: 0xdab274, [T.Planks]: 0xdab274,
  [T.CaveFloor]: 0xa3a6b8, [T.CaveFloor2]: 0xa3a6b8, [T.CaveFloor3]: 0xa3a6b8, [T.Rubble]: 0xa3a6b8,
  [T.TempleFloor]: 0x8a9a8a, [T.TempleFloor2]: 0x8a9a8a, [T.TempleFloor3]: 0x8a9a8a, [T.TempleRubble]: 0x8a9a8a,
  [T.CryptFloor]: 0x8c9bb6, [T.CryptFloor2]: 0x8c9bb6, [T.CryptFloor3]: 0x8c9bb6, [T.CryptRubble]: 0x8c9bb6,
  [T.Mud]: 0x6a6440, [T.Mud2]: 0x6a6440, [T.Mud3]: 0x6a6440,
  [T.Scree]: 0x9a9ca6, [T.Scree2]: 0x9a9ca6, [T.Scree3]: 0x9a9ca6, [T.CragRubble]: 0x9a9ca6, [T.Snow]: 0xffffff,
  [T.FortFloor]: 0xa59279, [T.FortFloor2]: 0xa59279, [T.FortFloor3]: 0xa59279, [T.FortRubble]: 0xa59279,
  [T.Sand]: 0xf2d9a0, [T.Sand2]: 0xf2d9a0, [T.Sand3]: 0xf2d9a0,
  [T.Grit]: 0xf0e2b8, [T.Grit2]: 0xf0e2b8, [T.Grit3]: 0xf0e2b8, [T.GlassRubble]: 0xf0e2b8, [T.Road]: 0xd9c8a0,
};
const spread = (r: number): number => (Math.random() * 2 - 1) * r;
/** How far off the ground a dropped coin or heart is, this many ms after it fell: one hop, then a smaller one. */
const dropLift = (age: number): number => (age < 320 ? Math.sin((age / 320) * Math.PI) * 9 : age < 520 ? Math.sin(((age - 320) / 200) * Math.PI) * 3 : 0);
const NOSE_RANGE = 7; // tiles at which Treasure Nose notices a secret
const BOMB_THROW = 88; // furthest a bomb can be thrown, in pixels
const STRIDE = 22; // pixels a hero walks between footfalls
const STEP_MS = 120; // ms a hero's walk shows each of its four frames
const STAND_MS = 90; // ms after a hero stops walking that they stand: less, and a guest's hero would flicker between frames
const BREATH_MS = 1300; // ms a standing hero breathes in, and again out
/**
 * A hero left alone rests, for the eye only: nothing is slower for it, and the first thing they do ends it. Beside
 * a fire that is burning (within `fire` pixels) they hold their hands out to it after `warm` ms and sit down facing
 * it after `sitByFire`. Anywhere else they look about them at `glance` and sit down where they are at `sit`. None
 * of it happens while a monster is after anyone near.
 */
export const REST = { warm: 2500, sitByFire: 8000, glance: 6000, look: 550, sit: 12000, fire: 2.5 * TILE, turned: 0.2 };
/** The camera follows a hero this lazily: the share of the way it closes each frame. */
const FOLLOW = 0.1;
/** How far ahead of the hero the camera looks, toward where they aim (pixels, across and up and down). */
const LEAD_X = 16;
const LEAD_Y = 10;
/** How quickly that lead swings round when the aim does (ms to close most of the way). */
const LEAD_MS = 450;
/** With mouse controls, the cursor must be this far from the hero (pixels) for the camera to lead by the whole amount. */
const LEAD_REACH = 64;
const stillness = (): boolean => typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
const FIRE_EARSHOT = 7 * TILE; // how far off a burning campfire can be heard
const TRAP_EARSHOT = 7 * TILE; // how far off a trap can be heard working
const TRAP_CLOSE = 2 * TILE; // within this it is as loud as it gets, which is not very
/** What a footfall sounds like on each kind of ground. Anything not listed is trodden earth. */
const FOOTING: Partial<Record<T, SfxName>> = {
  [T.Grass]: 'stepGrass', [T.Grass2]: 'stepGrass', [T.Grass3]: 'stepGrass', [T.Sod]: 'stepGrass', [T.Sod2]: 'stepGrass', [T.Sod3]: 'stepGrass',
  [T.CaveFloor]: 'stepStone', [T.CaveFloor2]: 'stepStone', [T.CaveFloor3]: 'stepStone', [T.Rubble]: 'stepStone',
  [T.TempleFloor]: 'stepStone', [T.TempleFloor2]: 'stepStone', [T.TempleFloor3]: 'stepStone', [T.TempleRubble]: 'stepStone', [T.Raft]: 'stepStone', [T.Crumble]: 'stepStone',
  [T.CryptFloor]: 'stepStone', [T.CryptFloor2]: 'stepStone', [T.CryptFloor3]: 'stepStone', [T.CryptRubble]: 'stepStone',
  [T.Scree]: 'stepStone', [T.Scree2]: 'stepStone', [T.Scree3]: 'stepStone', [T.CragRubble]: 'stepStone', [T.Snow]: 'stepGrass',
  [T.FortFloor]: 'stepStone', [T.FortFloor2]: 'stepStone', [T.FortFloor3]: 'stepStone', [T.FortRubble]: 'stepStone',
  [T.Road]: 'stepStone', [T.Glaze]: 'stepStone', [T.GlassRubble]: 'stepStone',
  [T.MirrorFloor]: 'stepStone', [T.MirrorFloor2]: 'stepStone', [T.MirrorFloor3]: 'stepStone', [T.MirrorRubble]: 'stepStone',
  [T.Planks]: 'stepWood', [T.Sinking]: 'stepWood',
  [T.Mud]: 'stepMud', [T.Mud2]: 'stepMud', [T.Mud3]: 'stepMud', [T.Drained]: 'stepMud',
  [T.Bog]: 'stepWater', [T.Bog2]: 'stepWater', [T.Puddle]: 'stepWater', [T.Pool]: 'stepWater',
  [T.Shoal]: 'stepWater', [T.Sea]: 'stepWater', // on the sound it is the oars
};
const REMOTE_SLACK = 250; // co-op: ms of a guest hero's time the host will play ahead of its own clock
const REMOTE_QUEUE = 90; // co-op: the most frames of a guest's controls the host keeps waiting
const OSSUARY_BELLS = ['bellEast', 'bellNorth', 'bellWest', 'bellSouth'] as const;
const CAMP_REACH = 22; // how close (px) a hero must come to a campfire to reach it
const CAMP_GATHER = 44; // co-op: how close the rest of the party must be for the camp to open
const REVIVE_SAFE = 2000; // co-op: ms of safety for a hero who has just been helped up
const FIGHT_EARSHOT = 9 * TILE; // a monster that has noticed the party, this near a hero, puts the music in its fighting mood
const FIGHT_LINGER = 2500; // ms the fighting mood outlasts the last such monster, so it does not flicker
const CAMP_EARSHOT = 4 * TILE; // this near a burning campfire, with no fight on, the music is a music box
/** Places to stand around a point, nearest first: for setting heroes down beside a campfire or beside each other. */
const SPOTS = [[0, 0], [14, 0], [-14, 0], [0, 14], [0, -14], [14, 14], [-14, 14], [14, -14], [-14, -14], [28, 0], [-28, 0], [0, 28], [0, -28]];
/** What hangs in a wall bracket: a torch, or in the crypt a candle. */
const sconceName = (o: Obj): string => (o.def.frame === O.CSconce || o.def.frame === O.CSconceOdd ? 'candle' : o.def.frame === O.MSconce || o.def.frame === O.MSconceOdd ? 'lamp' : 'torch');
/** Which way a gust blows, by its `dir`: down, left, up, right. */
const GUST_DIRS = [[0, 1], [-1, 0], [0, -1], [1, 0]];
/** How long a hero hauled back onto a ledge has hold of it: the wind cannot take them again at once. */
const GUST_HOLD = 1600;
const tx = (px: number) => Math.floor(px / TILE);
const center = (t: number) => t * TILE + TILE / 2;

interface Swing {
  beat?: Beat;
  range: number; // pixels
  half: number; // half-width of the arc, radians
  dmg: number;
  knock: number;
  stun: number; // ms a monster it hits is stunned. Kept shorter than the weapon's wind-up and shortest cooldown together, so the monster can act between blows
  look: SwingLook; // how it is drawn in the hand and in the air
  heavy?: boolean; // a blow with weight behind it: it jolts the screen of the hero who lands it
  heft: number; // how much weight it lands with, 0 to 1: how long the blade and what it strikes hang still, and how the blow sounds
  full?: boolean; // a fully charged blow: it looks and sounds the part, and shakes the screen
  quake?: number; // it shakes the ground this far round where it lands, hurting what the swing itself missed
  sfx: 'punch' | 'swing';
  tint?: number; // colour of the smear the swing leaves
  burn?: number; // ms a monster it hits keeps burning; such a blade also lights braziers
  wave?: boolean; // each swing also sends a piercing wave of light flying on
  edge?: boolean; // a blade: it cuts wood, so it can fell a marked tree
  final?: boolean; // what it kills is buried: fallen bones do not get up again
  burst?: number; // what it kills bursts, for this much damage to everything standing near
  reset?: boolean; // a kill readies the next swing at once
  keen?: boolean; // it cuts through a shield or a pane as if neither were there
}
const MELEE: Record<string, Swing> = {
  fists: { range: 15, half: 0.95, dmg: 2, knock: 70, stun: 200, heft: 0.15, look: SWING_LOOKS.fists, sfx: 'punch' },
  club: { range: 20, half: 1.0, dmg: 3.5, knock: 190, stun: 450, heft: 0.75, look: SWING_LOOKS.club, heavy: true, sfx: 'swing' },
  sword: { range: 23, half: 1.3, dmg: 4, knock: 100, stun: 300, heft: 0.4, look: SWING_LOOKS.sword, sfx: 'swing' },
  longsword: { range: 31, half: 1.3, dmg: 4, knock: 100, stun: 300, heft: 0.5, look: SWING_LOOKS.longsword, sfx: 'swing' },
  cleaver: { range: 25, half: 1.25, dmg: 7, knock: 260, stun: 650, heft: 1, look: SWING_LOOKS.cleaver, heavy: true, sfx: 'swing' },
  spear: { range: 36, half: 0.3, dmg: 4.5, knock: 110, stun: 400, heft: 0.55, look: SWING_LOOKS.spear, sfx: 'swing' },
  ember: { range: 25, half: 1.3, dmg: 4.5, knock: 100, stun: 300, heft: 0.45, look: SWING_LOOKS.ember, sfx: 'swing', tint: 0xff9a3c, burn: 3000 },
  dawn: { range: 31, half: 1.3, dmg: 5, knock: 110, stun: 300, heft: 0.5, look: SWING_LOOKS.dawn, sfx: 'swing', tint: 0xffe9a0, wave: true },
  spade: { range: 22, half: 1.05, dmg: 5.5, knock: 220, stun: 500, heft: 0.85, look: SWING_LOOKS.spade, heavy: true, sfx: 'swing', final: true },
  sickle: { range: 22, half: 1.5, dmg: 4, knock: 90, stun: 300, heft: 0.35, look: SWING_LOOKS.sickle, sfx: 'swing', tint: 0xbfe8ff, burst: 3 },
  scythe: { range: 30, half: Math.PI, dmg: 6, knock: 150, stun: 400, heft: 0.7, look: SWING_LOOKS.scythe, sfx: 'swing', tint: 0xcfd8ff, reset: true },
  halberd: { range: 38, half: 0.8, dmg: 5, knock: 130, stun: 350, heft: 0.6, look: SWING_LOOKS.halberd, sfx: 'swing' },
  maul: { range: 23, half: 1.05, dmg: 6, knock: 240, stun: 520, heft: 0.9, look: SWING_LOOKS.maul, heavy: true, sfx: 'swing' },
  stormbreaker: { range: 26, half: 1.15, dmg: 7, knock: 250, stun: 520, heft: 1, look: SWING_LOOKS.stormbreaker, heavy: true, sfx: 'swing', tint: 0xb0e8f6, quake: 22 },
  glasscutter: { range: 25, half: 1.1, dmg: 3.5, knock: 80, stun: 250, heft: 0.3, look: SWING_LOOKS.glasscutter, sfx: 'swing', tint: 0xd8f4ec, keen: true },
};
for (const id of BLADES) MELEE[id].edge = true;

/** The Reaper's Sickle: how far the burst of what it kills reaches. */
const BURST_R = 24;
/** Harrow: the wait before the next sweep after one that killed. */
const REAP_READY = 130;
/** The Mourner's Bell: how far its toll carries, what it does to the living, and how long shades stay bare after it. */
const BELL = { r: 58, dmg: 1, stun: 1400, bare: 3500 };
/** The Storm Rod: how far off its bolt can be called, how wide it lands, and what it does there. */
const ROD = { reach: 112, r: 20, dmg: 6, stun: 900 };
/** Storm Mantle: how far the answering lightning reaches, and what it does. */
const MANTLE = { r: 34, dmg: 3, stun: 500 };
/** Eye of the Storm: the bolt on what was struck, and the two it leaps on to. */
const EYE = { dmg: 4, leap: 3, reach: 64, stun: 350 };

/** Dawnbreaker's wave of light: it starts where the slash ends and passes through monsters. */
const WAVE = { speed: 210, dmg: 3, life: 560 };
/** Kingsplitter: how fast it flies, how long it flies out before turning back, and what it does to each monster each way. */
const AXE = { speed: 215, out: 520, dmg: 5 };
/** How many cuts fell a marked tree. */
const TREE_CUTS = 3;
/** Mirror Mail: how long after it has thrown a shot back before it can throw back another. */
const MAIL_MS = 4000;
/** Berserker Charm: the damage multiplier while its hero is at half health or less. */
export const RAGE_MULT = 1.5;

interface Shot {
  frame: F;
  speed: number; // pixels per second
  dmg: number;
  life: number; // ms
  knock?: number; // how hard it shoves what it hits. Missing means a light push
  full?: boolean; // loosed at full charge: it lands like a heavy blow
  fire?: boolean;
  poison?: number; // ms of poison it leaves on a monster
  sfx: 'shoot' | 'fire' | 'swing';
  look: ShotLook; // how loosing it is drawn, and what it leaves in the air
  back?: number; // it is thrown and comes back to the hand: ms it flies out before it turns
  pierce?: boolean; // it goes on through each monster it hits
  spin?: number; // radians per second
  r?: number;
  fan?: number; // this many are loosed at once, spread in a fan
  bounces?: number; // times it is thrown back off glass. Missing means what any hero's shot gets
  skips?: number; // times it is thrown back off any other wall
  glass?: boolean; // it is made of glass
}
/** How far apart the slivers of a fan fly, in radians. */
const FAN_SPREAD = 0.22;
const SHOTS: Record<string, Shot> = {
  bow: { frame: F.Arrow, speed: 240, dmg: 3.5, life: 900, sfx: 'shoot', look: SHOT_LOOKS.bow },
  warbow: { frame: F.Arrow, speed: 250, dmg: 3.5, life: 900, sfx: 'shoot', look: SHOT_LOOKS.warbow },
  knives: { frame: F.Knife, speed: 270, dmg: 2.5, life: 520, sfx: 'shoot', look: SHOT_LOOKS.knives },
  firebolt: { frame: F.Firebolt0, speed: 175, dmg: 5, life: 1200, fire: true, sfx: 'fire', look: SHOT_LOOKS.firebolt },
  blowpipe: { frame: F.Dart, speed: 265, dmg: 1.5, life: 640, poison: 4200, sfx: 'shoot', look: SHOT_LOOKS.blowpipe },
  kingsplitter: { frame: F.Axe, speed: AXE.speed, dmg: AXE.dmg, life: 3000, sfx: 'swing', look: SHOT_LOOKS.axe, back: AXE.out, pierce: true, spin: 16, r: 5 },
  javelin: { frame: F.Javelin, speed: 250, dmg: 5, life: 760, sfx: 'shoot', look: SHOT_LOOKS.javelin, pierce: true, r: 4 },
  shardfan: { frame: F.Shard, speed: 255, dmg: 2.5, life: 700, sfx: 'shoot', look: SHOT_LOOKS.shardfan, fan: 3, skips: 1, glass: true },
  sundisc: { frame: F.Disc0, speed: 190, dmg: 5, life: 4200, sfx: 'swing', look: SHOT_LOOKS.sundisc, pierce: true, spin: 14, r: 5, bounces: 6, skips: 6, glass: true },
};

/** How long the button must be held, from the press, for a charge to fill. */
export const CHARGE_MS = 800;
/** A hero walks this much slower while winding a blow up or holding a charge. */
const WIND_SLOW = 0.55;

/** What holding the button on does for a weapon that can be charged. */
interface Charge {
  part: number; // the damage a charge let go just short of full does, as a multiple: it grows evenly from 1
  swing?: Partial<Swing>; // what the weapon's swing becomes at full charge
  shot?: Partial<Shot>; // or its shot
  hint: string; // what a player is told the first time they equip it. {key} is the slot's button
}
/**
 * Weapons that are not let go the moment the button goes down. `ms` is the wind-up: the weapon is drawn back for
 * that long first, whatever the player does, and that is the price of a heavy weapon's stun. One with a `charge`
 * can be held on after that, and is let go when the button is.
 */
const WINDS: Record<string, { ms: number; heave?: boolean; charge?: Charge }> = {
  club: { ms: 140, heave: true },
  spade: {
    ms: 150,
    heave: true,
    charge: { part: 1.4, swing: { range: 26, half: 1.2, dmg: 11, knock: 300, stun: 1200, quake: 30, full: true }, hint: "Gravedigger's Spade: tap {key} to swing it. Hold {key} to raise it, and let go when it flashes to slam the ground." },
  },
  maul: {
    ms: 170,
    heave: true,
    charge: { part: 1.4, swing: { range: 27, half: 1.2, dmg: 12, knock: 320, stun: 1300, quake: 34, full: true }, hint: 'Watch Maul: tap {key} to swing it. Hold {key} to raise it, and let go when it flashes to shake the ground.' },
  },
  stormbreaker: {
    ms: 190,
    heave: true,
    charge: { part: 1.4, swing: { range: 30, half: Math.PI, dmg: 14, knock: 340, stun: 1300, quake: 40, full: true, look: { ...SWING_LOOKS.stormbreaker, round: true } }, hint: 'Stormbreaker: tap {key} to bring it down. Hold {key} to raise it, and let go when it flashes for a thunderclap all the way round you.' },
  },
  cleaver: {
    ms: 190,
    heave: true,
    charge: { part: 1.4, swing: { range: 29, half: Math.PI, dmg: 14, knock: 340, stun: 1300, full: true, look: { ...SWING_LOOKS.cleaver, round: true } }, hint: "Chief's Cleaver: tap {key} to cleave. Hold {key} to wind it up, and let go when it flashes to cleave all the way round you." },
  },
  spear: {
    ms: 90,
    charge: { part: 1.4, swing: { range: 60, half: 0.36, dmg: 11.5, knock: 250, stun: 800, heft: 0.9, full: true }, hint: 'Tap {key} for two quick jabs and a longer third thrust. Hold {key} and release at the flash for an even longer lunge.' },
  },
  warbow: {
    ms: 110,
    charge: { part: 1.5, shot: { speed: 350, dmg: 10.5, life: 760, pierce: true, r: 4, knock: 210, full: true, look: SHOT_LOOKS.warshot }, hint: 'War Bow: tap {key} for a quick shot. Hold {key} to draw it full, and let go when it flashes: the arrow flies through everything in its path.' },
  },
};

/** How far a charge has filled, 0 to 1, when the button has been down for `t` ms on a weapon with this wind-up. */
const chargeAt = (t: number, ms: number): number => Math.max(0, Math.min(1, (t - ms) / (CHARGE_MS - ms)));

/** True for an item whose blow is wound up before it is let go. */
export const windsUp = (id: string): boolean => !!WINDS[id];

/** What an item does when it is let go at a charge of `k`: its swing or its shot. 0 is no charge and 1 a full one. */
function armOf(h: Hero, slot: number, id: string, k: number): { sw?: Swing; sh?: Shot } {
  const sw = MELEE[id] && sequenceSwing(MELEE[id], id, nextBeat(h.combo, id, slot, k));
  const sh = SHOTS[id];
  const ch = WINDS[id]?.charge;
  if (!ch || k <= 0) return { sw, sh };
  if (k >= 1) return { sw: sw && { ...sw, ...ch.swing }, sh: sh && { ...sh, ...ch.shot } };
  const more = 1 + (ch.part - 1) * k;
  return { sw: sw && { ...sw, dmg: sw.dmg * more }, sh: sh && { ...sh, dmg: sh.dmg * more, speed: sh.speed * (1 + 0.15 * k) } };
}

/**
 * A guest's own picture of a shot its hero has loosed. It flies on that screen for the eye only, until it ends
 * there or the host says the real one has ended.
 */
export interface OwnShot {
  spr: Img;
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  fire: boolean;
  pierce: boolean;
  spin: number;
  back?: { t: number; turned: boolean };
  trail?: number;
  look: ShotLook;
  bounces: number; // times it can still be thrown back off glass, and off any other wall
  skips: number;
}

/**
 * One frame of a thrown weapon that comes back: once its time flying out is up it turns and makes for its hero's
 * hand, wherever they have gone. True once it is caught. The host's real axe and a guest's picture of its own both
 * fly by this, so they turn and land alike.
 */
export function comeBack(p: { x: number; y: number; vx: number; vy: number }, b: { t: number; turned: boolean }, h: Hero, dt: number): boolean {
  b.t -= dt;
  if (b.t <= 0) b.turned = true;
  if (!b.turned) return false;
  const d = Math.hypot(h.x - p.x, h.y - 3 - p.y) || 1;
  p.vx = ((h.x - p.x) / d) * AXE.speed * 1.15;
  p.vy = ((h.y - 3 - p.y) / d) * AXE.speed * 1.15;
  return d < 9 || h.dead;
}

/** Poison on the hero: 1 damage each tick, through armour and the moment of safety after a hit. */
const POISON_TICK = 1000;
/** Wading through mire without the boots for it. */
const BOG_SLOW = 0.55;
/** A hero in a skiff rows a little slower than they walk. */
const ROW_SLOW = 0.9;
const OAR_MS = 320; // ms each of the two frames of a stroke shows
/** Stone Skin: how long it lasts. */
const STONE_MS = 2600;
/** Tidecaller: reach, half-width of the wave, damage, shove, and how long monsters stay soaked. */
const TIDE = { range: 62, half: 0.95, dmg: 2, knock: 330, slow: 2600 };
/** The Drowned Crown's whirlpool: radius, life, how far it can be opened, pull, and its grinding damage. */
const POOL = { r: 42, ms: 3400, reach: 104, pull: 85, tick: 500, dmg: 1.6 };
/** The Wisp Lantern: how often the wisp strikes, how far, and how hard. */
const WISP = { every: 1500, reach: 62, dmg: 2.5 };
/** A whirlpool the Drowned Priest opens under the hero: radius, life, pull, and what its eye does. */
export const VORTEX = { r: 38, ms: 3200, pull: 58, eye: 11, tick: 700 };

/** Where the aim assist looks for an item: how far, how wide, and how fast its shot flies (0 when it is not a shot). */
interface Reach {
  kind: 'swing' | 'shot' | 'throw';
  reach: number;
  cone: number;
  speed: number;
  fire: boolean;
}
/** What the aim assist settled on: a monster, or an object when `mon` is null. */
type Aimed = AimTarget & { mon: Mon | null };

/** `k` is the charge the item is held to, 0 to 1: a charged blow reaches further, and a charged shot flies faster. */
function aimReach(h: Hero, slot: number, id: string, k = 0): Reach | null {
  const { sw, sh } = armOf(h, slot, id, k);
  if (sw) {
    const step = id === 'sword' && sw.beat === 3 ? SWORD_STEP : 0;
    return { kind: 'swing', reach: sw.range + step + MELEE_SLACK, cone: MELEE_CONE, speed: 0, fire: false };
  }
  // a shot fades at the end of its life: stop a little short, so the assist never picks a target the shot dies in front of
  // (a weapon that comes back reaches as far as it flies out)
  if (sh) return { kind: 'shot', reach: ((sh.speed * (sh.back ?? sh.life)) / 1000) * 0.92, cone: RANGED_CONE, speed: sh.speed, fire: !!sh.fire };
  if (id === 'bombs') return { kind: 'throw', reach: BOMB_THROW, cone: RANGED_CONE, speed: 0, fire: false };
  if (id === 'crown') return { kind: 'throw', reach: POOL.reach, cone: RANGED_CONE, speed: 0, fire: false };
  if (id === 'tide') return { kind: 'swing', reach: TIDE.range, cone: MELEE_CONE, speed: 0, fire: false };
  return null;
}

/** Something in the world that every screen has to hear or see. `seat` names the one hero whose screen alone gets it. */
export type WorldEvent =
  | { k: 'sfx'; name: SfxName; seat?: number; not?: number; v?: number } // `v`: how loud, for one heard from a distance
  | { k: 'toast'; msg: string; kind?: 'good' | 'bad' | 'info' | 'tip'; seat?: number }
  | { k: 'shake'; ms: number; n: number; seat?: number }
  | { k: 'rescue'; x: number; y: number }
  | { k: 'stop'; ms: number; seat: number } // a blow this hero's own screen drew has landed: the blade hangs still for a moment
  | { k: 'flash'; ms: number; r: number; g: number; b: number; seat?: number }
  | { k: 'tiles'; c: TileChange[] }
  | { k: 'shotEnd'; seat: number; q: number; slot: number }
  | { k: 'dialog'; seat: number; name: string; lines: string[] }
  | { k: 'bubble'; id: number; x: number; y: number; up: number; text: string; pic: number; ms: number; pitch: number; at: number } // a monster says something to another, at this time on the host's clock
  | { k: 'hush'; id: number; at: number } // and is cut off
  | { k: 'mood'; mood: Mood; seat: number };

/**
 * Something a monster is saying, in a bubble over its head (see chatter.ts). The page draws it, over the canvas, on
 * every screen whose hero can see the tile it is said from.
 */
export interface Bubble {
  /** The huddle it belongs to: a new one takes the place of the last. */
  id: number;
  /** Where the speaker stands, and how far over that the bubble's tail ends. */
  x: number;
  y: number;
  up: number;
  text: string;
  /** A picture off the icon sheet shown before the words, or -1. */
  pic: number;
  /** The scene's clock when it came up, and how long it stays. */
  born: number;
  ms: number;
  /** The clock when it was cut short, or -1. */
  cut: number;
  /** How deep or light the speaker's murmur is, and whether this screen has played it yet. */
  pitch: number;
  heard: boolean;
}
/**
 * How fast a bubble's words are written out, ms a letter, and how long a cut one lingers. A line that reaches a
 * screen this long after it was begun comes up without its murmur: that screen missed the start of it.
 */
export const BUBBLE = { letter: 26, cut: 420, late: 350 };

/** What the scene asks of the network code when co-op runs across browsers. Null in one browser, and on a host with no guest. */
export interface NetHooks {
  /** True when this hero of the run is played from another browser. */
  remote(idx: number): boolean;
  /** Host: something happened that the other screen has to hear or see. */
  event(e: WorldEvent): void;
  /** Guest: one frame of play. The guest does not run the world; it shows the host's. */
  guestFrame(dt: number): void;
  /** Guest: visible monster positions. Scenery can also ask for visible pickups. */
  bodies(includePickups?: boolean): { x: number; y: number }[];
  /** Every rendered frame, paused or not. */
  frame(delta: number): void;
}

export let scene: GameScene;

export class GameScene extends Phaser.Scene {
  world!: World;
  def!: MapDef;
  loaded = false;
  paused = true;
  clock = 0;
  /** Every hero in the world. Hot-seat play has one: the hero whose turn it is. Co-op has the whole party. */
  heroes: Hero[] = [];
  /** This screen's hero: HUD, aim mark, and the controls of this keyboard and mouse. */
  me: Hero | null = null;
  /** The hero the camera, fog, light and music follow: `me`, or while they are down, a partner who is still standing. */
  eye: Hero | null = null;
  /** A menu is open over a world that has not paused (co-op): this screen's hero stands still until it closes. */
  holdInput = false;
  /** Set while co-op runs across browsers. */
  net: NetHooks | null = null;
  /** The world did not run last frame: it was paused, or between attempts. */
  private stopped = true;
  /** Guest: whether the host counts this screen's hero as safe to change gear. */
  calm = true;
  /** Host: a guest's hero has just used an ability, so the next snapshot should go out at once and not wait its turn. */
  netUrgent = false;
  /** Host: effects a guest's own screen has already drawn for itself, by that guest's hero: they are not sent to it again. */
  ownFx = new WeakMap<object, number>();
  /**
   * Host: where an effect belongs, when that is not where it is drawn. A guest is sent it if their hero can see that
   * place: the z's of a sleeper rise out of its tile, and should be seen by whoever can see the sleeper.
   */
  fxHome = new WeakMap<object, { x: number; y: number }>();
  mons: Mon[] = [];
  /** Only the host simulates huddles. Guests receive speech bubbles and visible prop sprites. */
  huddles: Huddle[] = [];
  /** What is being said on this screen. */
  bubbles: Bubble[] = [];
  projs: Proj[] = [];
  picks: Pickup[] = [];
  /** Sounds made at places this frame: for each, how loud the nearest is on this screen, and on each guest's by seat. */
  private heard = new Map<SfxName, { mine: number; theirs: Map<number, number> }>();
  /** Where each hero last kicked up dust on this screen. */
  private trod = new WeakMap<Hero, { x: number; y: number; wet: number; side: number }>();
  private waded = false;
  bombs: Bomb[] = [];
  boss: Mon | null = null;
  attemptKills: string[] = [];
  /**
   * The sections with none of their monsters left standing, and where each of those monsters stood. Mood only: small
   * life comes out there (see critters.ts and scenery.ts). A failed attempt brings the monsters back and empties it.
   */
  /**
   * Conversations the party has stood and overheard since the last campfire, and the run that was in: the camp may
   * remark on it. Host only. It is kept through a failed attempt, since they did hear it, and not into another run.
   */
  private heardHere = 0;
  private heardIn = '';
  settled = new Set<number>();
  settledAt: { x: number; y: number; section: number }[] = [];
  /** The difficulty tier of the loaded run. */
  tier: TierDef = TIERS[0];
  fogVersion = 0;
  indoors = false;
  /** Where this screen's hero stood last frame, how far their walk cycle had turned, and the ground walked since their last footfall. */
  private strideX = 0;
  private strideY = 0;
  private strideT = 0;
  private walked = 0;
  /** The furthest campfire that has been lit on this screen, which may be one ahead of the run's own count. */
  private litAhead = 0;
  tele!: Phaser.GameObjects.Graphics;
  /** Host: the warning shapes as each guest should see them, by the guest's seat, drawn here only to be sent. */
  teleNets = new Map<number, Phaser.GameObjects.Graphics>();
  /** Host: the hero each guest's screen follows, by the guest's seat. */
  netEyes = new Map<number, Hero>();
  /** Poison clouds hanging in the air: from gas vents and from bloat toads. */
  clouds: { x: number; y: number; r: number; t: number; puff: number }[] = [];
  /** Whirlpools the hero has opened with the Drowned Crown. */
  pools: { x: number; y: number; t: number; tick: number; dmg: number; owner: Hero }[] = [];
  /** Whirlpools the Drowned Priest has opened under the hero. */
  vortices: { x: number; y: number; t: number; tick: number; dmg: number }[] = [];
  /** Facing controls: the facing tick and the brackets around what the aim assist would pick. */
  private aimMark!: Phaser.GameObjects.Graphics;
  /** Drawn locally above overlapping actors, below attack warnings. */
  private heroRim!: Img;
  private footMark!: Phaser.GameObjects.Graphics;
  private lastHealth: number | null = null;
  private hitUntil = 0;
  /** Smoothed monster velocities in pixels per second, so assisted shots can lead a moving target. */
  private drift = new WeakMap<Mon, { x: number; y: number; vx: number; vy: number }>();

  /** Treetops, shadows, firelight: what the world looks like beyond its tiles. */
  scenery!: Scenery;
  private map: Phaser.Tilemaps.Tilemap | null = null;
  private layer: Phaser.Tilemaps.TilemapLayer | null = null;
  private fog?: Fog;
  private groundLight!: Uint8Array;
  /** Things this screen draws for itself. A host does not send them to a guest, who draws its own. */
  localOnly = new WeakSet<object>();
  /** The mood of the music on this screen and on each guest's, by seat, and how long each one's fight has left to linger. */
  private moods = { mine: { mood: 'calm' as Mood, fight: 0 }, theirs: new Map<number, { mood: Mood; fight: number }>() };
  objSpr = new Map<Obj, Img>();
  private itemSpr = new Map<Obj, Img>();
  private groundSpr = new Map<GroundItem, Img>();
  /**
   * By hero: what marks one waiting where they fell. A body, for a hero who is not in the world (turns), and
   * the life token that floats over them while their life can still be won back.
   */
  private fallenSpr = new Map<number, { body: Img | null; token: Img | null }>();
  /** Co-op: when the party was last told who the fire is waiting for. */
  private waitTold = -1e9;
  private leverDebounce = new Map<Obj, number>();
  /** Cuts a marked tree has taken this turn, and when it can next be cut: one swing is one cut. */
  private cuts = new WeakMap<Obj, number>();
  private cutDebounce = new WeakMap<Obj, number>();
  ending = false;
  private valveT = 0;
  /** Things the party is told once a turn: what a shade is, and what a heap of bones is. */
  toldShade = false;
  /** The party has been told what a watchman's shield does, this attempt. */
  toldGuard = false;
  toldBones = false;
  /** And what a looking-glass is, what a pane is, what a mirror shell does, and what breaks the Regent. */
  toldGlass = false;
  toldPane = false;
  toldGlance = false;
  toldWake = false;
  toldSpot = false;
  toldFlash = false;
  /** Shards lying where shardlings have walked, and the spots of light glaziers are walking after somebody. */
  shards: Shard[] = [];
  spots: Spot[] = [];
  toldDisc = false;
  /** Wrong levers that have already called up their dead this turn. */
  private ambushed = new WeakSet<Obj>();

  constructor(private onReady: () => void) {
    super('game');
    scene = this;
  }

  preload(): void {
    loadCrossing(this);
  }

  create(): void {
    for (const key of Object.keys(SHEETS) as SheetKey[]) {
      if (COMBAT_SHEETS.some(([, woods]) => key === woods)) continue;
      const { w, h, frames } = SHEETS[key];
      const cols = sheetCols(key);
      const source = G.art[key];
      const tex = COMBAT_SHEETS.some(([base]) => key === base)
        ? this.textures.createCanvas(key, source.width, source.height)!
        : this.textures.addCanvas(key, source)!;
      for (let i = 0; i < frames; i++) tex.add(i, 0, (i % cols) * w, Math.floor(i / cols) * h, w, h);
    }
    this.groundLight = groundLight(G.art.tiles);
    // The camera settles after update. Re-anchor on a follow step even while watching a partner.
    this.cameras.main.on(Phaser.Cameras.Scene2D.Events.FOLLOW_UPDATE, this.paintFog, this);
    this.events.on(Phaser.Scenes.Events.PRE_RENDER, this.paintFog, this);
    Scenery.textures(this);
    this.scenery = new Scenery(this);
    this.tele = this.add.graphics().setDepth(DEPTH.fx - 1);
    this.aimMark = this.add.graphics().setDepth(DEPTH.fx - 1);
    this.heroRim = this.add.image(0, 0, 'heroRim', 0).setDisplayOrigin(9, 1 + 16 * 0.7).setDepth(DEPTH.fx - 2).setVisible(false);
    this.footMark = this.add.graphics().setDepth(DEPTH.ent - 1);
    this.localOnly.add(this.tele).add(this.aimMark).add(this.heroRim).add(this.footMark);
    this.cameras.main.setRoundPixels(true);
    this.events.emit('ready');
    this.onReady();
  }

  // ------------------------------------------------------------------ run lifecycle

  /** Builds the world for the run stored in the save. */
  loadRun(): void {
    this.unloadRun();
    const r = run();
    fillMissingCharges(r);
    this.def = getMap(r.mapId, r.tier);
    if (r.flags.includes('practice')) this.def = clearing(this.def);
    // Firelight and co-op snapshots identify these sprites by texture key.
    // Change their pixels once per run, keeping both source palettes intact.
    for (const [key, woods] of COMBAT_SHEETS) {
      const tex = this.textures.get(key) as Phaser.Textures.CanvasTexture;
      const source = G.art[r.mapId === 'map1' ? woods : key];
      tex.context.clearRect(0, 0, source.width, source.height);
      tex.context.drawImage(source, 0, 0);
      tex.refresh();
    }
    this.tier = tierForParty(tierOnMap(tierDef(r.tier), this.def.scale), isCoop(r) ? r.heroes.length : 1);
    this.world = new World(this.def, r, G.save!);
    const { w, h } = this.world;
    const data: number[][] = [];
    for (let y = 0; y < h; y++) data.push(Array.from(this.world.tiles.subarray(y * w, (y + 1) * w)));
    this.map = this.make.tilemap({ data, tileWidth: TILE, tileHeight: TILE });
    const ts = this.map.addTilesetImage('tiles', 'tiles', TILE, TILE, 0, 0)!;
    this.layer = this.map.createLayer(0, ts, 0, 0)!.setDepth(0);
    this.scenery.build(this.map, this.layer, this.world);
    // a guest is sent every sprite the host draws, the objects' among them, so it makes none of its own
    if (G.role !== 'guest') {
      for (const o of this.world.objs) this.makeObjSprite(o);
      for (const g of r.ground) this.addGroundSprite(g);
    }
    this.still = stillness();
    this.fog = new Fog(this, this.groundLight, DEPTH.fog);
    this.cameras.main.setZoom(1).setBounds(0, 0, w * TILE, h * TILE);
    const cp = this.def.checkpoints[r.checkpoint];
    this.cameras.main.stopFollow();
    this.cameras.main.centerOn(center(cp.x), center(cp.y));
    this.loaded = true;
    this.paused = true;
    this.ending = false;
  }

  unloadRun(): void {
    this.clearActors();
    this.keysSeat = -1;
    audio.ambience(null);
    audio.fire(0);
    audio.room('open');
    this.litAhead = 0;
    this.settled = new Set();
    this.settledAt = [];
    this.scenery.clear();
    this.objSpr.forEach((s) => s.destroy());
    this.itemSpr.forEach((s) => s.destroy());
    this.groundSpr.forEach((s) => s.destroy());
    this.objSpr.clear();
    this.itemSpr.clear();
    this.groundSpr.clear();
    this.fog?.destroy();
    this.fog = undefined;
    this.cameras.main.setZoom(1);
    this.layer?.destroy();
    this.map?.destroy();
    this.layer = null;
    this.map = null;
    this.tele?.clear();
    this.aimMark?.clear();
    this.loaded = false;
    this.paused = true;
    this.boss = null;
  }

  private echo?: Echo;

  private finishEcho(): void {
    this.echo?.finish();
    this.echo = undefined;
  }

  clearActors(): void {
    this.finishEcho();
    this.lifeFlights.length = 0;
    this.calmMoods();
    this.heroRim?.setVisible(false);
    this.footMark?.clear();
    this.lastHealth = null;
    this.hitUntil = 0;
    this.aimMark?.clear();
    for (const h of this.heroes) {
      dropHand(h);
      h.spr.destroy();
      h.shield.destroy();
      h.lantern?.destroy();
      h.boat?.destroy();
    }
    this.heroes = [];
    this.me = this.eye = null;
    this.netEyes.clear();
    this.teleNets.forEach((g) => g.clear());
    for (const m of this.mons) clearMon(m);
    for (const mark of this.traces) {
      this.tweens.killTweensOf(mark);
      mark.destroy();
    }
    this.traces.clear();
    for (const st of this.stains) st.destroy();
    this.stains = [];
    for (const p of this.projs) p.spr.destroy();
    for (const p of this.picks) p.spr.destroy();
    for (const b of this.bombs) b.spr.destroy();
    this.clearFallen();
    this.clouds = [];
    this.pools = [];
    this.vortices = [];
    this.mons = [];
    this.huddles = [];
    this.bubbles = [];
    this.projs = [];
    this.picks = [];
    this.bombs = [];
    this.boss = null;
  }

  /** Writes fog and other live state back into the run so it can be saved. */
  syncRun(): void {
    if (this.loaded) run().explored = packBits(this.world.explored);
  }

  /**
   * Works out again which sections have nobody left in them. `told` is true when a monster has just been felled: if
   * that was the last of its section, the quiet is heard, on every screen.
   */
  settle(told = false): void {
    const r = run();
    const left = new Map<number, number>();
    for (const sp of this.world.spawns) {
      if (!spawnOn(sp, r.seed, this.tier)) continue;
      const dead = r.dead.includes(sp.id) || this.attemptKills.includes(sp.id);
      left.set(sp.section, (left.get(sp.section) ?? 0) + (dead ? 0 : 1));
    }
    const now = [...left].filter(([, n]) => n === 0).map(([sec]) => sec);
    const fresh = now.some((sec) => !this.settled.has(sec));
    this.setSettled(now);
    if (told && fresh) this.sfx('settle');
  }

  /** Takes the list of settled sections as given: a guest is sent the host's. */
  setSettled(sections: number[]): void {
    if (sections.length === this.settled.size && sections.every((sec) => this.settled.has(sec))) return;
    this.settled = new Set(sections);
    const r = run();
    this.settledAt = this.world.spawns.filter((sp) => this.settled.has(sp.section) && spawnOn(sp, r.seed, this.tier)).map((sp) => ({ x: center(sp.x), y: center(sp.y), section: sp.section }));
  }

  /** What only the world knows of how the party came to a campfire, for the camp's remark. Asking empties it. */
  campSeen(): { wet: boolean; heard: number } {
    const seen = { wet: this.waded || this.scenery.weather.rain > RAINED_OFF || this.heroes.some(h => (this.trod.get(h)?.wet ?? 0) > 0 || this.world.bog(tx(h.x), tx(h.y))), heard: this.heardIn === this.runKey() ? this.heardHere : 0 };
    this.heardHere = 0;
    this.waded = false;
    return seen;
  }

  /** The party has stood and overheard a conversation. */
  overhear(): void {
    if (this.heardIn !== this.runKey()) this.heardHere = 0;
    this.heardIn = this.runKey();
    this.heardHere++;
  }

  private runKey(): string {
    return `${run().mapId}:${run().seed}`;
  }

  /** Called when a checkpoint is reached: this attempt's kills become permanent. */
  commitKills(): void {
    const r = run();
    for (const id of this.attemptKills) if (!r.dead.includes(id)) r.dead.push(id);
    this.attemptKills = [];
  }

  /**
   * Starts a turn, or in co-op an attempt: resets everything that resets between them, and sets the heroes down at
   * the last checkpoint. In turns that is the hero whose turn it is; in co-op, the whole party, side by side.
   */
  beginTurn(): void {
    const r = run();
    const coop = isCoop(r);
    this.clearActors();
    this.attemptKills = [];
    this.waded = false;
    this.cuts = new WeakMap(); // a tree half cut through is whole again
    this.ambushed = new WeakSet();
    this.toldShade = this.toldBones = this.toldGuard = false;
    this.toldGlass = this.toldPane = this.toldGlance = this.toldDisc = this.toldWake = this.toldSpot = this.toldFlash = false;
    this.shards = [];
    this.spots = [];
    this.world.bossLocked = false;
    this.world.resetPuzzlePieces();
    // the water stands where it started, fallen floors are back, and the sanctum is as flooded as the Priest's phase left it
    this.applyTiles([...this.world.tide(this.clock, []), ...this.world.resetWater(), ...this.world.resetCrumble(), ...this.world.floodArena(hasFlag(r, 'boss:dead') ? 0 : r.bossPhase)]);
    for (const o of this.world.objs) {
      if (o.def.type === 'block') this.objSpr.get(o)?.setPosition(center(o.x), center(o.y));
      this.refreshObjSprite(o);
    }
    this.applyGateChanges(this.world.syncGates());
    if (coop) coopRegroup(G.save!, r);
    const cp = this.def.checkpoints[r.checkpoint];
    const seat = seatOf();
    const me = (this.me = this.addHero(seat, center(cp.x), center(cp.y)));
    if (coop) {
      for (let i = 0; i < r.heroes.length; i++) {
        if (i === seat) continue;
        const spot = this.spotNear(me.x, me.y);
        this.addHero(i, spot.x, spot.y);
      }
      this.heroes.sort((a, b) => a.idx - b.idx);
      this.seatHeroes();
    }
    spawnMonsters(this);
    this.settle();
    this.placeFallen();
    this.eye = null;
    this.watch();
    this.cameras.main.centerOn(me.x, me.y);
    this.waitTold = -1e9;
    this.holdInput = false;
    this.ending = false;
    this.paused = false;
    input.reset();
  }

  /**
   * Guest: sets the world up for an attempt as the host has it: its tiles, and every hero where the host put them.
   * The host's snapshots do the rest.
   */
  beginGuest(tiles: Uint8Array, heroes: { x: number; y: number }[]): void {
    this.clearActors();
    const w = this.world;
    const changes: TileChange[] = [];
    for (let i = 0; i < tiles.length; i++) if (w.tiles[i] !== tiles[i]) changes.push({ i, t: tiles[i] });
    this.putTiles(changes);
    // Guests keep independent exploration. Only add the shared sketch.
    const sketch = run().campLife?.sketch;
    if (sketch) w.revealAround(sketch.x, sketch.y, 10);
    heroes.forEach((p, i) => this.addHero(i, p.x, p.y));
    const me = (this.me = this.heroes[G.seat] ?? this.heroes[0]);
    this.eye = null;
    this.watch();
    this.cameras.main.centerOn(me.x, me.y);
    this.holdInput = false;
    this.ending = false;
    this.paused = false;
    input.reset();
  }

  /** Guest: tiles the host says have changed. */
  putTiles(changes: TileChange[]): void {
    for (const c of changes) this.world.tiles[c.i] = c.t;
    this.applyTiles(changes);
    if (changes.length) this.updateVision(true);
  }

  /** Points the camera and the fog at this screen's hero, or while they are down, at a partner who is still standing. */
  watch(): void {
    const me = this.me;
    if (!me) return;
    const want = me.dead ? (this.heroes.find((h) => !h.dead) ?? me) : me;
    if (want === this.eye) return;
    this.eye = want;
    this.world.visible = want.visible; // what the screen shows is what that hero sees
    this.cameras.main.startFollow(want.spr, true, FOLLOW, FOLLOW);
    this.updateVision(true);
    this.ambience();
  }

  /**
   * Sets the music for where the followed hero stands: outdoors, indoors, or shut in with the boss. The sound of the
   * place goes with it: its air, and how much it echoes.
   */
  ambience(): void {
    const e = this.eye;
    if (!e) return;
    this.indoors = this.world.indoor(tx(e.x), tx(e.y));
    const place = this.def.music[this.indoors ? 'indoor' : 'outdoor'];
    audio.music(this.world.bossLocked ? 'boss' : place);
    audio.ambience(place === 'hub' || place === 'boss' ? null : place);
    audio.room(this.indoors ? 'stone' : 'open');
  }

  /**
   * What this screen alone hears of where its hero is: their own footfalls, by what is underfoot, and the nearest
   * burning campfire, louder the closer the followed hero stands. Neither is sent to the other screen.
   */
  private soundscape(): void {
    const me = this.me;
    if (me && !me.dead) {
      const moved = Math.hypot(me.x - this.strideX, me.y - this.strideY);
      // a hero's walk cycle turns only while their player is steering them, on the host's screen and on a guest's
      const walking = me.walkT !== this.strideT && !me.dash;
      this.strideX = me.x;
      this.strideY = me.y;
      this.strideT = me.walkT;
      // Only ground walked counts, however it winds about: a dash, a shove, a fall or being set down somewhere
      // new covers ground without a step.
      if (walking && moved < STRIDE) {
        this.walked += moved;
        if (this.walked >= STRIDE) {
          this.walked -= STRIDE;
          audio.sfx(FOOTING[this.world.tile(tx(me.x), tx(me.y))] ?? 'stepDirt');
        }
      }
    }
    this.hearFire();
  }

  /**
   * Sets how loud the nearest burning campfire is for the hero this screen follows. It is kept up while the world is
   * stopped too, so the fire a party has just reached is heard on the camp screen.
   */
  private hearFire(): void {
    const eye = this.eye;
    let near = 0;
    if (eye) {
      const lit = Math.max(run().checkpoint, this.litAhead);
      for (const o of this.world.objs) {
        if (o.def.type === 'campfire' && o.def.index! <= lit) near = Math.max(near, 1 - Math.hypot(center(o.x) - eye.x, center(o.y) - eye.y) / FIRE_EARSHOT);
      }
    }
    audio.fire(near);
  }

  /** The mood of the music for the hero a screen is following, from what is round them. */
  private moodFor(h: Hero, st: { mood: Mood; fight: number }, dt: number): Mood {
    const fight = this.mons.some((m) => !m.dead && m.alerted && m.def.ai !== 'generator' && Math.hypot(m.x - h.x, m.y - h.y) < FIGHT_EARSHOT);
    st.fight = fight ? FIGHT_LINGER : st.fight - dt;
    if (st.fight > 0) return 'fight';
    const lit = run().checkpoint;
    const camp = this.world.objs.some((o) => o.def.type === 'campfire' && o.def.index! <= lit && Math.hypot(center(o.x) - h.x, center(o.y) - h.y) < CAMP_EARSHOT);
    return camp ? 'camp' : 'calm';
  }

  /**
   * Keeps each screen's music in the mood of the hero it follows: this screen's is set here, and the other browser's
   * is sent to it when it changes.
   */
  private setMoods(dt: number): void {
    const mine = this.moods.mine;
    if (this.eye) {
      const mood = this.moodFor(this.eye, mine, dt);
      if (mood !== mine.mood) audio.mood((mine.mood = mood));
    }
    for (const [seat, eye] of this.netEyes) {
      let theirs = this.moods.theirs.get(seat);
      if (!theirs) this.moods.theirs.set(seat, (theirs = { mood: 'calm', fight: 0 }));
      const mood = this.moodFor(eye, theirs, dt);
      if (mood !== theirs.mood) this.net?.event({ k: 'mood', mood: (theirs.mood = mood), seat });
    }
  }

  /**
   * A guest's screen is starting afresh, with its music in the quiet mood: at the start of an attempt, or because
   * the guest has just come back in the middle of one. Whatever mood was last sent no longer holds there, so the
   * next frame sends the true one again if it is anything else.
   */
  guestBegan(seat: number): void {
    const theirs = this.moods.theirs.get(seat);
    if (theirs) theirs.mood = 'calm';
  }

  /** Puts the music back in its quiet mood on every screen: a turn or an attempt is starting, or the world is going away. */
  private calmMoods(): void {
    for (const [seat, theirs] of this.moods.theirs) if (theirs.mood !== 'calm' && this.net?.remote(seat)) this.net.event({ k: 'mood', mood: 'calm', seat });
    this.moods = { mine: { mood: 'calm', fight: 0 }, theirs: new Map() };
    audio.mood('calm');
  }

  /** A free place to stand at or beside (x, y), clear of the other heroes. `ok` can rule places out. */
  private spotNear(x: number, y: number, ok: (x: number, y: number) => boolean = () => true): { x: number; y: number } {
    for (const [ox, oy] of SPOTS) {
      const px = x + ox;
      const py = y + oy;
      if (!this.hits(px, py, HERO_R, false) && ok(px, py) && !this.heroes.some((h) => Math.hypot(h.x - px, h.y - py) < 10)) return { x: px, y: py };
    }
    return { x, y };
  }

  /** One reusable texture per profile. Heroes wearing the same colour can still look different. */
  private heroSheet(rh: RunHero): string {
    const p = profileOf(rh);
    const look = heroLook(p);
    if (!p.cosmetics && !look.scarf) return `hero${look.color}`;
    const key = `outfit${rh.profile}`;
    const frames = dressedHero(look);
    this.heroStrip(key, frames, 16);
    const waste = this.scenery.waste;
    if (waste) waste.outfitRims.set(key, this.heroStrip(`waste-rim-${key}`, frames.map(heroRimFrame), 18));
    return key;
  }

  private heroStrip(key: string, frames: ArtFrame[], size: number): Phaser.Textures.CanvasTexture {
    const sheet = toSheet(key, frames, size, size, HERO.FRAMES);
    let texture: Phaser.Textures.CanvasTexture;
    if (this.textures.exists(key)) texture = this.textures.get(key) as Phaser.Textures.CanvasTexture;
    else {
      texture = this.textures.createCanvas(key, sheet.width, sheet.height)!;
      for (let i = 0; i < HERO.FRAMES; i++) texture.add(i, 0, size * i, 0, size, size);
    }
    const image = texture.context.createImageData(sheet.width, sheet.height);
    image.data.set(sheet.data);
    texture.context.putImageData(image, 0, 0);
    texture.refresh();
    return texture;
  }

  /** Keep the current pose when a hero changes clothes at a checkpoint. */
  refreshAppearance(profile: number): void {
    const party = run().heroes;
    const idx = party.findIndex(rh => rh.profile === profile);
    if (idx < 0) return;
    const active = this.heroes.find(h => h.idx === idx)?.spr;
    const body = this.fallenSpr.get(idx)?.body;
    if (!active && !body) return;
    const sheet = this.heroSheet(party[idx]);
    if (active) active.setTexture(sheet, active.frame.name);
    if (body) body.setTexture(sheet, body.frame.name);
  }

  /** Puts one of the run's heroes into the world at (x, y). */
  addHero(idx: number, x: number, y: number): Hero {
    const rh = run().heroes[idx];
    const stats = heroStats(G.save!, rh);
    rh.hp = Math.min(rh.hp, stats.maxHp);
    const spr = this.add.image(0, 0, this.heroSheet(rh), HERO.DOWN + HERO.STAND).setOrigin(0.5, 0.7);
    const shield = this.add.image(0, 0, 'fx', F.Shield).setVisible(false);
    const n = this.world.w * this.world.h;
    const h: Hero = {
      idx, stats, input: idleInput(x, y), keys: false, remote: false, cmds: [], seq: 0, ctl: null, shown: 0, shownAt: [-9, -9, -9], credit: 0, visible: new Uint8Array(n), flow: new Int16Array(n).fill(999), lastTile: -1, campHold: false, visionKey: -1,
      pushT: 0, wadeT: 0, lanternT: 0, lantern: null, wasRaging: false, rageTold: false, sniffed: new Set(), prompt: '', promptObj: null, promptGround: null,
      x, y, kx: 0, ky: 0, aim: Math.PI / 2, face: Math.PI / 2, faceX: 0, faceY: 1, faceT: 0, aimHold: 0, cd: [0, 0, 0], cdMax: [1, 1, 1], iframes: 1000,
      slowT: 0, turnT: 0, poisonT: 0, poisonTick: 0, stoneT: 0, safeX: x, safeY: y, blocking: false, guard: new Guard(), dash: null, wind: null, moving: false, walkT: 0, walkSeen: 0, walkedAt: -Infinity, quietAt: this.clock, cdSeen: [0, 0, 0], aimSeen: Math.PI / 2, fire: undefined, lx: 0, ly: 0, dead: false, spr, shield,
    };
    this.localOnly.add(spr).add(shield).add(this.scenery.shadow(spr, 'mid', h, 4));
    this.heroes.push(h);
    return h;
  }

  /** The run's record of a hero: health, gold, pack and slots. */
  rh(h: Hero): RunHero {
    return run().heroes[h.idx];
  }

  /**
   * Co-op: says who plays each hero but this screen's own. A guest plays theirs from another browser. The first hero
   * left over shares this keyboard on its second set of keys (see `readSecondInput`), and any after that wait, standing
   * still, for their player to join.
   */
  seatHeroes(): void {
    const keys = this.keysHero();
    for (const h of this.heroes) {
      if (h === this.me) continue;
      const remote = !!this.net?.remote(h.idx);
      if (h.remote && !remote) {
        h.cmds = [];
        h.ctl = null;
      }
      h.remote = remote;
      h.keys = h.idx === keys;
      if (!h.remote && !h.keys) h.input = idleInput(h.x, h.y);
    }
    this.loseIfNobodyStands();
  }

  /** The hero on this keyboard's second keys, or -1 for none. See `keysHero`. */
  private keysSeat = -1;

  /**
   * Co-op: which hero of the run this keyboard's second set of keys plays, or -1 when every hero but this screen's has
   * a player. The hero who has them keeps them while nobody else plays them, so another player leaving never moves
   * the keys to a different hero under the player using them.
   */
  keysHero(): number {
    const r = G.save?.run;
    if (!r) return -1;
    const mine = this.me?.idx ?? seatOf();
    const free = (i: number) => i >= 0 && i < r.heroes.length && i !== mine && !this.net?.remote(i);
    if (!free(this.keysSeat)) this.keysSeat = r.heroes.findIndex((_, i) => free(i));
    return this.keysSeat;
  }

  /**
   * Co-op, on the host: loses the attempt when no hero anybody plays is still standing. A hero nobody plays cannot
   * carry on for the party, so they do not count. Checked when a hero goes down, and again whenever who plays whom
   * changes: a guest leaving can leave a hero standing that nobody can move, with everyone who could move down.
   * Returns true when the attempt is lost.
   */
  private loseIfNobodyStands(): boolean {
    if (!this.loaded || this.ending || G.role === 'guest' || !this.heroes.length || !isCoop(run())) return false;
    if (this.heroes.some((x) => !x.dead && this.played(x))) return false;
    this.ending = true;
    this.time.delayedCall(1100, () => {
      this.paused = true;
      G.hooks.onAttemptLost();
    });
    return true;
  }

  /** True when somebody plays this hero: on this screen, on this keyboard's second keys, or from another browser. */
  played(h: Hero): boolean {
    return h === this.me || h.keys || h.remote;
  }

  /** True when a living hero stands on a tile. */
  private heroOn(txx: number, tyy: number): boolean {
    return this.heroes.some((h) => !h.dead && tx(h.x) === txx && tx(h.y) === tyy);
  }

  /** True when a standing hero is within r pixels of a point. */
  private heroNear(x: number, y: number, r: number): boolean {
    return this.heroes.some((h) => !h.dead && Math.hypot(h.x - x, h.y - y) < r);
  }

  /** The tiles the living heroes stand on. */
  private heroTiles(): { x: number; y: number }[] {
    return this.heroes.filter((h) => !h.dead).map((h) => ({ x: tx(h.x), y: tx(h.y) }));
  }

  /** One frame of a hero's controls. */
  readInput(h: Hero): HeroInput {
    if (h.keys) return readSecondInput(h.x, h.y);
    if (h !== this.me) return idleInput(h.x, h.y); // nobody plays this hero yet
    if (this.holdInput) return idleInput(h.input.cx, h.input.cy);
    return readHeroInput(controlsOf(profileOf(this.rh(h))), this.mouseWorld(), this.heroes.some((o) => o.keys) ? 'wasd' : 'both');
  }

  // ------------------------------------------------------------------ main loop

  update(_time: number, delta: number): void {
    if (this.loaded && !this.paused && this.me) {
      const dt = Math.min(delta, 34);
      this.clock += dt;
      this.flourish();
      if (G.role === 'guest') this.net?.guestFrame(dt);
      else {
        if (this.stopped) this.dropRemoteInput();
        this.simulate(dt);
      }
      this.soundscape();
      this.dressHeroes(dt);
      if (this.me && G.save?.run && !this.ending && !isTemporarySession() && !G.save.run.flags.includes('practice')) {
        (this.echo ??= new Echo(this)).update(this.me, dt, this.still);
      } else this.finishEcho();
      this.stopped = false;
    } else {
      this.stopped = true;
      if (this.loaded && this.eye) this.hearFire();
    }
    this.net?.frame(delta);
    G.hooks.frame();
    input.endFrame();
  }

  /** Set each frame: the player has asked for less motion, so heroes do not breathe and the camera does not lead. */
  private still = false;
  /** Where the camera's lead stands now (pixels from the hero it follows). */
  private lead = { x: 0, y: 0 };

  /** A hero's frame as the host drew it, as this screen shows it: standing in place of breathing out if it asks for less motion. */
  shownFrame(frame: number): number {
    return this.still && frame < HERO.REST && frame % (HERO.WALK + HERO.STEPS) === HERO.BREATH ? frame - HERO.BREATH + HERO.STAND : frame;
  }

  /** Each screen follows its own hero's final pose, including a guest's predicted steps. */
  private dressHeroes(dt: number): void {
    this.still = stillness();
    this.leadCamera(dt);
    this.markHero();
  }

  /** The status and scenery rims must agree on the dressed silhouette. */
  alignHeroRim(h: Hero, rim: Img): void {
    const p = profileOf(this.rh(h));
    const outfit = this.scenery.waste?.outfitRims.get(h.spr.texture.key);
    const frame = Number(h.spr.frame.name);
    const row = p.cosmetics?.style ? 4 : p.cosmetics ? 0 : p.color;
    rim.setVisible(true).setTexture(outfit?.key ?? 'heroRim', outfit ? frame : row * HERO.FRAMES + frame)
      .setFlipX(h.spr.flipX).setPosition(h.spr.x, h.spr.y);
  }

  private markHero(): void {
    const h = this.me;
    this.footMark.clear();
    if (!h || h.dead || !h.spr.visible) {
      this.heroRim.setVisible(false);
      this.lastHealth = null;
      this.hitUntil = 0;
      return;
    }

    const rh = this.rh(h);
    const health = rh.hp + (rh.bonusHp ?? 0);
    if (this.lastHealth !== null && health < this.lastHealth) this.hitUntil = this.clock + 140;
    this.lastHealth = health;
    const hit = this.clock < this.hitUntil;
    const p = profileOf(rh);
    const colour = parseInt(HERO_COLORS[p.color].slice(1), 16);
    const near = (p: { x: number; y: number }) => Math.abs(p.x - h.x) < 15 && Math.abs(p.y - h.y) < 17;
    const crowded = G.role === 'guest' ? this.net?.bodies().some(near) : this.mons.some(m => !m.dead && m.spr.visible && near(m));
    const safe = h.iframes > 0;
    const covered = this.scenery.stormwatch?.covered.has(h);
    const alpha = hit || covered || this.scenery.crossing?.underLeaves || this.scenery.graves?.covered ? 1 : safe ? 0.85 : crowded ? 0.78 : this.def.grade === 'night' ? 0.5 : 0.3;
    this.alignHeroRim(h, this.heroRim);
    this.heroRim.setTint(hit ? 0xffede0 : safe || covered ? 0xffe6a3 : colour).setAlpha(alpha);
    const x = Math.round(h.x), y = Math.round(h.y) + 4;
    this.footMark.fillStyle(colour, 0.85).fillRect(x - 6, y, 3, 1).fillRect(x + 3, y, 3, 1).fillRect(x - 3, y + 1, 6, 1);
  }

  /**
   * The camera looks a little way ahead of this screen's hero, toward where they aim, and swings round slowly when
   * the aim does. With mouse controls it leads less while the cursor is close to the hero, so it does not swing
   * about as the cursor passes over them. Watching a partner, or with reduced motion, it does not lead.
   */
  private leadCamera(dt: number): void {
    const e = this.eye;
    let wx = 0;
    let wy = 0;
    if (e && e === this.me && !e.dead && !this.still) {
      const reach = this.facingOf(e) ? 1 : Math.min(1, Math.hypot(e.input.cx - e.x, e.input.cy - e.y) / LEAD_REACH);
      wx = Math.cos(e.aim) * LEAD_X * reach;
      wy = Math.sin(e.aim) * LEAD_Y * reach;
    }
    if (this.still || e !== this.me) {
      // no lead to ease out of: reduced motion wants none, and the camera already pans to a partner by itself
      this.lead.x = this.lead.y = 0;
    } else {
      const k = 1 - Math.exp(-dt / LEAD_MS);
      this.lead.x += (wx - this.lead.x) * k;
      this.lead.y += (wy - this.lead.y) * k;
    }
    this.cameras.main.setFollowOffset(-this.lead.x, -this.lead.y);
  }

  /** One frame of the world: every hero, every monster, everything that flies, burns or falls. */
  private simulate(dt: number): void {
    {
      for (const h of this.heroes) {
        if (h.remote) this.playRemote(h, dt);
        else if (!h.dead) {
          h.input = this.readInput(h);
          this.updateHero(h, dt);
        }
      }
      updateMonsters(this, dt);
      this.trackMonsters(dt);
      this.updateProjectiles(dt);
      this.updateBombs(dt);
      this.updatePickups(dt);
      this.updateObjects(dt);
      if (this.def.coast) {
        const changes = this.world.tide(this.clock, this.heroes);
        if (changes.length) {
          this.applyTiles(changes);
          const i = changes[0].i;
          this.sfxAt('splash', center(i % this.world.w), center(Math.floor(i / this.world.w)));
        }
      }
      this.updateVision(false);
      this.followGuests();
      drawTelegraphs(this);
      for (const [seat, eye] of this.netEyes) drawTelegraphs(this, this.teleNets.get(seat)!, eye.visible);
      this.updateHazards(dt);
      this.setMoods(dt);
      this.drawAimMark();
      this.scenery.update(dt);
    }
  }

  /**
   * Host: finds the hero each guest's screen follows: their own, or while they are down, the first hero still
   * standing, as the guest's own screen does (see `watch`). Each guest has their own warning shapes drawn for them.
   */
  private followGuests(): void {
    this.netEyes.clear();
    const standing = this.heroes.find((h) => !h.dead);
    for (const h of this.heroes) if (h.remote) this.netEyes.set(h.idx, h.dead ? (standing ?? h) : h);
    for (const [seat, g] of this.teleNets) {
      if (this.netEyes.has(seat)) continue;
      g.destroy();
      this.teleNets.delete(seat);
    }
    for (const seat of this.netEyes.keys()) {
      if (this.teleNets.has(seat)) continue;
      const g = this.add.graphics().setVisible(false);
      this.localOnly.add(g);
      this.teleNets.set(seat, g);
    }
  }

  /** Host: true when some guest's screen sees this tile. */
  guestSees(i: number): boolean {
    for (const eye of this.netEyes.values()) if (eye.visible[i]) return true;
    return false;
  }

  /**
   * The world is starting again after a stop: a pause, a menu between attempts. Whatever a guest sent just before
   * the stop and the host had not yet played is let go, counted but not played. Played now it would move, strike or
   * interact on controls the guest released when the world stopped.
   */
  private dropRemoteInput(): void {
    for (const h of this.heroes) {
      if (!h.remote || !h.cmds.length) continue;
      h.seq = Math.max(h.seq, h.cmds[h.cmds.length - 1].q);
      h.cmds = [];
    }
  }

  /**
   * Plays the frames of controls a guest has sent for their hero: each once, with the frame length the guest
   * made it with. That is what lets the guest work out exactly where its own hero is before the host says so.
   */
  private playRemote(h: Hero, dt: number): void {
    // The guest's hero lives only as much time as passes here, with a little slack for frames that arrive in
    // bunches. However many frames a guest sends, and whatever lengths it claims for them, its hero cannot be
    // played faster than the rest of the world.
    h.credit = Math.min(REMOTE_SLACK, h.credit + dt);
    while (h.cmds.length) {
      const c = h.cmds[0];
      const len = Math.min(Math.max(c.dt, 0), 34);
      const fresh = c.q > h.seq; // one at or below the count was already counted: never played twice
      if (fresh && !h.dead && len > h.credit) break; // not yet: its time has not passed here
      h.cmds.shift();
      if (!fresh) continue;
      h.seq = c.q;
      if (h.dead) continue;
      h.credit -= len;
      h.input = c.i;
      h.shown = c.p ?? 0;
      for (let i = 0; i < 3; i++) if ((h.shown >> i) & 1) h.shownAt[i] = c.q;
      this.updateHero(h, len);
    }
    // Frames are arriving faster than time passes: the oldest are counted and let go, so the hero does not fall
    // further and further behind its player.
    while (h.cmds.length > REMOTE_QUEUE) h.seq = Math.max(h.seq, h.cmds.shift()!.q);
  }

  // ------------------------------------------------------------------ movement and collision

  /** True if a square body centred at (x, y) overlaps something it cannot enter. */
  hits(x: number, y: number, r: number, fly: boolean): boolean {
    const x0 = tx(x - r);
    const x1 = tx(x + r);
    const y0 = tx(y - r);
    const y1 = tx(y + r);
    for (let yy = y0; yy <= y1; yy++)
      for (let xx = x0; xx <= x1; xx++) {
        if (this.world.solid(xx, yy)) return true;
        if (!fly && (this.world.pit(xx, yy) || this.world.deep(xx, yy))) return true;
      }
    return false;
  }

  /** A hero's own footing: as hits() for anything on foot, except that they can row the sound from a jetty (see World.heroBlocked). */
  heroHits(x: number, y: number, r: number): boolean {
    return this.world.heroBlocked(x, y, r);
  }

  /**
   * True if a body centred at (x, y) is anywhere but on open sound: what lives in it never leaves it, and a buoy
   * or a mast standing in it stops an eel as it stops a skiff.
   */
  seaHits(x: number, y: number, r: number): boolean {
    for (let yy = tx(y - r); yy <= tx(y + r); yy++) for (let xx = tx(x - r); xx <= tx(x + r); xx++) if (this.world.solid(xx, yy) || !this.world.sea(xx, yy)) return true;
    return false;
  }

  /** As moveBody, for what lives in the sound: one axis at a time, so it slides along the water's edge. */
  moveAfloat(e: { x: number; y: number }, dx: number, dy: number, r: number): boolean {
    let free = true;
    if (dx !== 0) {
      if (!this.seaHits(e.x + dx, e.y, r)) e.x += dx;
      else free = false;
    }
    if (dy !== 0) {
      if (!this.seaHits(e.x, e.y + dy, r)) e.y += dy;
      else free = false;
    }
    return free;
  }

  /** True for a hero who is in a skiff: out on the sound, not standing at its edge. */
  afloat(h: { x: number; y: number }): boolean {
    return this.world.sea(tx(h.x), tx(h.y));
  }

  /** True if a body centred at (x, y) is over deep water: a dash can cross a pit, but not that. */
  private overDeep(x: number, y: number, r: number): boolean {
    for (let yy = tx(y - r); yy <= tx(y + r); yy++) for (let xx = tx(x - r); xx <= tx(x + r); xx++) if (this.world.deep(xx, yy)) return true;
    return false;
  }

  /** Redraws tiles the world has changed: water rising or falling, a floor giving way. */
  applyTiles(changes: TileChange[]): void {
    if (!changes.length) return;
    const w = this.world;
    for (const c of changes) this.layer?.putTileAt(c.t, c.i % w.w, Math.floor(c.i / w.w));
    for (const c of changes) this.scenery.retile(c.i % w.w, Math.floor(c.i / w.w));
    this.net?.event({ k: 'tiles', c: changes });
    this.fogVersion++; // the minimap shows water levels
    for (const h of this.heroes) w.computeFlow(tx(h.x), tx(h.y), h.flow);
    this.sweepMonsters();
  }

  /** Anything on foot that is standing where the floor has gone or the water has risen is lost. What swims stays in the water. */
  private sweepMonsters(): void {
    for (const m of this.mons) {
      const ai = m.def.ai;
      if (m.dead || m.boss || flies(m.def) || ai === 'generator' || (ai === 'leaper' && m.state === 'attack')) continue;
      const mx = tx(m.x);
      const my = tx(m.y);
      if (this.world.walkable(mx, my) || (m.def.swims && this.world.deep(mx, my))) continue;
      this.fx(F.Splash, m.x, m.y, 300);
      damageMon(this, m, 9999, 0, 0, 0, null, true);
    }
  }

  /**
   * Moves a body one axis at a time so it slides along walls. Returns true if it moved freely on both axes.
   * `hero` is for a hero's own steps: they go by heroHits, which lets them onto the sound from a jetty.
   */
  moveBody(e: { x: number; y: number }, dx: number, dy: number, r: number, fly: boolean, hero = false): boolean {
    const hit = (x: number, y: number): boolean => (hero ? this.heroHits(x, y, r) : this.hits(x, y, r, fly));
    let free = true;
    if (dx !== 0) {
      if (!hit(e.x + dx, e.y)) e.x += dx;
      else free = false;
    }
    if (dy !== 0) {
      if (!hit(e.x, e.y + dy)) e.y += dy;
      else free = false;
    }
    return free;
  }

  // ------------------------------------------------------------------ hero

  /** True when a hero uses facing controls: abilities go where the hero faces, not toward the cursor. */
  facingOf(h: Hero): boolean {
    return h.keys || (h.ctl ?? controlsOf(profileOf(this.rh(h)))) === 'facing';
  }

  /**
   * Turns a hero's sprite the way they aim, in step with their walking, and puts it where they stand, leaning into
   * any blow they are making. A hero who has stopped stands and breathes, each at their own pace.
   */
  poseHero(h: Hero): void {
    if (h.walkT !== h.walkSeen) {
      h.walkSeen = h.walkT;
      h.walkedAt = this.clock;
    }
    const c = Math.cos(h.aim);
    const sn = Math.sin(h.aim);
    const dir = Math.abs(c) > Math.abs(sn) ? HERO.SIDE : sn > 0 ? HERO.DOWN : HERO.UP;
    const out = !this.still && Math.floor((this.clock + h.idx * 470) / BREATH_MS) % 2 === 1;
    const pose = this.clock - h.walkedAt < STAND_MS ? HERO.WALK + (Math.floor(h.walkT / STEP_MS) % HERO.STEPS) : out ? HERO.BREATH : HERO.STAND;
    const rest = this.restPose(h, dir, c < 0);
    const rowing = !h.dead && this.afloat(h);
    // in a skiff a hero sits, facing the way they aim
    if (rowing) h.spr.setFrame(HERO.REST + HERO.SIT + (dir === HERO.DOWN ? 0 : dir === HERO.UP ? 1 : 2)).setFlipX(dir === HERO.SIDE && c < 0);
    else if (rest) h.spr.setFrame(rest.frame).setFlipX(rest.flip);
    else h.spr.setFrame(dir + pose).setFlipX(dir === HERO.SIDE && c < 0);
    const bob = rowing && !this.still && Math.floor((this.clock + h.idx * 330) / 520) % 2 ? 1 : 0;
    h.spr.setPosition(Math.round(h.x + h.lx), Math.round(h.y + h.ly) + bob).setDepth(entDepth(h.y));
    this.poseSkiff(h, rowing, bob);
  }

  /**
   * Puts the skiff under a hero who is on the sound, bow toward the way they last went, and takes it away when
   * they step ashore. Worked out from where the hero is, so every screen draws it for every hero by itself.
   */
  private poseSkiff(h: Hero, rowing: boolean, bob: number): void {
    if (!rowing) {
      if (h.boat?.visible) {
        h.boat.setVisible(false);
        this.fx(F.Ripple0, h.boat.x, h.boat.y, 320);
      }
      h.boatAt = undefined;
      return;
    }
    const was = h.boatAt;
    if (!was) h.boatDir ??= Math.abs(Math.cos(h.aim)) > Math.abs(Math.sin(h.aim)) ? (Math.cos(h.aim) < 0 ? 2 : 0) : Math.sin(h.aim) < 0 ? 3 : 1;
    else {
      const dx = h.x - was.x;
      const dy = h.y - was.y;
      // the bow follows the stroke, and holds through the little slips to one side of rowing along a wall
      if (Math.abs(dx) > 0.2 || Math.abs(dy) > 0.2) {
        if (Math.abs(dx) > Math.abs(dy) * 1.2) h.boatDir = dx < 0 ? 2 : 0;
        else if (Math.abs(dy) > Math.abs(dx) * 1.2) h.boatDir = dy < 0 ? 3 : 1;
      }
    }
    h.boatAt = { x: h.x, y: h.y };
    const boat = (h.boat ??= this.add.image(h.x, h.y, 'skiff', 0).setVisible(false));
    if (!boat.visible) this.fx(F.Ripple0, h.x, h.y + 4, 320);
    boat
      .setVisible(true)
      .setFrame(Math.floor(h.walkT / OAR_MS) % 2)
      .setAngle((h.boatDir ?? 0) * 90)
      .setPosition(Math.round(h.x + h.lx), Math.round(h.y + h.ly) + 3 + bob)
      .setDepth(entDepth(h.y) - 0.02);
  }

  /** A hero who was resting is on their feet again: they have done something that does not show as a step or a blow. */
  rouse(h: Hero): void {
    h.quietAt = this.clock;
    h.fire = undefined;
  }

  /**
   * What a hero who has been left alone is doing instead of standing (see REST), or null if they are just standing.
   * `dir` and `left` are the way they face. Worked out from what every screen knows of a hero, so a guest's screen
   * rests its own hero by itself.
   */
  private restPose(h: Hero, dir: number, left: boolean): { frame: number; flip: boolean } | null {
    const did = h.cd.some((v, i) => v > (h.cdSeen[i] ?? 0) + 1) || angDiff(h.aim, h.aimSeen) > REST.turned;
    h.cdSeen = h.cd.slice();
    if (did) h.aimSeen = h.aim;
    if (did || h.dead || h.dash || h.wind || h.blocking || h.iframes > 0 || h.lx || h.ly || this.clock - h.walkedAt < STAND_MS || !this.isSafe(h)) {
      h.quietAt = this.clock;
      h.fire = undefined;
      return null;
    }
    const t = this.clock - h.quietAt;
    if (t < REST.warm) return null;
    if (h.fire === undefined) {
      // the nearest fire that is burning: a campfire the party has lit, or a brazier
      let best: { x: number; y: number } | null = null;
      let near = REST.fire;
      for (const o of this.world.objs) {
        const d = o.def;
        if (!(d.type === 'campfire' ? d.index! <= Math.max(run().checkpoint, this.litAhead) : d.type === 'brazier' && o.lit)) continue;
        const dist = Math.hypot(center(o.x) - h.x, center(o.y) - h.y);
        if (dist < near) {
          near = dist;
          best = { x: center(o.x), y: center(o.y) };
        }
      }
      h.fire = best;
    }
    const facing = (d: number): number => HERO.REST + (d === HERO.DOWN ? 0 : d === HERO.UP ? 1 : 2);
    const pose = profileOf(this.rh(h)).cosmetics?.pose;
    if (pose) return { frame: facing(dir) + (pose === 1 ? HERO.WARM : HERO.SIT), flip: dir === HERO.SIDE && left };
    if (h.fire) {
      const dx = h.fire.x - h.x;
      const dy = h.fire.y - h.y;
      const to = Math.abs(dx) > Math.abs(dy) ? HERO.SIDE : dy > 0 ? HERO.DOWN : HERO.UP;
      return { frame: (t < REST.sitByFire ? HERO.WARM : HERO.SIT) + facing(to), flip: to === HERO.SIDE && dx < 0 };
    }
    if (t >= REST.sit) return { frame: HERO.SIT + facing(dir), flip: dir === HERO.SIDE && left };
    // a look to one side, then the other: skipped by a player who has asked for less motion
    const look = Math.floor((t - REST.glance) / REST.look);
    if (this.still || t < REST.glance || look > 1) return null;
    return { frame: HERO.SIDE + HERO.STAND, flip: dir === HERO.SIDE ? (look === 0) !== left : look === 1 };
  }

  /**
   * Moves a hero for one frame of their controls: along the dash they are in, or by their walking and whatever is
   * knocking them about. Nothing here needs the monsters, so a guest runs the same step on its own hero ahead of
   * the host's answer. `free` is false when a wall stopped them. `winding` is whether a blow is being wound up as
   * they move: a guest playing an old frame again gives what was true in that frame, not what is true now.
   */
  stepHero(h: Hero, inp: HeroInput, dt: number, winding = !!h.wind): { mx: number; my: number; free: boolean } {
    const s = dt / 1000;
    if (h.combo && (h.combo.left -= dt) <= 0) h.combo = undefined;
    h.slowT -= dt;
    h.turnT -= dt;
    h.stoneT -= dt;
    if (h.dash) {
      h.dash.t += dt;
      const k = Math.min(1, h.dash.t / h.dash.dur);
      h.x = h.dash.x0 + (h.dash.x1 - h.dash.x0) * k;
      h.y = h.dash.y0 + (h.dash.y1 - h.dash.y0) * k;
      if (k >= 1) h.dash = null;
      return { mx: 0, my: 0, free: true };
    }
    // dazzled by a pane: their left is their right until their eyes clear
    const mx = h.turnT > 0 ? -inp.mx : inp.mx;
    const my = inp.my;
    // both hands are on a weapon that is being wound up: the shield stays down, and the feet slow
    h.blocking = !winding && this.shieldHeld(h, inp);
    const len = Math.hypot(mx, my) || 1;
    const wading = this.world.bog(tx(h.x), tx(h.y));
    const aboard = this.afloat(h);
    const sp = h.stats.speed * (h.blocking ? 0.5 : 1) * (winding ? WIND_SLOW : 1) * (h.slowT > 0 ? 0.55 : 1) * (wading && !h.stats.waders ? BOG_SLOW : 1) * (h.stoneT > 0 ? 0.5 : 1) * (aboard ? ROW_SLOW : 1);
    const drift = this.def.coast && aboard ? current(this.def.coast.race, h.x, h.y) : undefined;
    const free = this.moveBody(h, ((mx / len) * sp + h.kx + (drift?.vx ?? 0)) * s, ((my / len) * sp + h.ky + (drift?.vy ?? 0)) * s, HERO_R, false, true);
    const damp = Math.min(1, dt * 0.012);
    h.kx -= h.kx * damp;
    h.ky -= h.ky * damp;
    // the last of a knock is dropped: it moves nobody, and numbers that small do not survive the trip between browsers
    if (Math.abs(h.kx) < 0.01) h.kx = 0;
    if (Math.abs(h.ky) < 0.01) h.ky = 0;
    return { mx, my, free };
  }

  private shieldHeld(h: Hero, inp: HeroInput): boolean {
    return this.rh(h).slots.some((slot, i) => slot?.id === 'shield' && inp.slots[i]);
  }

  private updateHero(h: Hero, dt: number): void {
    const inp = h.input;
    for (let i = 0; i < 3; i++) h.cd[i] = Math.max(0, h.cd[i] - dt);
    h.iframes -= dt;
    if (h.poisonT > 0) {
      h.poisonT -= dt;
      h.poisonTick -= dt;
      if (h.poisonTick <= 0) {
        h.poisonTick = POISON_TICK;
        this.poisonBite(h);
        if (h.dead) return;
      }
    }
    const facing = this.facingOf(h);
    if (!facing) h.aim = h.face = Math.atan2(inp.cy - h.y, inp.cx - h.x);

    const dashing = !!h.dash;
    const { mx, my, free } = this.stepHero(h, inp, dt);
    if (!dashing) {
      if (facing) this.turnHero(h, mx, my, dt);
      const rowing = this.afloat(h);
      if ((mx || my) && (rowing || this.world.bog(tx(h.x), tx(h.y))) && (h.wadeT -= dt) <= 0) {
        if (!rowing) this.waded = true;
        h.wadeT = rowing ? 420 : 260;
        this.fx(F.Ripple0, h.x, h.y + 3, 320);
      }
      // leaning on a block for a moment shoves it one tile
      if (!free && (mx !== 0) !== (my !== 0)) {
        const bx = tx(h.x + mx * (HERO_R + 3));
        const by = tx(h.y + my * (HERO_R + 3));
        const block = this.world.objAt(bx, by, 'block');
        if (block) {
          h.pushT += dt;
          if (h.pushT > 220) {
            h.pushT = 0;
            this.pushBlock(block, mx, my);
          }
        } else h.pushT = 0;
      } else h.pushT = 0;
      if (!h.wind) for (let i = 0; i < 3 && !h.wind; i++) if (inp.slots[i]) this.useSlot(h, i);
    }
    // a blow being wound up is let go when its time comes, and a charge when the button is
    const loosed = this.stepWind(h, inp, dt);
    if (loosed) this.fire(h, loosed.slot, WINDS[loosed.id].charge ? chargeAt(loosed.t, WINDS[loosed.id].ms) : 0);
    h.guard.update(this.clock, this.shieldHeld(h, inp), h.blocking && !dashing && !h.dash);
    this.hintGear(h);
    h.moving = mx !== 0 || my !== 0 || !!h.dash;

    if (this.def.coast && this.played(h)) driftThrough(this, h, this.def.coast, dt);
    if (h.offer && !this.isSafe(h)) h.offer = undefined;
    this.findPrompt(h);
    if (h.offer && h.offer !== h.promptObj) h.offer = undefined;
    if (inp.interact) {
      this.rouse(h);
      this.interact(h);
    }

    // sprite
    if (h.moving) h.walkT += dt;
    const c = Math.cos(h.aim);
    const sn = Math.sin(h.aim);
    this.poseHero(h);
    h.spr.setAlpha(h.iframes > 0 ? 0.85 : 1);
    const rage = this.raging(h);
    if (rage && !h.wasRaging) {
      this.sfx('bossRoar');
      this.fx(F.Spark, h.x, h.y - 12, 300);
      if (!h.rageTold) this.toast(`Berserker Charm: +${Math.round((RAGE_MULT - 1) * 100)}% damage while at half health or less.`, 'info');
      h.rageTold = true;
    }
    h.wasRaging = rage;
    h.spr.setTint(h.stoneT > 0 ? 0x8f8f9c : h.poisonT > 0 && Math.floor(this.clock / 200) % 2 ? 0x9be06a : h.slowT > 0 ? 0x9fd0ff : h.turnT > 0 && Math.floor(this.clock / 120) % 2 ? 0xfff3a8 : rage && Math.floor(this.clock / 140) % 2 ? 0xff8a7a : 0xffffff);
    h.shield
      .setVisible(h.blocking)
      .setPosition(h.x + c * 8, h.y - 3 + sn * 8)
      .setRotation(h.aim)
      .setDepth(entDepth(h.y + sn * 8));

    // things that react to where the hero stands
    const htx = tx(h.x);
    const hty = tx(h.y);
    const ti = this.world.idx(htx, hty);
    if (ti !== h.lastTile) this.onHeroTile(h, htx, hty);
    if (!h.dash) {
      // the floor went from under them, or the water came up: back to the last sound footing, and it hurts
      if (h.gustT) h.gustT = Math.max(0, h.gustT - dt);
      if (!this.world.walkable(htx, hty) && !this.world.sea(htx, hty)) this.fallIn(h);
      else if (!CRUMBLE_TILES.has(this.world.tile(htx, hty))) {
        h.safeX = h.x;
        h.safeY = h.y;
      }
    }
    this.updateLantern(h, dt);
    // a hero nobody plays yet only stands there: they make no camp and get nobody up
    if (!this.played(h)) return;
    const fire = this.nextFire();
    if (fire) {
      const d = Math.hypot(center(fire.x) - h.x, center(fire.y) - h.y);
      if (h.campHold) h.campHold = d < CAMP_GATHER; // stepping away from the fire lets them come back and make camp
      else if (d < CAMP_REACH) this.reachCheckpoint(fire);
    }
    this.updateFallen(h);
  }

  // ------------------------------------------------------------------ rescue

  /**
   * Marks every hero waiting where they fell. In turns that hero is not in the world, so a body is laid there;
   * in co-op the hero's own sprite lies where it went down. A life token floats over each whose life can be won back.
   */
  private placeFallen(): void {
    const r = run();
    for (const f of fallenOf(r)) {
      if (this.fallenSpr.has(f.hero)) continue;
      const body = isCoop(r) ? null : this.add.image(f.x, f.y, this.heroSheet(r.heroes[f.hero]), 0).setOrigin(0.5, 0.7).setAngle(90).setAlpha(0.6).setDepth(DEPTH.floor + 3);
      // above the fog, so it can be seen from across ground the party has already explored
      const token = f.life === false ? null : this.add.image(f.x, f.y - 14, 'icons', IC.LifeUI).setDepth(DEPTH.top);
      this.fallenSpr.set(f.hero, { body, token });
    }
  }

  /** Takes away the marks over one fallen hero, or with no hero named, over all of them. */
  private clearFallen(hero?: number): void {
    for (const [idx, spr] of this.fallenSpr) {
      if (hero !== undefined && idx !== hero) continue;
      spr.body?.destroy();
      spr.token?.destroy();
      this.fallenSpr.delete(idx);
    }
  }

  /** Bobs the life token over each fallen hero, and saves the one this hero has reached. */
  private updateFallen(h: Hero): void {
    const r = run();
    if (this.ending) return;
    for (const f of fallenOf(r)) {
      this.fallenSpr.get(f.hero)?.token?.setY(f.y - 14 + Math.round(Math.sin(this.clock / 260) * 2));
      if (Math.hypot(f.x - h.x, f.y - h.y) > RESCUE_REACH) continue;
      if (isCoop(r)) this.helpUp(f, h);
      else this.rescue();
      return; // the list has changed under the loop
    }
  }

  /** The HUD draws these in its own camera coordinates, including on a guest's screen. */
  lifeFlights: { x: number; y: number }[] = [];

  private rescueLight(f: Fallen, by: Hero): void {
    const { x, y } = f;
    // In turns the body holds the fallen hero’s look. In co-op the player sprite does.
    const body = this.fallenSpr.get(f.hero)?.body ?? this.heroes.find(h => h.idx === f.hero)?.spr;
    const shade = this.add.image(x, y, body?.texture.key ?? `hero${profileOf(run().heroes[f.hero]).color}`, HERO.DOWN + HERO.STAND)
      .setOrigin(0.5, 0.7).setTintFill(0xffdb80).setAlpha(0.85).setDepth(DEPTH.fx);
    this.fxHome.set(shade, { x, y });
    this.tweens.add({ targets: shade, y: y - 13, alpha: 0, duration: 780, onComplete: () => shade.destroy() });
    const link = this.add.graphics().setDepth(DEPTH.fx).setData('ends', [x, y, by.x, by.y]);
    link.lineStyle(3, 0xffaa30, 0.38).lineBetween(x, y - 8, by.x, by.y - 5);
    link.lineStyle(1, 0xfff3a8).lineBetween(x, y - 8, by.x, by.y - 5);
    this.tweens.add({ targets: link, alpha: 0, duration: 620, onComplete: () => link.destroy() });
    for (let i = 0; i < 9; i++) {
      const a = i * Math.PI * 2 / 9;
      this.fleck(x, y - 12, i % 2 ? 0xffe08a : 0xf8cb3a, { dx: Math.cos(a) * 13, dy: Math.sin(a) * 10, size: 2, ms: 470 });
    }
    this.sfx('rescue');
    if (f.life === false) return;
    this.fx(F.Sparkle, x, y - 14, 420);
    this.lifeFlights.push({ x, y });
    this.net?.event({ k: 'rescue', x, y });
  }

  private countRescue(by: Hero): void {
    const honours = profileOf(this.rh(by)).honours ??= {};
    honours.rescues = (honours.rescues ?? 0) + 1;
  }

  /** Turns: the hero in play has reached the spot where a hero fell, and the life held there returns to the party. */
  private rescue(): void {
    const r = run();
    const f = fallenOf(r)[0];
    const saved = rescueFallen(r);
    if (saved === null) return;
    if (saved !== r.active) this.countRescue(this.me!);
    const name = G.save!.heroes[r.heroes[saved].profile].name;
    this.rescueLight(f, this.me!);
    this.clearFallen(saved);
    const rescuer = G.save!.heroes[r.heroes[r.active].profile].name;
    remember(r, 'rescue', saved === r.active ? 'For a moment, there were two shadows beside the fire.' : `${rescuer} kept looking back until ${name} caught up.`);
    this.fogVersion++; // redraws the minimap without the marker
    this.toast(saved === r.active ? 'You are back where you fell: +1 life.' : `${name} is back on their feet: +1 life.`, 'good');
  }

  /** Co-op: a partner has reached a hero who is down. They stand up where they lay, at half health, with a moment of safety. */
  private helpUp(f: Fallen, by: Hero): void {
    const r = run();
    const h = this.heroes.find((x) => x.idx === f.hero);
    if (!h || !reviveDown(G.save!, r, f.hero)) return;
    this.countRescue(by);
    // a gate may have shut over them, or the floor gone from under them: they get up beside their rescuer instead
    if (this.heroHits(h.x, h.y, HERO_R)) {
      const spot = this.spotNear(by.x, by.y);
      h.x = spot.x;
      h.y = spot.y;
    }
    h.safeX = h.x;
    h.safeY = h.y;
    h.dead = false;
    h.iframes = REVIVE_SAFE;
    h.kx = h.ky = 0;
    h.dash = null;
    h.blocking = false;
    h.poisonT = h.slowT = h.stoneT = h.turnT = 0;
    h.lastTile = -1; // so the plates, gates and monsters notice them again
    this.tweens.killTweensOf(h.spr);
    h.spr.setAngle(0).setAlpha(1);
    this.rescueLight(f, by);
    this.clearFallen(f.hero);
    remember(r, 'rescue', `${profileOf(this.rh(by)).name} kept looking back until ${profileOf(this.rh(h)).name} caught up.`);
    this.fogVersion++; // redraws the minimap without the marker
    this.toast(`${profileOf(this.rh(h)).name} is back on their feet${f.life === false ? '' : ': +1 life'}.`, 'good');
    this.watch();
  }

  /** Facing controls: the hero faces the way they move, and the aim follows unless an attack has just turned it. */
  private turnHero(h: Hero, mx: number, my: number, dt: number): void {
    // a raised shield keeps its facing, so the hero can back away from what they are blocking
    if ((mx || my) && !h.blocking) {
      // Two keys are never let go in the same instant. Coming off a diagonal, one key on its own has to be
      // held for a moment before it counts, or stopping would always leave the hero facing along one axis.
      const halfDiagonal = h.faceX !== 0 && h.faceY !== 0 && (mx === 0) !== (my === 0) && (mx === h.faceX || my === h.faceY);
      h.faceT = halfDiagonal ? h.faceT + dt : 0;
      if (!halfDiagonal || h.faceT > 90) {
        h.faceX = mx;
        h.faceY = my;
        h.faceT = 0;
      }
      h.face = Math.atan2(h.faceY, h.faceX);
    } else h.faceT = 0;
    h.aimHold -= dt;
    if (h.aimHold <= 0) h.aim = h.face;
  }

  /**
   * Facing controls: turns the hero toward the best target ahead before an item is used, leading a walking
   * monster when the item is a shot. Returns what it turned to, or null when the item goes straight ahead.
   * `k` is the charge the item is let go at: the assist looks as far as that blow reaches, and leads by its speed.
   */
  private assist(h: Hero, slot: number, id: string, k = 0): Aimed | null {
    const a = this.facingOf(h) ? aimReach(h, slot, id, k) : null;
    if (!a) return null;
    const t = this.aimTarget(h, a);
    h.aim = h.face;
    if (t) {
      const v = t.mon && a.speed ? this.drift.get(t.mon) : undefined;
      h.aim = v ? leadAngle(t.x - h.x, t.y - h.y, v.vx, v.vy, a.speed) : Math.atan2(t.y - h.y, t.x - h.x);
      h.face = h.aim; // standing still, the hero stays turned toward what they are fighting
    }
    h.aimHold = 160;
    return t;
  }

  /**
   * What the aim assist would pick for an item: a monster in sight, in reach and within the cone around the facing.
   * With no monster there, a swing settles for a pot, and a shot for something only a shot can work: a lever, or a brazier for fire.
   */
  private aimTarget(h: Hero, a: Reach): Aimed | null {
    const w = this.world;
    const clear = a.kind === 'shot' ? (t: AimTarget) => this.shotClear(h, t) : undefined;
    const live = this.mons.filter((m) => !m.dead && !(m.def.lurks && !m.alerted) && h.visible[w.idx(tx(m.x), tx(m.y))]);
    const m = pickTarget(live, h.x, h.y, h.face, a.reach, a.cone, clear);
    if (m) return { x: m.x, y: m.y, r: m.r, mon: m };
    if (a.kind === 'throw') return null;
    const wanted = (o: Obj) =>
      a.kind === 'swing' ? o.def.type === 'pot' && !o.open : (o.def.type === 'lever' && !o.on && !w.solved(o.def.puzzle!)) || (a.fire && o.def.type === 'brazier' && !o.lit && !w.solved(o.def.puzzle!)) || (a.fire && o.def.type === 'lamp' && !o.lit);
    const objs = w.objs.filter((o) => wanted(o) && h.visible[w.idx(o.x, o.y)]).map((o) => ({ x: center(o.x), y: center(o.y), r: 6, mon: null }));
    return pickTarget(objs, h.x, h.y, h.face, a.reach, a.cone, clear);
  }

  /** True when nothing solid stands between the hero and a target, so a shot aimed at it can arrive. */
  private shotClear(h: Hero, t: AimTarget): boolean {
    const d = Math.hypot(t.x - h.x, t.y - h.y);
    const n = Math.floor((d - t.r - 6) / 5);
    for (let i = 1; i <= n; i++) {
      if (this.world.solid(tx(h.x + ((t.x - h.x) * i * 5) / d), tx(h.y - 2 + ((t.y - h.y) * i * 5) / d))) return false;
    }
    return true;
  }

  private trackMonsters(dt: number): void {
    const s = dt / 1000;
    for (const m of this.mons) {
      const v = this.drift.get(m);
      if (!v) {
        this.drift.set(m, { x: m.x, y: m.y, vx: 0, vy: 0 });
        continue;
      }
      // knockback and lunges are brief: cap them so a shot leads the monster's walk, not the shove it just took
      const cap = m.def.speed * 1.2;
      let vx = (m.x - v.x) / s;
      let vy = (m.y - v.y) / s;
      const sp = Math.hypot(vx, vy);
      // Sample actual steps so the trail stays on the path, even around a corner.
      const trail = m.slowTrail;
      while (trail?.length && this.clock - trail[0].at >= 360) trail.shift();
      if ((m.slowT > 0 || m.dragT > 0) && sp > 1 && m.state !== 'down' && (!trail?.length || this.clock - trail[trail.length - 1].at >= 80)) {
        const back = m.r + 1;
        (m.slowTrail ??= []).push({ x: Math.round(v.x - vx / sp * back), y: Math.round(v.y + 3 - vy / sp * back), at: this.clock });
      }
      if (sp > cap) {
        vx *= cap / sp;
        vy *= cap / sp;
      }
      v.vx += (vx - v.vx) * 0.2;
      v.vy += (vy - v.vy) * 0.2;
      v.x = m.x;
      v.y = m.y;
    }
  }

  /** Facing controls have no cursor to aim with, so show the facing and mark the monster the next attack would turn to. */
  private drawAimMark(): void {
    const g = this.aimMark;
    g.clear();
    const h = this.me;
    if (!h || h.dead || !this.facingOf(h)) return;
    const c = Math.cos(h.face);
    const s = Math.sin(h.face);
    const px = Math.round(h.x + c * 13);
    const py = Math.round(h.y - 3 + s * 13);
    g.fillStyle(0xffffff, 0.7);
    g.fillTriangle(px + c * 3, py + s * 3, px - c * 2 - s * 3, py - s * 2 + c * 3, px - c * 2 + s * 3, py - s * 2 - c * 3);
    // of the things the equipped items would turn to, mark the closest: it is the one about to matter
    const rh = this.rh(h);
    let target: Aimed | null = null;
    let near = Infinity;
    for (let i = 0; i < 3; i++) {
      const a = aimReach(h, i, rh.slots[i]?.id ?? 'fists', this.chargeOf(h, i));
      const t = a && this.aimTarget(h, a);
      if (!t) continue;
      const d = Math.hypot(t.x - h.x, t.y - h.y);
      if (d < near) {
        near = d;
        target = t;
      }
    }
    if (!target) return;
    const r = target.r + 4;
    const x0 = Math.round(target.x) - r;
    const y0 = Math.round(target.y - (target.mon ? 3 : 0)) - r;
    const x1 = x0 + r * 2;
    const y1 = y0 + r * 2;
    g.fillStyle(0xfff2a8, 0.9);
    for (const [x, y, dx, dy] of [[x0, y0, 1, 1], [x1, y0, -1, 1], [x0, y1, 1, -1], [x1, y1, -1, -1]]) {
      g.fillRect(Math.min(x, x + dx * 3), y, 4, 1);
      g.fillRect(x, Math.min(y, y + dy * 3), 1, 4);
    }
  }

  private onHeroTile(h: Hero, htx: number, hty: number): void {
    const r = run();
    const w = this.world;
    h.lastTile = w.idx(htx, hty);
    w.computeFlow(htx, hty, h.flow);
    // a rotten raft or a cracked slab starts to go; the right boots buy a little time
    if (w.stepCrumble(htx, hty, CRUMBLE.shake * (h.stats.waders ? 1.6 : 1))) {
      this.sfx('crumble');
    }
    // plates
    const solvedNow = w.updatePlates(this.heroTiles());
    for (const p of solvedNow) this.solvePuzzle(p, w.ofPuzzle(p, 'bridge').length ? 'Chains run out somewhere close. A drawbridge is down.' : w.ofPuzzle(p, 'hidden').length ? 'The stone settles. A slab in the rock stays open.' : 'The gate grinds open for good.');
    let plateChanged = false;
    for (const o of w.objs) {
      if (o.def.type !== 'plate') continue;
      const spr = this.objSpr.get(o)!;
      const want = o.pressed ? O.PlateDown : O.PlateUp;
      if (Number(spr.frame.name) !== want) {
        spr.setFrame(want);
        plateChanged = true;
      }
    }
    if (plateChanged) this.sfx('plate');
    // walking through a timed gate while it is open settles it for good
    const gate = w.objAt(htx, hty, 'gate');
    if (gate && (w.timers[gate.def.puzzle!] ?? 0) > 0 && !w.solved(gate.def.puzzle!)) this.solvePuzzle(gate.def.puzzle!, 'The gate locks open behind you.');
    this.applyGateChanges(w.syncGates((o) => !this.heroOn(o.x, o.y)));
    // secrets
    for (const o of w.objs) {
      if (o.def.type !== 'secret' || hasFlag(r, 'secret:' + o.def.secret)) continue;
      if (h.stats.nose && !h.sniffed.has(o.def.secret!)) {
        // Treasure Nose: distance from the hero's tile to the nearest tile of the hidden area
        const dx = Math.max(o.x - htx, 0, htx - (o.x + (o.def.w ?? 1) - 1));
        const dy = Math.max(o.y - hty, 0, hty - (o.y + (o.def.h ?? 1) - 1));
        if (Math.hypot(dx, dy) <= NOSE_RANGE) {
          h.sniffed.add(o.def.secret!);
          this.sfx('key');
          this.fx(F.Sparkle, h.x, h.y - 14, 700);
          this.toast('Treasure Nose: something is hidden close by.', 'info');
        }
      }
      if (htx >= o.x && hty >= o.y && htx < o.x + (o.def.w ?? 1) && hty < o.y + (o.def.h ?? 1)) {
        setFlag(r, 'secret:' + o.def.secret);
        r.secretsFound++;
        this.rh(h).earned += 10;
        const k = knowledgeOf(G.save!, this.def.id);
        if (!k.secrets.includes(o.def.secret!)) k.secrets.push(o.def.secret!);
        if (r.mapId === 'map2' && MIRE_SECRETS.flat().every(s => k.secrets.includes(s.id))) {
          for (const p of G.save!.heroes) (p.honours ??= {}).reeds = true;
        }
        const name = this.def.secrets.find((x) => x.id === o.def.secret)?.name ?? 'A secret';
        this.sfx('secret');
        remember(r, 'secret:' + o.def.secret, `“${name}.” They try to draw it in the ashes.`);
        // the pedestal of a secret whose prize was won on an earlier run stands empty from the start
        const won = w.objs.some((p) => p.def.type === 'pedestal' && p.def.secret === o.def.secret && p.open);
        this.toast(`Secret found: ${name}  (+10 renown)${won ? '. Its prize was won on an earlier run.' : ''}`, 'good');
      }
    }
    // the boss hall seals once you step inside
    const a = this.def.boss.arena;
    if (this.boss && !w.bossLocked && htx >= a.x0 && htx <= a.x1 && hty >= a.y0 && hty <= a.y1) {
      w.bossLocked = true;
      if (r.mapId === 'map1' && !r.bossPhase) for (const hero of this.heroes) {
        if (!hero.dead && this.played(hero)) this.rh(hero).chiefFight ??= 'clean';
      }
      this.gatherInHall(h);
      if (this.def.coast) {
        // Clear the steps before they flood, including a partner dashing through the entrance.
        const edge = (a.y1 + 1) * TILE - HERO_R - 1;
        for (const hero of this.heroes) {
          hero.y = hero.safeY = Math.min(hero.y, edge);
          if (hero.dash && hero.dash.y1 > edge) hero.dash = null;
          hero.visionKey = -1;
        }
      }
      this.applyGateChanges(w.syncGates());
      this.boss.alerted = true;
      this.boss.boss!.mode = 'break';
      this.boss.boss!.t = 1400;
      this.sfx('bossRoar');
      this.shake(400, 0.006);
      this.bossArrival(this.boss, h);
    }
    if (h === this.eye) this.ambience();
  }

  /** Use the hall's existing protected entrance. A guest joining late gets the remaining line. */
  private bossArrival(m: Mon, first: Hero): void {
    const chief = m.def.id === 'chief';
    const priest = m.def.id === 'priest';
    const warden = m.def.id === 'warden';
    const bell = m.def.id === 'bell';
    const regent = m.def.id === 'regent';
    const line = chief ? 'My hall. My rules.' : priest ? 'The bell tolls below.' : warden ? 'None pass. None ever have.' : regent ? 'There you are. And here am I.' : 'I kept a place for you.';
    // The Chief's hall is unlit. His voice carries to the doorway without giving away his position.
    this.toast(chief ? m.def.name + ' — “' + line + '”' : m.def.name, 'bad');
    // the bell has nothing to say: it sounds once, low
    if (bell) {
      this.sfx('toll');
      return;
    }
    if (!chief) this.speak(-1, m.x, m.y, 25, line, -1, 1380, priest ? 0.82 : warden ? 0.6 : regent ? 1.1 : 0.7);
    const entryX = first.x, entryY = first.y;
    for (let i = 0; i < 8; i++) {
      this.time.delayedCall(i * 115, () => {
        if (this.boss !== m || m.dead || m.boss?.mode !== 'break') return;
        const a = i * Math.PI / 4;
        if (chief) {
          const side = i % 2 ? -1 : 1;
          this.fleck(entryX + side * 6, entryY + 5, 0xdab274, { dx: side * (10 + i * 2), dy: -2, puff: 0.45, grow: 2, ms: 420 });
        } else if (priest) {
          const r = 32 - i * 3;
          this.fx(F.Splash, m.x + r * Math.cos(a), m.y + 0.6 * r * Math.sin(a), 370);
        } else if (warden) {
          if (i % 2 === 0) this.lightning(m.x + Math.cos(a) * 30, m.y + Math.sin(a) * 20);
        } else if (regent) {
          // every mirror in the hall catches the light at once
          this.fx(F.Glint, m.x + Math.cos(a) * (18 + i * 5), m.y - 6 + Math.sin(a) * (12 + i * 3), 420);
        } else {
          this.fx(F.Soul, m.x + Math.cos(a) * 22, m.y - 6 + Math.sin(a) * 13, 460);
        }
      });
    }
  }

  /**
   * Co-op: the boss hall has sealed behind the first hero in. Anyone left outside, standing or down, is brought
   * in beside them, so nobody is shut out of the fight and nobody lies where they cannot be reached.
   */
  private gatherInHall(first: Hero): void {
    const a = this.def.boss.arena;
    const inside = (x: number, y: number) => tx(x) >= a.x0 && tx(x) <= a.x1 && tx(y) >= a.y0 && tx(y) <= a.y1;
    for (const h of this.heroes) {
      if (h === first || inside(h.x, h.y)) continue;
      // someone who is down is set a few steps off: their partner still has to go to them
      const spot = this.spotNear(first.x, first.y, (x, y) => inside(x, y) && (!h.dead || Math.hypot(x - first.x, y - first.y) > RESCUE_REACH + 4));
      this.fx(F.Poof0, h.x, h.y, 250);
      h.x = h.safeX = spot.x;
      h.y = h.safeY = spot.y;
      h.kx = h.ky = 0;
      h.dash = null;
      h.lastTile = -1;
      h.spr.setPosition(Math.round(h.x), Math.round(h.y)).setDepth(entDepth(h.y));
      this.fx(F.Poof0, h.x, h.y, 250);
      const f = fallenOf(run()).find((x) => x.hero === h.idx);
      if (f) {
        f.x = Math.round(h.x);
        f.y = Math.round(h.y);
        this.fallenSpr.get(h.idx)?.token?.setPosition(f.x, f.y - 14);
      }
    }
  }

  /** The campfire the party is making for: the one after the last they reached. */
  private nextFire(): Obj | undefined {
    const next = run().checkpoint + 1;
    return this.world.objs.find((o) => o.def.type === 'campfire' && o.def.index === next);
  }

  /** A hero has come to the next campfire. In co-op the camp opens only once everyone still standing is at the fire. */
  private reachCheckpoint(o: Obj): void {
    if (this.ending) return;
    if (isCoop(run())) {
      // a hero nobody plays yet does not hold up the camp: they get up at the fire with everyone else
      const away = this.heroes.filter((x) => !x.dead && this.played(x) && (x.campHold || Math.hypot(center(o.x) - x.x, center(o.y) - x.y) >= CAMP_GATHER));
      if (away.length) {
        if (this.clock - this.waitTold > 6000) {
          this.waitTold = this.clock;
          this.toast(`The fire waits for ${andList(away.map((x) => profileOf(this.rh(x)).name))}.`, 'info');
        }
        return;
      }
    }
    this.ending = true;
    this.paused = true;
    this.objSpr.get(o)?.setFrame(O.CampfireOn0);
    this.finishEcho();
    this.litAhead = o.def.index!; // burning from now, though the run does not count it as reached until the camp opens
    this.sfx('checkpoint');
    this.time.delayedCall(700, () => G.hooks.onCheckpoint(o.def.index!));
  }

  /** A timely guard interrupts an ordinary melee blow or turns an archer's shot back on them. */
  private counter(h: Hero, a: number, melee?: Mon, arrow?: Proj): void {
    if (melee) {
      melee.stunT = Math.max(melee.stunT, melee.def.heavy ? 180 : 450);
    } else if (arrow?.archer) {
      const shooter = arrow.archer;
      const direction = shooter.dead ? Math.atan2(-arrow.vy, -arrow.vx) : Math.atan2(shooter.y - 3 - arrow.y, shooter.x - arrow.x);
      const speed = Math.hypot(arrow.vx, arrow.vy);
      arrow.vx = Math.cos(direction) * speed;
      arrow.vy = Math.sin(direction) * speed;
      arrow.owner = h;
      arrow.archer = undefined;
      arrow.life = 1500;
      arrow.look = SHOT_LOOKS.bow;
      arrow.spr.setFrame(F.Arrow).setRotation(direction).setTint(0xffdb68);
    }
    const x = h.x + Math.cos(a) * 9;
    const y = h.y - 3 + Math.sin(a) * 9;
    this.sfx('parry');
    const star = this.add.image(x, y, 'fx', F.Spark).setTint(0xf8cb3a).setDepth(DEPTH.fx);
    this.tweens.add({ targets: star, scale: 1.8, alpha: 0, duration: 180, onComplete: () => star.destroy() });
    for (let i = -2; i <= 2; i++) {
      const dir = a + i * 0.7;
      this.fleck(x, y, i % 2 ? 0xfff3a8 : 0xf8cb3a, { dx: Math.cos(dir) * 12, dy: Math.sin(dir) * 12, ms: 260, size: i ? 1 : 2 });
    }
  }

  /** Damages the hero unless dodged or blocked. Returns true if it landed. */
  hurtHero(h: Hero, dmg: number, sx: number, sy: number, opts: { slow?: boolean; knock?: number; poison?: number; melee?: Mon; arrow?: Proj; shock?: boolean; beam?: boolean; glass?: boolean; ground?: boolean } = {}): boolean {
    if (h.dead || h.dash || h.iframes > 0 || this.ending) return false;
    const a = Math.atan2(sy - h.y, sx - h.x);
    if (h.stoneT > 0) {
      // stone: the blow rings off
      this.sfx('block');
      this.fx(F.Spark, h.x + Math.cos(a) * 7, h.y - 3 + Math.sin(a) * 7, 140);
      h.iframes = 150;
      return false;
    }
    if (h.blocking && !opts.ground && angDiff(a, h.aim) < 1.15) {
      if ((opts.melee || opts.arrow?.archer) && h.guard.take(this.clock)) {
        this.counter(h, a, opts.melee, opts.arrow);
        h.iframes = 150;
        return false;
      }
      this.sfx('block');
      this.fx(F.Spark, h.x + Math.cos(a) * 9, h.y - 3 + Math.sin(a) * 9, 140);
      h.kx = -Math.cos(a) * 60;
      h.ky = -Math.sin(a) * 60;
      h.iframes = 150;
      return false;
    }
    if (run().flags.includes('practice')) {
      this.fx(F.Spark, h.x, h.y - 6, 160);
      h.iframes = 240;
      this.sfx('hit');
      return false;
    }
    if (spendActivity(run(), 'tend')) {
      h.iframes = h.stats.iframes;
      this.sfx('block');
      this.fx(F.Sparkle, h.x, h.y - 6, 450);
      this.toast('The ember ward held.', 'good', h);
      return false;
    }
    if (h.stats.armour) dmg = Math.max(1, Math.round(dmg * 0.75));
    if (opts.shock && h.stats.grounded) dmg = Math.max(1, Math.ceil(dmg / 2)); // the Grounding Charm carries half of it off
    if (opts.beam && h.stats.shaded) dmg = Math.max(1, Math.ceil(dmg / 2)); // Smoked Lenses: half a sunbeam's harm
    if (opts.glass && h.stats.apron) dmg = Math.max(1, Math.ceil(dmg / 2)); // the Glazier's Apron: glass cuts half as deep
    const rh = this.rh(h);
    const soaked = Math.min(rh.bonusHp ?? 0, dmg); // comeback health goes first
    if (soaked) rh.bonusHp = (rh.bonusHp ?? 0) - soaked;
    if (this.world.bossLocked && rh.chiefFight) rh.chiefFight = 'hit';
    rh.hp -= dmg - soaked;
    h.iframes = h.stats.iframes;
    const k = (opts.knock ?? 150) * (h.stats.surefoot ? 0.5 : 1);
    h.kx = -Math.cos(a) * k;
    h.ky = -Math.sin(a) * k;
    if (opts.slow && !h.stats.ward) h.slowT = 2200;
    if (opts.poison) this.poisonHero(h, opts.poison);
    this.number(h.x, h.y - 10, dmg, 0xff5a4a);
    this.shake(120, 0.004, h);
    this.sfx('hurt');
    if (rh.hp <= 0) {
      rh.hp = 0;
      this.killHero(h);
    } else if (h.stats.mantle) {
      // the Storm Mantle answers: lightning on everything standing near
      for (const m of this.mons) {
        if (m.dead || (m.def.lurks && !m.alerted) || Math.hypot(m.x - h.x, m.y - h.y) > MANTLE.r + m.r) continue;
        this.lightning(m.x, m.y);
        damageMon(this, m, MANTLE.dmg * h.stats.dmgMult, 0, 0, MANTLE.stun, h);
      }
    }
    return true;
  }

  /**
   * A bolt of lightning comes down on a spot: the bolt, the flash at its foot, the scorch it leaves and the crack of
   * it. There is no harm in it: whoever calls it does that.
   */
  lightning(x: number, y: number): void {
    for (let i = 0; i < 3; i++) this.fx(F.Lightning, x + (i % 2 ? 1 : 0), y - 8 - i * 16, 150 + i * 20);
    this.fx(F.Spark, x, y - 2, 220);
    this.stain(x, y, 0x1b1424);
    this.sfxAt('thunder', x, y);
  }

  /** Eye of the Storm: a bolt on the monster its hero has just struck, leaping on to the two nearest it. */
  stormCall(by: Hero, m: Mon): void {
    if (by.dead || this.ending) return;
    const mult = by.stats.dmgMult;
    const near = this.mons
      .filter((o) => o !== m && !o.dead && !(o.def.lurks && !o.alerted) && Math.hypot(o.x - m.x, o.y - m.y) < EYE.reach)
      .sort((a, b) => Math.hypot(a.x - m.x, a.y - m.y) - Math.hypot(b.x - m.x, b.y - m.y))
      .slice(0, 2);
    this.lightning(m.x, m.y);
    for (const o of near) {
      this.bolt(m.x, m.y - 6, o.x, o.y - 6, 0xb0e8f6);
      damageMon(this, o, EYE.leap * mult, 0, 0, EYE.stun, by);
    }
    if (!m.dead) damageMon(this, m, EYE.dmg * mult, 0, 0, EYE.stun, by);
  }

  /** A gust at work on its ledge: it carries every hero in it along, and over an edge if there is one. */
  private blow(o: Obj, dt: number): void {
    const d = o.def;
    const [dx, dy] = GUST_DIRS[d.dir ?? 0];
    const step = (GUST.push * gustForce(o.timer) * dt) / 1000;
    for (const h of this.heroes) {
      if (h.dead || h.dash || h.stoneT > 0 || h.gustT || h.stats.surefoot) continue;
      const hx = h.x / TILE;
      const hy = h.y / TILE;
      if (hx < o.x || hx >= o.x + (d.w ?? 1) || hy < o.y || hy >= o.y + (d.h ?? 1)) continue;
      // wind takes a hero out over a drop, which their own feet never do
      this.moveBody(h, dx * step, dy * step, HERO_R, true);
      h.blownAt = this.clock;
    }
  }

  /** Hurts every hero within r pixels of (x, y): a burst, a landing, a geyser. Returns true if it landed on anyone. */
  hurtNear(x: number, y: number, r: number, dmg: number, sx: number, sy: number, opts: { slow?: boolean; knock?: number; poison?: number; shock?: boolean } = {}): boolean {
    let any = false;
    for (const h of this.heroes) if (Math.hypot(h.x - x, h.y - y) < r && this.hurtHero(h, dmg, sx, sy, opts)) any = true;
    return any;
  }

  /** Poisons the hero for a while. More poison makes it last longer, not bite harder. */
  poisonHero(h: Hero, ms: number): void {
    if (h.dead || this.ending || h.stats.antivenom || h.stoneT > 0) return;
    if (h.poisonT <= 0) {
      h.poisonTick = POISON_TICK;
      this.sfx('poison');
      this.fx(F.Poison, h.x, h.y - 14, 500);
    }
    h.poisonT = Math.max(h.poisonT, ms);
  }

  /** One tick of poison. */
  private poisonBite(h: Hero): void {
    const rh = this.rh(h);
    const soaked = Math.min(rh.bonusHp ?? 0, 1);
    if (soaked) rh.bonusHp = (rh.bonusHp ?? 0) - soaked;
    if (this.world.bossLocked && rh.chiefFight) rh.chiefFight = 'hit';
    rh.hp -= 1 - soaked;
    this.number(h.x, h.y - 10, 1, 0x9be06a);
    this.fx(F.Poison, h.x + (Math.random() - 0.5) * 6, h.y - 13, 400);
    if (rh.hp <= 0) {
      rh.hp = 0;
      this.killHero(h);
    }
  }

  /** The hero is standing where there is nothing to stand on: they scramble back to the last sound footing. */
  private fallIn(h: Hero): void {
    const wet = this.world.deep(tx(h.x), tx(h.y));
    this.fx(wet ? F.Splash : F.Poof0, h.x, h.y, 350);
    this.sfx(wet ? 'splash' : 'crumble');
    const blown = this.clock - (h.blownAt ?? -1e9) < 500;
    h.x = h.safeX;
    h.y = h.safeY;
    h.kx = h.ky = 0;
    h.iframes = 0;
    h.gustT = GUST_HOLD;
    this.hurtHero(h, h.stats.trapDmg + this.tier.trapDmg, h.x, h.y + 4, { knock: 0 });
    this.toast(wet ? 'The planks sink under you. You haul yourself out.' : blown ? 'The wind takes you over the edge. You claw your way back up, and hold on.' : 'The floor falls away. You claw your way back up.', 'bad');
    if (!h.dead) this.onHeroTile(h, tx(h.x), tx(h.y));
  }

  /** The Wisp Lantern: a caught wisp circles the hero and strikes the nearest monster in sight. */
  private updateLantern(h: Hero, dt: number): void {
    if (!h.stats.wisp) {
      h.lantern?.destroy();
      h.lantern = null;
      return;
    }
    const a = this.clock / 420;
    const x = h.x + Math.cos(a) * 11;
    const y = h.y - 8 + Math.sin(a) * 5;
    h.lantern ??= this.add.image(x, y, 'wisp', 0).setScale(0.6).setTint(0xb8fff0);
    h.lantern.setPosition(x, y).setFrame(Math.floor(this.clock / 160) % 2).setDepth(entDepth(h.y + Math.sin(a) * 5));
    if (Math.random() < dt / 300) this.fx(F.Sparkle, x, y, 260);
    h.lanternT -= dt;
    if (h.lanternT > 0) return;
    const w = this.world;
    let best: Mon | null = null;
    let near = WISP.reach;
    for (const m of this.mons) {
      if (m.dead || m.def.ai === 'generator' || (m.def.lurks && !m.alerted) || !h.visible[w.idx(tx(m.x), tx(m.y))]) continue;
      const d = Math.hypot(m.x - h.x, m.y - h.y) - m.r;
      if (d < near && w.los(tx(h.x), tx(h.y), tx(m.x), tx(m.y))) {
        near = d;
        best = m;
      }
    }
    if (!best) return;
    h.lanternT = WISP.every;
    this.bolt(x, y, best.x, best.y - 4, 0xb8fff0);
    this.fx(F.Zap, best.x, best.y - 5, 220);
    this.sfx('zap');
    damageMon(this, best, WISP.dmg * h.stats.dmgMult, 0, 0, 0, h);
    if (best.dead) finish(this, best, 'wisp');
  }

  /** A jagged line that flashes and fades: a wisp's strike. */
  bolt(x0: number, y0: number, x1: number, y1: number, color: number): void {
    // its two ends are kept with it: a host sends it to a guest only if the guest's hero can see one of them
    const g = this.add.graphics().setDepth(DEPTH.fx).setData('ends', [x0, y0, x1, y1]);
    g.lineStyle(1, color, 1);
    g.beginPath();
    g.moveTo(x0, y0);
    for (let i = 1; i < 4; i++) g.lineTo(x0 + ((x1 - x0) * i) / 4 + (Math.random() - 0.5) * 6, y0 + ((y1 - y0) * i) / 4 + (Math.random() - 0.5) * 6);
    g.lineTo(x1, y1);
    g.strokePath();
    this.tweens.add({ targets: g, alpha: 0, duration: 160, onComplete: () => g.destroy() });
  }

  /**
   * A hero is out of health. In turns the turn is over. In co-op they are down where they fell until a partner
   * reaches them, and the attempt is lost only when nobody is left standing.
   */
  private killHero(h: Hero): void {
    const r = run();
    const coop = isCoop(r);
    h.dead = true;
    h.combo = undefined;
    this.dropWind(h);
    h.shield.setVisible(false);
    this.sfx('death');
    this.tweens.add({ targets: h.spr, angle: 90, alpha: coop ? 0.6 : 0.2, duration: 700 });
    if (!coop) {
      this.ending = true;
      this.time.delayedCall(1100, () => {
        this.paused = true;
        G.hooks.onHeroDeath(h.x, h.y);
      });
      return;
    }
    h.spr.clearTint();
    h.lantern?.destroy();
    h.lantern = null;
    heroDown(r, h.idx, h.x, h.y);
    this.placeFallen();
    this.fogVersion++; // puts the marker on the minimap
    if (this.loseIfNobodyStands()) return;
    const waits = fallenOf(r).find((f) => f.hero === h.idx)?.life !== false;
    this.toast(`${profileOf(this.rh(h)).name} is down. Reach them to get them up${waits ? ' and win the life back' : ''}.`, 'bad');
    // Making camp without them is a choice, not an accident: anyone already at the fire has to step away and come back.
    const fire = this.nextFire();
    let held = false;
    for (const x of this.heroes) {
      if (!fire || x.dead || Math.hypot(center(fire.x) - x.x, center(fire.y) - x.y) >= CAMP_GATHER) continue;
      x.campHold = held = true;
    }
    if (held) this.toast(`The fire waits. Step away and come back to make camp without ${profileOf(this.rh(h)).name}.`, 'info');
    this.watch();
  }

  // ------------------------------------------------------------------ abilities

  private useSlot(h: Hero, i: number): void {
    const rh = this.rh(h);
    const stack = rh.slots[i];
    const id = stack?.id ?? 'fists';
    if (id === 'shield' || h.cd[i] > 0) return;
    if (h.remote) this.netUrgent = true; // the guest is waiting to see what their click did
    const def = ITEMS[id];
    if (def.ammo && stack && (stack.charges ?? 0) <= 0) {
      // an empty bow stays equipped: it just clicks until arrows are found
      h.cd[i] = h.cdMax[i] = 400;
      this.sfx('deny');
      return;
    }
    if (WINDS[id]) {
      // drawn back first: the blow comes when the wind-up is over, or when a held charge is let go
      this.assist(h, i, id);
      h.wind = { slot: i, id, t: 0, held: true, full: false };
      h.blocking = false; // the shield comes down in the frame the weapon goes back, not the one after
      if (WINDS[id].heave) this.sfx('heave', undefined, h.remote ? h : undefined); // a guest's own screen makes the sound for its own hero
      return;
    }
    this.fire(h, i, 0);
  }

  /**
   * One frame of the blow a hero is winding up or the charge they are holding: the weapon is drawn held back, and
   * the charge fills. Returns the wind on the frame the blow is to be let go: when the wind-up is over, for a weapon
   * that cannot be charged or a button already let go, and otherwise when the button is let go. A guest's screen runs
   * this for its own hero too, and the host does not send that hero's raised weapon to it.
   */
  stepWind(h: Hero, inp: HeroInput, dt: number): Wind | null {
    const w = h.wind;
    if (!w) return null;
    const cfg = WINDS[w.id];
    if (h.dead || !cfg || (this.rh(h).slots[w.slot]?.id ?? 'fists') !== w.id) {
      this.dropWind(h); // the weapon has left their hand
      return null;
    }
    w.t += dt;
    if (!inp.slots[w.slot]) w.held = false;
    const sw = MELEE[w.id];
    const look = sw?.look ?? SHOTS[w.id].look;
    const filled = poseWind(this, h, look, sw?.range ?? 8, sw?.half ?? 0, w.t, cfg.ms, cfg.charge ? chargeAt(w.t, cfg.ms) : -1, dt, h.remote ? h.idx : undefined);
    if (filled && !w.full) {
      w.full = true;
      if (h === this.me) audio.sfx('charged'); // for the one holding it: nobody else needs telling
    }
    if (w.t < cfg.ms || (cfg.charge && w.held)) return null;
    h.wind = null;
    return w;
  }

  /** A hero's hands are emptied of the blow they were winding up, and nothing comes of it. */
  dropWind(h: Hero): void {
    h.wind = null;
    dropHand(h);
  }

  /** How far the charge a hero is holding in a slot has filled, 0 to 1. */
  chargeOf(h: Hero, i: number): number {
    const w = h.wind;
    const cfg = w && w.slot === i ? WINDS[w.id] : undefined;
    return w && cfg?.charge ? chargeAt(w.t, cfg.ms) : 0;
  }

  /**
   * Tells a player how a weapon that can be charged is used, the first time their hero has one in a slot. Once per
   * hero, for good: it is kept with the hero in the save.
   */
  private hintGear(h: Hero): void {
    const rh = this.rh(h);
    for (let i = 0; i < 3; i++) {
      const id = rh.slots[i]?.id;
      const ch = id ? WINDS[id]?.charge : undefined;
      if (!id || !ch) continue;
      const p = profileOf(rh);
      if (p.hints?.includes(id)) continue;
      (p.hints ??= []).push(id);
      const key = h.keys ? SECOND_KEYS.slots[i] : SLOT_KEYS[this.facingOf(h) ? 'facing' : 'mouse'][i];
      this.toast(ch.hint.replaceAll('{key}', key), 'tip', h);
    }
  }

  /** Commit a release once, on the host or on the screen predicting its own swing. */
  private releaseArm(h: Hero, slot: number, id: string, k: number) {
    const { sw, sh } = armOf(h, slot, id, k);
    const beat = sw?.beat ?? 0;
    h.combo = afterStrike(id, slot, beat);
    if (id === 'sword' && beat === 3) this.swordStep(h, h.aim);
    const cd = attackCooldown(ITEMS[id].cooldown, id, beat) * h.stats.cdMult;
    return { sw, sh, cd };
  }

  /** A short step along the blade, stopped by the same obstacles as walking. */
  swordStep(h: Hero, aim: number): void {
    if (h.dash || h.stoneT > 0) return;
    this.moveBody(h, Math.cos(aim) * SWORD_STEP, Math.sin(aim) * SWORD_STEP, HERO_R, false, true);
  }

  /** The item in a slot goes off. `k` is the charge it was held to, 0 to 1: 0 for anything not charged. */
  private fire(h: Hero, i: number, k: number): void {
    const rh = this.rh(h);
    const stack = rh.slots[i];
    const id = stack?.id ?? 'fists';
    const def = ITEMS[id];
    const mult = h.stats.dmgMult * (this.raging(h) ? RAGE_MULT : 1);
    const target = this.assist(h, i, id, k);
    // A guest's own screen has already shown this slot's swing or shot: for the frame being played, or for a blow
    // that was wound up, within a frame or two of it, since the two screens may not let go on the very same frame.
    const shown = h.remote && (WINDS[id] ? h.seq - h.shownAt[i] <= 2 : ((h.shown >> i) & 1) === 1);
    const { sw, sh, cd } = this.releaseArm(h, i, id, k);
    let reaped = false;
    if (sw) reaped = this.melee(h, sw, mult, shown) > 0 && !!sw.reset;
    else if (sh) this.shoot(h, sh, mult, i, shown);
    else {
      switch (id) {
        case 'frost': {
          this.sfx('frost');
          const ring = this.add.circle(h.x, h.y, 46, 0x9fd8ff, 0.25).setStrokeStyle(2, 0xdff4ff).setDepth(DEPTH.fx).setScale(0.2);
          this.tweens.add({ targets: ring, scale: 1, alpha: 0, duration: 350, onComplete: () => ring.destroy() });
          for (const m of this.mons) {
            if (m.dead || Math.hypot(m.x - h.x, m.y - h.y) > 46 + m.r) continue;
            damageMon(this, m, 2 * mult, 0, 0, 0, h, false, 'frost');
            this.fx(F.Frost, m.x, m.y - 6, 400);
          }
          break;
        }
        case 'bombs': {
          // thrown to the cursor; with facing controls, onto the monster ahead or a fixed lob when there is none
          const reach = target ? Math.hypot(target.x - h.x, target.y - h.y) : this.facingOf(h) ? 56 : Math.hypot(h.input.cx - h.x, h.input.cy - h.y);
          const want = Math.min(BOMB_THROW, reach);
          const c = Math.cos(h.aim);
          const s = Math.sin(h.aim);
          let d = 0;
          while (d + 4 <= want && !this.world.solid(tx(h.x + c * (d + 4)), tx(h.y + s * (d + 4)))) d += 4;
          const spr = this.add.image(h.x, h.y, 'fx', F.Bomb0).setDepth(DEPTH.fx);
          this.bombs.push({ owner: h, x: h.x, y: h.y, x0: h.x, y0: h.y, x1: h.x + c * d, y1: h.y + s * d, t: 0, spr });
          this.sfx('swing');
          break;
        }
        case 'dash': {
          const mv = h.input;
          const len = Math.hypot(mv.mx, mv.my);
          const dx = len ? mv.mx / len : Math.cos(h.aim);
          const dy = len ? mv.my / len : Math.sin(h.aim);
          let land = 0;
          for (let d = 2; d <= 58; d += 2) {
            if (this.hits(h.x + dx * d, h.y + dy * d, HERO_R, true) || this.overDeep(h.x + dx * d, h.y + dy * d, HERO_R)) break;
            if (!this.hits(h.x + dx * d, h.y + dy * d, HERO_R, false)) land = d;
          }
          if (land < 8) return;
          h.dash = { x0: h.x, y0: h.y, x1: h.x + dx * land, y1: h.y + dy * land, t: 0, dur: 130 };
          h.iframes = Math.max(h.iframes, 260);
          h.kx = h.ky = 0;
          this.fx(F.Poof0, h.x, h.y, 200);
          this.sfx('dash');
          break;
        }
        case 'stoneskin': {
          h.stoneT = STONE_MS;
          h.poisonT = 0;
          h.kx = h.ky = 0;
          this.sfx('block');
          const ring = this.add.circle(h.x, h.y - 4, 14, 0xb0b0c0, 0.3).setStrokeStyle(1, 0xe4e9ee).setDepth(DEPTH.fx);
          this.tweens.add({ targets: ring, scale: 0.4, alpha: 0, duration: 300, onComplete: () => ring.destroy() });
          break;
        }
        case 'tide': {
          // a wave that throws back everything in front of the hero and leaves it soaked
          this.sfx('splash');
          for (let n = 0; n < 7; n++) {
            const a = h.aim + (n / 6 - 0.5) * 2 * TIDE.half * 0.9;
            const d = TIDE.range * (0.45 + (n % 2) * 0.4);
            this.time.delayedCall(n * 18, () => this.fx(F.Splash, h.x + Math.cos(a) * d, h.y - 3 + Math.sin(a) * d, 320));
          }
          for (const m of this.mons) {
            const d = Math.hypot(m.x - h.x, m.y - h.y) - m.r;
            if (m.dead || d > TIDE.range) continue;
            const a = Math.atan2(m.y - h.y, m.x - h.x);
            if (d > 6 && angDiff(a, h.aim) > TIDE.half) continue;
            if (!this.world.los(tx(h.x), tx(h.y), tx(m.x), tx(m.y))) continue;
            m.slowT = TIDE.slow;
            damageMon(this, m, TIDE.dmg * mult, Math.cos(a) * TIDE.knock, Math.sin(a) * TIDE.knock, 400, h, false, 'tide');
          }
          break;
        }
        case 'crown': {
          // a whirlpool at the cursor; with facing controls, on the monster ahead or a fixed distance in front
          const reach = target ? Math.hypot(target.x - h.x, target.y - h.y) : this.facingOf(h) ? 60 : Math.hypot(h.input.cx - h.x, h.input.cy - h.y);
          const d = Math.min(POOL.reach, reach);
          this.pools.push({ x: h.x + Math.cos(h.aim) * d, y: h.y + Math.sin(h.aim) * d, t: POOL.ms, tick: 0, dmg: POOL.dmg * mult, owner: h });
          this.sfx('splash');
          break;
        }
        case 'stormrod': {
          // a bolt at the cursor; with facing controls, on the monster ahead or a fixed distance in front. It has no push in it, so no shield turns it
          const reach = target ? Math.hypot(target.x - h.x, target.y - h.y) : this.facingOf(h) ? 60 : Math.hypot(h.input.cx - h.x, h.input.cy - h.y);
          const d = Math.min(ROD.reach, reach);
          const x = h.x + Math.cos(h.aim) * d;
          const y = h.y + Math.sin(h.aim) * d;
          this.lightning(x, y);
          this.shake(120, 0.004, h);
          for (const m of this.mons) if (!m.dead && Math.hypot(m.x - x, m.y - y) < ROD.r + m.r) damageMon(this, m, ROD.dmg * mult, 0, 0, ROD.stun, h);
          break;
        }
        case 'bell': {
          // the toll: everything near is stunned, bones lying in wait break, and shades and the Sexton lose their dark
          this.sfx('toll');
          const ring = this.add.circle(h.x, h.y - 4, BELL.r, 0xcfe8ff, 0.2).setStrokeStyle(2, 0xffffff).setDepth(DEPTH.fx).setScale(0.15);
          this.tweens.add({ targets: ring, scale: 1, alpha: 0, duration: 420, onComplete: () => ring.destroy() });
          for (const m of this.mons) {
            if (m.dead || Math.hypot(m.x - h.x, m.y - h.y) > BELL.r + m.r) continue;
            if (m.def.shade) m.bareT = BELL.bare;
            if (m.boss && m.boss.veil > 0) stripVeil(this, m);
            damageMon(this, m, BELL.dmg * mult, 0, 0, BELL.stun, h);
            this.fx(F.Soul, m.x, m.y - 8, 400);
          }
          break;
        }
        case 'sunlens':
          sunLens(this, h, mult);
          break;
        case 'scroll':
          this.world.revealAround(tx(h.x), tx(h.y), 22);
          this.updateVision(true);
          this.sfx('secret');
          this.toast('The scroll burns away and the land around you is laid bare.', 'info');
          break;
        default:
          return;
      }
    }
    h.cd[i] = h.cdMax[i] = cd;
    if (reaped) h.cd[i] = Math.min(h.cd[i], REAP_READY);
    if (stack && stack.charges !== undefined) {
      if (!run().flags.includes('practice')) stack.charges--;
      if (stack.charges <= 0) {
        if (def.ammo) this.toast('Out of arrows. Monsters sometimes drop more while the bow is equipped.', 'info');
        else {
          rh.slots[i] = null;
          this.toast(`${def.name}: none left.`, 'info');
        }
      }
    }
  }

  /** Predict only the combo reset and cooldown for instant items. The host creates the effect. */
  predictItemRelease(h: Hero, i: number): boolean {
    const id = this.rh(h).slots[i]?.id;
    if (!id || h.dead || h.dash || h.wind || h.cd[i] > 0) return false;
    if (ITEMS[id].hold || WINDS[id] || MELEE[id] || SHOTS[id]) return false;
    const { cd } = this.releaseArm(h, i, id, 0);
    h.cd[i] = h.cdMax[i] = cd;
    return true;
  }

  /**
   * Guest: this screen's hero swings the weapon in a slot here and now, for the eye and the ear only: the weapon
   * crossing its arc, the sound, and the cooldown starting. The host makes the same swing when it plays this frame
   * and decides what it hit. Only with mouse controls, where both sides work out the same aim; with facing controls
   * the host's aim assist chooses the direction. Returns true if a swing was shown.
   */
  predictSwing(h: Hero, i: number): boolean {
    const id = this.rh(h).slots[i]?.id ?? 'fists';
    if (!MELEE[id] || WINDS[id] || h.dead || h.dash || h.wind || h.cd[i] > 0 || this.facingOf(h)) return false;
    const { sw, cd } = this.releaseArm(h, i, id, 0);
    if (!sw) return false;
    showSwing(this, h, sw);
    audio.sfx(sw.sfx);
    h.cd[i] = h.cdMax[i] = cd;
    return true;
  }

  /**
   * Guest: this screen's hero starts winding up the weapon in a slot here and now: the weapon goes back in their
   * hand, and they slow, without waiting for the host. With either control style: nothing is aimed yet. Returns true
   * if a wind-up began.
   */
  predictWind(h: Hero, i: number): boolean {
    const stack = this.rh(h).slots[i];
    const id = stack?.id ?? 'fists';
    if (!WINDS[id] || h.dead || h.dash || h.wind || h.cd[i] > 0) return false;
    if (ITEMS[id].ammo && (stack?.charges ?? 0) <= 0) return false; // an empty bow only clicks
    h.wind = { slot: i, id, t: 0, held: true, full: false };
    h.blocking = false;
    if (WINDS[id].heave) audio.sfx('heave');
    return true;
  }

  /**
   * Guest: the blow this screen's hero wound up is let go here and now, for the eye and the ear only, as for a swing
   * or a shot that needs no wind-up. Returns the missile to fly for a shot, true for a swing, and null when this
   * screen shows nothing ahead of the host: with facing controls, where the host's aim assist picks the direction.
   */
  predictLoose(h: Hero, w: Wind): OwnShot | true | null {
    if (this.facingOf(h)) return null;
    const cfg = WINDS[w.id];
    const { sw, sh, cd } = this.releaseArm(h, w.slot, w.id, cfg.charge ? chargeAt(w.t, cfg.ms) : 0);
    if (sw) {
      showSwing(this, h, sw);
      audio.sfx(sw.sfx);
      h.cd[w.slot] = h.cdMax[w.slot] = cd;
      return true;
    }
    return sh ? this.ownShot(h, w.slot, sh, cd) : null;
  }

  /** `shown`: the swing is a guest's and their own screen has already drawn and sounded it, so neither is sent to them again. */
  private melee(h: Hero, sw: Swing, mult: number, shown = false): number {
    const { range, half } = sw;
    const dmg = sw.dmg * mult;
    const knock = sw.knock * h.stats.knockMult;
    // how long the blade and whatever it strikes hang still as the blow lands
    const stop = Math.round(28 + 52 * sw.heft + (sw.full ? 40 : 0));
    this.sfx(sw.sfx, undefined, shown ? h : undefined);
    const c = Math.cos(h.aim);
    const s = Math.sin(h.aim);
    showSwing(this, h, sw, shown ? h.idx : undefined);
    const inArc = (x: number, y: number, r: number) => {
      const d = Math.hypot(x - h.x, y - h.y) - r;
      if (d > range) return false;
      return d < 5 || angDiff(Math.atan2(y - h.y, x - h.x), h.aim) <= half;
    };
    const struck = new Set<Mon>();
    let passed = 0;
    const felled: Mon[] = []; // what this swing killed, or laid out in a heap
    for (const m of this.mons) {
      if (m.dead || !inArc(m.x, m.y, m.r)) continue;
      if (!this.world.los(tx(h.x), tx(h.y), tx(m.x), tx(m.y))) continue;
      // The forward step can put a very close target behind the hero's centre.
      const closeFinisher = sw.look === SWING_LOOKS.sword && sw.beat === 3 && Math.hypot(m.x - h.x, m.y - h.y) - m.r < SWORD_STEP;
      const a = closeFinisher ? h.aim : Math.atan2(m.y - h.y, m.x - h.x);
      const wasDown = m.state === 'down';
      // a burning blade sets alight what it strikes, so bones it fells are burning as they fall, and stay down
      const camp = run().campLife;
      const sharp = sw.edge && !wasDown && camp?.offer === 'sharpen' && camp.index === run().checkpoint && camp.left;
      const before = m.hp;
      const phase = m.boss?.phase;
      const result = damageMon(this, m, dmg + (sharp ? 1 : 0), Math.cos(a) * knock, Math.sin(a) * knock, sw.stun ?? 0, h, !!sw.final || !!sw.burn, sw.heavy ? 'heavy' : sw.keen ? 'keen' : undefined);
      if (sharp && (m.hp < before || m.dead || m.boss?.phase !== phase) && spendActivity(run(), 'sharpen')) this.fx(F.Sparkle, m.x, m.y - 8, 220);
      struck.add(m); // keep a follow-up wave or quake from hitting the same target twice
      if (result === 'turned') continue; // a shield took it: the sparks have flown already
      if (result === 'through') {
        passed++;
        if (sw.edge) pullWisps(this, h, m.x, m.y, a);
        continue;
      }
      jolt(m, stop);
      if (sw.look === SWING_LOOKS.club && m.stopT === stop) m.flatten = true;
      if (sw.look === SWING_LOOKS.fists && sw.beat === 3 && m.stopT === stop && !m.def.heavy) m.uppercut = true;
      if (m.dead || (m.state === 'down' && !wasDown)) felled.push(m);
      // sparks fly from the side of it the blow came in on, the way the blow was going
      showHit(this, m.x - Math.cos(a) * m.r * 0.5, m.y - 4 - Math.sin(a) * m.r * 0.5, a, sw.look.sparks, (sw.heavy ? 7 : 5) + (sw.full ? 4 : 0), sw.look.blunt);
      if (sw.burn && !m.dead) {
        m.burnT = Math.max(m.burnT, sw.burn);
        m.burnBy = h;
        this.fx(F.Firebolt1, m.x, m.y - 6, 300);
      }
    }
    for (const o of this.world.objs) {
      const t = o.def.type;
      if ((t === 'pot' && !o.open) || t === 'lever' || ((t === 'brazier' || t === 'lamp') && sw.burn)) if (inArc(center(o.x), center(o.y), 6)) this.hitObject(o, !!sw.burn);
      if (t === 'tree' && !o.open && sw.edge && inArc(center(o.x), center(o.y), 6)) this.cutTree(o);
    }
    if (sw.look === SWING_LOOKS.spade) {
      const x = h.x + c * (range - 6);
      const y = h.y + s * (range - 6);
      if (this.dustOf(x, y) !== undefined) {
        const scar = this.add.image(x, y, 'fx', F.Furrow).setDepth(DEPTH.floor + 0.6).setRotation(h.aim).setScale(sw.full ? 1.5 : 1).setAlpha(0.7);
        this.tweens.add({ targets: scar, alpha: 0, duration: 950, onComplete: () => scar.destroy() });
      }
    }
    if (sw.quake) this.quake(h, h.x + c * (range - 6), h.y + s * (range - 6), sw.quake, dmg * 0.6, sw.stun * 0.6, struck, felled);
    const kills = felled.filter(m => m.dead && !m.boss);
    if (sw.full && kills.length >= 2) finish(this, kills[0], 'charge');
    if (sw.wave || sw.reset) for (const victim of kills) finish(this, victim, sw.wave ? 'dawn' : 'harrow');
    const landed = struck.size > passed;
    if (landed) {
      // a light blade cracks, a heavy weapon thuds, and a full charge lands like a falling door
      this.sfx(sw.burn ? 'torch' : sw.full ? 'slam' : sw.heft >= 0.7 ? 'thud' : 'hit');
      // the blade hangs in what it has struck. A guest's own screen drew its own hero's blade, and is told to hold it
      hitPause(this, h, stop);
      if (shown) this.net?.event({ k: 'stop', ms: stop, seat: h.idx });
    }
    if (landed && (sw.heavy || sw.full)) this.shake(sw.full ? 170 : 80, sw.full ? 0.005 : 0.0025, h);
    // the wave leaves from the end of the slash and spares what the slash itself just hit
    if (sw.wave) this.addProj(h.x + c * range * 0.8, h.y - 3 + s * range * 0.8, c * WAVE.speed, s * WAVE.speed, { frame: F.Slash0, dmg: WAVE.dmg * mult, life: WAVE.life, owner: h, pierce: true, look: SHOT_LOOKS.wave, tint: 0xffe9a0, scale: 1.3, r: 7, skip: struck });
    if (sw.look.echo) for (const m of felled) {
      this.fleck(m.x, m.y - 4, 0xbfe8ff, { dx: h.x - m.x, dy: h.y - m.y, rise: 7, size: 2, ms: 320 });
    }
    if (sw.burst) for (const m of felled) this.soulBurst(m.x, m.y, sw.burst * mult, h, m);
    return felled.length;
  }

  /**
   * A slam shakes the ground round where it lands: a ring opens, dust flies, and every monster within `r` that the
   * swing itself missed is hurt, stunned and thrown outward. Each is added to `struck`, and to `felled` if it fell.
   */
  private quake(h: Hero, x: number, y: number, r: number, dmg: number, stun: number, struck: Set<Mon>, felled: Mon[]): void {
    const ring = this.add.circle(x, y, r, 0xdab274, 0.22).setStrokeStyle(2, 0xfff3a8, 0.9).setDepth(DEPTH.fx).setScale(0.25, 0.25 * 0.7);
    this.tweens.add({ targets: ring, scaleX: 1, scaleY: 0.7, alpha: 0, duration: 300, ease: 'Quad.easeOut', onComplete: () => ring.destroy() });
    const tint = this.dustOf(x, y) ?? 0xcdd6c0;
    for (let i = 0; i < 10; i++) {
      const a = (i / 10) * Math.PI * 2;
      this.fleck(x + Math.cos(a) * 5, y + Math.sin(a) * 4, tint, { dx: Math.cos(a) * r * 0.8, dy: Math.sin(a) * r * 0.55 - 3, ms: 360 + Math.random() * 120, puff: 0.4, grow: 1.9, alpha: 0.7 });
    }
    this.sfx('slam');
    this.shake(190, 0.006, h);
    for (const m of this.mons) {
      const d = Math.hypot(m.x - x, m.y - y);
      if (m.dead || struck.has(m) || d > r + m.r) continue;
      if (!this.world.los(tx(h.x), tx(h.y), tx(m.x), tx(m.y))) continue;
      const wasDown = m.state === 'down';
      damageMon(this, m, dmg, ((m.x - x) / (d || 1)) * 220, ((m.y - y) / (d || 1)) * 220, stun, h, true, 'heavy');
      jolt(m, 60);
      struck.add(m);
      if (m.dead || (m.state === 'down' && !wasDown)) felled.push(m);
    }
  }

  /** What the Reaper's Sickle kills goes off in a burst of cold light. The burst's own kills do not burst in turn. */
  private soulBurst(x: number, y: number, dmg: number, by: Hero, from: Mon): void {
    const ring = this.add.circle(x, y - 3, BURST_R, 0xbfe8ff, 0.3).setStrokeStyle(1, 0xffffff).setDepth(DEPTH.fx).setScale(0.3);
    this.tweens.add({ targets: ring, scale: 1, alpha: 0, duration: 240, onComplete: () => ring.destroy() });
    this.fx(F.Soul, x, y - 8, 380);
    for (const m of this.mons) {
      const d = Math.hypot(m.x - x, m.y - y);
      if (m === from || m.dead || d > BURST_R + m.r) continue;
      damageMon(this, m, dmg, ((m.x - x) / (d || 1)) * 120, ((m.y - y) / (d || 1)) * 120, 200, by);
    }
  }

  /** `shown`: the shot is a guest's and their own screen has already fired and sounded it, so neither is sent to them again. */
  private shoot(h: Hero, sh: Shot, mult: number, slot: number, shown = false): void {
    const c = Math.cos(h.aim);
    const s = Math.sin(h.aim);
    const back = sh.back === undefined ? undefined : { t: sh.back, slot, turned: false };
    const opts = { frame: sh.frame, dmg: sh.dmg * mult, life: sh.life, owner: h, fire: !!sh.fire, poison: sh.poison, look: sh.look, pierce: sh.pierce, spin: sh.spin, r: sh.r, back, knock: sh.knock, heavy: sh.full, bounces: sh.bounces, skips: (sh.skips ?? 0) + (h.stats.skip ? 1 : 0), glass: sh.glass };
    const p = this.addProj(h.x + c * 6, h.y - 2 + s * 6, c * sh.speed, s * sh.speed, opts);
    // the rest of a fan, to either side of the first
    for (let i = 1; i < (sh.fan ?? 1); i++) {
      const a = h.aim + Math.ceil(i / 2) * (i % 2 ? 1 : -1) * FAN_SPREAD;
      this.addProj(h.x + Math.cos(a) * 6, h.y - 2 + Math.sin(a) * 6, Math.cos(a) * sh.speed, Math.sin(a) * sh.speed, opts);
    }
    if (sh.full) p.spr.setScale(1.25, 1.25);
    showShot(this, h, sh.look, shown ? h.idx : undefined);
    if (shown) {
      p.tag = { seat: h.idx, q: h.seq, slot };
      this.ownFx.set(p.spr, h.idx);
    }
    this.sfx(sh.sfx, undefined, shown ? h : undefined);
  }

  /**
   * Guest: this screen's hero looses the shot in a slot here and now, for the eye and the ear only: the missile,
   * the bow in their hand, the sound, and the cooldown starting. The host fires the real one when it plays this
   * frame, decides what it hits, and says where it ended. Only with mouse controls, as for a swing. Returns the
   * missile to fly, or null.
   */
  predictShot(h: Hero, i: number): OwnShot | null {
    const stack = this.rh(h).slots[i];
    const sh = stack ? SHOTS[stack.id] : undefined;
    if (!stack || !sh || WINDS[stack.id] || h.dead || h.dash || h.wind || h.cd[i] > 0 || this.facingOf(h)) return null;
    if (sh.fan) return null; // a fan is the host's to show: this screen keeps one picture of one shot
    const def = ITEMS[stack.id];
    if (def.ammo && (stack.charges ?? 0) <= 0) return null; // an empty bow only clicks, and the host makes that sound
    return this.ownShot(h, i, sh, def.cooldown * h.stats.cdMult);
  }

  /** Guest: looses a shot of this screen's own from a slot, for the eye and the ear, and starts the slot's cooldown. */
  private ownShot(h: Hero, i: number, sh: Shot, cd: number): OwnShot {
    const c = Math.cos(h.aim);
    const s = Math.sin(h.aim);
    const x = h.x + c * 6;
    const y = h.y - 2 + s * 6;
    const spr = this.add.image(x, y, 'fx', sh.frame).setRotation(h.aim).setDepth(DEPTH.fx);
    h.combo = undefined;
    showShot(this, h, sh.look);
    audio.sfx(sh.sfx);
    h.cd[i] = h.cdMax[i] = cd;
    const back = sh.back === undefined ? undefined : { t: sh.back, turned: false };
    return { spr, x, y, vx: c * sh.speed, vy: s * sh.speed, life: sh.life, fire: !!sh.fire, pierce: !!sh.pierce, spin: sh.spin ?? 0, back, look: sh.look, bounces: sh.bounces ?? REBOUNDS.hero, skips: (sh.skips ?? 0) + (h.stats.skip ? 1 : 0) };
  }

  addProj(
    x: number,
    y: number,
    vx: number,
    vy: number,
    o: { frame: F; dmg: number; life: number; owner: Hero | null; archer?: Mon; trap?: boolean; fire?: boolean; web?: boolean; poison?: number; spin?: number; r?: number; pierce?: boolean; look?: ShotLook; tint?: number; scale?: number; skip?: Set<Mon>; back?: Proj['back']; knock?: number; heavy?: boolean; bounces?: number; skips?: number; glass?: boolean; disc?: Proj['disc'] },
  ): Proj {
    const spr = this.add.image(x, y, 'fx', o.frame).setRotation(Math.atan2(vy, vx)).setDepth(DEPTH.fx);
    if (o.tint) spr.setTint(o.tint);
    if (o.scale) spr.setScale(o.scale);
    const p: Proj = { x, y, vx, vy, r: o.r ?? 3, dmg: o.dmg, owner: o.owner, archer: o.archer, trap: !!o.trap, life: o.life, pierce: !!o.pierce, look: o.look, back: o.back, fire: !!o.fire, web: !!o.web, poison: o.poison ?? 0, spin: o.spin ?? 0, hit: new Set(o.skip), spr, knock: o.knock ?? 80, heavy: !!o.heavy, bounces: o.bounces ?? (o.owner ? REBOUNDS.hero : REBOUNDS.monster), skips: o.skips ?? 0, bounced: 0, glass: o.glass, disc: o.disc };
    this.projs.push(p);
    return p;
  }

  /** True while the Berserker Charm is doing its work: its hero is at half health or less. */
  raging(h: Hero): boolean {
    const rh = this.rh(h);
    return rh.passive?.id === 'berserk' && rh.hp > 0 && rh.hp <= h.stats.maxHp / 2;
  }

  private updateProjectiles(dt: number): void {
    const s = dt / 1000;
    for (const p of this.projs) {
      p.life -= dt;
      let caught = false;
      const b = p.back;
      const h = p.owner;
      if (b && h) {
        // a returning weapon flies out, then homes in on the hero's hand; it can hit each monster once each way
        const out = !b.turned;
        caught = comeBack(p, b, h, dt);
        if (out && b.turned) p.hit.clear();
      }
      const px = p.x;
      const py = p.y;
      p.x += p.vx * s;
      p.y += p.vy * s;
      // glass throws a shot back: it is turned, and put back where it was before it met the wall
      if (p.life > 0 && !caught && !b?.turned && this.world.solid(tx(p.x), tx(p.y)) && rebound(this.world, p, px, py)) {
        showRebound(this, p);
        if (p.disc === 'whole') splitDisc(this, p);
      }
      p.spr.setPosition(p.x, p.y);
      if (p.spin) p.spr.rotation += p.spin * s;
      if (p.fire) p.spr.setFrame(Math.floor(this.clock / 90) % 2 ? F.Firebolt1 : F.Firebolt0);
      const seen = !!this.world.visible[this.world.idx(tx(p.x), tx(p.y))];
      p.spr.setVisible(seen);
      // What it leaves in the air is made where any screen's hero can see it. A guest whose own screen fired this
      // shot draws its own trail behind its own copy, so this one's is not sent to them.
      if (p.look?.trail) shedTrail(this, p, p.look.trail, dt, seen || this.guestSees(this.world.idx(tx(p.x), tx(p.y))), p.tag?.seat);
      let gone = p.life <= 0 || caught;
      const ptx = tx(p.x);
      const pty = tx(p.y);
      if (!gone && h && ptx === 70 && pty === 16 && this.def.id === 'map2') {
        const bell = this.world.objAt(ptx, pty, 'decor');
        if (bell?.def.id === 'drowned-bell' && !bell.open) {
          setFlag(run(), 'o:' + bell.def.id);
          bell.open = true;
          this.refreshObjSprite(bell);
          this.sfxAt('toll', center(ptx), center(pty));
          this.fx(F.Splash, center(ptx), center(pty), 420);
          this.rh(h).gold += 4;
          this.toast('The drowned bell returns four coins from the ferryman’s purse.', 'good', h);
        }
      }
      if (!gone && this.world.solid(ptx, pty) && !b?.turned) {
        const o = this.world.objAt(ptx, pty);
        const frame = Number(p.spr.frame.name);
        if (TREES.has(this.world.tile(ptx, pty)) && o?.def.type !== 'tree' && (frame === F.Arrow || frame === F.EnemyArrow)) {
          // Leave a separate shaft in the wood. The real shot still ends here.
          const a = Math.atan2(p.vy, p.vx);
          const shaft = this.add.image(p.x - Math.cos(a) * 3, p.y - Math.sin(a) * 3, 'fx', frame)
            .setDepth(DEPTH.fx).setRotation(a).setAlpha(0.85);
          this.trace(shaft, 3200);
          for (let j = -1; j <= 1; j++) this.fleck(p.x, p.y, j ? 0x86bf4e : 0xdab274, { dx: 6 * j, dy: 4, rise: 6, ms: 400 });
        }
        if (o && h && o.def.type === 'tree' && b) this.cutTree(o); // the thrown axe is a blade too
        else if (o && h) this.hitObject(o, p.fire);
        if (b) {
          // it bounces off the wall and starts back early
          b.turned = true;
          p.hit.clear();
          this.fx(F.Spark, p.x, p.y, 120);
        } else gone = true;
      }
      if (!gone && h && p.fire && this.clouds.length) this.igniteGas(p, h);
      if (!gone && h) {
        for (const m of this.mons) {
          if (m.dead || p.hit.has(m) || m.def.ai === 'reflection' || Math.hypot(m.x - p.x, m.y - 3 - p.y) > p.r + m.r + 1) continue;
          const sp = Math.hypot(p.vx, p.vy) || 1;
          if (m.def.glances && !(m.def.lurks && !m.alerted)) {
            // a shell of mirror: the shot flies on, somewhere else
            glanceOff(this, p, m);
            continue;
          }
          if (paneFaces(m, p.vx / sp, p.vy / sp)) {
            // a pane of glass: a thrown axe starts home early, and anything else comes straight back at whoever loosed it
            if (b) {
              b.turned = true;
              handBack(this, p); // a guest's own picture of it flies on outward: from here the host's is the one they see
              p.hit.clear();
              p.hit.add(m);
              this.fx(F.Glint, p.x, p.y, 160);
              this.sfxAt('chime', p.x, p.y);
            } else throwBack(this, p, h.dead ? null : h, null, m.def.dmg);
            break;
          }
          damageMon(this, m, p.dmg, (p.vx / sp) * p.knock, (p.vy / sp) * p.knock, p.heavy ? 300 : 0, h);
          if (m.dead) {
            if (p.look === SHOT_LOOKS.axe || p.look === SHOT_LOOKS.wave) finish(this, m, p.look === SHOT_LOOKS.axe ? 'axe' : 'dawn');
            if (p.heavy && (p.kills = (p.kills ?? 0) + 1) === 2) finish(this, m, 'charge');
          }
          if (p.heavy) jolt(m, 60);
          if (p.look && !p.fire) showHit(this, p.x, p.y, Math.atan2(p.vy, p.vx), p.look.sparks, p.heavy ? 6 : 3);
          if (p.poison && !m.dead) {
            m.poisonT = Math.max(m.poisonT, p.poison);
            m.poisonBy = h;
          }
          this.sfx(p.heavy ? 'thud' : 'hit');
          if (p.pierce) {
            p.hit.add(m);
            continue;
          }
          gone = true;
          break;
        }
      } else if (!gone) {
        // a monster's shot or a trap's: it stops at the first hero in its way
        const v = this.heroes.find((v) => !v.dead && Math.hypot(v.x - p.x, v.y - 3 - p.y) < p.r + HERO_R + 1);
        if (v && v.stats.mirrormail && !p.trap && !v.dash && (v.mailT ?? 0) <= this.clock) {
          // Mirror Mail: the first shot to reach them in a while goes back the way it came, theirs now
          v.mailT = this.clock + MAIL_MS;
          throwBack(this, p, null, v, p.dmg);
        } else if (v) {
          this.hurtHero(v, p.dmg + (p.trap ? v.stats.trapDmg : 0), p.x - p.vx * 0.05, p.y - p.vy * 0.05, { slow: p.web, knock: 90, poison: p.poison, arrow: p, glass: p.glass });
          gone = !p.owner; // a perfect block gave the arrow to the hero, already travelling back
        }
      }
      if (caught && b && h && !h.dead && this.rh(h).slots[b.slot]?.id === 'kingsplitter') {
        // back in hand: ready to throw again almost at once
        for (let i = 0; i < 6; i++) {
          const a = i * Math.PI / 3;
          this.fleck(h.x, h.y - 2, i % 2 ? 0xec7a26 : 0xfff3a8, { dx: Math.cos(a) * 9, dy: Math.sin(a) * 9, ms: 200 });
        }
        h.cd[b.slot] = Math.min(h.cd[b.slot], 120);
        this.sfx('pickup');
      }
      if (gone) {
        if (p.tag) this.net?.event({ k: 'shotEnd', ...p.tag }); // the guest's own copy of this shot stops here too
        if (p.fire) this.explode(p.x, p.y, 16, p.dmg * 0.6, false, h);
        else if (p.life > 0 && !caught) this.fx(F.Spark, p.x, p.y, 120);
        p.life = -1;
        p.spr.destroy();
      }
    }
    this.projs = this.projs.filter((p) => p.life > 0);
  }

  private updateBombs(dt: number): void {
    for (const b of this.bombs) {
      b.t += dt;
      const k = Math.min(1, b.t / 320);
      b.x = b.x0 + (b.x1 - b.x0) * k;
      b.y = b.y0 + (b.y1 - b.y0) * k;
      b.spr.setPosition(b.x, b.y - Math.sin(k * Math.PI) * 10).setFrame(Math.floor(b.t / 110) % 2 ? F.Bomb1 : F.Bomb0);
      if (b.t >= 1250) {
        b.spr.destroy();
        this.explode(b.x, b.y, 30, 8 * b.owner.stats.dmgMult, true, b.owner);
      }
    }
    this.bombs = this.bombs.filter((b) => b.t < 1250);
  }

  /** A burst that hurts monsters; bombs also hurt the hero and break cracked walls. */
  explode(x: number, y: number, radius: number, dmg: number, bomb: boolean, by: Hero | null): void {
    this.sfx('explode');
    const spr = this.add.image(x, y, 'fx', F.Explosion0).setDepth(DEPTH.fx).setScale(radius / 10);
    this.time.delayedCall(70, () => spr.active && spr.setFrame(F.Explosion1));
    this.time.delayedCall(140, () => spr.active && spr.setFrame(F.Explosion2));
    this.time.delayedCall(220, () => spr.destroy());
    for (const m of this.mons) {
      const d = Math.hypot(m.x - x, m.y - y);
      if (m.dead || d > radius + m.r) continue;
      damageMon(this, m, dmg, ((m.x - x) / (d || 1)) * 160, ((m.y - y) / (d || 1)) * 160, 0, by);
    }
    for (const o of this.world.objs) {
      if (Math.hypot(center(o.x) - x, center(o.y) - y) <= radius + 6) this.hitObject(o, true);
    }
    if (!bomb) return;
    this.shake(200, 0.006);
    // Sample a ring instead of visiting the whole blast area. Only the blast's edge throws leaves.
    for (let i = 0; i < 12; i++) {
      const a = i * Math.PI / 6;
      const dx = Math.cos(a), dy = Math.sin(a);
      const px = x + dx * radius, py = y + dy * radius;
      const t = this.world.tile(tx(px), tx(py));
      if (TREES.has(t) || LEAFY.has(t) || t === T.Bush || t === T.Reeds) {
        this.fleck(px, py, i % 2 ? 0x86bf4e : 0xc6e066, { dx: dx * 14, dy: dy * 10, rise: 9, size: 2, ms: 540 });
      }
      if (i % 2 === 0) this.stain(x + dx * 5, y + dy * 4, 0x1b1424, 180);
    }
    for (const h of this.heroes) if (Math.hypot(h.x - x, h.y - y) < radius) this.hurtHero(h, 3, x, y);
    const w = this.world;
    const r = Math.ceil(radius / TILE) + 1;
    let broke = false;
    let brokeRock = false;
    for (let yy = tx(y) - r; yy <= tx(y) + r; yy++)
      for (let xx = tx(x) - r; xx <= tx(x) + r; xx++) {
        const kind = wallKind(w.tile(xx, yy));
        if (!kind || w.tile(xx, yy) !== kind.cracked || Math.hypot(center(xx) - x, center(yy) - y) > radius + 10) continue;
        this.setTile(xx, yy, kind.rubble);
        setFlag(run(), `crack:${xx},${yy}`);
        this.fx(F.Poof0, center(xx), center(yy), 300);
        broke = true;
        brokeRock = kind === ROCK;
      }
    if (broke) {
      this.sfx('door');
      this.toast(brokeRock ? 'The cracked rock gives way!' : 'The cracked wall gives way!', 'good');
      this.updateVision(true);
    }
  }

  // ------------------------------------------------------------------ objects and puzzles

  setTile(xx: number, yy: number, t: T): void {
    const w = this.world;
    w.tiles[w.idx(xx, yy)] = t;
    this.layer?.putTileAt(t, xx, yy);
    // a wall directly above newly opened floor shows its face
    const above = wallKind(w.tile(xx, yy - 1));
    if (!w.solid(xx, yy) && above && w.tile(xx, yy - 1) === above.wall) {
      w.tiles[w.idx(xx, yy - 1)] = above.face;
      this.layer?.putTileAt(above.face, xx, yy - 1);
    }
    this.net?.event({ k: 'tiles', c: [w.idx(xx, yy), w.idx(xx, yy - 1)].filter((i) => i >= 0).map((i) => ({ i, t: w.tiles[i] as T })) });
    this.scenery.retile(xx, yy);
  }

  private objFrame(o: Obj): number {
    const d = o.def;
    if (o.open && (d.id.startsWith('rain-cap-') || d.id === 'fog-offering')) return -1;
    switch (d.type) {
      case 'campfire':
        return d.index! <= run().checkpoint ? O.CampfireOn0 : O.CampfireOff;
      case 'chest':
        return o.open ? O.ChestOpen : O.ChestClosed;
      case 'pot':
        return o.open ? O.PotBroken : O.Pot;
      case 'sign':
        return O.Sign;
      case 'door':
        return o.open ? -1 : d.key === 'blue' ? O.DoorBlue : O.DoorRed;
      case 'gate':
        return o.open ? -1 : O.Gate;
      case 'plate':
        return o.pressed ? O.PlateDown : O.PlateUp;
      case 'block':
        return O.Block;
      case 'lever':
        return o.on ? O.LeverOn : O.LeverOff;
      case 'brazier':
        return o.lit ? O.BrazierOn0 : O.BrazierOff;
      case 'lamp':
        return o.lit ? O.LampOn0 : O.LampOff;
      case 'spikes':
        return o.exists ? (o.up ? O.SpikesUp : O.SpikesDown) : -1;
      case 'arrowtrap':
        return o.exists ? O.ArrowTrap : -1;
      case 'shrine':
        return o.open ? O.ShrineUsed : O.Shrine;
      case 'pedestal':
        return O.Pedestal;
      case 'sconce':
      case 'decor':
        if (this.scenery.stormwatch && (d.frame === O.Banner || d.frame === O.Suit)) return -1;
        return d.frame ?? O.Sconce;
      case 'valve':
        return o.on ? O.ValveLow : O.ValveHigh;
      case 'vent':
        return o.exists ? (o.up ? O.VentOn : O.VentOff) : -1;
      case 'tree':
        return o.open ? -1 : O.TreeMark;
      case 'lens':
        return O.Lens;
      case 'mirror':
        return this.world.mirrorBack(o) ? O.PivotB : O.PivotA;
      case 'seal':
        return o.lit ? O.SealLit : O.Seal;
      case 'glass':
        return O.Looking;
      default:
        return -1;
    }
  }

  private makeObjSprite(o: Obj): void {
    const d = o.def;
    if (d.type === 'secret' || d.type === 'hidden' || d.type === 'gust' || d.type === 'bridge') return;
    if (offerOf(d)) {
      const icon = d.encounter === 'smith' ? IC.CharmDmg : d.encounter === 'wounded' ? IC.HeartUI : IC.LifeUI;
      this.itemSpr.set(o, this.add.image(center(o.x), center(o.y) - 15, 'icons', icon)
        .setDepth(DEPTH.fx).setScale(0.65).setVisible(!o.open));
    }
    if (d.type === 'npc') {
      const npc = this.add.image(center(o.x), center(o.y), 'npc', d.sprite ?? 0).setDepth(entDepth(center(o.y)));
      this.objSpr.set(o, npc);
      this.scenery.shadow(npc, 'mid', npc, 7);
      return;
    }
    const flat = d.type === 'plate' || d.type === 'spikes' || d.type === 'vent' || (d.type === 'decor' && !d.solid) || d.type === 'sconce' || d.type === 'arrowtrap' || d.type === 'tree';
    const f = this.objFrame(o);
    const woods = this.def.id === 'map1';
    const spr = this.add.image(center(o.x), center(o.y), woods ? 'woodsObjects' : 'objects', Math.max(0, f)).setVisible(f >= 0);
    spr.setDepth(flat ? DEPTH.floor : entDepth(center(o.y)));
    if (d.encounter === 'bargain') spr.setTint(0xff8686);
    if (d.type === 'arrowtrap') spr.setRotation([0, Math.PI / 2, Math.PI, -Math.PI / 2][d.dir ?? 0]);
    if (d.type === 'plate' && d.twin) spr.setTint(0xbfe8ff); // silvered: it answers to a reflection
    this.objSpr.set(o, spr);
    if (d.type === 'chest' || d.type === 'pot' || d.type === 'sign' || d.type === 'block' || d.type === 'pedestal' || d.type === 'lamp' || d.type === 'lens' || d.type === 'mirror' || d.type === 'seal' || d.type === 'glass' || (d.type === 'decor' && d.solid)) {
      // The smaller containers end two pixels above the foot of the tile.
      const short = woods && (d.type === 'chest' || d.type === 'pot');
      this.scenery.shadow(spr, 'mid', spr, short ? 5 : 7);
    }
    if (d.type === 'campfire' && d.merchant) {
      const m = this.add.image(center(o.x + 1), center(o.y), 'npc', 1).setDepth(entDepth(center(o.y)));
      this.itemSpr.set(o, m);
      this.scenery.shadow(m, 'mid', m, 7);
    }
    if (d.type === 'pedestal' && o.item) {
      const icon = this.add.image(center(o.x), center(o.y) - 7, 'icons', ITEMS[o.item].icon).setDepth(entDepth(center(o.y)) + 0.01).setVisible(!o.open);
      this.itemSpr.set(o, icon);
    }
  }

  refreshObjSprite(o: Obj): void {
    const spr = this.objSpr.get(o);
    if (!spr || o.def.type === 'npc') return;
    const f = this.objFrame(o);
    spr.setVisible(f >= 0);
    if (o.def.id === 'drowned-bell') {
      spr.setTexture('icons', IC.Bell).setTint(o.open ? 0xffed99 : 0x80dadf).setAlpha(0.78);
      return;
    }
    if (f >= 0) spr.setFrame(f);
    if (o.def.type === 'pedestal') this.itemSpr.get(o)?.setVisible(!o.open);
    // Remove spent markers even if the hero stays on the same tile.
    if (this.def.id === 'map1' && o.open && (o.def.type === 'chest' || o.def.type === 'shrine' || o.def.type === 'pedestal')) this.fogVersion++;
    if (o.def.type === 'pot' && o.open) spr.setDepth(DEPTH.floor);
  }

  applyGateChanges(changed: Obj[]): void {
    if (!changed.length) return;
    for (const o of changed) {
      if (opensForGood(o.def.type)) this.setTile(o.x, o.y, this.world.hiddenTile(o, o.open));
      if (o.def.type !== 'hidden' && o.def.type !== 'bridge') this.refreshObjSprite(o);
    }
    this.sfx('door');
    this.updateVision(true);
  }

  private solvePuzzle(puzzle: string, msg: string): void {
    if (this.world.solved(puzzle)) return;
    this.world.solve(puzzle);
    this.sfx('solved');
    this.toast(msg, 'good');
    for (const o of this.world.objs) {
      if (o.def.puzzle !== puzzle) continue;
      if (o.def.type === 'lever') o.on = true;
      if (o.def.type === 'brazier' || o.def.type === 'lamp') o.lit = true;
      this.refreshObjSprite(o);
    }
  }

  /** Every seal of a puzzle has a sunbeam on it at once: they hold the light, and what they keep shut opens for good. */
  sealsLit(puzzle: string): void {
    const w = this.world;
    this.solvePuzzle(puzzle, w.ofPuzzle(puzzle, 'seal').length > 1 ? 'The seals drink the light together, and hold it. Something opens close by.' : 'The seal drinks the light, and holds it. Something opens close by.');
    for (const o of w.ofPuzzle(puzzle, 'seal')) {
      o.lit = true;
      this.refreshObjSprite(o);
    }
    this.applyGateChanges(w.syncGates());
  }

  /** A reflection stands on a twin plate: it sinks and stays down. */
  twinPressed(o: Obj): void {
    const p = o.def.puzzle!;
    if (this.world.solved(p)) return;
    this.solvePuzzle(p, 'Your reflection stands where you cannot. The silvered plate sinks, and stays down.');
    this.heroesRetile();
    this.applyGateChanges(this.world.syncGates());
  }

  /** A mirror is swung round on its pivot to its other position. Whatever beam it stands in goes somewhere else. */
  private turnMirror(o: Obj): void {
    if ((this.leverDebounce.get(o) ?? 0) > this.clock) return;
    this.leverDebounce.set(o, this.clock + 300);
    o.on = !o.on;
    this.refreshObjSprite(o);
    this.bounce(this.objSpr.get(o), 0.15);
    this.sfx('pivot');
  }

  /** Something struck an object: a weapon, a projectile or a blast. */
  hitObject(o: Obj, fire: boolean): void {
    const d = o.def;
    if (d.type === 'pot' && !o.open) {
      o.open = true;
      setFlag(run(), 'o:' + d.id);
      this.world.refreshBlocked();
      this.refreshObjSprite(o);
      this.bounce(this.objSpr.get(o), 0.2);
      for (const dx of [-5, 3, 6]) this.stain(center(o.x) + dx, center(o.y) + (dx === 3 ? -2 : 4), 0xc9855f, 390);
      for (let i = 0; i < 5; i++) this.fleck(center(o.x) + spread(3), center(o.y), i % 2 ? 0xc9855f : 0x9a6c40, { dx: spread(10), dy: spread(4), rise: 5 + Math.random() * 3, ms: 420 });
      this.sfx('chest');
      const roll = Math.random();
      if (roll < 0.45) this.dropCoin(center(o.x), center(o.y), 1 + Math.floor(Math.random() * 3));
      else if (roll < 0.62) this.dropHeart(center(o.x), center(o.y));
    } else if (d.type === 'lever') {
      this.pullLever(o);
    } else if (d.type === 'brazier' && fire) {
      this.lightBrazier(o);
    } else if (d.type === 'lamp' && fire) {
      this.kindle(o);
    }
  }

  /**
   * A blade bites into a marked tree. Nothing points the tree out but the mark on its trunk and the chips that
   * fly when it is cut; after a few cuts it comes down, and whatever its puzzle hides is open for the turn.
   */
  private cutTree(o: Obj): void {
    const p = o.def.puzzle!;
    if (o.open || this.world.solved(p) || (this.cutDebounce.get(o) ?? 0) > this.clock) return;
    this.cutDebounce.set(o, this.clock + 200);
    const cuts = (this.cuts.get(o) ?? 0) + 1;
    this.cuts.set(o, cuts);
    this.sfx('punch');
    for (let n = 0; n < 2; n++) this.fx(F.Spark, center(o.x) + (Math.random() - 0.5) * 8, center(o.y) + 3 + (Math.random() - 0.5) * 5, 160);
    if (cuts < TREE_CUTS) return;
    this.cuts.delete(o);
    this.solvePuzzle(p, 'The marked tree comes down. There is a way through the wood.');
    const felled = this.world.syncGates();
    this.applyGateChanges(felled);
    for (const f of felled) this.fx(F.Poof0, center(f.x), center(f.y), 320);
    this.shake(140, 0.004);
  }

  private pullLever(o: Obj): void {
    const w = this.world;
    const p = o.def.puzzle!;
    if ((this.leverDebounce.get(o) ?? 0) > this.clock || w.solved(p)) return;
    this.leverDebounce.set(o, this.clock + 500);
    this.sfx('lever');
    this.bounce(this.objSpr.get(o), 0.15);
    if (o.def.ambush) {
      // a wrong lever: it opens nothing, and the first pull of a turn calls up the dead
      o.on = true;
      this.refreshObjSprite(o);
      this.time.delayedCall(600, () => {
        if (w.solved(p)) return;
        o.on = false;
        this.refreshObjSprite(o);
      });
      this.sfx('wrong');
      if (this.ambushed.has(o)) {
        this.toast('The lever falls back. Nothing more comes of it.', 'info');
        return;
      }
      this.ambushed.add(o);
      if (p === 'riddle') setFlag(run(), 'brothers:woken');
      o.def.ambush.forEach((type, n) => summon(this, type, center(o.x) + [0, 18, -18, 34, -34][n % 5], center(o.y) + 20, null));
      this.sfx('rise');
      this.shake(160, 0.004);
      this.toast(o.def.text ?? 'A liar\'s lever. The dead come up to answer it.', 'bad');
      return;
    }
    if (o.def.timed) {
      w.timers[p] = o.def.timed;
      o.on = true;
      this.refreshObjSprite(o);
      this.toast(`The far gate lifts. ${o.def.timed} seconds!`, 'info');
    } else {
      if (o.def.meta) {
        const k = knowledgeOf(G.save!, this.def.id);
        if (!k.shortcuts.includes(p)) k.shortcuts.push(p);
        this.solvePuzzle(p, 'Shortcut opened. It will stay open on every future run.');
      } else if (w.ofPuzzle(p, 'bridge').length) this.solvePuzzle(p, 'The winch turns. Chains run out, and the drawbridge comes down to stay.');
      else this.solvePuzzle(p, p === 'riddle' ? 'The gate opens. Three small handprints gleam on the central lamp.' : 'Something unlocks nearby.');
    }
    this.applyGateChanges(w.syncGates());
  }

  /** A sluice wheel: every turn takes its channel from high water to low or back. */
  private turnValve(o: Obj): void {
    const w = this.world;
    const ch = o.def.channel!;
    if (this.valveT > this.clock) return;
    this.valveT = this.clock + 700;
    const low = !w.low.has(ch);
    const changed = w.setWater(ch, low);
    for (const v of w.objs) if (v.def.type === 'valve' && v.def.channel === ch) this.refreshObjSprite(v);
    this.sfx('lever');
    this.sfx('valve');
    this.shake(180, 0.003);
    this.applyTiles(changed);
    this.updateVision(true);
    this.toast(low ? 'The wheel groans. Somewhere close, water drains away.' : 'The wheel groans. The water comes back up.', 'info');
  }

  private lightBrazier(o: Obj): void {
    const w = this.world;
    const p = o.def.puzzle!;
    if (o.lit || w.solved(p)) return;
    const all = w.ofPuzzle(p, 'brazier');
    const litCount = all.filter((b) => b.lit).length;
    if (o.def.order === litCount) {
      o.lit = true;
      this.sfx(p === 'fires' ? OSSUARY_BELLS[litCount] : 'torch');
      this.refreshObjSprite(o);
      if (litCount + 1 === all.length) {
        if (p === 'fires') remember(run(), 'bells', 'Four bells rang in the temple. Nobody agrees on who rang the fifth.');
        this.solvePuzzle(p, w.ofPuzzle(p, 'hidden').length ? 'The fire catches. Stone grinds somewhere close.' : 'The fires burn steady. The vault gate opens.');
        this.applyGateChanges(w.syncGates());
      }
    } else {
      for (const b of all) {
        b.lit = false;
        this.refreshObjSprite(b);
      }
      this.sfx('wrong');
      this.toast('Wrong order. The flames gutter out.', 'bad');
    }
  }

  /** Lights a soul lamp, or feeds one that is burning. A puzzle's lamps open it when they all burn at once. */
  private kindle(o: Obj): void {
    const w = this.world;
    if (o.def.puzzle && w.solved(o.def.puzzle)) return;
    const was = o.lit;
    const solved = w.lightLamp(o);
    if (!was) {
      this.sfx('lamp');
      this.refreshObjSprite(o);
      this.fx(F.Soul, center(o.x), center(o.y) - 10, 420);
    }
    if (!solved) return;
    this.solvePuzzle(solved, w.ofPuzzle(solved, 'lamp').length > 1 ? 'The lamps burn together, and hold. Stone grinds somewhere close.' : 'The lamp takes, and holds. Stone grinds somewhere close.');
    this.applyGateChanges(w.syncGates());
  }

  /** Puts out the burning lamps within r pixels of a point. Lamps a solved puzzle keeps alight are beyond it. */
  snuffLamps(x: number, y: number, r: number): void {
    let any = false;
    for (const o of this.world.objs) {
      if (o.def.type !== 'lamp' || !o.lit || (o.def.puzzle && this.world.solved(o.def.puzzle))) continue;
      if (Math.hypot(center(o.x) - x, center(o.y) - y) > r) continue;
      o.lit = false;
      o.timer = 0;
      this.refreshObjSprite(o);
      this.fx(F.Poof0, center(o.x), center(o.y) - 8, 300);
      any = true;
    }
    if (any) this.sfx('snuff');
  }

  /** True where soul light falls: round a burning lamp, or round a hero who carries some. */
  soulLit(x: number, y: number): boolean {
    return this.world.lampLight(x, y) || this.heroes.some((h) => !h.dead && h.stats.soul > 0 && Math.hypot(h.x - x, h.y - y) < h.stats.soul);
  }

  /** True in the cold light of the Pale Lantern, where bones that fall stay down. */
  paleAt(x: number, y: number): boolean {
    return this.heroes.some((h) => !h.dead && h.stats.pale && Math.hypot(h.x - x, h.y - y) < PALE_LIGHT);
  }

  private pushBlock(o: Obj, dx: number, dy: number): void {
    const w = this.world;
    if (w.solved(o.def.puzzle ?? '')) return;
    const nx = o.x + dx;
    const ny = o.y + dy;
    const other = w.objs.find((b) => b !== o && b.x === nx && b.y === ny && !['plate', 'secret', 'spikes'].includes(b.def.type) && !(b.def.type === 'decor' && !b.def.solid));
    if (!w.walkable(nx, ny) || other || this.mons.some((m) => !m.dead && tx(m.x) === nx && tx(m.y) === ny)) return;
    o.x = nx;
    o.y = ny;
    w.refreshBlocked();
    this.sfx('push');
    const spr = this.objSpr.get(o)!;
    spr.setDepth(entDepth(center(ny)));
    this.tweens.add({ targets: spr, x: center(nx), y: center(ny), duration: 120 });
    this.heroesRetile();
  }

  /** Works every hero's tile again, after something other than their own steps changed what stands on the plates. */
  private heroesRetile(): void {
    for (const h of this.heroes) if (!h.dead) this.onHeroTile(h, tx(h.x), tx(h.y));
  }

  private findPrompt(h: Hero): void {
    const r = run();
    h.promptObj = null;
    h.promptGround = null;
    h.prompt = '';
    let best = 15;
    for (const g of r.ground) {
      const d = Math.hypot(g.x - h.x, g.y - h.y);
      if (d < best) {
        best = d;
        h.promptGround = g;
      }
    }
    if (h.promptGround) {
      h.prompt = `Take ${ITEMS[h.promptGround.item.id].name}`;
      return;
    }
    best = 23;
    for (const o of this.world.objs) {
      const t = o.def.type;
      let label = '';
      const offer = o.def.encounter && offerOf(o.def);
      if (o.def.id === 'namesake') label = 'Read the worn headstone';
      else if (o.def.id === 'ferry' && !o.open) label = 'Push the boat across';
      else if (o.def.id === 'watcher') label = 'Examine statue';
      else if (o.def.id === 'waymark') label = 'Look at the cairn';
      else if (o.def.id === 'likeness') label = 'Look at the glass figure';
      else if (!o.open && (o.def.id === 'hollow-stump' || o.def.id === 'storm-cache' || o.def.id === 'split-pine')) label = 'Search hollow wood';
      else if (!o.open && (o.def.id.startsWith('rain-cap-') || o.def.id === 'fog-offering')) label = 'Gather mushroom';
      else if (offer) {
        if (o.open) continue;
        label = h.offer === o ? offer.prompt : (t === 'shrine' ? 'Examine the blood shrine' : 'Talk to ' + offer.name);
      } else if (t === 'chest' && !o.open) label = 'Open chest';
      else if (t === 'sign') label = 'Read';
      else if (t === 'npc') label = `Talk to ${o.def.name}`;
      else if (t === 'lever' && !this.world.solved(o.def.puzzle!)) label = 'Pull lever';
      else if (t === 'brazier' && !o.lit) label = 'Light brazier';
      else if (t === 'lamp' && o.def.epilogue && this.world.solved('riddle')) label = 'Tend the lamp and read the scratches';
      else if (t === 'lamp' && !(o.def.puzzle && this.world.solved(o.def.puzzle))) label = !o.lit ? 'Light the lamp' : o.timer < (o.def.burn ?? LAMP.burn) * 1000 - 2000 ? 'Tend the lamp' : '';
      else if (t === 'shrine' && !o.open) label = 'Pray at the shrine';
      else if (t === 'pedestal' && !o.open) label = `Take ${ITEMS[o.item!].name}`;
      else if (t === 'sconce') label = `Examine ${sconceName(o)}`;
      else if (t === 'mirror') label = 'Turn the mirror';
      else if (t === 'lens') label = 'Look at the lens';
      else if (t === 'seal') label = 'Look at the seal';
      else if (t === 'glass') label = 'Look in the glass';
      else if (t === 'valve') label = this.world.low.has(o.def.channel!) ? 'Turn the wheel: raise the water' : 'Turn the wheel: lower the water';
      else if (t === 'block' && !this.world.solved(o.def.puzzle ?? '')) label = 'Send the stone back';
      else if (t === 'door' && !o.open) label = r.keys.includes(o.def.key!) ? `Unlock (${o.def.key} key)` : `Locked: needs the ${o.def.key} key`;
      else if (t === 'gate' && !o.open) label = 'Examine gate';
      else if (t === 'campfire' && o.def.index === r.checkpoint && r.campLife?.offer === 'story' && r.campLife.left) label = 'Hear the fire’s reply';
      if (!label) continue;
      const d = Math.hypot(center(o.x) - h.x, center(o.y) - h.y);
      if (d < best) {
        best = d;
        h.promptObj = o;
        h.prompt = label;
      }
    }
  }

  /** The whole party shares one favour. A visitor waits if nobody can use it yet. */
  private meetVisitor(h: Hero, d: Obj['def']): void {
    const r = run();
    const rh = this.rh(h);
    const name = d.name!;
    const errand = d.encounter;
    if (errand !== 'rescue' && errand !== 'herbs' && errand !== 'arrows') return;
    const flag = 'met:' + d.id;
    if (hasFlag(r, flag)) {
      this.say(h, name, ['Safe travels. I will take the road behind you.']);
      return;
    }
    if (!this.isSafe(h)) {
      this.toast('Lose the monsters first. The traveller will wait.', 'info', h);
      return;
    }
    if (d.encounter === 'rescue') {
      if (this.mons.some(m => !m.dead && !m.def.lurks && m.def.ai !== 'generator' && Math.hypot(m.x - center(d.x), m.y - center(d.y)) < 5 * TILE && this.world.los(d.x, d.y, tx(m.x), tx(m.y)))) {
        this.say(h, name, ['Help me clear a path. Get those monsters away from me!']);
        return;
      }
      rh.gold += 8;
      this.sfx('coin');
    } else if (d.encounter === 'herbs') {
      const heal = Math.min(6, h.stats.maxHp - rh.hp);
      if (heal <= 0) {
        this.say(h, name, ['One bandage left. Come back if you get hurt.']);
        return;
      }
      rh.hp += heal;
      this.number(h.x, h.y - 10, heal, 0x7be06a);
      this.sfx('heart');
    } else {
      const got = addArrows(rh, ARROW_PILE);
      if (!got) {
        this.say(h, name, ['Bring a bow with room for arrows. I can wait.']);
        return;
      }
      this.toast('+' + got + ' arrows', 'good', h);
      this.sfx('pickup');
    }
    setFlag(r, flag);
    remember(r, 'visitor', ERRANDS[r.mapId][errand][1]);
    this.fx(F.Sparkle, center(d.x), center(d.y) - 8, 400);
    this.say(h, name, d.lines!);
  }

  private interact(h: Hero): void {
    const r = run();
    const rh = this.rh(h);
    const g = h.promptGround;
    if (g) {
      const where = giveItem(rh, g.item);
      if (!where) {
        this.sfx('deny');
        this.toast('Your pack is full.', 'bad');
        return;
      }
      r.ground.splice(r.ground.indexOf(g), 1);
      this.groundSpr.get(g)?.destroy();
      this.groundSpr.delete(g);
      this.sfx('pickup');
      this.refreshStats();
      return;
    }
    const o = h.promptObj;
    if (!o) return;
    const d = o.def;
    if (d.id === 'namesake') return this.say(h, 'A worn headstone', [`“Here rests ${profileOf(rh).name}.” The earth below is still warm.`]);
    if (d.id === 'watcher') return this.say(h, 'The watcher', ['The stone eyes are dry. Fresh tracks circle the plinth.']);
    if (d.id === 'ferry' && !o.open) {
      setFlag(r, 'o:' + d.id);
      o.open = true;
      for (const y of ferry) this.setTile(o.x, y, T.Raft);
      o.y = 14;
      const boat = this.objSpr.get(o)!;
      this.tweens.add({ targets: boat, y: center(o.y), duration: this.still ? 0 : 550 });
      for (const hero of this.heroes) this.world.computeFlow(tx(hero.x), tx(hero.y), hero.flow);
      this.fogVersion++;
      this.updateVision(true);
      this.sfx('splash');
      this.toast('The boat draws a chain of floats behind it. A bell glints under the water to the west.', 'info', h);
      return;
    }
    if (d.id === 'waymark') return this.say(h, 'The waymark', ['Every traveller adds a stone on the way up. Hardly any are added on the way down.']);
    if (d.id === 'likeness') return this.say(h, 'The glass figure', ['Somebody stood here with their hands over their face, and the waste kept them. Deep in the glass, very small, someone looks back at you.']);
    const cap = d.id.startsWith('rain-cap-') || d.id === 'fog-offering';
    if (!o.open && (cap || d.id === 'hollow-stump' || d.id === 'storm-cache' || d.id === 'split-pine')) {
      o.open = true;
      setFlag(r, 'o:' + d.id);
      if (cap) this.objSpr.get(o)?.setVisible(false);
      this.fx(F.Sparkle, center(o.x), center(o.y), 300);
      this.sfx('coin');
      rh.gold += cap ? 1 : 6;
      this.toast(cap ? 'A golden spore! +1 gold.' : 'Six coins wrapped in dry bark.', 'good', h);
      return;
    }
    const offer = offerOf(d);
    if (offer) {
      if (o.open) return;
      if (!this.isSafe(h)) {
        this.toast('Lose the monsters first.', 'info', h);
        return;
      }
      if (h.offer !== o) {
        h.offer = o;
        this.say(h, offer.name, [offer.request + ' Interact again to accept or walk away.']);
        return;
      }
      if (!takeRoadOffer(r, rh, d)) {
        this.toast(offer.hp ? `You need more than ${offer.hp} HP.` : `You need ${-offer.gold} gold.`, 'bad', h);
        return;
      }
      h.offer = undefined;
      o.open = true;
      this.refreshObjSprite(o);
      this.refreshStats();
      this.sfx(d.encounter === 'bargain' ? 'life' : d.encounter === 'smith' ? 'pickup' : 'coin');
      this.fx(F.Sparkle, center(o.x), center(o.y) - 8, 450);
      this.toast(offer.result, 'good', h);
      return;
    }
    switch (d.type) {
      case 'campfire': {
        if (d.index !== r.checkpoint || !spendActivity(r, 'story')) break;
        const reply = r.mapId === 'map1' ? 'A little fox carried the last coal through the woods in a walnut shell. Look under the shell.'
          : r.mapId === 'map2' ? 'The ferryman took a story for the crossing. He left your fare beneath the lantern.'
          : 'The last bell rang for the keeper. Someone had already paid for the candles.';
        this.say(h, 'A voice in the embers', [reply, 'Three warm coins slip into your purse.']);
        this.rh(h).gold += 3;
        this.sfx('coin');
        break;
      }
      case 'chest': {
        if (o.open) break;
        if (d.encounter === 'hoard') {
          const quiet = this.mons.some(m => m.role === 'sleep' && !m.dead && m.doze);
          remember(r, 'wayside', quiet ? 'They still whisper when they talk about the chest they stole.' : 'Something left claw marks on the lid. The lock came away in one piece.');
        } else if (d.encounter === 'quarrel') {
          remember(r, 'wayside', 'Nobody argues about who gets the lid of the chest.');
        }
        o.open = true;
        setFlag(r, 'o:' + d.id);
        this.refreshObjSprite(o);
        this.bounce(this.objSpr.get(o));
        this.sfx('chest');
        heardChest(this, center(o.x), center(o.y));
        if (d.loot?.startsWith('key:')) {
          const key = d.loot.slice(4);
          r.keys.push(key);
          this.sfx('key');
          this.toast(`Found the ${key} key!`, 'good');
        } else {
          const cx = center(o.x);
          const cy = center(o.y);
          if (d.loot === 'chance') {
            // a chest of chance: usually little, now and then something very good
            const loot = rollChanceChest(r, G.save!, d.id);
            this.dropCoin(cx, cy + 8, loot.gold);
            if (loot.heart) this.dropHeart(cx + 8, cy + 8);
            if (loot.item) this.grantItem(h, outfit(profileOf(rh), loot.item), cx, cy + 10);
            const rarity = loot.item ? ITEMS[loot.item.id].rarity : 0;
            if (rarity >= 2) {
              this.sfx('secret');
              for (let n = 0; n < 6; n++) this.time.delayedCall(n * 70, () => this.fx(F.Sparkle, cx + (Math.random() - 0.5) * 26, cy - 4 + (Math.random() - 0.5) * 22, 450));
            }
          } else {
            const loot = rollChest(r, G.save!, d.id, (d.loot ?? 'common') as LootTier);
            this.dropCoin(cx, cy + 8, loot.gold);
            this.grantItem(h, outfit(profileOf(rh), loot.item), cx, cy + 10);
          }
        }
        break;
      }
      case 'sign':
        this.say(h, '', [d.controls ? controlSign(this.facingOf(h) ? 'facing' : 'mouse', h.keys) : d.text ?? '']);
        break;
      case 'npc':
        if (d.encounter) this.meetVisitor(h, d);
        else this.say(h, d.name ?? '', d.lines ?? []);
        break;
      case 'lever':
        this.pullLever(o);
        break;
      case 'valve':
        this.turnValve(o);
        break;
      case 'mirror':
        this.turnMirror(o);
        break;
      case 'lens':
        this.toast('A lens of glass as wide as a shield. The sun goes in at the back and comes out in one hard line.', 'info', h);
        break;
      case 'seal':
        this.toast(o.lit ? 'The seal blazes. It is warm a pace away.' : 'A disc of smoked glass in a ring of gold. It is waiting for light.', 'info', h);
        break;
      case 'glass':
        this.toast(this.mons.some((m) => !m.dead && m.glass === o) ? 'The glass shows the room, and nobody in it.' : 'You are in the glass, for now.', 'info', h);
        break;
      case 'brazier':
        this.lightBrazier(o);
        break;
      case 'lamp':
        this.kindle(o);
        if (d.epilogue && this.world.solved('riddle')) {
          const crossed = hasFlag(r, 'brothers:woken');
          this.say(h, 'Three small handprints', ['The light joins three scratches across the tombs. “We took turns being the eldest.”',
            ...(crossed ? ['Someone has scratched out “turns.”'] : [])]);
          remember(r, 'brothers', 'For a while they try to work out which brother was the eldest.');
        }
        break;
      case 'shrine':
        o.open = true;
        setFlag(r, 'o:' + d.id);
        r.lives++;
        this.refreshObjSprite(o);
        this.sfx('life');
        this.toast('A warmth settles on the party: +1 life.', 'good');
        break;
      case 'pedestal': {
        o.open = true;
        setFlag(r, 'o:' + d.id);
        this.refreshObjSprite(o);
        const def = ITEMS[o.item!];
        if (d.secret) takePrize(G.save!, this.def.id, d.secret); // a secret's prize is won once per save
        if (discoverItem(G.save!, def.id)) {
          const legend = def.rarity === 3;
          this.toast(`${legend ? 'Legendary item' : 'New item'} discovered: ${def.name}. It can now appear in chests and shops, and will be in the next starter kit offers.`, 'good');
          this.sfx(legend ? 'victory' : 'secret');
          if (legend) {
            // a legendary is found with a fanfare
            this.flash(350, 255, 233, 160);
            for (let n = 0; n < 10; n++) this.time.delayedCall(n * 70, () => this.fx(F.Sparkle, center(o.x) + (Math.random() - 0.5) * 30, center(o.y) - 6 + (Math.random() - 0.5) * 26, 500));
          }
        }
        this.grantItem(h, outfit(profileOf(rh), def.charges ? { id: def.id, charges: def.charges } : { id: def.id }), center(o.x), center(o.y) + 12);
        break;
      }
      case 'sconce':
        if (d.puzzle && !this.world.solved(d.puzzle)) {
          this.sfx('lever');
          this.solvePuzzle(d.puzzle, `The crooked ${sconceName(o)} twists in your hand. Stone grinds somewhere close.`);
          this.applyGateChanges(this.world.syncGates());
        } else this.toast(d.puzzle ? `The ${sconceName(o)} has already been turned.` : `An ordinary ${sconceName(o)}, firmly fixed.`, 'info');
        break;
      case 'block': {
        o.x = d.x;
        o.y = d.y;
        this.world.refreshBlocked();
        this.objSpr.get(o)?.setPosition(center(o.x), center(o.y));
        this.fx(F.Poof0, center(o.x), center(o.y), 250);
        this.sfx('push');
        this.heroesRetile();
        break;
      }
      case 'door':
        if (r.keys.includes(d.key!)) {
          o.open = true;
          setFlag(r, 'o:' + d.id);
          this.world.refreshBlocked();
          this.refreshObjSprite(o);
          this.sfx('door');
          this.updateVision(true);
        } else {
          this.sfx('deny');
          this.toast(`Locked. It needs the ${d.key} key.`, 'bad');
        }
        break;
      case 'gate':
        this.toast(d.meta ? 'Barred from the other side.' : d.puzzle === this.def.boss.gate ? 'Sealed until the fight is over.' : 'Heavy bars. Something nearby must open it.', 'info');
        break;
    }
  }

  /** Hands an item to a hero, or leaves it on the ground when they cannot carry it. */
  private grantItem(h: Hero, item: ItemStack, x: number, y: number): void {
    const def = ITEMS[item.id];
    const where = giveItem(this.rh(h), item);
    this.sfx('pickup');
    if (where) {
      this.toast(`Found: ${def.name}${where === 'pack' ? ' (in your pack)' : ''}`, 'good');
      this.refreshStats();
    } else {
      this.toast(`Found: ${def.name}. Your pack is full, so it lies on the ground.`, 'info');
      this.dropGround(item, x, y);
    }
  }

  dropGround(item: ItemStack, x: number, y: number): void {
    const g: GroundItem = { x, y, item };
    run().ground.push(g);
    this.addGroundSprite(g);
  }

  private addGroundSprite(g: GroundItem): void {
    const spr = this.add.image(g.x, g.y, 'icons', ITEMS[g.item.id].icon).setDepth(DEPTH.floor + 1).setScale(0.75);
    this.groundSpr.set(g, spr);
  }

  /** Call after equipment changes: recomputes derived stats and light. */
  refreshStats(): void {
    for (const h of this.heroes) {
      const rh = this.rh(h);
      // Picking up an active item can replace the fists in a previously empty slot.
      if (h.combo && (rh.slots[h.combo.slot]?.id ?? 'fists') !== h.combo.id) h.combo = undefined;
      h.stats = heroStats(G.save!, rh);
      rh.hp = Math.min(rh.hp, h.stats.maxHp);
    }
    this.updateVision(true);
  }

  private updateObjects(dt: number): void {
    const w = this.world;
    const flame = Math.floor(this.clock / 180) % 2;
    // timed gates
    let expired = false;
    for (const p of Object.keys(w.timers)) {
      if (w.timers[p] <= 0) continue;
      w.timers[p] -= dt / 1000;
      if (w.timers[p] <= 0 && !w.solved(p)) {
        expired = true;
        for (const l of w.ofPuzzle(p, 'lever')) {
          l.on = false;
          this.refreshObjSprite(l);
        }
        this.toast('The gate drops shut again.', 'bad');
      }
    }
    if (expired) this.applyGateChanges(w.syncGates((o) => !this.heroOn(o.x, o.y)));
    for (const o of w.objs) {
      const d = o.def;
      const spr = this.objSpr.get(o);
      if (d.encounter) this.itemSpr.get(o)?.setVisible(!o.open).setY(center(o.y) - 15 + Math.sin(this.clock / 320) * 1.5);
      if (d.id === 'watcher' && spr) {
        const tile = w.idx(o.x, o.y);
        const watched = this.heroes.some(h => !h.dead && h.visible[tile]);
        if (o.on && !watched) spr.setFlipX(!spr.flipX).setAngle(spr.flipX ? 8 : -8);
        o.on = watched;
      }
      if (d.type === 'campfire' && d.index! <= run().checkpoint) spr?.setFrame(O.CampfireOn0 + flame);
      else if (d.type === 'brazier' && o.lit) spr?.setFrame(O.BrazierOn0 + flame);
      else if (d.type === 'lamp' && o.lit) {
        // a lamp near its end gutters
        const low = !(d.puzzle && w.solved(d.puzzle)) && o.timer < LAMP.gutter * 1000;
        spr?.setFrame(low && Math.floor(this.clock / 70) % 3 === 0 ? O.LampOff : O.LampOn0 + flame);
      }
      else if (d.type === 'pedestal' && !o.open) {
        this.itemSpr.get(o)?.setY(center(o.y) - 7 + Math.sin(this.clock / 300) * 1.5);
        // a legendary on its pedestal sheds light
        if (o.item && ITEMS[o.item].rarity === 3 && this.world.visible[this.world.idx(o.x, o.y)] && Math.random() < dt / 260) this.fx(F.Sparkle, center(o.x) + (Math.random() - 0.5) * 16, center(o.y) - 8 + (Math.random() - 0.5) * 12, 450);
      }
      else if (d.type === 'spikes' && o.exists) {
        o.timer = (o.timer + dt) % (d.period ?? 2400);
        const up = o.timer < (d.period ?? 2400) * 0.36;
        if (up !== o.up) {
          o.up = up;
          spr?.setFrame(up ? O.SpikesUp : O.SpikesDown);
          this.sfxAt(up ? 'spikesUp' : 'spikesDown', center(o.x), center(o.y));
        }
        if (up) for (const h of this.heroes) if (!h.dead && tx(h.x) === o.x && tx(h.y) === o.y) this.hurtHero(h, h.stats.trapDmg + this.tier.trapDmg, h.x, h.y + 4, { knock: 0 });
      } else if (d.type === 'gust') {
        o.timer = (o.timer + dt) % (d.period ?? GUST.period);
        const blowing = o.timer < GUST.blow;
        if (blowing !== o.up) {
          o.up = blowing;
          if (blowing) this.sfxAt('gust', center(o.x) + ((d.w ?? 1) - 1) * 8, center(o.y) + ((d.h ?? 1) - 1) * 8);
        }
        if (blowing) this.blow(o, dt);
      } else if (d.type === 'vent' && o.exists) {
        // a gas vent breathes out a poison cloud at the start of every cycle
        const period = d.period ?? 3800;
        const before = o.timer;
        o.timer = (o.timer + dt) % period;
        const up = o.timer < period * 0.34;
        if (up !== o.up) {
          o.up = up;
          spr?.setFrame(up ? O.VentOn : O.VentOff);
          if (up) this.sfxAt('vent', center(o.x), center(o.y));
        }
        if (o.timer < before && this.heroNear(center(o.x), center(o.y), 14 * TILE)) this.addCloud(center(o.x), center(o.y), 19, period * 0.34);
      } else if (d.type === 'arrowtrap' && o.exists) {
        o.timer += dt;
        if (o.timer >= (d.period ?? 1500)) {
          o.timer -= d.period ?? 1500;
          if (this.heroNear(center(o.x), center(o.y), 14 * TILE)) {
            const [dx, dy] = [[0, 1], [-1, 0], [0, -1], [1, 0]][d.dir ?? 0];
            this.addProj(center(o.x) + dx * 12, center(o.y) + dy * 12, dx * 150, dy * 150, { frame: F.EnemyArrow, dmg: this.tier.trapDmg, life: 2000, owner: null, trap: true });
            this.sfxAt('dart', center(o.x), center(o.y));
          }
        }
      }
    }
    updateBeams(this, dt);
    updateGlasses(this, dt);
    updateGlassfolk(this, dt);
    const out = w.updateLamps(dt);
    for (const o of out) {
      this.refreshObjSprite(o);
      this.fx(F.Poof0, center(o.x), center(o.y) - 8, 300);
    }
    if (out.some((o) => this.heroNear(center(o.x), center(o.y), 10 * TILE))) this.sfx('snuff');
    this.playHeard();
    for (const [g, spr] of this.groundSpr) spr.setY(g.y + Math.sin(this.clock / 350 + g.x) * 1.2);
    // floors that are giving way
    const fell = w.updateCrumble(dt);
    if (fell.length) {
      for (const c of fell) {
        if (c.t !== w.def.tiles[c.i]) this.fx(c.t === T.Murk ? F.Splash : F.Poof0, center(c.i % w.w), center(Math.floor(c.i / w.w)), 320);
      }
      if (fell.some((c) => c.t !== w.def.tiles[c.i])) this.sfx(fell[0].t === T.Murk ? 'splash' : 'crumble');
      this.applyTiles(fell);
    }
  }

  // ------------------------------------------------------------------ clouds and whirlpools

  /** A firebolt burns through gas without losing the shot. The flash cannot light a puzzle or break a wall. */
  private igniteGas(p: Proj, h: Hero): void {
    const w = this.world;
    for (let i = this.clouds.length - 1; i >= 0; i--) {
      const c = this.clouds[i];
      if (c.t <= 0 || Math.hypot(c.x - p.x, c.y - p.y) > c.r + p.r || !w.los(tx(p.x), tx(p.y), tx(c.x), tx(c.y))) continue;
      this.clouds.splice(i, 1);
      this.sfxAt('explode', c.x, c.y);
      const ring = this.add.circle(c.x, c.y, c.r, 0xf8cb3a, 0.25).setStrokeStyle(2, 0xec7a26).setDepth(DEPTH.fx).setScale(0.3);
      this.tweens.add({ targets: ring, scale: 1, alpha: 0, duration: 250, onComplete: () => ring.destroy() });
      this.fx(F.Explosion0, c.x, c.y, 200);
      for (const m of this.mons) {
        if (m.dead || Math.hypot(m.x - c.x, m.y - c.y) > c.r + m.r || !w.los(tx(c.x), tx(c.y), tx(m.x), tx(m.y))) continue;
        damageMon(this, m, p.dmg * 0.8, 0, 0, 0, h);
      }
    }
  }

  /** Hangs a cloud of poison in the air. */
  addCloud(x: number, y: number, r: number, ms: number): void {
    this.clouds.push({ x, y, r, t: ms, puff: 0 });
  }

  /** Runs and draws what lingers in the world: poison clouds, and whirlpools of either side. */
  private updateHazards(dt: number): void {
    const w = this.world;
    // what is drawn at a point goes on this screen if its hero sees the tile, and on each guest's if theirs does
    const pens = (x: number, y: number): Phaser.GameObjects.Graphics[] => {
      const i = w.idx(tx(x), tx(y));
      const out = w.visible[i] ? [this.tele] : [];
      for (const [seat, eye] of this.netEyes) if (eye.visible[i]) out.push(this.teleNets.get(seat)!);
      return out;
    };
    // soul light: the pool round every burning lamp, and round a hero who carries some
    const soul = (x: number, y: number, r: number, k: number) => {
      for (const g of pens(x, y)) {
        g.fillStyle(0xbfe8ff, 0.07 * k);
        g.fillCircle(x, y, r);
        g.lineStyle(1, 0xcfe8ff, 0.4 * k);
        g.strokeCircle(x, y, r);
      }
    };
    for (const o of w.objs) {
      if (o.def.type !== 'lamp' || !o.lit) continue;
      const permanent = !!o.def.puzzle && w.solved(o.def.puzzle);
      const x = center(o.x), y = center(o.y);
      for (const g of pens(x, y)) vigil(g, x, y, o, permanent);
    }
    for (const h of this.heroes) {
      if (h.dead) continue;
      if (h.poisonT > 0) for (const g of pens(h.x, h.y)) drawPoison(g, h.x, h.y, this.clock + h.idx * 430, 6);
      if (!h.stats.soul) continue;
      soul(h.x, h.y, h.stats.soul, 0.7);
      // the Pale Lantern's light is cold: what walks in it walks slowly
      if (h.stats.pale) for (const m of this.mons) if (!m.dead && !m.boss && Math.hypot(m.x - h.x, m.y - h.y) < PALE_LIGHT + m.r) m.dragT = 250;
    }
    for (const c of this.clouds) {
      c.t -= dt;
      c.puff -= dt;
      const on = pens(c.x, c.y);
      for (const g of on) {
        g.fillStyle(0x7fd04a, 0.16);
        g.fillCircle(c.x, c.y, c.r);
      }
      if (c.puff <= 0) {
        c.puff = 170;
        const a = Math.random() * Math.PI * 2;
        const d = Math.random() * c.r * 0.8;
        if (on.length) this.fx(Math.random() < 0.5 ? F.Gas0 : F.Gas1, c.x + Math.cos(a) * d, c.y + Math.sin(a) * d, 520);
      }
      for (const h of this.heroes) if (!h.dead && Math.hypot(h.x - c.x, h.y - c.y) < c.r + 2) this.poisonHero(h, 3500);
    }
    this.clouds = this.clouds.filter((c) => c.t > 0);

    const swirl = (x: number, y: number, r: number, color: number, life: number) => {
      const k = Math.min(1, life / 400);
      for (const g of pens(x, y)) {
        g.fillStyle(color, 0.14 * k);
        g.fillCircle(x, y, r);
        g.lineStyle(1, color, 0.7 * k);
        for (let n = 0; n < 3; n++) {
          const rr = r * (0.35 + n * 0.3);
          const a = -this.clock / (140 + n * 60) + n * 2;
          g.beginPath();
          g.arc(x, y, rr, a, a + 2.2);
          g.strokePath();
        }
      }
    };
    for (const p of this.pools) {
      p.t -= dt;
      p.tick -= dt;
      swirl(p.x, p.y, POOL.r, 0x9fe8ff, p.t);
      const bite = p.tick <= 0;
      if (bite) p.tick = POOL.tick;
      for (const m of this.mons) {
        const d = Math.hypot(m.x - p.x, m.y - p.y);
        if (m.dead || d > POOL.r + m.r || m.def.ai === 'generator') continue;
        if (!m.boss && d > 3) {
          // dragged in and held: it wades against the pull, slowly
          const step = (Math.min(POOL.pull, d * 6) * dt) / 1000;
          const dx = ((p.x - m.x) / d) * step, dy = ((p.y - m.y) / d) * step;
          if (m.def.sea) this.moveAfloat(m, dx, dy, 4);
          else this.moveBody(m, dx, dy, 4, flies(m.def));
          m.slowT = Math.max(m.slowT, 250);
        }
        if (bite) {
          damageMon(this, m, p.dmg, 0, 0, 0, p.owner);
          if (m.dead) finish(this, m, 'crown');
        }
      }
    }
    this.pools = this.pools.filter((p) => p.t > 0);

    for (const v of this.vortices) {
      v.t -= dt;
      v.tick -= dt;
      swirl(v.x, v.y, VORTEX.r, 0xff5040, v.t);
      const bite = v.tick <= 0;
      for (const h of this.heroes) {
        const d = Math.hypot(h.x - v.x, h.y - v.y);
        if (h.dead || h.dash || h.stoneT > 0 || d > VORTEX.r) continue;
        if (d > 2) {
          const step = (VORTEX.pull * dt) / 1000;
          this.moveBody(h, ((v.x - h.x) / d) * step, ((v.y - h.y) / d) * step, HERO_R, false, true);
        }
        if (d < VORTEX.eye && bite && this.hurtHero(h, v.dmg, v.x, v.y, { knock: 0 })) v.tick = VORTEX.tick;
      }
    }
    this.vortices = this.vortices.filter((v) => v.t > 0);
  }

  // ------------------------------------------------------------------ pickups and effects

  dropCoin(x: number, y: number, value: number): void {
    const a = Math.random() * Math.PI * 2;
    const spr = this.add.image(x, y, 'fx', F.Coin0).setDepth(DEPTH.floor + 2);
    this.picks.push({ x, y, vx: Math.cos(a) * 40, vy: Math.sin(a) * 40, kind: 'coin', value, age: 0, spr });
  }

  dropHeart(x: number, y: number): void {
    const a = Math.random() * Math.PI * 2;
    const spr = this.add.image(x, y, 'fx', F.Heart).setDepth(DEPTH.floor + 2);
    this.picks.push({ x, y, vx: Math.cos(a) * 30, vy: Math.sin(a) * 30, kind: 'heart', value: 5, age: 0, spr });
  }

  dropArrows(x: number, y: number): void {
    const a = Math.random() * Math.PI * 2;
    const spr = this.add.image(x, y, 'fx', F.ArrowPile).setDepth(DEPTH.floor + 2);
    this.picks.push({ x, y, vx: Math.cos(a) * 30, vy: Math.sin(a) * 30, kind: 'arrows', value: ARROW_PILE, age: 0, spr });
  }

  private updatePickups(dt: number): void {
    const s = dt / 1000;
    for (const p of this.picks) {
      p.age += dt;
      // `h` is the nearest hero who has a use for it: they take it on touching it. `to` is the nearest of those close
      // enough to draw it in, and it flies to them. Arrows are only any use to one carrying a bow with room in the quiver.
      let h: Hero | null = null;
      let d = Infinity;
      let to: Hero | null = null;
      let toD = Infinity;
      for (const c of this.heroes) {
        const rc = this.rh(c);
        if (c.dead || (p.kind === 'arrows' && ![...rc.slots, ...rc.pack].some((st) => !!st && isBow(st) && (st.charges ?? 0) < ARROW_MAX))) continue;
        const dc = Math.hypot(c.x - p.x, c.y - p.y);
        if (dc < d) {
          d = dc;
          h = c;
        }
        if (dc < c.stats.pull && dc < toD) {
          toD = dc;
          to = c;
        }
      }
      const pulled = p.age > 250 && !!to;
      // A chest or a pot drops its loot on its own edge, inside what a pickup cannot pass. One that starts like that
      // lies still until a hero draws it in, and then comes straight out: otherwise it could only be taken from one side.
      const lodged = this.hits(p.x, p.y, 2, true);
      if (pulled) {
        p.vx = ((to!.x - p.x) / (toD || 1)) * 150;
        p.vy = ((to!.y - p.y) / (toD || 1)) * 150;
      } else if (lodged) p.vx = p.vy = 0;
      else {
        p.vx -= p.vx * Math.min(1, dt * 0.008);
        p.vy -= p.vy * Math.min(1, dt * 0.008);
      }
      const before = { x: p.x, y: p.y };
      if (lodged) {
        p.x += p.vx * s;
        p.y += p.vy * s;
      } else this.moveBody(p, p.vx * s, p.vy * s, 2, true);
      if (before.x === p.x && before.y === p.y && !pulled) p.vx = p.vy = 0;
      p.spr.setPosition(p.x, p.y - dropLift(p.age));
      if (p.kind === 'heart') p.spr.setScale(1 + 0.08 * Math.sin(this.clock / 180));
      if (p.kind === 'coin') p.spr.setFrame(Math.floor((this.clock + p.x * 7) / 160) % 2 ? F.Coin1 : F.Coin0);
      if (p.age > 250 && h && d < 9) {
        const rh = this.rh(h);
        if (p.kind === 'arrows') {
          const got = addArrows(rh, p.value);
          this.sfx('pickup');
          this.number(h.x, h.y - 10, got, 0xcfa066);
        } else if (p.kind === 'coin') {
          const v = p.value * h.stats.goldMult;
          const got = Math.floor(v) + (Math.random() < v - Math.floor(v) ? 1 : 0);
          rh.gold += got;
          this.sfx('coin');
        } else {
          const heal = p.value + h.stats.heartBonus;
          rh.hp = Math.min(h.stats.maxHp, rh.hp + heal);
          h.poisonT = 0; // a heart clears poison
          this.sfx('heart');
          this.number(h.x, h.y - 10, heal, 0x7be06a);
        }
        this.fx(F.Sparkle, p.x, p.y - 3, 260);
        p.age = 1e9;
      }
      if (p.age > 40000) p.spr.destroy();
    }
    this.picks = this.picks.filter((p) => p.age <= 40000);
  }

  // Sounds, toasts and camera effects from the game world all go through the methods below, so that a host can
  // send each one on to the guest. `only` names the hero whose screen alone should get it.

  /** True when something meant for one hero, or for everyone, belongs on this screen. */
  private mine(only?: Hero): boolean {
    return !only || only === this.me;
  }

  /** A sound from the game world. `not`: every screen but this hero's own, which has already played it. */
  sfx(name: SfxName, only?: Hero, not?: Hero): void {
    if (this.mine(only) && not !== this.me) audio.sfx(name);
    this.net?.event({ k: 'sfx', name, seat: only?.idx, not: not?.idx });
  }

  /**
   * A sound that comes from a place, such as a trap working. Each screen hears it by how far the hero it follows
   * stands from that place: quieter with distance, and not at all from out of earshot. It is played at the end of
   * the frame, so a row of spikes moving together is heard once, as the nearest of them.
   */
  sfxAt(name: SfxName, x: number, y: number): void {
    const vol = (h: Hero | null): number => (h ? Math.max(0, Math.min(1, (TRAP_EARSHOT - Math.hypot(h.x - x, h.y - y)) / (TRAP_EARSHOT - TRAP_CLOSE))) : 0);
    let was = this.heard.get(name);
    if (!was) this.heard.set(name, (was = { mine: 0, theirs: new Map() }));
    was.mine = Math.max(was.mine, vol(this.eye));
    // Each guest's listener is found afresh: the ones kept for drawing are set later in the frame, and are not there
    // yet on the first frame of an attempt.
    const standing = this.heroes.find((h) => !h.dead);
    for (const h of this.heroes) {
      if (!h.remote) continue;
      const v = vol(h.dead ? (standing ?? h) : h);
      if (v > (was.theirs.get(h.idx) ?? 0)) was.theirs.set(h.idx, v);
    }
  }

  /** Plays this frame's sounds from places on this screen, and sends each guest theirs. */
  private playHeard(): void {
    if (!this.heard.size) return;
    for (const [name, { mine, theirs }] of this.heard) {
      if (mine > 0) audio.sfx(name, { vol: mine });
      for (const [seat, v] of theirs) if (v > 0) this.net?.event({ k: 'sfx', name, seat, v: Math.round(v * 100) / 100 });
    }
    this.heard.clear();
  }

  /** A line of text across the top of the screen. */
  toast(msg: string, kind?: 'good' | 'bad' | 'info' | 'tip', only?: Hero): void {
    if (this.mine(only)) G.hooks.toast(msg, kind);
    this.net?.event({ k: 'toast', msg, kind, seat: only?.idx });
  }

  /** Shakes the camera. */
  shake(ms: number, intensity: number, only?: Hero): void {
    if (this.mine(only)) this.cameras.main.shake(ms, intensity);
    this.net?.event({ k: 'shake', ms, n: intensity, seat: only?.idx });
  }

  /** Flashes the screen a colour. */
  flash(ms: number, r: number, g: number, b: number, only?: Hero): void {
    if (this.mine(only)) this.cameras.main.flash(ms, r, g, b);
    this.net?.event({ k: 'flash', ms, r, g, b, seat: only?.idx });
  }

  /** Someone, or a sign, speaks to the hero who walked up to them. */
  private say(h: Hero, name: string, lines: string[]): void {
    if (h.remote) this.net?.event({ k: 'dialog', seat: h.idx, name, lines });
    else G.hooks.dialog(name, lines);
  }

  /** A monster says something, in a bubble over its head, to every screen. One from the same huddle takes the last one's place. */
  speak(id: number, x: number, y: number, up: number, text: string, pic: number, ms: number, pitch: number): void {
    this.showBubble(id, x, y, up, text, pic, ms, pitch);
    this.net?.event({ k: 'bubble', id, x: Math.round(x), y: Math.round(y), up: Math.round(up), text, pic, ms, pitch: Math.round(pitch * 100) / 100, at: Math.round(this.clock) });
  }

  /**
   * Whatever a huddle was saying is cut off. Every screen is told, whether or not this one still has the line up:
   * another may.
   */
  hush(id: number): void {
    this.cutBubble(id);
    this.net?.event({ k: 'hush', id, at: Math.round(this.clock) });
  }

  /**
   * This screen's own copy of a bubble. `at` is when the line was begun, on the host's clock, which a guest keeps:
   * a line is up for its own time from then, however late it reached this screen.
   */
  showBubble(id: number, x: number, y: number, up: number, text: string, pic: number, ms: number, pitch: number, at = this.clock): void {
    const born = Math.min(at, this.clock);
    this.bubbles = this.bubbles.filter((b) => b.id !== id);
    this.bubbles.push({ id, x, y, up, text, pic, born, ms, cut: -1, pitch, heard: this.clock - born > BUBBLE.late });
  }

  /** Cuts a bubble short on this screen, as of `at` on the host's clock. One that has run its time is left be. */
  cutBubble(id: number, at = this.clock): void {
    const b = this.bubbles.find((o) => o.id === id && o.cut < 0 && this.clock - o.born < o.ms);
    if (b) b.cut = Math.max(b.born, Math.min(at, this.clock));
  }

  /** Host: what is being said now, as the events that would put it on a screen that has only just joined. */
  bubbleEvents(): WorldEvent[] {
    return this.liveBubbles().flatMap((b): WorldEvent[] => [
      { k: 'bubble', id: b.id, x: Math.round(b.x), y: Math.round(b.y), up: Math.round(b.up), text: b.text, pic: b.pic, ms: b.ms, pitch: b.pitch, at: Math.round(b.born) },
      ...(b.cut >= 0 ? [{ k: 'hush' as const, id: b.id, at: Math.round(b.cut) }] : []),
    ]);
  }

  /** The bubbles still up, the ones that have run their time dropped. */
  liveBubbles(): Bubble[] {
    const now = this.clock;
    // a clock that has gone backwards is a guest's, set to the host's: what was up before it is dropped
    return (this.bubbles = this.bubbles.filter((b) => now >= b.born && (b.cut >= 0 ? now - b.cut < BUBBLE.cut : now - b.born < b.ms)));
  }

  /** A short-lived effect sprite. */
  fx(frame: F, x: number, y: number, ms: number, own?: number): void {
    const spr = this.add.image(x, y, 'fx', frame).setDepth(DEPTH.fx);
    if (own !== undefined) this.ownFx.set(spr, own);
    if (frame === F.Poof0) this.time.delayedCall(ms / 2, () => spr.active && spr.setFrame(F.Poof1));
    this.tweens.add({ targets: spr, alpha: 0, y: y - 4, duration: ms, onComplete: () => spr.destroy() });
  }

  /** A floating damage or healing number. */
  number(x: number, y: number, value: number, tint: number): void {
    const str = String(Math.max(1, Math.round(value)));
    const w = SHEETS.digits.w - 1;
    const sprs = [...str].map((ch, i) => this.add.image(x - ((str.length - 1) * w) / 2 + i * w, y, 'digits', Number(ch)).setDepth(DEPTH.top).setTint(tint));
    this.tweens.add({ targets: sprs, y: y - 12, alpha: { from: 1, to: 0 }, duration: 600, ease: 'Quad.easeOut', onComplete: () => sprs.forEach((s) => s.destroy()) });
    // it lands big and settles, so a hit is felt as well as read
    this.tweens.add({ targets: sprs, scale: { from: 1.7, to: 1 }, duration: 170, ease: 'Back.easeOut' });
  }

  /**
   * A fleck of something small thrown up from the ground: dust, a leaf, a shard of pot. It drifts `dx`, `dy` as it
   * fades, hopping `rise` pixels on the way. It is a single bright pixel, or a square `size` pixels wide, unless
   * `puff` makes it a small cloud, this many times the size of the smoke a beaten monster leaves. `local` keeps it
   * on this screen alone; `own` names a guest whose own screen has drawn it already, so it is not sent to them.
   */
  fleck(x: number, y: number, tint: number, o: { dx?: number; dy?: number; rise?: number; ms?: number; puff?: number; size?: number; grow?: number; alpha?: number; local?: boolean; own?: number } = {}): void {
    const { dx = 0, dy = 0, rise = 0, grow = 1, alpha = 1 } = o;
    const size = o.puff ?? o.size ?? 1;
    const spr = (o.puff ? this.add.image(x, y, 'fx', F.Poof1) : this.add.image(x, y, 'mote')).setTint(tint).setAlpha(alpha).setScale(size);
    // One a screen draws for itself lies at a hero's heels. One the host makes for both screens goes with the other
    // effects, which are sent to a guest only where their hero can see: under the thin fog of explored ground it
    // would give away what threw it up.
    spr.setDepth(o.local ? entDepth(y) - 0.02 : DEPTH.fx);
    if (o.local) this.localOnly.add(spr);
    if (o.own !== undefined) this.ownFx.set(spr, o.own);
    this.tweens.addCounter({
      from: 0,
      to: 1,
      duration: o.ms ?? 320,
      ease: 'Quad.easeOut',
      onUpdate: (tw) => {
        const k = tw.getValue() ?? 1;
        spr.setPosition(x + dx * k, y + dy * k - 4 * rise * k * (1 - k)).setAlpha(alpha * (1 - k * k)).setScale(size * (1 + (grow - 1) * k));
      },
      onComplete: () => spr.destroy(),
    });
  }

  /** The colour of the dust that rises from the ground at a point, if any does there. */
  dustOf(x: number, y: number): number | undefined {
    return DUST[this.world.tile(tx(x), tx(y))];
  }

  /** A quick squash that springs back, for something just opened, struck or thrown. */
  bounce(spr: Img | undefined, amount = 0.25): void {
    if (!spr?.active) return;
    spr.setScale(1 + amount, 1 - amount);
    this.tweens.add({ targets: spr, scaleX: 1, scaleY: 1, duration: 340, ease: 'Back.easeOut' });
  }

  private defeatFlash(body: Img): Img {
    // Keep it at effect depth for guest visibility. Let the weapon show through overlapping kills.
    const flash = this.add.image(body.x, body.y, body.texture.key, body.frame.name)
      .setOrigin(body.originX, body.originY).setFlipX(body.flipX).setDepth(DEPTH.fx);
    return this.def.id === 'map1' ? flash.setTintFill(0xffdf9a).setAlpha(0.62) : flash.setTintFill(0xffffff);
  }

  /**
   * A monster is beaten: its shape flashes out wide and is gone, and puffs and a few stars fly from where it stood,
   * with a last splash of whatever it was made of. One that burned to death goes up in ash and embers instead.
   */
  burst(body: Img, x: number, y: number, look: { ash?: boolean; gore?: { tints: number[]; wet: boolean } } = {}): void {
    const ghost = this.defeatFlash(body).setScale(body.scaleX, body.scaleY);
    this.tweens.add({ targets: ghost, scaleX: body.scaleX * 1.5, scaleY: body.scaleY * 0.5, alpha: 0, duration: 130, ease: 'Quad.easeOut', onComplete: () => ghost.destroy() });
    const turn = Math.random() * Math.PI * 2;
    for (let i = 0; i < 5; i++) {
      const a = turn + (i / 5) * Math.PI * 2;
      const puff = this.add.image(x, y, 'fx', F.Poof1).setDepth(DEPTH.fx).setScale(0.6).setAlpha(0.9);
      if (look.ash) puff.setTint(0x6e6c84);
      this.tweens.add({ targets: puff, x: x + Math.cos(a) * 12, y: y + Math.sin(a) * 8 - (look.ash ? 9 : 3), scale: 0.2, alpha: 0, duration: (look.ash ? 420 : 300) + Math.random() * 90, ease: 'Cubic.easeOut', onComplete: () => puff.destroy() });
    }
    if (look.ash) {
      for (let i = 0; i < 9; i++) this.fleck(x + spread(6), y + spread(4), [0xfff3a8, 0xf8cb3a, 0xec7a26, 0xcf3438][i % 4], { dx: spread(10), dy: -10 - Math.random() * 12, ms: 420 + Math.random() * 260, size: i % 3 ? 1 : 2 });
      for (let i = 0; i < 4; i++) this.stain(x + spread(6), y + 3 + spread(3), 0x1b1424, 200);
      return;
    }
    const g = look.gore;
    for (let i = 0; g && i < 8; i++) {
      const a = turn + (i / 8) * Math.PI * 2 + spread(0.3);
      const far = 6 + Math.random() * 9;
      const tint = g.tints[i % g.tints.length];
      const ms = 280 + Math.random() * 140;
      this.fleck(x, y - 2, tint, { dx: Math.cos(a) * far, dy: Math.sin(a) * far * 0.7 + 4, rise: 5 + Math.random() * 3, ms, size: i % 2 ? 1 : 2 });
      if (g.wet) this.stain(x + Math.cos(a) * far, y + 2 + Math.sin(a) * far * 0.7, tint, ms);
    }
    for (let i = 0; i < 3; i++) this.time.delayedCall(40 + i * 70, () => this.fx(F.Sparkle, x + spread(9), y - 2 + spread(6), 240));
  }

  /**
   * A monster killed by a blow is thrown `far` pixels the way the blow was going (ux, uy), and bursts where it comes
   * down. It hangs under the blow for `hold` ms first. For the eye only: the monster is already dead, and what it
   * dropped lies where it stood. It stops short of a wall.
   */
  fling(body: Img, ux: number, uy: number, far: number, hold: number, look: { ash?: boolean; gore?: { tints: number[]; wet: boolean } }): void {
    const ghost = this.defeatFlash(body).setScale(body.scaleX * 1.2, body.scaleY * 0.84);
    let d = 0;
    while (d + 2 <= far && !this.world.solid(tx(body.x + ux * (d + 5)), tx(body.y - 3 + uy * (d + 5)))) d += 2;
    const x0 = body.x;
    const y0 = body.y;
    this.tweens.addCounter({
      from: 0,
      to: 1,
      delay: hold,
      duration: 110 + d * 3,
      ease: 'Quad.easeOut',
      onUpdate: (tw) => {
        const k = tw.getValue() ?? 1;
        // it leaves the ground a little on the way
        ghost.setPosition(x0 + ux * d * k, y0 + uy * d * k - Math.sin(k * Math.PI) * 3).setAngle((ux >= 0 ? 1 : -1) * 28 * k);
      },
      onComplete: () => {
        ghost.setAngle(0).setScale(body.scaleX, body.scaleY);
        const x = ghost.x;
        const y = ghost.y - 2;
        this.burst(ghost, x, y, look);
        this.fx(F.Poof0, x, y, 350);
        ghost.destroy();
      },
    });
  }

  /** Short-lived tracks and spent arrows, cleared on a restart even mid-fade. */
  private traces = new Set<Img>();

  chipStone(x: number, y: number, angle: number): void {
    this.trace(this.add.image(x, y, 'fx', F.Furrow).setDepth(DEPTH.fx).setRotation(angle), 3200);
  }

  private trace(mark: Img, hold: number): void {
    if (this.traces.size >= 48) {
      const first = this.traces.values().next().value!;
      this.tweens.killTweensOf(first);
      first.destroy();
      this.traces.delete(first);
    }
    this.traces.add(mark);
    this.tweens.add({ targets: mark, alpha: 0, delay: hold, duration: 650, onComplete: () => {
      this.traces.delete(mark);
      mark.destroy();
    } });
  }

  /** Marks on the ground: blood, slime, soot. Each fades after a few seconds, and only so many are kept at once. */
  private stains: Img[] = [];

  /** Leaves a mark on the ground at (x, y), `after` ms from now: when the drop that makes it has landed. */
  stain(x: number, y: number, tint: number, after = 0): void {
    const world = this.world;
    const marks = this.stains;
    if (!world.walkable(tx(x), tx(y)) || FOOTING[world.tile(tx(x), tx(y))] === 'stepWater') return;
    this.time.delayedCall(after, () => {
      if (!this.loaded || this.world !== world || this.stains !== marks) return;
      const spr = this.add.image(Math.round(x), Math.round(y), 'mote').setTint(tint).setAlpha(0.8).setDepth(DEPTH.floor + 0.7).setScale(Math.random() < 0.35 ? 2 : 1, 1);
      this.stains.push(spr);
      if (this.stains.length > 70) this.stains.shift()!.destroy();
      this.tweens.add({ targets: spr, alpha: 0, delay: 4200, duration: 1600, onComplete: () => {
        const index = marks.indexOf(spr);
        if (index >= 0) marks.splice(index, 1);
        spr.destroy();
      } });
    });
  }

  /**
   * Small things each screen draws for itself wherever a hero walks: a puff of dust at their heels on dry ground, a
   * leaf or two where they brush through long grass. None of it is sent to the other screen.
   */
  private flourish(): void {
    for (const h of this.heroes) {
      let at = this.trod.get(h);
      if (!at) this.trod.set(h, (at = { x: h.x, y: h.y, wet: 0, side: 1 }));
      const x = tx(h.x), y = tx(h.y);
      const t = this.world.tile(x, y);
      const visible = !h.dead && h.spr.visible && !!this.world.visible[this.world.idx(x, y)];
      const water = FOOTING[t] === 'stepWater';
      if (visible && water && !h.dash) at.wet = 4;
      const dx = h.x - at.x, dy = h.y - at.y;
      const d = Math.hypot(dx, dy);
      // A single tile of shallows can fit entirely between two ordinary strides.
      const shallows = t === T.Puddle && this.scenery.crossing;
      if (d < (shallows ? TILE * 0.75 : DUST_STRIDE)) continue;
      at.x = h.x;
      at.y = h.y;
      // a hero set down somewhere new has not walked there, and one who is down raises nothing
      if (d > DUST_STRIDE * 2 || !visible || h.dash) {
        at.wet = 0;
        continue;
      }
      if (shallows) shallows.step(h);
      if (!water && (at.wet > 0 || FOOTING[t] === 'stepMud') && this.world.walkable(x, y)) {
        const wet = at.wet > 0;
        at.side *= -1;
        const mark = this.add.image(Math.round(h.x - at.side * 2 * dy / d), Math.round(h.y + 3 + at.side * 2 * dx / d), 'mote')
          .setRotation(Math.atan2(dy, dx)).setScale(3, 1.5).setTint(wet ? 0x132528 : 0x1b1424)
          .setAlpha(wet ? 0.2 + at.wet * 0.14 : 0.68).setDepth(DEPTH.floor + 0.6);
        this.localOnly.add(mark);
        this.trace(mark, wet ? 950 : 2200);
        if (wet) at.wet--;
      }
      if (LEAFY.has(t)) {
        for (let i = 0; i < 2; i++) this.fleck(h.x + spread(3), h.y + 2, i ? 0x86bf4e : 0xc6e066, { dx: spread(6), dy: spread(2), rise: 4 + Math.random() * 3, ms: 380, local: true });
      } else if (DUST[t] !== undefined) this.fleck(h.x + spread(1), h.y + 3, DUST[t]!, { dy: -3, ms: 340, puff: 0.3, grow: 1.9, alpha: 0.7, local: true });
    }
  }

  // ------------------------------------------------------------------ vision

  private paintFog(): void {
    if (this.loaded && this.fog) this.fog.paint(this.still, Math.max(run().checkpoint, this.litAhead));
  }

  lightRadius(h: Hero): number {
    return h.stats.light + (this.world.indoor(tx(h.x), tx(h.y)) ? 0 : this.def.coast ? 5 : 2);
  }

  /** Work out every hero's sight. The local fog draws those results once the camera settles. */
  updateVision(force: boolean): void {
    const me = this.eye;
    if (!me || !this.fog) return;
    const w = this.world;
    let repaint = false;
    for (const h of this.heroes) {
      const key = w.idx(tx(h.x), tx(h.y));
      if (!force && key === h.visionKey) continue;
      h.visionKey = key;
      w.computeVisible(tx(h.x), tx(h.y), this.lightRadius(h), h.visible);
      repaint = true; // another hero's sight can explore ground this screen shows as known
    }
    if (!repaint) {
      this.cullActors();
      return;
    }
    this.updateView();
    this.fog.observe(me.idx);
    this.fogVersion++;
    this.cullActors();
  }

  /** Monsters only show while the hero can actually see their tile. */
  private cullActors(): void {
    const w = this.world;
    for (const m of this.mons) {
      const vis = !!w.visible[w.idx(tx(m.x), tx(m.y))];
      m.spr.setVisible(vis && !m.dead);
      m.mark?.setVisible(vis);
    }
  }

  /** True when no alerted monster is close: the only time equipment may be changed. */
  isSafe(h: Hero | null = this.me): boolean {
    if (G.role === 'guest') return this.calm; // a guest has no monsters of its own to ask: the host says
    if (!h) return true;
    return !this.mons.some((m) => !m.dead && m.alerted && m.def.ai !== 'generator' && Math.hypot(m.x - h.x, m.y - h.y) < 10 * TILE);
  }

  /** Daylight framing is local to this screen and never enters the light radius calculation. */
  updateView(): void {
    const h = this.eye;
    if (!h) return;
    const zoom = viewZoom(!!G.save?.settings.wideDaylight, gradeOf(this.def), this.world.indoor(tx(h.x), tx(h.y)));
    if (this.cameras.main.zoom !== zoom) this.cameras.main.setZoom(zoom);
  }

  /** World position under the mouse. */
  mouseWorld(): { x: number; y: number } {
    return worldPoint(this.cameras.main, input.mx, input.my);
  }
}

