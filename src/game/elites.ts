import { MONSTERS } from '../data/monsters';
import { seeded } from '../rng';
import { spawnOn, type TierDef } from '../data/tiers';
import type { MonsterSpawn } from '../world/mapdef';
import type { Mon } from './ents';

export const ELITES = {
  armour: ['Armoured Bandit', 0xbdd6ee], alpha: ['Alpha Wolf', 0xff9863], treasure: ['Treasure Slime', 0xffdb59],
  storm: ['Stormbound Toad', 0x85efff], vampire: ['Vampiric Leech', 0xff4668], brood: ['Broodmother', 0xa0ec57],
  spectral: ['Spectral Knight', 0x6cceff], soul: ['Soulbound Skeleton', 0xb6ffed], ancient: ['Ancient Gravecaller', 0xd2a2ff],
  thunder: ['Thunderhorn', 0xffe27a], gale: ['Gale Matriarch', 0xc8f0ff], captain: ['Watch Captain', 0xff8a5c],
  royal: ['Royal Scarab', 0xffd24a], annealed: ['Annealed Shardling', 0xff9a4a], gaffer: ['Gaffer', 0x8ff0e0],
} as const;
export type Elite = keyof typeof ELITES;

const family: Record<string, Record<string, Elite>> = {
  map1: { bandit: 'armour', brute: 'armour', wolf: 'alpha', dire: 'alpha', slime: 'treasure', brood: 'treasure' },
  map2: { toad: 'storm', bloat: 'storm', leech: 'vampire', lizard: 'brood', stalker: 'brood' },
  map3: { boneknight: 'spectral', skeleton: 'soul', caller: 'ancient', prelate: 'ancient' },
  map4: { ram: 'thunder', thunderram: 'thunder', harpy: 'gale', fury: 'gale', watchman: 'captain', bulwark: 'captain' },
  map5: { scarab: 'royal', mirrorscarab: 'royal', shardling: 'annealed', prism: 'annealed', glazier: 'gaffer', master: 'gaffer' },
};

// Roll against the full spawn list before discarding defeated enemies. Reloading
// or returning from a fire cannot promote a replacement in a cleared group.
export function elitesFor(map: string, spawns: MonsterSpawn[], seed: number, tier: TierDef): Map<string, Elite> {
  const chosen = new Map<string, Elite>();
  if (tier.tier < 2) return chosen;
  const groups = new Map<number, [string, Elite][]>();
  for (const sp of spawns) {
    if (sp.role) continue;
    const type = spawnOn(sp, seed, tier);
    const kind = type && family[map]?.[type];
    if (!kind) continue;
    const pool = groups.get(sp.section) ?? [];
    pool.push([sp.id, kind]);
    groups.set(sp.section, pool);
  }
  for (const [section, pool] of groups) {
    const rng = seeded(seed, 'elite:' + map + ':' + section);
    if (rng.chance(tier.tier === 2 ? 0.35 : 0.55)) chosen.set(...rng.pick(pool));
  }
  return chosen;
}

export function promote(m: Mon, kind: Elite): void {
  const def = { ...m.def };
  m.elite = kind;
  m.def = def;
  def.name = ELITES[kind][0];
  m.maxHp = m.hp = def.hp = Math.ceil(def.hp * 1.45);
  const bonus = kind === 'treasure' ? 18 : 8;
  def.gold = [def.gold[0] + bonus, def.gold[1] + bonus];
  if (kind === 'alpha') { def.lunges = (def.lunges ?? 1) + 1; def.speed *= 1.1; }
  if (kind === 'spectral') { def.chill = true; def.speed *= 1.2; }
  if (kind === 'soul') {
    // Like a Bone Knight, this elite returns once at full health. The player
    // can still break the bones, burn them or keep them down with soul light.
    def.revives = { ...MONSTERS.boneknight.revives!, after: 2600 };
    def.desc = 'Rises once at full health. Break its bones before they knit.';
  }
  if (kind === 'ancient') def.volley = (def.volley ?? 1) + 2;
  if (kind === 'treasure') def.speed *= 1.35;
  // The pass's three: a ram that charges once more and throws further, a harpy that never breaks off, and a
  // watchman who hits harder and is on you sooner.
  if (kind === 'thunder') { def.lunges = (def.lunges ?? 1) + 1; def.shove = (def.shove ?? 190) * 1.25; }
  if (kind === 'gale') { def.speed *= 1.25; def.relentless = true; }
  if (kind === 'captain') { def.dmg += 1; def.speed *= 1.2; }
  // The waste's three: a scarab that rolls faster and cuts deeper, a shardling that walks its ring faster and whose
  // shards lie twice as long, and a glazier whose spot both lasts a quarter longer and walks faster.
  if (kind === 'royal') { def.speed *= 1.3; def.dmg += 1; }
  if (kind === 'annealed') def.speed *= 1.15; // and what it sheds lies twice as long: see glassfolk.ts
  if (kind === 'gaffer' && def.spot) def.spot = { ...def.spot, ms: def.spot.ms * 1.25 }; // it lasts longer, and it is quicker as well: see glassfolk.ts
}

export function drawElite(g: Phaser.GameObjects.Graphics, m: Mon): void {
  if (!m.elite) return;
  const color = ELITES[m.elite][1];
  const x = Math.round(m.spr.x), y = Math.round(m.spr.y) - 17;
  g.fillStyle(0x221631).fillRect(x - 5, y - 3, 11, 5);
  g.fillStyle(color).fillRect(x - 4, y, 9, 1);
  for (const dx of [-4, 0, 4]) g.fillRect(x + dx, y - 2, 1, 2);
  if (m.elite === 'armour') g.fillRect(x + m.face * 6 - 1, y + 10, 3, 8);
  if (m.elite === 'storm') g.lineStyle(1, color).lineBetween(x - 9, y + 9, x - 6, y + 5).lineBetween(x - 6, y + 5, x - 5, y + 10);
  if (m.elite === 'brood' && !m.usedTrait) for (const dx of [-5, 4]) g.fillRect(x + dx, y + 12, 3, 4);
}
