// Difficulty tiers. Every map can be played on each of them; clearing one opens the next on that map.
// All the numbers that make a tier easier or harder are in this one table.
import { seeded } from '../rng';
import type { MonsterSpawn } from '../world/mapdef';
import { GENERATOR_SPAWN, MONSTERS, type MonsterDef } from './monsters';

/**
 * The Chief. slam: a shockwave around him. leap: he jumps to where the hero stands and lands with one.
 * The Drowned Priest. pool: a whirlpool that drags the hero in. wave: a wall of water with one gap crosses the sanctum.
 * The Pale Sexton. reap: he steps out of the dark beside the hero and cuts all the way round. storm: he stands and throws bones in a turning spiral.
 * The Storm Warden. veer: his gale drops halfway through and comes back the other way. live: a line his lightning has run along stays live for a while, a fence across the hall.
 * The Silvered Regent. split: each of his discs breaks in two the first time it rebounds. turn: the seam of his hall swings a quarter turn every so often, and where he stands swings with it.
 */
export type BossMove = 'slam' | 'leap' | 'pool' | 'wave' | 'reap' | 'storm' | 'veer' | 'live' | 'echo' | 'peal' | 'split' | 'turn';

export interface TierDef {
  tier: number; // 1-based
  name: string;
  blurb: string; // one line for the camp screen
  hp: number; // multiplier on monster and boss health
  /** A further multiplier on boss health, on top of `hp`. Missing means 1; only a co-op party sets it. */
  bossHp?: number;
  dmg: number; // multiplier on monster and boss damage
  hearts: number; // multiplier on the chance that a monster drops a heart
  /** False: no dens or nests. Each one is replaced by a single monster of the kind it would hatch. */
  generators: boolean;
  hatchEvery: number; // ms between a generator's hatchlings
  hatchMax: number; // hatchlings one generator keeps alive at once
  trapDmg: number; // added to spike and arrow trap damage
  trapChance: number; // added to the chance that an optional trap is there in a run
  /** Who each boss calls in when each phase breaks: one list per break. */
  bossHelp: Record<string, string[][]>;
  /** Attacks each boss has on this tier on top of his usual ones. */
  bossMoves: Record<string, BossMove[]>;
  /** Variants met on this tier: for a monster, the variant that may stand in its place and how often (0 to 1). */
  variants: Record<string, [string, number]>;
  clearBonus: number; // renown each hero earns for clearing the map
}

/**
 * Tier 1 is tuned so that a brand-new party can just barely clear map 1 on its first run.
 * Tier 2 is about level with tier 1 of the map two further on, and tier 3 with the map four further on.
 */
export const TIERS: TierDef[] = [
  { tier: 1, name: 'Adventurer', blurb: 'Weaker monsters, more hearts, no dens or nests.', hp: 0.8, dmg: 0.75, hearts: 1.5, generators: false, hatchEvery: 5200, hatchMax: 3, trapDmg: 0, trapChance: 0, bossHelp: { chief: [['bandit', 'bandit'], []], priest: [['drowned', 'drowned'], []], sexton: [['skeleton', 'skeleton'], []], warden: [['watchman', 'watchman'], [], []], bell: [['drowned', 'crab'], []], regent: [['shardling', 'shardling'], []] }, bossMoves: { chief: [], priest: [], sexton: [], warden: [], bell: [], regent: [] }, variants: {}, clearBonus: 30 },
  { tier: 2, name: 'Veteran', blurb: 'Tougher monsters in larger packs, new kinds among them, dens and nests.', hp: 1.2, dmg: 1.25, hearts: 1, generators: true, hatchEvery: 5200, hatchMax: 3, trapDmg: 0, trapChance: 0.2, bossHelp: { chief: [['bandit', 'bandit', 'archer'], []], priest: [['drowned', 'drowned', 'shaman'], []], sexton: [['skeleton', 'skeleton', 'caller'], []], warden: [['watchman', 'watchman', 'stormcaller'], [], ['harpy', 'harpy']], bell: [['drowned', 'drowned', 'crab'], []], regent: [['shardling', 'shardling', 'glazier'], []] }, bossMoves: { chief: ['slam'], priest: ['pool'], sexton: ['reap'], warden: ['veer'], bell: ['echo'], regent: ['split'] }, variants: { slime: ['brood', 0.3], wolf: ['dire', 0.3], toad: ['bloat', 0.3], wisp: ['gravelight', 0.3], ghoul: ['rotghoul', 0.3], wraith: ['banshee', 0.3], ram: ['thunderram', 0.3], harpy: ['fury', 0.3], scarab: ['mirrorscarab', 0.3], shardling: ['prism', 0.3] }, clearBonus: 60 },
  { tier: 3, name: 'Legend', blurb: 'Deadly monsters and more new kinds, every trap armed, few hearts.', hp: 1.5, dmg: 1.6, hearts: 0.75, generators: true, hatchEvery: 4200, hatchMax: 4, trapDmg: 1, trapChance: 1, bossHelp: { chief: [['bandit', 'bandit', 'archer'], ['brute', 'marksman']], priest: [['drowned', 'drowned', 'shaman'], ['stalker', 'witch']], sexton: [['skeleton', 'skeleton', 'caller'], ['boneknight', 'prelate']], warden: [['watchman', 'watchman', 'stormcaller'], ['bulwark', 'tempest'], ['fury', 'fury']], bell: [['drowned', 'drowned', 'crab'], ['crab', 'drowned']], regent: [['shardling', 'shardling', 'glazier'], ['knight', 'master']] }, bossMoves: { chief: ['slam', 'leap'], priest: ['pool', 'wave'], sexton: ['reap', 'storm'], warden: ['veer', 'live'], bell: ['echo', 'peal'], regent: ['split', 'turn'] }, variants: { slime: ['brood', 0.45], wolf: ['dire', 0.45], archer: ['marksman', 0.4], bandit: ['brute', 0.3], toad: ['bloat', 0.45], wisp: ['gravelight', 0.45], lizard: ['stalker', 0.35], shaman: ['witch', 0.4], ghoul: ['rotghoul', 0.45], wraith: ['banshee', 0.45], skeleton: ['boneknight', 0.3], caller: ['prelate', 0.4], ram: ['thunderram', 0.45], harpy: ['fury', 0.45], watchman: ['bulwark', 0.3], stormcaller: ['tempest', 0.4], scarab: ['mirrorscarab', 0.45], shardling: ['prism', 0.45], glazier: ['master', 0.4], bearer: ['knight', 0.3] }, clearBonus: 100 },
];

