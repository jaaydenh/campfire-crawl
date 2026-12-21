// Shared data shapes: what gets saved, and what a run consists of.

export const GAME_TITLE = 'Campfire Crawl';
export const TILE = 16;
// The game view in game pixels. It is 384×216 unless the window has room for more of the world at a crisp scale:
// then main.ts widens it, up to MAX_VIEW. Read it where it is used, never copy it at load time.
export const BASE_VIEW_W = 384;
export const BASE_VIEW_H = 216;
export const MAX_VIEW_W = 512;
export const MAX_VIEW_H = 320;
export let VIEW_W = BASE_VIEW_W;
export let VIEW_H = BASE_VIEW_H;
export function setView(w: number, h: number): void {
  VIEW_W = Math.max(BASE_VIEW_W, Math.min(MAX_VIEW_W, w));
  VIEW_H = Math.max(BASE_VIEW_H, Math.min(MAX_VIEW_H, h));
}
export const UI_SCALE = 3; // CSS pixels per game pixel at stage scale 1
export const SAVE_VERSION = 1;
export const MAX_HEROES = 4;
export const PACK_SIZE = 6;
export const LIVES_PER_HERO = 2;

export interface ItemStack {
  id: string;
  charges?: number;
}

/**
 * How a hero is steered. 'mouse': abilities go toward the cursor. 'facing': abilities go the way the hero
 * faces (the way they last moved), with aim assist turning swings and shots toward a nearby monster.
 */
export type ControlMode = 'mouse' | 'facing';

export interface HeroLook {
  color: number;
  style: number;
  hair: number;
  skin: number;
  beard: number;
  scarf: number;
  head?: number;
  cape?: number;
  pin?: number;
  pose?: number;
}

/** A hero that persists between runs inside a save file. */
export interface HeroProfile {
  name: string;
  color: number; // outfit and HUD colour, also the original preset on older saves
  cosmetics?: Omit<HeroLook, 'color' | 'scarf'> & { scarf?: number };
  honours?: { halfway?: string[]; flawless?: boolean; reeds?: boolean; rescues?: number };
  renown: number; // meta currency: buys permanent upgrades and starter kit re-rolls
  upgrades: Record<string, number>;
  /** Starter kit chosen for the next run: 3 active slots then the passive slot. Paid for with Prowess, which is full again every run. */
  kit: (string | null)[];
  /** Achievements that each raised this hero's Prowess by one, such as 'half:map1' or 'clear:map1:1'. Missing on older saves. */
  feats?: string[];
  /** Signature items: always available for the starter kit, on top of the offer. Missing on older saves. */
  pins?: string[];
  /** How many times this hero has re-rolled the kit offer for the coming run (`at` is SaveFile.runsPlayed at the time). */
  rerolls?: { at: number; n: number };
  /** Control style of the player who owns this hero. Missing on older saves, which means 'mouse'. */
  controls?: ControlMode;
  /** Items this hero's player has been told how to use: a weapon that can be charged explains itself once. Missing on older saves. */
  hints?: string[];
}

export const controlsOf = (p: HeroProfile): ControlMode => (p.controls === 'facing' ? 'facing' : 'mouse');

export interface MapKnowledge {
  secrets: string[];
  /** Secrets whose first-time prize (the item on the pedestal) this save has taken. Later runs find the pedestal empty. */
  prizes?: string[];
  shortcuts: string[];
  bestCheckpoint: number;
  clears: number;
  /** Clears on each difficulty tier, tier 1 first. Missing on older saves, where every clear was on tier 1. */
  tierClears?: number[];
  /** Every tile any party has explored here, packed like RunState.explored. Used by the Cartographer upgrade. */
  explored?: string;
}