export const TIER_COUNT = TIERS.length;

/** The tier with this number. Anything out of range plays as tier 1. */
export const tierDef = (tier: number | undefined): TierDef => TIERS[(tier ?? 1) - 1] ?? TIERS[0];

export const scaleHp = (hp: number, t: TierDef): number => Math.max(1, Math.round(hp * t.hp));
/** Damage never drops below 1; something harmless stays harmless. */
export const scaleDmg = (dmg: number, t: TierDef): number => (dmg > 0 ? Math.max(1, Math.round(dmg * t.dmg)) : 0);

/** A tier as it plays on a map whose monsters are tougher than the table says: the same tier with the map's multipliers folded in. */
export function tierOnMap(t: TierDef, scale: { hp: number; dmg: number }): TierDef {
  return scale.hp === 1 && scale.dmg === 1 ? t : { ...t, hp: t.hp * scale.hp, dmg: t.dmg * scale.dmg };
}

/**
 * Co-op: how much more health monsters, and bosses, have when the whole party is in the world at once, by party size.
 * Damage is not changed. Tuned for two heroes; the rows for three and four are first guesses.
 */
export const PARTY_HP: { hp: number; boss: number }[] = [
  { hp: 1, boss: 1 },
  { hp: 1.5, boss: 1.6 },
  { hp: 2, boss: 2.2 },
  { hp: 2.5, boss: 2.8 },
];

/**
 * A tier as it plays for a party of this size in the world together: the same tier with the party's multipliers folded in.
 * What a monster heals a friend for follows `hp` too, as it does across tiers, so a heal stays the same share of a health bar.
 */
export function tierForParty(t: TierDef, size: number): TierDef {
  const p = PARTY_HP[Math.max(1, Math.min(size, PARTY_HP.length)) - 1];
  return p.hp === 1 && p.boss === 1 ? t : { ...t, hp: t.hp * p.hp, bossHp: ((t.bossHp ?? 1) * p.boss) / p.hp };
}

/** The health of one phase of a boss on a tier. */
export const scaleBossHp = (hp: number, t: TierDef): number => Math.max(1, Math.round(hp * t.hp * (t.bossHp ?? 1)));

const scaled = new Map<string, MonsterDef>();
/** A monster as it is on a tier: the same creature with that tier's health and damage. */
export function tierMonster(def: MonsterDef, t: TierDef): MonsterDef {
  const key = `${def.id}:${t.hp}:${t.dmg}`;
  let m = scaled.get(key);
  if (!m) {
    m = { ...def, hp: scaleHp(def.hp, t), dmg: scaleDmg(def.dmg, t) };
    scaled.set(key, m);
  }
  return m;
}

/**
 * What stands at a spawn point in a run on a tier, or null when that monster is not there on this tier.
 * The pick among a point's options depends only on the run's seed, so it is the same after a reload.
 * On a tier without dens and nests, one of their hatchlings stands there instead.
 * On the higher tiers some monsters are replaced by their variant.
 */
export function spawnOn(sp: MonsterSpawn, seed: number, t: TierDef): string | null {
  if ((sp.minTier ?? 1) > t.tier) return null;
  let type = seeded(seed, sp.id).pick(sp.options);
  if (!t.generators && MONSTERS[type].ai === 'generator') type = GENERATOR_SPAWN[type];
  const v = t.variants[type];
  return v && seeded(seed, sp.id + ':variant').next() < v[1] ? v[0] : type;
}