export interface RunHero {
  profile: number; // index into SaveFile.heroes
  hp: number;
  slots: (ItemStack | null)[]; // 3 active
  passive: ItemStack | null;
  pack: (ItemStack | null)[]; // PACK_SIZE
  gold: number;
  charmHp: number; // one-run vigor charms from merchants
  charmDmg: number; // one-run might charms from merchants or the travelling smith
  chiefFight?: 'clean' | 'hit';
  deaths: number;
  earned: number; // renown bonuses earned this run
  /** Gold handed out at the start by Pocket Change. It can be spent, but never turns into renown. */
  startGold?: number;
  /** Comeback health for the turn after a death: sits on top of max HP, soaks damage first, never heals back. */
  bonusHp?: number;
}

/** Where a hero fell. Their life is not spent yet: it comes back if a hero reaches this spot. */
export interface Fallen {
  hero: number; // index into RunState.heroes
  x: number; // world pixels
  y: number;
  /** False when the pool had no life left to wait here (co-op only): reaching the hero still gets them up. Missing means a life waits. */
  life?: boolean;
}

/** How a run is played. 'turns': one hero in the world at a time, passing the controls. 'coop': every hero in the world at once. */
export type RunMode = 'turns' | 'coop';

export interface GroundItem {
  x: number; // world pixels
  y: number;
  item: ItemStack;
}

export type CampActivity = 'sharpen' | 'study' | 'arrows' | 'tend' | 'listen' | 'story';

export interface RunState {
  /** Shared by the party until the next fire. A result means the activity has been taken. */
  campLife?: { index: number; wet: boolean; offer?: CampActivity; result?: string; left?: number; sketch?: { x: number; y: number } };
  mapId: string;
  /** Difficulty tier, 1 to 3. Missing on older saves, which means tier 1. */
  tier?: number;
  seed: number;
  /** Missing on older saves, which means 'turns'. */
  mode?: RunMode;
  heroes: RunHero[]; // in turn order
  active: number; // index into heroes: whose turn it is. It only moves on in turns; in co-op each screen follows `seatOf()`
  /** Lives the party still holds. The life of a fallen hero waiting for rescue is not counted here. */
  lives: number;
  /**
   * The heroes lying where they fell. In turns there is never more than one; in co-op, everyone who is down.
   * Read it with `fallenOf`: older saves hold a single hero, null or nothing here.
   */
  fallen?: Fallen[];
  checkpoint: number; // last checkpoint reached (0 = map start)
  /** Persistent world facts: opened chests, solved puzzles, broken pots, found secrets ... */
  flags: string[];
  /** Monsters that stay dead (killed in sections the party has completed). */
  dead: string[];
  explored: string; // base64 bitset, one bit per tile
  keys: string[]; // party key ring
  ground: GroundItem[];
  bossPhase: number;
  startedAt: number;
  secretsFound: number;
  kills: number;
  /** What the camp said at the last campfire reached (see data/camp.ts). Missing on older saves, and before the first fire. */
  remark?: { index: number; id: string; text: string };
  /** A specific event to recall once, at the next fire. */
  memory?: { id: string; text: string };
  /** The remarks this run has heard, by id, so the camp does not say the same thing twice. */
  said?: string[];
  /** How things stood when the party last broke camp: the next camp's remark is about what has happened since. Missing means the start of the run. */
  mark?: { deaths: number[]; kills: number; secrets: number; gold: number[] };
}

export interface SaveFile {
  version: number;
  created: number;
  updated: number;
  heroes: HeroProfile[];
  pool: string[]; // unlocked item ids
  /** Items discovered since the last run started: they are guaranteed a place in the next starter kit offers. */
  fresh?: string[];
  knowledge: Record<string, MapKnowledge>;
  bestiary: string[];
  mapsUnlocked: number; // highest map number available (1-based)
  /** Hidden places on the camp's map that the save has already been told about, as 'place:state': each is announced once. */
  charted?: string[];
  runsPlayed: number;
  /** The story pieces this save has heard, by id. Missing on older saves, which have heard none. */
  story?: { heard: string[] };
  run: RunState | null;
  settings: { music: number; sfx: number; musicOn: boolean; wideDaylight?: boolean };
}
