// Monster behaviour, including generators and the Bandit Chief. The Drowned Priest, the Pale Sexton, the Storm Warden and the Silvered Regent have their own files.
import { chargeContact, chargePath, drawAid, drawMark, drawOpening, drawTraps, warnCircle, warnRush, warnSwing, warnVolley } from './warnings';
import { throwBody } from './impact';
import { F, O, WOODS_SHEETS } from '../art/manifest';
import { PALETTE_HEX } from '../art/palette';
import { graveSigns } from '../art/hollow/light';
import { G, run } from '../core';
import { flies, BOSS_PHASES, GENERATOR_SPAWN, MONSTERS, type MonsterDef } from '../data/monsters';
import { drawElite, elitesFor, promote } from './elites';
import { scaleBossHp, scaleDmg, spawnOn, tierMonster } from '../data/tiers';
import { bowEquipped, hasFlag, setFlag } from '../run';
import { TILE } from '../types';
import { disposition, drawHabit, startle } from './temper';
import { TALK_BOB, chatBreak, chatFelled, chatHearing, chatLoss, chatSpot, formHuddles, gatherSpeed, updateChatter } from './chatter';
import { angDiff, exposeBoss, type Hero, type Mon } from './ents';
import { boneFrame, drawFrost, drawPoison, drawStun, flameScale } from './status';
import { activeMark, FREEZE_MS, SHATTER_BONUS, frost, shatter, soak } from './combinations';
import { finish } from './finish';
import { drawPriest, priestBreak, updatePriest } from './priest';
import { dummy } from './practice';
import { SEXTON_CDS, drawSexton, sextonBreak, updateSexton } from './sexton';
import { WARDEN_CDS, drawWarden, updateWarden, wardenBreak, wardenTurns } from './warden';
import { drawHunt, hunt, onCoast } from './harbour';
import { ringing } from './tollzone';
import { BELL_CDS, bellBreak, bellStruck, drawBell, updateBell } from './toll';
import { REGENT_CDS, drawRegent, regentBreak, regentStruck, updateRegent } from './regent';
import { echoBlow, updateReflection } from './glass';
import { drawGlassfolk, updateBurner, updateCarom, updateDazzler, updateWake } from './glassfolk';
import { DEPTH, type GameScene } from './scene';

const tx = (px: number) => Math.floor(px / TILE);
const center = (t: number) => t * TILE + TILE / 2;
const BODY = 4;

// Attack reach, in pixels (a tile is 16).
const CHARGE_SPEED = 235;
const CHARGE_TIME = 850;
const CHARGE_LOCK = 180; // ms before the Chief runs straight ahead
const LUNGE_SPEED = 250; // px per second
const LUNGE_RANGE = 39; // ground a wolf covers in one lunge
const LUNGE_FROM = 28; // a wolf crouches to lunge once the hero is this close
const HOP_MS = 360; // a slime's hop: this long moving
const HOP_REST_MS = 480; // and this long gathering itself for the next
const ARROW_SPEED = 155;
const ARROW_REACH = 195; // an archer's arrow fades after flying this far
const ARCHER_RANGE = 95; // an archer draws once the hero is this close
const ARCHER_STANDOFF = 73; // and walks closer while the hero is further than this
const WEB_SPEED = 125;
const WEB_REACH = 131; // a spider's web fades after flying this far
const SPIDER_RANGE = 64; // a spider spits once the hero is this close
const VOLLEY_SPREAD = 0.3; // radians between the arrows of a marksman's fan
const BRUTE = { from: 26, reach: 36, half: 1.3, windup: 620, recover: 800, knock: 260 }; // a heavy swing, against 20 / 27 / 1.1 / 430 / 600
const SLAM = { r: 50, wind: 800, cd: 6500, from: 42 }; // the Chief's shockwave: radius, wind-up, cooldown, and how close the hero must be
const LEAP = { r: 38, wind: 700, lock: 360, air: 380, cd: 7500, min: 60, max: 175 }; // his jump: landing radius, timings, and the range he jumps from
const BURN_EVERY = 600; // ms between ticks of burn damage
const BURN_DMG = 1; // per tick, before the hero's damage bonus
const VENOM_EVERY = 700; // the same for a monster poisoned by a dart
const BOG_DRAG = 0.6; // what wading through mire does to a monster that cannot swim
const TOAD = { range: 84, from: 100, wind: 540, lock: 240, air: 360, r: 13, rest: 950, cd: 1500 }; // a toad's leap: how far, from how far, timings, and the landing circle
const WISP = { from: 30, wind: 680, r: 27, rest: 900, cd: 1400, blink: [52, 84] }; // a wisp's flare and burst, and how far it blinks afterwards
const HEAL = { reach: 84, wind: 620, cd: 3000, under: 0.75 }; // a shaman mending an ally that is below this share of its health
const RAISE = { reach: 92, wind: 700, cd: 3600 }; // a gravecaller standing fallen bones back up
const GUARD = { half: 1.15, stagger: 800, heavy: 450 }; // a watchman's shield: how wide it covers, and how long a heavy blow on it leaves the watchman reeling
const STRIKE_OFF = 26; // how far to either side of the hero a tempest's other two bolts land
const PALE_DRAG = 0.6; // what the Pale Lantern's cold light does to a monster's walk
const PANE = { stagger: 350 }; // a bearer's pane: how long the bearer reels when it breaks

const REEL_MS = 190; // how long a struck monster leans away from the blow
const WOUNDED = 0.35; // below this share of its health a monster drips as it goes
const EMBERS = [0xfff3a8, 0xf8cb3a, 0xec7a26, 0xcf3438];

/** What flies out of a monster when it is struck, and whether that leaves a mark on the ground. */
interface Gore {
  tints: number[];
  wet: boolean;
}
const BLOOD: Gore = { tints: [0xcf3438, 0xcf3438, 0x7c1d2e], wet: true };
const GOO: Gore = { tints: [0x86bf4e, 0x5a9a42, 0xc6e066], wet: true };
const jelly = (...keys: string[]): Gore => ({ tints: keys.map(k => parseInt(PALETTE_HEX[k].slice(1), 16)), wet: true });
const WOODS_GOO: Record<string, Gore> = {
  woodsSlime: jelly('*', '~', '+'), woodsBrood: jelly('%', 'P', 'T'),
};
const ICHOR: Gore = { tints: [0xc6e066, 0x5c8048], wet: true };
const BILE: Gore = { tints: [0x70744f, 0x4d5942, 0x3c5c3e], wet: true };
const WATER: Gore = { tints: [0x5fa9ec, 0x2e6876, 0xb0e8f6], wet: true };
const BONE: Gore = { tints: [0xffffff, 0xe8e0c8, 0xb8ae94], wet: false };
const MIST: Gore = { tints: [0xbfe8ff, 0x9fd0ff, 0xc3a8f0], wet: false };
const SPARKS: Gore = { tints: [0xffffff, 0xb0e8f6, 0xfff3a8], wet: false };
const WOOD: Gore = { tints: [0xb0804c, 0x6a4028, 0xdab274], wet: false };
const STONE: Gore = { tints: [0xa3a6b8, 0x6e6c84], wet: false };
const GLASSY: Gore = { tints: [0xffffff, 0xd8f4ec, 0x9fe0d0], wet: false };
const SAND: Gore = { tints: [0xe6d3a3, 0xc7a86c, 0xfff3d0], wet: false };
/** By monster. Anything not listed bleeds. */
const GORE: Record<string, Gore> = {
  slime: GOO, brood: GOO, spider: ICHOR, nest: ICHOR, wisp: SPARKS, gravelight: SPARKS, drowned: BILE, ghoul: BILE, rotghoul: BILE,
  skeleton: BONE, boneknight: BONE, caller: BONE, prelate: BONE, wraith: MIST, banshee: MIST, shade: MIST, sexton: MIST, priest: WATER,
  den: WOOD, clutch: WOOD, coffin: WOOD, grave: STONE, urn: STONE,
  gargoyle: STONE, watchman: SPARKS, bulwark: SPARKS, warden: SPARKS, stormcaller: MIST, tempest: MIST, roost: WOOD, rack: WOOD,
  bell: SPARKS, eel: WATER, jelly: MIST, hookhand: SPARKS,
  scarab: GLASSY, mirrorscarab: GLASSY, shardling: GLASSY, prism: GLASSY, regent: GLASSY, glazier: SAND, master: SAND, bearer: SAND, knight: SAND, burrow: STONE, kiln: STONE,
};
const goreOf = (m: Mon): Gore => WOODS_GOO[m.spr.texture.key] ?? GORE[m.def.id] ?? BLOOD;
const pick = (list: number[]): number => list[Math.floor(Math.random() * list.length)];
const spread = (r: number): number => (Math.random() * 2 - 1) * r;

/**
 * True where an effect at a monster would be seen: by this screen's hero, or in co-op by the other browser's, who may
 * be fighting a monster this screen's hero cannot see.
 */
const witnessed = (s: GameScene, m: Mon): boolean => m.spr.visible || s.guestSees(s.world.idx(tx(m.x), tx(m.y)));

/**
 * What a blow knocks out of a monster: `n` drops thrown the way the blow was going (ux, uy). Blood, slime and the
 * like mark the ground where they land; bone chips, mist and splinters do not.
 */
function spray(s: GameScene, m: Mon, ux: number, uy: number, n: number): void {
  if (!witnessed(s, m) || (m.def.lurks && !m.alerted)) return;
  const g = goreOf(m);
  const a0 = Math.atan2(uy, ux);
  for (let i = 0; i < n; i++) {
    const a = a0 + spread(0.75);
    const far = 6 + Math.random() * 13;
    const dx = Math.cos(a) * far;
    const dy = Math.sin(a) * far * 0.8;
    const ms = 260 + Math.random() * 160;
    const tint = pick(g.tints);
    // it leaves the body at chest height and comes down to the ground
    s.fleck(m.x, m.y - 5, tint, { dx, dy: dy + 5, rise: 4 + Math.random() * 4, ms, size: i % 3 === 0 ? 2 : 1 });
    if (g.wet && i % 2 === 0) s.stain(m.x + dx, m.y + dy, tint, ms);
  }
}

/**
 * Holds a monster still for a moment under the blow that has just landed on it, before the knock carries it off.
 * Bosses and generators are not held: nothing stuns them either.
 */
export function jolt(m: Mon, ms: number): void {
  if (m.dead || m.boss || m.state === 'down' || m.def.ai === 'generator') return;
  if (ms >= m.stopT) m.flatten = false;
  m.stopT = Math.max(m.stopT, ms);
}

/** Takes away the flame on a monster and the light under it. */
function snuff(m: Mon): void {
  m.flame?.destroy();
  m.glow?.destroy();
  m.flame = m.glow = null;
}

/** Everything a monster is drawn with, cleared away. */
export function clearMon(m: Mon): void {
  m.spr.destroy();
  m.mark?.destroy();
  snuff(m);
}

/** A wraith goes where it likes: walls are nothing to it. It only keeps inside the map. */
function moveMon(s: GameScene, m: Mon, dx: number, dy: number, r: number, fly: boolean): boolean {
  if (m.def.rooted) return false;
  if (m.def.sea) {
    return s.moveAfloat(m, dx, dy, r);
  }
  if (!m.def.phases) return s.moveBody(m, dx, dy, r, fly);
  const w = s.world;
  m.x = Math.max(TILE * 2, Math.min((w.w - 2) * TILE, m.x + dx));
  m.y = Math.max(TILE * 2, Math.min((w.h - 2) * TILE, m.y + dy));
  return true;
}

/** True while a shade can be hurt: it stands in soul light, or a bell has stripped the dark from it. */
const bared = (s: GameScene, m: Mon): boolean => m.bareT > 0 || s.soulLit(m.x, m.y);

/** The chance that one of these is found asleep: it stays where it was put, and does not wander, until it notices someone. */
const DOZERS: Partial<Record<MonsterDef['sheet'], number>> = { bear: 1, slime: 0.5, brood: 0.5, wolf: 0.4, dire: 0.4, bat: 1 };
/**
 * The extra frames some sheets have after their first two: `blink` is added to the frame being shown to shut its
 * eyes, and `sleep` is shown while the monster dozes.
 */
const LOOKS: Partial<Record<MonsterDef['sheet'], { blink?: number; sleep?: number }>> = {
  bear: { blink: 2, sleep: 4 },
  slime: { blink: 2, sleep: 4 }, brood: { blink: 2, sleep: 4 },
  wolf: { blink: 2, sleep: 4 }, dire: { blink: 2, sleep: 4 },
  bat: { sleep: 2 },
  toad: { blink: 2 }, bloat: { blink: 2 },
};
const STARTLE_MS = 200;
/** A monster asleep notices a hero only this much of the way out: near enough that it can be seen sleeping first. */
const DOZE_HEARING = 0.6;

/**
 * The small life in a monster's drawing, laid over the frame its behaviour chose. One that dozes shows its sleeping
 * frame under a drift of z's; one that is awake blinks now and then; one that has just noticed someone gives a
 * little jump. Returns how far off the ground to draw it.
 */
function idleLook(s: GameScene, m: Mon, spr: Mon['spr'], frame: number, dt: number): number {
  const look = LOOKS[m.def.sheet];
  if (!m.alerted && m.doze && look?.sleep !== undefined) {
    spr.setFrame(look.sleep).setFlipX(false);
    m.zT -= dt;
    // only where a screen can see it: this one, or in co-op the other browser's, which is sent what its hero sees
    const tile = s.world.idx(Math.floor(m.x / TILE), Math.floor(m.y / TILE));
    if (m.zT <= 0 && (spr.visible || s.guestSees(tile))) {
      m.zT = 900 + Math.random() * 500;
      const z = s.add.image(m.x + 5, m.y - 9, 'fx', F.Zzz).setDepth(DEPTH.fx).setAlpha(0);
      s.fxHome.set(z, { x: m.x, y: m.y }); // it drifts up into the tile above, but it is the sleeper's
      s.tweens.add({ targets: z, x: m.x + 9 + Math.random() * 4, y: m.y - 22, alpha: { from: 0.9, to: 0 }, duration: 1500, ease: 'Sine.easeOut', onComplete: () => z.destroy() });
    }
    return 0;
  }
  // every few seconds, each at its own moment, and only in a pose that has a blinking frame
  if (look?.blink !== undefined && frame < 2 && (s.clock + m.seed * 97) % 3400 < 130 && !(m.def.ai === 'leaper' && frame !== 0)) spr.setFrame(frame + look.blink);
  if (m.startle > 0) return Math.sin((1 - m.startle / STARTLE_MS) * Math.PI) * 4;
  // one that has just begun to speak bobs once
  return m.talkT > 0 ? Math.sin((1 - m.talkT / TALK_BOB) * Math.PI) * 2 : 0;
}

// A map can change the artwork without changing the behaviour, poses or timing in the definition.
const monsterSheet = (s: GameScene, def: MonsterDef) => s.def.id === 'map1' ? WOODS_SHEETS[def.sheet] ?? def.sheet : def.sheet;

export function makeMon(s: GameScene, type: string, x: number, y: number, spawnId: string | null, parent: Mon | null): Mon {
  const def = tierMonster(MONSTERS[type], s.tier); // this tier's health and damage
  const gen = def.ai === 'generator';
  const spr = gen ? s.add.image(x, y, 'objects', def.frame ?? O.Den) : s.add.image(x, y, monsterSheet(s, def), 0).setOrigin(0.5, def.ai === 'boss' ? 0.72 : 0.65);
  spr.setDepth(DEPTH.ent + y / 100).setVisible(false);
  if (def.scale) spr.setScale(def.scale);
  const m: Mon = {
    spawnId, def, x, y, kx: 0, ky: 0, hp: def.hp, maxHp: def.hp, r: def.radius,
    state: 'idle', t: gen ? 1500 : 0, cd: 400 + Math.random() * 600, hitCd: 0,
    alerted: false, target: null, burnBy: null, poisonBy: null, lostT: 0, slowT: 0, stunT: 0, chain: 0, burnT: 0, burnTick: 0, poisonT: 0, poisonTick: 0, downT: 0, rose: false, bareT: 0, dragT: 0, sx: x, sy: y, aid: null, flashT: 0, stopT: 0, reelT: 0, reelX: 0, reelY: 0, dripT: 0, shedT: 0, flame: null, glow: null, face: 1, dirX: 1, dirY: 0,
    homeX: x, homeY: y, wanderT: Math.random() * 3000, wx: x, wy: y, anim: Math.random() * 1000, seed: Math.random() * 100,
    parent, children: 0, dead: false, boss: null, spr, mark: null,
    doze: Math.random() < (DOZERS[def.sheet] ?? 0), startle: 0, zT: Math.random() * 900,
    chat: null, talkT: 0, pane: def.pane,
  };
  // what flies casts a smaller shadow, further below it
  if (!gen) s.scenery.shadow(spr, def.ai === 'boss' ? 'big' : flies(def) ? 'small' : 'mid', m, def.ai === 'boss' ? 8 : flies(def) ? 8 : 4);
  return m;
}

export function spawnMonsters(s: GameScene): void {
  if (run().flags.includes('practice')) {
    for (const y of [18, 20, 22]) {
      const post = makeMon(s, 'bandit', center(20), center(y), null, null);
      dummy(s, post);
      s.mons.push(post);
    }
    return;
  }
  const r = run();
  const elites = elitesFor(r.mapId, s.world.spawns, r.seed, s.tier);
  for (const sp of s.world.spawns) {
    const type = r.dead.includes(sp.id) ? null : spawnOn(sp, r.seed, s.tier);
    if (!type) continue;
    const m = makeMon(s, type, center(sp.x), center(sp.y), sp.id, null);
    const kind = elites.get(sp.id);
    if (kind) promote(m, kind);
    m.role = sp.role;
    if (m.role) m.doze = m.role === 'sleep';
    s.mons.push(m);
  }
  if (!hasFlag(r, 'boss:dead')) {
    const b = s.def.boss;
    const m = makeMon(s, b.type, center(b.x), center(b.y), null, null);
    m.hp = m.maxHp = scaleBossHp(BOSS_PHASES[b.type][r.bossPhase], s.tier);
    m.boss = {
      phase: r.bossPhase, mode: 'idle', t: 0, ang: 0, chargeCd: 3500, throwCd: 2500, whirlCd: 4000, chain: 0, slamCd: 4500, leapCd: 6000, sx: 0, sy: 0, tx: 0, ty: 0,
      cd: b.type === 'sexton' ? SEXTON_CDS(r.bossPhase) : b.type === 'warden' ? WARDEN_CDS(r.bossPhase) : b.type === 'bell' ? BELL_CDS() : b.type === 'regent' ? REGENT_CDS() : { bolt: 1800, geyser: 3600, surge: 6000, pool: 5000, wave: 8000 }, marks: [], near: 0, wave: { side: 0, gap: 0 }, veil: 0, told: false,
    };
    s.mons.push(m);
    s.boss = m;
  }
  for (const m of s.mons) {
    if (!m.spawnId || m.role) continue;
    m.trait = disposition(r.seed, m.spawnId, m.def.id);
    if (m.trait) m.doze = false;
  }
  formHuddles(s);
}

function alert(s: GameScene, m: Mon): void {
  if (m.alerted) return;
  m.alerted = true;
  m.lostT = 0;
  if (m.elite && !m.heralded && m.hp > 0) {
    m.heralded = true;
    s.speak(-5000 - s.mons.indexOf(m), m.x, m.y, 23, m.def.name, -1, 1450, 0.85);
  }
  // what one of a huddle notices, the others it was talking with notice too: the talk stops in the middle of a word
  for (const o of chatBreak(s, m)) {
    o.target = m.target;
    alert(s, o);
  }
  if (m.state === 'idle') {
    m.state = m.def.ai === 'hopper' ? 'recover' : 'chase';
    m.t = 250;
    if (m.def.lurks) {
      // it heaves itself up out of the water before it can do anything
      m.state = 'recover';
      m.t = 620;
      // out of the water, or out of the earth
      s.fx(m.def.lurkFx ? F.Poof0 : F.Splash, m.x, m.y, 350);
      s.sfx(m.def.lurkFx ? 'rise' : 'splash');
    }
  }
  if (m.def.ai === 'generator' || m.boss) return;
  m.mark?.destroy();
  m.doze = false; // awake for good: if it loses the hero it wanders like any other, and hears as far
  startle(s, m);
  m.startle = STARTLE_MS;
  const mark = s.add.image(m.x, m.y - 14, 'fx', F.Alert).setDepth(DEPTH.top);
  s.tweens.add({ targets: mark, scale: { from: 0.2, to: 1 }, duration: 220, ease: 'Back.easeOut' });
  m.mark = mark;
  s.time.delayedCall(600, () => {
    mark.destroy();
    if (m.mark === mark) m.mark = null;
  });
}

/** True when a small body can travel the straight line without touching anything. */
function clearLine(s: GameScene, x0: number, y0: number, x1: number, y1: number, fly: boolean): boolean {
  const d = Math.hypot(x1 - x0, y1 - y0);
  if (d > 170) return false;
  const n = Math.ceil(d / 6);
  for (let i = 1; i <= n; i++) {
    if (s.hits(x0 + ((x1 - x0) * i) / n, y0 + ((y1 - y0) * i) / n, 3, fly)) return false;
  }
  return true;
}

/**
 * A monster's body hurts whoever it touches: the hero it is after, and any other standing hero it has run into
 * on the way. With one hero in the world that is the same thing. Returns true if it landed on anyone.
 */
function touchHurt(s: GameScene, m: Mon, reach: number, opts: { poison?: number; knock?: number; slow?: boolean } = {}, dmg = m.def.dmg): boolean {
  let any = false;
  for (const h of s.heroes) if (!h.dead && Math.hypot(h.x - m.x, h.y - m.y) < reach && s.hurtHero(h, dmg, m.x, m.y, opts)) any = true;
  return any;
}

/** The flow field of the hero the monster being updated is after. */
let flow: Int16Array | null = null;

/**
 * The hero a monster is after. Asleep, it watches the nearest. Awake, it keeps the hero that woke it or last hit it,
 * until that hero is down or far away; then it turns to the nearest one still standing.
 */
function targetOf(s: GameScene, m: Mon): Hero {
  const t = m.target;
  if (s.heroes.length === 1) return (m.target = s.heroes[0]);
  const aboard = m.def.sea && s.heroes.some(h => !h.dead && s.afloat(h) && Math.hypot(h.x - m.x, h.y - m.y) <= 15 * TILE);
  if (m.alerted && t && !t.dead && (!aboard || s.afloat(t)) && Math.hypot(t.x - m.x, t.y - m.y) <= 15 * TILE) return t;
  let best: Hero | null = null;
  let near = Infinity;
  for (const h of s.heroes) {
    const d = Math.hypot(h.x - m.x, h.y - m.y);
    if (h.dead || d >= near || (aboard && !s.afloat(h))) continue;
    near = d;
    best = h;
  }
  return (m.target = best ?? t ?? s.heroes[0]);
}

/** Walks toward a point: straight if the way is clear, otherwise along the flow field of the hero it is after. */
export function steer(s: GameScene, m: Mon, tgx: number, tgy: number, speed: number, dt: number, fly: boolean, useFlow: boolean): void {
  let dx = tgx - m.x;
  let dy = tgy - m.y;
  if (Math.hypot(dx, dy) < 1.5) return;
  // what swims the sound makes straight for its quarry: no flow field crosses deep water
  if (useFlow && !m.def.phases && !m.def.sea && !clearLine(s, m.x, m.y, tgx, tgy, fly)) {
    const w = s.world;
    const field = flow ?? w.flow;
    const cx = tx(m.x);
    const cy = tx(m.y);
    let best = field[w.idx(cx, cy)];
    let bx = cx;
    let by = cy;
    for (const [ox, oy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      if (!w.inside(cx + ox, cy + oy)) continue;
      const f = field[w.idx(cx + ox, cy + oy)];
      if (f < best) {
        best = f;
        bx = cx + ox;
        by = cy + oy;
      }
    }
    if (best >= 999) return; // no known route: hold position
    if (bx !== cx || by !== cy) {
      dx = center(bx) - m.x;
      dy = center(by) - m.y;
    }
  }
  const d = Math.hypot(dx, dy) || 1;
  const step = (speed * dt) / 1000;
  moveMon(s, m, (dx / d) * step, (dy / d) * step, m.boss ? 8 : BODY, fly);
  if (Math.abs(dx) > 2) m.face = dx < 0 ? -1 : 1;
}

export function summon(s: GameScene, type: string, x: number, y: number, parent: Mon | null): Mon | null {
  // find a free tile at or next to the wanted spot
  for (const [ox, oy] of [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [-1, 1], [1, -1], [-1, -1]]) {
    const cx = tx(x) + ox;
    const cy = tx(y) + oy;
    if (!s.world.walkable(cx, cy)) continue;
    const m = makeMon(s, type, center(cx), center(cy), null, parent);
    m.alerted = true;
    m.doze = false; // it arrives awake and after the party: it is never one of the sleepers
    m.state = 'chase';
    s.mons.push(m);
    s.fx(F.Poof0, m.x, m.y, 300);
    return m;
  }
  return null;
}

const unit = (v: number): number => Math.max(0, Math.min(1, v));

/**
 * How a monster's body is drawn out of true this frame, and how far off the ground: flattened for a moment by a
 * blow, drawn up as a slime hops and squashed as it lands, bunched as a wolf crouches and long as it springs.
 * Only the drawing changes: nothing here is read by the rules.
 */
function bodyShape(m: Mon, stunned: boolean): { sx: number; sy: number; lift: number } {
  let sx = 1;
  let sy = 1;
  let lift = 0;
  const ai = m.def.ai;
  if (ai === 'hopper' && m.alerted && !stunned) {
    if (m.state === 'chase') {
      const k = Math.sin((1 - unit(m.t / HOP_MS)) * Math.PI); // 0 on the ground, 1 at the top of the hop
      lift = k * 4;
      sy += k * 0.14;
      sx -= k * 0.1;
    } else {
      const k = unit((m.t - (HOP_REST_MS - 140)) / 140); // 1 as it lands, 0 once it has settled
      sy -= k * 0.22;
      sx += k * 0.2;
    }
  } else if (ai === 'lunger' && m.state === 'windup') {
    sy -= 0.14;
    sx += 0.1;
  } else if (ai === 'lunger' && m.state === 'attack') {
    sy -= 0.08;
    sx += 0.16;
  }
  const hit = unit(m.flashT / 90);
  return { sx: sx + hit * 0.2, sy: sy - hit * 0.16, lift };
}

/**
 * Hurts a monster and shoves it. `stun` is how long, in ms, the hit leaves it unable to act.
 * `by` is the hero who dealt it: their damage bonuses apply, the monster turns on them, and a kill is theirs.
 * It is null for what no hero did: a floor giving way, rising water.
 * `final`: what this kills stays dead, bones and all.
 * Returns 'through' when a shade offers no resistance to the blade, and 'turned' when a shield stops it.
 */
export function damageMon(s: GameScene, m: Mon, dmg: number, kx: number, ky: number, stun: number, by: Hero | null, final = false, effect?: 'tide' | 'frost' | 'heavy' | 'tick' | 'keen' | 'echo'): 'through' | 'turned' | void {
  if (m.dead) return;
  // fire and venom working on it are not blows, and neither is a blow landing a second time
  const blow = effect !== 'tick' && effect !== 'echo';
  // an echo is half of what already landed: what made that blow bigger is in it already
  const settled = effect === 'echo';
  if (m.def.ai === 'reflection') {
    // there is nothing there to strike
    if (Math.hypot(kx, ky) > 0.5) s.fx(F.Glint, m.x, m.y - 6, 160);
    return 'through';
  }
  // the way the blow came, before anything too heavy to shove shrugs it off
  const push = Math.hypot(kx, ky);
  const ux = push > 0.5 ? kx / push : 0;
  const uy = push > 0.5 ? ky / push : 0;
  if (m.state === 'down') {
    // the bones are broken before they can knit
    s.fx(F.Spark, m.x, m.y - 2, 150);
    kill(s, m, by);
    return;
  }
  if (m.boss) {
    if (m.boss.mode === 'break' || m.boss.mode === 'idle' || m.boss.mode === 'sink' || m.boss.mode === 'rise') {
      s.fx(F.Spark, m.x, m.y - 8, 150);
      return;
    }
    if (m.boss.veil > 0) {
      // the dark turns every blow
      s.fx(F.Soul, m.x, m.y - 10, 220);
      if (!m.boss.told) s.toast('Nothing bites on him in the dark. Draw him into the light of a soul lamp.', 'info');
      m.boss.told = true;
      return;
    }
    if (m.def.id === 'warden' && push > 0.5 && wardenTurns(s, m, ux, uy, by)) return 'turned';
    if (m.def.id === 'bell' && ringing(m.boss.mode)) dmg *= 0.2;
    if (m.boss.mode === 'stun' && !settled) dmg *= 1.5; // reeling: the Chief or the Warden off a wall, the Priest spent, the Sexton stripped of his dark
    kx *= 0.12;
    ky *= 0.12;
  }
  if (m.def.ai === 'generator' || m.def.rooted) kx = ky = 0;
  if (m.def.shade && !bared(s, m)) {
    // the blow goes through it as through smoke. It still knows who struck
    s.fx(F.Soul, m.x, m.y - 6, 220);
    s.sfx('dash');
    if (by && !by.dead) m.target = by;
    alert(s, m);
    if (by && !s.toldShade) s.toast('Your blow passes through the shade. It can only be hurt in soul light: light a lamp.', 'info', by);
    s.toldShade = true;
    return 'through';
  }
  if (push > 0.5 && effect !== 'frost' && effect !== 'tide' && paneFaces(m, ux, uy)) {
    // the blow lands on the pane it carries, and that is all it does: unless the blade is one that cuts glass
    alert(s, m);
    m.pane = effect === 'keen' ? 0 : m.pane! - 1;
    s.fx(F.Glint, m.x - ux * 6, m.y - 4 - uy * 6, 200);
    if (m.pane > 0) s.sfxAt('block', m.x, m.y);
    else {
      s.sfxAt('shatter', m.x, m.y);
      for (let i = -3; i <= 3; i++) s.fleck(m.x - ux * 6, m.y - 5 - uy * 6, GLASSY.tints[(i + 3) % 3], { dx: ux * 8 - uy * i * 4, dy: uy * 8 + ux * i * 4, rise: 6, ms: 380, size: i % 2 ? 1 : 2 });
      m.stunT = Math.max(m.stunT, PANE.stagger);
    }
    if (effect !== 'keen') {
      m.kx += kx * 0.2;
      m.ky += ky * 0.2;
      if (by && !s.toldPane && m.pane > 0) {
        s.toldPane = true;
        s.toast('The pane takes the blow. One more will break it.', 'info', by);
      }
      return 'turned';
    }
  }
  if (guarding(m) && push > 0.5 && effect !== 'frost' && effect !== 'tide' && effect !== 'keen') {
    // a watchman keeps its shield toward whoever it is after: a blow from that side is turned. Spells go round it
    const t = m.target!;
    if (angDiff(Math.atan2(-uy, -ux), Math.atan2(t.y - m.y, t.x - m.x)) < GUARD.half) {
      s.fx(F.Spark, m.x - ux * 6, m.y - 4 - uy * 6, 170);
      s.sfxAt('block', m.x, m.y);
      alert(s, m);
      m.kx += kx * 0.2;
      m.ky += ky * 0.2;
      if (effect === 'heavy') {
        // something heavy knocks the shield aside, and the next blow gets in
        m.stunT = Math.max(m.stunT, m.def.heavy ? GUARD.heavy : GUARD.stagger);
        s.fx(F.Punch, m.x - ux * 5, m.y - 5 - uy * 5, 200);
      } else if (by && !s.toldGuard) {
        s.toldGuard = true;
        s.toast('Its shield turns your blow. Strike as it swings, or stagger it with something heavy.', 'info', by);
      }
      return 'turned';
    }
  }
  if (m.def.heavy) {
    // Heavy foes resist a blow's stun and shove. Freezing fixes them in place for the full duration.
    kx *= 0.3;
    ky *= 0.3;
    stun *= 0.4;
  }
  let shattered = false;
  // Resolve combinations after immunity checks and before the usual kill rules.
  if (effect && !m.boss && m.def.ai !== 'generator') {
    if (effect === 'tide') soak(m, s.clock, m.slowT);
    // A leaping toad must finish its arc, but still gets the slow and the shatter mark.
    if (effect === 'frost' && frost(m, s.clock) && !(m.def.ai === 'leaper' && m.state === 'attack')) {
      stun = FREEZE_MS;
      // Stop the slide left over from Tidecaller as soon as the water freezes.
      m.kx = m.ky = 0;
      s.sfxAt('frost', m.x, m.y);
      for (const dx of [-5, 5]) s.fx(F.Frost, m.x + dx, m.y - 2, 560);
    }
    if (effect === 'heavy' && shatter(m, s.clock)) {
      shattered = true;
      dmg += SHATTER_BONUS;
      s.sfxAt('shatter', m.x, m.y);
      for (let i = 0; i < 8; i++) {
        const a = i * Math.PI / 4;
        s.fleck(m.x, m.y - 4, i % 2 ? 0xb0e8f6 : 0xffffff, { dx: Math.cos(a) * 14, dy: Math.sin(a) * 10, rise: 5, size: 2, ms: 310 });
      }
    }
  }
  if (by) {
    if (!settled) {
      if (m.boss || m.def.ai === 'generator') dmg *= by.stats.bigMult; // Giant Slayer
      else if (!m.alerted) dmg *= by.stats.ambushMult; // Opening Strike
    }
    if (!by.dead) m.target = by;
    // Eye of the Storm: every fourth blow that lands calls a bolt down on what it struck
    if (by.stats.stormeye && push > 0.5 && !by.dead) {
      by.stormN = (by.stormN ?? 0) + 1;
      if (by.stormN >= 4) {
        by.stormN = 0;
        s.time.delayedCall(70, () => s.stormCall(by, m));
      }
    }
  }
  if (m.elite === 'armour' && kx * m.face < -1) {
    dmg *= 0.55;
    s.fx(F.Spark, m.x + m.face * 5, m.y - 4, 170);
  }
  m.hp -= dmg;
  // only a blow rings the bell
  if (m.boss && m.def.id === 'bell' && blow) bellStruck(s, m, by);
  // and only a blow is given back, or lands a second time
  if (m.boss && m.def.id === 'regent' && blow) regentStruck(s, m, by);
  if (by && by.stats.second && blow && !by.dead) echoBlow(s, m, dmg * 0.5, by);
  if (m.elite === 'brood' && !m.usedTrait && m.hp > 0 && m.hp <= m.maxHp / 2) {
    m.usedTrait = true;
    for (const side of [-1, 1]) summon(s, 'leech', m.x + side * TILE, m.y, null);
  }
  m.flashT = 90;
  m.kx += kx;
  m.ky += ky;
  if (Math.hypot(kx, ky) > 0) m.thrownBy = by && Math.hypot(kx, ky) >= 130 ? by : undefined;
  // felled by a blow it never saw coming: the others it was talking with are a moment working out what happened
  if (m.chat && !m.alerted && m.hp <= 0) chatLoss(s, m);
  if (push > 0.5) {
    // it reels the way the blow was going, and something flies out of it. What cannot be shoved shows the blow all the same
    m.reelX = ux;
    m.reelY = uy;
    m.reelT = REEL_MS;
    m.uppercut = false;
    spray(s, m, ux, uy, Math.min(7, 2 + Math.round(dmg * 0.6)));
  }
  alert(s, m);
  // the Chief and generators shrug stuns off, as they do knockback
  if (stun > 0 && !m.boss && m.def.ai !== 'generator' && !(m.def.ai === 'leaper' && m.state === 'attack')) {
    m.stunT = Math.max(m.stunT, stun);
    if (m.state === 'attack') {
      // knocked out of a lunge: it does not carry on once the stun ends
      m.state = 'recover';
      m.t = 780;
      m.cd = 1100;
      m.chain = 0;
    }
  }
  if (m.spr.texture.key === 'practice-post') {
    m.kx = m.ky = 0;
    m.hp = m.maxHp;
  }
  s.number(m.x, m.y - 12, dmg, 0xffffff);
  if (m.hp > 0) return;
  if (m.boss && m.boss.phase < BOSS_PHASES[m.def.id].length - 1) bossBreak(s, m);
  else if (m.def.revives && !m.rose && !final && m.burnT <= 0 && !s.paleAt(m.x, m.y)) fall(s, m);
  else {
    kill(s, m, by);
    const wall = (push > 100 || m.reelT > 0) && s.hits(m.x + m.reelX * 9, m.y + m.reelY * 9, BODY, true);
    if (shattered) finish(s, m, 'ice');
    else if (wall) finish(s, m, 'wall');
    else if (effect === 'heavy' && m.burnT > 0) finish(s, m, 'ember');
  }
}

/**
 * True while a pane bearer's pane is up: it has a pane left, and it is awake and on its feet. It turns the pane to
 * whatever comes, from any side: there is no walking round it, as there is round a shield. The first blow breaks it.
 * What is neither a blow nor a shot goes past it, as it goes past a shield: the tide's wave, and the cold.
 */
export function paneFaces(m: Mon, _ux: number, _uy: number): boolean {
  return !!m.pane && m.pane > 0 && m.alerted && m.stunT <= 0 && m.state !== 'down';
}

/** True while a shield-bearer has its shield up: awake, on its feet, after somebody, and not in the middle of its own swing. */
const guarding = (m: Mon): boolean => !!m.def.guard && m.alerted && m.stunT <= 0 && m.state === 'chase' && !!m.target && !m.target.dead;

/** Where a stormcaller's bolts are about to land: where the hero stood when it began, and for a tempest one to either side. */
function strikeMarks(m: Mon): { x: number; y: number }[] {
  const out = [{ x: m.wx, y: m.wy }];
  for (let i = 1; i < (m.def.volley ?? 1); i++) {
    const side = i % 2 ? 1 : -1;
    out.push({ x: m.wx - m.dirY * STRIKE_OFF * side * Math.ceil(i / 2), y: m.wy + m.dirX * STRIKE_OFF * side * Math.ceil(i / 2) });
  }
  return out;
}

/** True of bones lying in a heap. A function, so that it can be asked again after something may have felled them. */
const isDown = (m: Mon): boolean => m.state === 'down';

/** A skeleton goes down in a heap. It is not dead: it gets up again unless the bones are struck first. */
function fall(s: GameScene, m: Mon): void {
  m.state = 'down';
  m.element = undefined;
  m.downT = m.def.revives!.after;
  m.hp = 0;
  m.kx *= 0.4;
  m.ky *= 0.4;
  m.stunT = m.poisonT = m.slowT = m.stopT = m.reelT = 0;
  m.chain = 0;
  m.aid = null;
  m.mark?.destroy();
  m.mark = null;
  s.fx(F.Poof0, m.x, m.y - 2, 260);
  s.sfx('bones');
  if (!s.toldBones) s.toast('The bones are only resting. Strike the heap before it gets up.', 'info');
  s.toldBones = true;
}

/** The heap knits itself back together, at a share of its health. */
function rise(s: GameScene, m: Mon, share: number, natural: boolean): void {
  if (natural) m.rose = true;
  m.state = 'recover';
  m.t = 650;
  m.cd = 500;
  m.downT = 0;
  m.hp = Math.max(1, Math.round(m.maxHp * share));
  m.flashT = 120;
  s.fx(F.Soul, m.x, m.y - 8, 420);
  s.sfx('rise');
}

/** A fallen skeleton: it lies still, shivers when it is about to get up, and then does. */
function updateDown(s: GameScene, m: Mon, dt: number): void {
  m.downT -= dt;
  m.flashT -= dt;
  if (Math.abs(m.kx) + Math.abs(m.ky) > 2) {
    s.moveBody(m, (m.kx * dt) / 1000, (m.ky * dt) / 1000, BODY, false);
    const damp = Math.min(1, dt * 0.012);
    m.kx -= m.kx * damp;
    m.ky -= m.ky * damp;
  }
  // A gravecaller's wind-up can bring the deadline forward. If interrupted, the bones settle back.
  let left = m.downT;
  for (const caster of s.mons) {
    if (!caster.dead && caster.def.raises && caster.state === 'windup' && caster.aid === m) left = Math.min(left, caster.t);
  }
  const soon = left < 1000;
  const spr = m.spr;
  // its own size again: the blow that felled it had flattened it
  spr.setFrame(boneFrame(left)).setFlipX(m.face < 0).setScale(m.def.scale ?? 1).setAngle(0).setDepth(DEPTH.ent + m.y / 100);
  if (m.flame) snuff(m);
  spr.setPosition(Math.round(m.x) + (soon ? Math.round(Math.sin(s.clock / 28)) : 0), Math.round(m.y));
  if (m.flashT > 0) spr.setTintFill(0xffffff);
  else if (soon && Math.floor(s.clock / 90) % 2) spr.setTint(0xbfe8ff);
  else spr.clearTint();
  if (m.downT <= 0) rise(s, m, m.def.revives!.hp, true);
}

/** The nearest heap of bones a gravecaller could raise. */
function fallenNear(s: GameScene, m: Mon): Mon | null {
  let best: Mon | null = null;
  let near = RAISE.reach;
  for (const o of s.mons) {
    if (o.dead || o.state !== 'down') continue;
    const d = Math.hypot(o.x - m.x, o.y - m.y);
    if (d < near) {
      near = d;
      best = o;
    }
  }
  return best;
}

function kill(s: GameScene, m: Mon, by: Hero | null): void {
  const r = run();
  m.dead = true;
  // Seen by either screen: this one, or in co-op the other browser's, whose hero may be fighting a monster this
  // screen's hero cannot see. Nothing bursts from one still lying under the water.
  const seen = witnessed(s, m);
  const burning = m.burnT > 0;
  snuff(m);
  // What dies of a blow is thrown the way the blow was going before it bursts; anything else bursts where it stands.
  // What burned to death goes up in ash and embers. Bosses and generators are too heavy to throw.
  const thrown = Math.hypot(m.kx, m.ky);
  const flung = seen && m.spr.texture.key !== 'fx' && thrown > 60 && !m.boss && m.def.ai !== 'generator';
  const look = { ash: burning, gore: goreOf(m) };
  if (flung) s.fling(m.spr, m.kx / thrown, m.ky / thrown, Math.min(30, 6 + thrown * 0.09), Math.min(90, 30 + thrown * 0.2), look);
  else if (seen && m.spr.texture.key !== 'fx') s.burst(m.spr, m.x, m.y - 2, look);
  m.spr.setVisible(false);
  m.mark?.destroy();
  m.mark = null;
  if (!flung) s.fx(F.Poof0, m.x, m.y - 2, 350);
  s.sfx('monsterDie');
  r.kills++;
  chatFelled(m);
  if (!G.save!.bestiary.includes(m.def.id)) G.save!.bestiary.push(m.def.id);
  if (m.parent) m.parent.children--;
  // a brood slime bursts into two of its young
  if (m.def.split) for (const side of [-1, 1]) summon(s, m.def.split, m.x + side * 7, m.y, null);
  // a bloat toad leaves its gas behind
  if (m.def.cloud) {
    s.addCloud(m.x, m.y, 22, m.def.cloud);
    s.sfx('poison');
  }
  // the kill is credited to whoever struck the blow; one that nobody struck, to the hero the monster was after
  const h: Hero | null = by ?? m.target ?? s.heroes[0] ?? null;
  // Leech Ring: every kill gives a little back
  if (h && h.stats.leech && !h.dead) {
    const rh = s.rh(h);
    if (rh.hp < h.stats.maxHp) {
      rh.hp = Math.min(h.stats.maxHp, rh.hp + 1);
      s.number(h.x, h.y - 10, 1, 0x7be06a);
    }
  }
  const hurt = h ? s.rh(h).hp < h.stats.maxHp * 0.4 : false;
  if (m.spawnId) {
    // Road encounters happen once, even if the party falls before the next fire.
    if (m.role) r.dead.push(m.spawnId);
    else s.attemptKills.push(m.spawnId);
    const cleared = s.settled.size;
    s.settle(true);
    if (s.settled.size > cleared) finish(s, m, 'last');
    const [a, b] = m.def.gold;
    s.dropCoin(m.x, m.y, a + Math.floor(Math.random() * (b - a + 1)));
  }
  if (Math.random() < (hurt ? 0.25 : 0.12) * s.tier.hearts) s.dropHeart(m.x, m.y);
  if (h && bowEquipped(s.rh(h)) && Math.random() < h.stats.arrowDrop) s.dropArrows(m.x, m.y);
  if (m.boss) {
    setFlag(r, 'boss:dead');
    s.boss = null;
    s.world.bossLocked = false;
    s.vortices = [];
    s.applyTiles(s.world.floodArena(0)); // the sanctum drains
    for (const other of s.mons) if (!other.dead && other !== m && !other.spawnId) kill(s, other, by);
    for (const p of s.projs) if (!p.owner) p.life = 0;
    for (let i = 0; i < 6; i++) s.time.delayedCall(i * 160, () => s.fx(F.Explosion0, m.x + (Math.random() - 0.5) * 30, m.y + (Math.random() - 0.5) * 30, 300));
    s.shake(900, 0.008);
    for (let i = 0; i < 8; i++) s.dropCoin(m.x, m.y, 5);
    s.time.delayedCall(2200, () => G.hooks.onBossDefeated());
  }
}

function bossBreak(s: GameScene, m: Mon): void {
  const b = m.boss!;
  b.phase++;
  run().bossPhase = b.phase;
  m.hp = m.maxHp = scaleBossHp(BOSS_PHASES[m.def.id][b.phase], s.tier);
  b.mode = 'break';
  b.t = 1700;
  if (m.def.id === 'priest') priestBreak(s, m);
  if (m.def.id === 'sexton') sextonBreak(s, m);
  if (m.def.id === 'warden') wardenBreak(s, m);
  if (m.def.id === 'bell') bellBreak(s, m);
  if (m.def.id === 'regent') regentBreak(s, m);
  b.chargeCd = 3000;
  b.throwCd = 1500;
  b.whirlCd = 2500;
  b.slamCd = 3500;
  b.leapCd = 4500;
  for (const p of s.projs) if (!p.owner) p.life = 0;
  for (const h of s.heroes) {
    const a = Math.atan2(h.y - m.y, h.x - m.x);
    h.kx = Math.cos(a) * 260;
    h.ky = Math.sin(a) * 260;
  }
  s.shake(500, 0.008);
  s.flash(200, 255, 240, 200);
  s.dropHeart(m.x + 12, m.y);
  if (m.def.id !== 'bell') s.dropHeart(m.x - 12, m.y);
  // his men arrive in the corners of the hall, the far side first
  const ar = s.def.boss.arena;
  const corners = [[ar.x0 + 2, ar.y0 + 2], [ar.x0 + 2, ar.y1 - 2], [ar.x1 - 2, ar.y0 + 2], [ar.x1 - 2, ar.y1 - 2]];
  (s.tier.bossHelp[m.def.id]?.[b.phase - 1] ?? []).forEach((type, i) => summon(s, type, center(corners[i % 4][0]), center(corners[i % 4][1]), null));
  G.hooks.onBossPhase(b.phase);
}

function updateBoss(s: GameScene, m: Mon, h: Hero, dt: number, dist: number, toHero: number, los: boolean): void {
  const b = m.boss!;
  const enraged = b.phase >= 2;
  const fast = enraged ? 0.75 : 1;
  const speed = (enraged ? 58 : 42) * (m.slowT > 0 ? 0.6 : 1);
  b.t -= dt;
  if (b.mode !== 'idle' && b.mode !== 'break') {
    b.chargeCd -= dt;
    b.throwCd -= dt;
    b.whirlCd -= dt;
    b.slamCd -= dt;
    b.leapCd -= dt;
  }
  const moves = s.tier.bossMoves.chief ?? [];
  // a shockwave around the Chief: it bursts where he stands, or where he lands
  const shock = (radius: number, dmg: number) => {
    const ring = s.add.circle(m.x, m.y, radius, 0xffb060, 0.3).setStrokeStyle(2, 0xffe0a0).setDepth(DEPTH.fx).setScale(0.25);
    s.tweens.add({ targets: ring, scale: 1, alpha: 0, duration: 300, onComplete: () => ring.destroy() });
    s.shake(260, 0.008);
    s.sfx('explode');
    s.hurtNear(m.x, m.y, radius + 4, dmg, m.x, m.y, { knock: 300 });
  };
  const throwAxes = (n: number, spread: number, base: number) => {
    for (let i = 0; i < n; i++) {
      const a = base + (n === 1 ? 0 : (i / (n - 1) - 0.5) * 2 * spread);
      s.addProj(m.x + Math.cos(a) * 10, m.y - 6 + Math.sin(a) * 10, Math.cos(a) * 118, Math.sin(a) * 118, { frame: F.Axe, dmg: scaleDmg(4, s.tier), life: 2600, owner: null, spin: 12, r: 4, tint: s.def.id === 'map1' ? 0xff8760 : undefined });
    }
    s.sfx('swing');
  };
  switch (b.mode) {
    case 'idle':
      break;
    case 'break':
    case 'recover':
    case 'stun':
      if (b.t <= 0) b.mode = 'walk';
      break;
    case 'walk':
      if (h.dead) break;
      steer(s, m, h.x, h.y, speed, dt, false, true);
      if (moves.includes('slam') && b.slamCd <= 0 && dist < SLAM.from) {
        b.mode = 'slamWind';
        b.t = SLAM.wind * fast;
        s.sfx('bossRoar');
      } else if (moves.includes('leap') && b.leapCd <= 0 && dist > LEAP.min && dist < LEAP.max && los) {
        b.mode = 'leapWind';
        b.t = LEAP.wind * fast;
        b.tx = h.x;
        b.ty = h.y;
        s.sfx('bossRoar');
      } else if (dist < 28) {
        b.mode = 'cleaveWind';
        b.t = 520 * fast;
        b.ang = toHero;
      } else if (b.chargeCd <= 0 && dist > 52 && los) {
        b.mode = 'chargeWind';
        b.t = 680 * fast;
        b.ang = toHero;
        b.chain = 0;
        s.sfx('bossRoar');
      } else if (b.phase >= 1 && b.throwCd <= 0 && dist > 40 && los) {
        b.mode = 'throwWind';
        b.t = 460 * fast;
        b.ang = toHero;
      } else if (enraged && b.whirlCd <= 0) {
        b.mode = 'whirlWind';
        b.t = 620;
      }
      break;
    case 'cleaveWind':
      if (b.t > 250) b.ang = toHero;
      if (b.t <= 0) {
        s.sfx('swing');
        const spr = s.add.image(m.x + Math.cos(b.ang) * 18, m.y - 6 + Math.sin(b.ang) * 18, 'fx', F.Slash0).setRotation(b.ang).setScale(2.2).setTint(0xffb0a0).setDepth(DEPTH.fx);
        s.tweens.add({ targets: spr, alpha: 0, duration: 180, onComplete: () => spr.destroy() });
        if (dist < 38 && angDiff(toHero, b.ang) < 1.2) s.hurtHero(h, m.def.dmg, m.x, m.y, { knock: 240 });
        b.mode = 'recover';
        b.t = 700 * fast;
      }
      break;
    case 'chargeWind':
      if (b.t > CHARGE_LOCK) b.ang = toHero;
      if (b.t <= 0) {
        b.mode = 'charge';
        b.t = CHARGE_TIME;
        s.sfx('dash');
      }
      break;
    case 'charge': {
      const step = (CHARGE_SPEED * dt) / 1000;
      const dx = Math.cos(b.ang), dy = Math.sin(b.ang);
      const x = m.x, y = m.y;
      const free = s.moveBody(m, dx * step, dy * step, 8, false);
      m.face = dx < 0 ? -1 : 1;
      b.chargeCd = 5200 * fast;
      if (!free) {
        exposeBoss(b, 1500);
        // moveBody tests the horizontal move first, then slides along the wall.
        const hit = chargeContact(s.world, x + dx * step, m.x !== x + dx * step ? y : y + dy * step);
        if (hit) s.chipStone(hit.x, hit.y, b.ang);
        for (let i = -3; i <= 3; i++) {
          s.fleck(m.x + dx * 8, m.y + dy * 8, i % 2 ? 0xcbbcae : 0x90869c,
            { dx: -dx * 9 - dy * i * 4, dy: -dy * 9 + dx * i * 4, rise: 9 - Math.abs(i), ms: 380, size: 2 });
          s.stain(m.x - dx * i * 2, m.y - dy * i * 2, 0x322938);
        }
        s.shake(250, 0.007);
        s.sfx('explode');
        s.fx(F.Spark, m.x + Math.cos(b.ang) * 10, m.y - 6 + Math.sin(b.ang) * 10, 300);
      } else if (touchHurt(s, m, 17, { knock: 280 }, m.def.dmg + 1)) {
        // the charge runs down whoever is in its way, not only the hero it was aimed at
        b.mode = 'recover';
        b.t = 500;
      } else if (b.t <= 0) {
        if (enraged && b.chain < 1) {
          b.chain++;
          b.mode = 'chargeWind';
          b.t = 420;
          b.ang = toHero;
        } else {
          b.mode = 'recover';
          b.t = 450;
        }
      }
      break;
    }
    case 'slamWind':
      if (b.t <= 0) {
        shock(SLAM.r, m.def.dmg);
        b.slamCd = SLAM.cd * fast;
        b.mode = 'recover';
        b.t = 800 * fast;
      }
      break;
    case 'leapWind':
      // the landing spot follows the hero until just before he jumps
      if (b.t > LEAP.lock && !h.dead) {
        b.tx = h.x;
        b.ty = h.y;
      }
      if (b.t <= 0) {
        // land on open ground: the spot itself, or the nearest clear one around it
        const spots = [[0, 0], ...[6, 12, 18].flatMap((d) => [[d, 0], [-d, 0], [0, d], [0, -d], [d, d], [-d, d], [d, -d], [-d, -d]])];
        const spot = spots.find(([ox, oy]) => !s.hits(b.tx + ox, b.ty + oy, 8, false));
        if (!spot) {
          b.mode = 'walk';
          b.leapCd = 2000;
          break;
        }
        b.tx += spot[0];
        b.ty += spot[1];
        b.sx = m.x;
        b.sy = m.y;
        b.mode = 'leap';
        b.t = LEAP.air;
        s.sfx('dash');
      }
      break;
    case 'leap': {
      const k = 1 - Math.max(0, b.t) / LEAP.air;
      m.x = b.sx + (b.tx - b.sx) * k;
      m.y = b.sy + (b.ty - b.sy) * k;
      m.kx = m.ky = 0;
      m.face = b.tx < b.sx ? -1 : 1;
      if (b.t <= 0) {
        shock(LEAP.r, m.def.dmg + 1);
        b.leapCd = LEAP.cd * fast;
        b.mode = 'recover';
        b.t = 750 * fast;
      }
      break;
    }
    case 'throwWind':
      b.ang = toHero;
      if (b.t <= 0) {
        throwAxes(enraged ? 5 : 3, enraged ? 0.55 : 0.32, b.ang);
        b.throwCd = 3400 * fast;
        b.mode = 'recover';
        b.t = 380;
      }
      break;
    case 'whirlWind':
      if (b.t <= 0) {
        throwAxes(10, Math.PI * 0.9, toHero);
        b.whirlCd = 5200;
        b.mode = 'recover';
        b.t = 550;
      }
      break;
  }
  const wind = b.mode === 'cleaveWind' || b.mode === 'chargeWind' || b.mode === 'throwWind' || b.mode === 'whirlWind' || b.mode === 'charge' || b.mode === 'slamWind' || b.mode === 'leapWind' || b.mode === 'leap';
  const base = b.phase * 3;
  m.spr.setFrame(wind ? base + 2 : base + (b.mode === 'walk' ? Math.floor(m.anim / 220) % 2 : 0));
  if (b.mode !== 'charge' && b.mode !== 'leap' && Math.abs(h.x - m.x) > 3) m.face = h.x < m.x ? -1 : 1;
}

/** The nearest ally a shaman could mend: wounded, close, and not a den or a boss. */
function wounded(s: GameScene, m: Mon): Mon | null {
  let best: Mon | null = null;
  let near = HEAL.reach;
  for (const o of s.mons) {
    if (o === m || o.dead || o.boss || o.state === 'down' || o.def.ai === 'generator' || !o.alerted || o.hp >= o.maxHp * HEAL.under) continue;
    const d = Math.hypot(o.x - m.x, o.y - m.y);
    if (d < near) {
      near = d;
      best = o;
    }
  }
  return best;
}

/**
 * What a monster's state shows on it beyond its tint: a flame and firelight while it burns, with embers rising,
 * and drops falling from one that is badly hurt. None of it changes a rule.
 */
function dressStatus(s: GameScene, m: Mon, dt: number, lurking: boolean): void {
  const spr = m.spr;
  const seen = witnessed(s, m) && !lurking;
  const size = (m.def.scale ?? 1) * (m.boss ? 1.6 : m.r / 5);
  if (m.burnT > 0 && !lurking) {
    const top = m.y - 6 * size;
    m.flame ??= s.add.image(m.x, top, 'fx', F.Flame0).setOrigin(0.5, 0.75);
    m.glow ??= s.add.circle(m.x, m.y, 11, 0xf8a13a, 0.16).setDepth(DEPTH.floor + 0.6);
    const beat = Math.floor((s.clock + m.seed * 37) / 90);
    // the last of it gutters
    const low = flameScale(m.burnT);
    m.flame
      .setFrame(beat % 2 ? F.Flame1 : F.Flame0)
      .setPosition(Math.round(spr.x), Math.round(top))
      .setScale(size * low * 1.15, size * low * (1.15 + 0.12 * Math.sin(s.clock / 70 + m.seed)))
      .setDepth(spr.depth + 0.001)
      .setVisible(spr.visible);
    m.glow.setPosition(m.x, m.y + 1).setRadius(11 * size).setScale(low, 0.55 * low).setFillStyle(0xf8a13a, (0.13 + 0.05 * Math.sin(s.clock / 60 + m.seed)) * low).setVisible(spr.visible);
  } else if (m.flame) snuff(m);
  m.shedT -= dt;
  if (m.shedT <= 0 && seen && m.burnT > 150) {
    m.shedT = 110 + Math.random() * 60;
    s.fleck(m.x + spread(4 * size), m.y - 5 * size - Math.random() * 5, pick(EMBERS), { dx: spread(4), dy: -9 - Math.random() * 7, ms: 380 + Math.random() * 200, size: Math.random() < 0.3 ? 2 : 1 });
  }
  // badly hurt, and it shows: drops fall from it, and mark the ground it crosses
  m.dripT -= dt;
  if (m.dripT <= 0 && m.hp < m.maxHp * WOUNDED && m.alerted && !m.boss && m.def.ai !== 'generator') {
    m.dripT = 380 + Math.random() * 320;
    if (!seen) return;
    const g = goreOf(m);
    const tint = pick(g.tints);
    const x = m.x + spread(3);
    if (g.wet) {
      s.fleck(x, m.y - 6, tint, { dy: 6, ms: 260, size: 1 });
      s.stain(x, m.y + spread(1.5), tint, 260);
    } else s.fleck(x, m.y - 6, tint, { dx: spread(4), dy: g === MIST || g === SPARKS ? -6 : 6, ms: 340, alpha: 0.8 });
  }
}

export function updateMonsters(s: GameScene, dt: number): void {
  const w = s.world;
  const sec = dt / 1000;
  updateChatter(s, dt, (m) => alert(s, m));
  for (const m of s.mons) {
    if (m.dead) continue;
    if (m.state === 'down') {
      updateDown(s, m, dt);
      continue;
    }
    if (m.def.ai === 'reflection') {
      updateReflection(s, m, dt);
      continue;
    }
    const h = targetOf(s, m);
    flow = h.flow;
    const dx = h.x - m.x;
    const dy = h.y - m.y;
    const dist = Math.hypot(dx, dy);
    if (dist > 24 * TILE && !m.alerted) continue; // far away and asleep
    m.hitCd -= dt;
    m.slowT -= dt;
    m.stunT -= dt;
    m.bareT -= dt;
    m.dragT -= dt;
    m.startle -= dt;
    m.talkT -= dt;
    if (m.stopT > 0) {
      // Held under the blow that has just landed: white, flat and shaking, a little way along the blow. Its stun
      // runs on meanwhile, and the knock carries it off when this lets go.
      m.stopT -= dt;
      const shake = Math.floor(s.clock / 28) % 2 ? 1 : -1;
      m.spr.setPosition(Math.round(m.x + m.reelX * 2) - m.reelY * shake, Math.round(m.y + m.reelY * 2) + m.reelX * shake).setTintFill(0xffffff);
      if (m.spr.texture.key === monsterSheet(s, m.def)) m.spr.setScale((m.def.scale ?? 1) * (m.flatten ? 1.34 : 1.22), (m.def.scale ?? 1) * (m.flatten ? 0.68 : 0.82));
      continue;
    }
    m.flashT -= dt;
    m.reelT -= dt;
    if (m.burnT > 0) {
      // set alight by a burning blade: a little damage every tick until it burns out. The tick comes before the fire
      // runs down, so one that lands as the fire goes out still finds its monster burning: it dies in ash, and bones
      // it fells stay down
      m.burnTick -= dt;
      if (m.burnTick <= 0) {
        m.burnTick = BURN_EVERY;
        damageMon(s, m, BURN_DMG * (m.burnBy?.stats.dmgMult ?? 1), 0, 0, 0, m.burnBy, false, 'tick');
        s.sfxAt('sizzle', m.x, m.y);
        if (m.dead || isDown(m)) continue; // beaten, or bones laid out in a heap: the heap is drawn from the next frame
      }
      m.burnT -= dt;
      if (m.burnT <= 0 && witnessed(s, m)) {
        // it burns out in a breath of smoke
        for (let i = 0; i < 3; i++) s.fleck(m.x + spread(4), m.y - 7, 0x45405a, { dx: spread(4), dy: -9 - Math.random() * 5, ms: 480 + Math.random() * 160, puff: 0.35, grow: 1.9, alpha: 0.6 });
      }
    }
    if (m.poisonT > 0) {
      m.poisonT -= dt;
      m.poisonTick -= dt;
      if (m.poisonTick <= 0) {
        m.poisonTick = VENOM_EVERY;
        damageMon(s, m, m.poisonBy?.stats.dmgMult ?? 1, 0, 0, 0, m.poisonBy, false, 'tick');
        if (m.spr.visible) s.fx(F.Poison, m.x + (Math.random() - 0.5) * 6, m.y - 9, 300);
        if (m.dead || isDown(m)) continue;
      }
    }
    let stunned = m.stunT > 0;
    if (!stunned) {
      m.cd -= dt; // the attack cooldown waits out a stun, as the state timer does
      m.anim += dt;
    }
    const ai = m.def.ai;
    const fly = flies(m.def);
    const airborne = ai === 'leaper' && m.state === 'attack';
    if (Math.abs(m.kx) + Math.abs(m.ky) > 2 && !airborne) {
      if (fly || !throwBody(s, m, sec, BODY, damageMon)) moveMon(s, m, m.kx * sec, m.ky * sec, m.boss ? 8 : BODY, fly);
      if (m.dead || isDown(m)) continue;
      stunned = m.stunT > 0;
      const damp = Math.min(1, dt * 0.012);
      m.kx -= m.kx * damp;
      m.ky -= m.ky * damp;
    }
    const toHero = Math.atan2(dy, dx);
    const los = dist < 15 * TILE && w.los(tx(m.x), tx(m.y), tx(h.x), tx(h.y));
    // one that is talking hears less far than it would alone, as a sleeper does
    // A quiet approach from the far side of the hoard can leave its keeper asleep.
    const sleepy = m.doze || (m.trait === 'sleepy' && !m.surprised);
    const hears = m.chat ? chatHearing(m) : m.doze && m.role === 'sleep' ? 1.6 * TILE
      : m.def.aggro * TILE * (sleepy ? DOZE_HEARING : 1);
    if (!m.alerted && !h.dead && !m.boss && dist < hears && los) alert(s, m);
    if (m.alerted && !m.boss) {
      if (dist > 15 * TILE || h.dead) {
        m.lostT += dt;
        if (m.lostT > 3000 || h.dead) {
          m.alerted = false;
          m.state = 'idle';
        }
      } else m.lostT = 0;
    }
    const slow = m.slowT > 0 ? 0.3 : 1;
    const inBog = w.bog(tx(m.x), tx(m.y));
    // mire drags at whatever cannot swim; a leech is only quick in the water, and slow on dry ground
    const dry = !inBog && !w.deep(tx(m.x), tx(m.y));
    const speed = m.def.speed * slow * (inBog && !fly && !m.def.swims ? BOG_DRAG : 1) * (dry && m.def.land ? m.def.land : 1) * (m.dragT > 0 ? PALE_DRAG : 1);
    let mending = false;
    let windup = false;
    let rolling = false;

    if (stunned) {
      // does nothing: its state timer waits too, so a wind-up picks up where it stopped
    } else if (m.boss) {
      if (m.def.id === 'priest') updatePriest(s, m, h, dt, dist, toHero, los);
      else if (m.def.id === 'sexton') updateSexton(s, m, h, dt, dist, toHero, los);
      else if (m.def.id === 'warden') updateWarden(s, m, h, dt, dist, toHero, los);
      else if (m.def.id === 'bell') updateBell(s, m, h, dt);
      else if (m.def.id === 'regent') updateRegent(s, m, h, dt, dist, toHero, los);
      else updateBoss(s, m, h, dt, dist, toHero, los);
    } else if (ai === 'generator') {
      if (m.alerted) {
        m.t -= dt;
        if (m.t <= 0 && m.children < s.tier.hatchMax) {
          if (summon(s, GENERATOR_SPAWN[m.def.id], m.x, m.y + TILE, m)) m.children++;
          m.t = s.tier.hatchEvery;
        }
      }
    } else if (!m.alerted && m.def.lurks) {
      // lies under the surface until the hero is close
    } else if (!m.alerted && m.chat) {
      // it walks over to the others it talks with, and stands with them
      const at = chatSpot(m);
      steer(s, m, at.x, at.y, gatherSpeed(m), dt, fly, false);
    } else if (!m.alerted) {
      // idle: drift around home
      m.wanderT -= dt;
      if (m.wanderT <= 0) {
        m.wanderT = 1500 + Math.random() * 2500;
        m.wx = m.homeX + (Math.random() - 0.5) * 40;
        m.wy = m.homeY + (Math.random() - 0.5) * 40;
      }
      if (m.trait === 'collector') {
        const coin = s.picks.find(p => p.kind === 'coin' && Math.hypot(p.x - m.homeX, p.y - m.homeY) < 38);
        if (coin) { m.wx = coin.x; m.wy = coin.y; }
      }
      if (!m.doze && m.trait !== 'angler' && !sleepy) steer(s, m, m.wx, m.wy, m.def.speed * 0.3, dt, fly, false);
    } else {
      m.t -= dt;
      if (onCoast(ai)) {
        hunt(s, m, h, ai, dt, speed, dist, toHero, los);
        windup = m.state === 'windup';
      } else switch (ai) {
        case 'hopper':
          if (m.state === 'chase') {
            // A wounded treasure bearer bounds back once, then fights again.
            const flee = m.elite === 'treasure' && !m.usedTrait && m.hp < m.maxHp / 2;
            steer(s, m, flee ? m.x - dx : h.x, flee ? m.y - dy : h.y, speed * 2.2, dt, false, !flee);
            if (flee && m.t <= 0) m.usedTrait = true;
            if (m.t <= 0) {
              m.state = 'recover';
              m.t = HOP_REST_MS;
            }
          } else if (m.t <= 0) {
            m.state = 'chase';
            m.t = HOP_MS;
          }
          if (m.hitCd <= 0 && touchHurt(s, m, m.r + 5)) m.hitCd = 800;
          break;
        case 'lunger':
          if (m.state === 'chase') {
            // Circle only on the approach. Commit to the normal lunge at the usual range.
            const arc = m.trait === 'circler' && los && dist > LUNGE_FROM ? Math.sin(s.clock / 430 + m.seed) * 24 : 0;
            steer(s, m, h.x - Math.sin(toHero) * arc, h.y + Math.cos(toHero) * arc, speed, dt, false, true);
            if (dist < LUNGE_FROM && m.cd <= 0 && los) {
              m.state = 'windup';
              m.t = 300;
            }
          } else if (m.state === 'windup') {
            windup = true;
            m.dirX = Math.cos(toHero);
            m.dirY = Math.sin(toHero);
            m.face = dx < 0 ? -1 : 1;
            if (m.t <= 0) {
              m.state = 'attack';
              m.t = (LUNGE_RANGE / LUNGE_SPEED) * 1000;
            }
          } else if (m.state === 'attack') {
            const step = LUNGE_SPEED * slow * sec;
            s.moveBody(m, m.dirX * step, m.dirY * step, BODY, false);
            if (m.hitCd <= 0 && touchHurt(s, m, m.r + 5, { poison: m.def.poison, knock: m.def.shove })) m.hitCd = 600;
            if (m.t <= 0) {
              if (m.chain + 1 < (m.def.lunges ?? 1)) {
                // a dire wolf gathers itself and lunges again at once
                m.chain++;
                m.state = 'windup';
                m.t = 240;
              } else {
                m.chain = 0;
                m.state = 'recover';
                m.t = 780;
                m.cd = 1100;
              }
            }
          } else if (m.t <= 0) m.state = 'chase';
          break;
        case 'melee': {
          const th = m.def.thrust;
          if (m.state === 'chase') {
            steer(s, m, h.x, h.y, speed, dt, false, true);
            if (dist < (th ? th.from : m.def.heavy ? BRUTE.from : 20) && (!th || los)) {
              m.state = 'windup';
              m.t = th ? th.windup : m.def.heavy ? BRUTE.windup : 430;
              m.dirX = Math.cos(toHero);
              m.dirY = Math.sin(toHero);
              m.chain = 0;
            }
          } else if (m.state === 'windup') {
            windup = true;
            if (m.t <= 0 && th) {
              // a spear thrust: long and narrow
              const a = Math.atan2(m.dirY, m.dirX);
              s.sfx('swing');
              const spr = s.add.image(m.x + m.dirX * th.reach * 0.55, m.y - 3 + m.dirY * th.reach * 0.55, 'fx', F.Thrust).setRotation(a).setScale(th.reach / 17, 1).setTint(0xffb0a0).setDepth(DEPTH.fx);
              s.tweens.add({ targets: spr, alpha: 0, duration: 150, onComplete: () => spr.destroy() });
              if (dist < th.reach && angDiff(toHero, a) < th.half) s.hurtHero(h, m.def.dmg, m.x, m.y, { melee: m, poison: m.def.poison });
              if (m.stunT <= 0 && m.chain + 1 < (th.combo ?? 1)) {
                // a stalker turns and thrusts again at once
                m.chain++;
                m.t = th.windup * 0.62;
                m.dirX = Math.cos(toHero);
                m.dirY = Math.sin(toHero);
              } else {
                m.chain = 0;
                m.state = 'recover';
                m.t = th.recover;
              }
            } else if (m.t <= 0) {
              const a = Math.atan2(m.dirY, m.dirX);
              s.sfx('swing');
              const heavy = !!m.def.heavy;
              const spr = s.add.image(m.x + m.dirX * (heavy ? 17 : 12), m.y - 3 + m.dirY * (heavy ? 17 : 12), 'fx', F.Slash0).setRotation(a).setScale(heavy ? 1.5 : 1).setTint(0xffb0a0).setDepth(DEPTH.fx);
              s.tweens.add({ targets: spr, alpha: 0, duration: 150, onComplete: () => spr.destroy() });
              if (dist < (heavy ? BRUTE.reach : 27) && angDiff(toHero, a) < (heavy ? BRUTE.half : 1.1)) s.hurtHero(h, m.def.dmg, m.x, m.y, { melee: m, slow: m.def.slows || m.elite === 'spectral', poison: m.def.poison, ...(heavy ? { knock: BRUTE.knock } : {}) });
              m.state = 'recover';
              m.t = heavy ? BRUTE.recover : 600;
            }
          } else if (m.t <= 0) m.state = 'chase';
          break;
        }
        case 'ranged':
          if (m.trait === 'timid' && m.state === 'recover') {
            if (m.t > 0) break;
            m.state = 'chase';
          }
          if (m.state === 'windup') {
            windup = !m.aid;
            mending = !!m.aid;
            m.face = dx < 0 ? -1 : 1;
            if (m.t <= 0 && m.aid && m.def.raises) {
              // a gravecaller stands fallen bones back up, whole
              const heap = m.aid;
              m.aid = null;
              if (!heap.dead && heap.state === 'down') {
                s.bolt(m.x, m.y - 8, heap.x, heap.y - 4, 0xc9a8ff);
                rise(s, heap, 1, false);
              }
              m.cd = RAISE.cd;
              m.state = 'chase';
            } else if (m.t <= 0 && m.aid) {
              // a shaman mends a wounded friend instead of shooting
              const ally = m.aid;
              m.aid = null;
              if (!ally.dead) {
                const heal = Math.max(1, Math.round((m.def.heals ?? 0) * s.tier.hp));
                ally.hp = Math.min(ally.maxHp, ally.hp + heal);
                s.bolt(m.x, m.y - 8, ally.x, ally.y - 6, 0x9be06a);
                s.fx(F.Sparkle, ally.x, ally.y - 8, 500);
                if (ally.spr.visible) s.number(ally.x, ally.y - 12, heal, 0x7be06a);
                s.sfx('heart');
              }
              m.cd = HEAL.cd;
              m.state = 'chase';
            } else if (m.t <= 0 && m.def.strike) {
              // a stormcaller's lightning lands where the hero stood when the ring appeared
              for (const k of strikeMarks(m)) {
                s.lightning(k.x, k.y);
                s.hurtNear(k.x, k.y, m.def.strike.r + 3, m.def.dmg, k.x, k.y + 4, { knock: 70, shock: true });
              }
              m.cd = 2500;
              m.state = 'chase';
            } else if (m.t <= 0) {
              const n = m.def.volley ?? 1;
              const bolt = m.def.bolt;
              const sp = bolt?.speed ?? ARROW_SPEED;
              for (let i = 0; i < n; i++) {
                const a = toHero + (i - (n - 1) / 2) * VOLLEY_SPREAD;
                s.addProj(m.x + Math.cos(a) * 8, m.y - 3 + Math.sin(a) * 8, Math.cos(a) * sp, Math.sin(a) * sp, { frame: bolt?.frame ?? F.EnemyArrow, dmg: m.def.dmg, life: ((bolt?.reach ?? ARROW_REACH) / sp) * 1000, owner: null, archer: bolt ? undefined : m, poison: bolt ? m.def.poison : 0, web: !!m.def.chill, spin: bolt ? 5 : 0 });
              }
              s.sfx(bolt ? 'fire' : 'shoot');
              m.cd = bolt ? 2300 : 1900;
              m.state = 'chase';
            }
          } else {
            if (dist < 56) steer(s, m, m.x - dx, m.y - dy, speed, dt, false, false);
            else if (dist > ARCHER_STANDOFF || !los) steer(s, m, h.x, h.y, speed, dt, false, true);
            const ally = m.cd <= 0 && m.def.heals ? wounded(s, m) : null;
            const heap = m.cd <= 0 && m.def.raises ? fallenNear(s, m) : null;
            if (ally) {
              m.aid = ally;
              m.state = 'windup';
              m.t = HEAL.wind;
            } else if (heap) {
              m.aid = heap;
              m.state = 'windup';
              m.t = RAISE.wind;
            } else if (m.cd <= 0 && los && dist < ARCHER_RANGE) {
              m.state = 'windup';
              m.t = m.def.strike?.wind ?? 520;
              if (m.def.strike) {
                m.wx = h.x;
                m.wy = h.y;
                m.dirX = Math.cos(toHero);
                m.dirY = Math.sin(toHero);
                s.sfxAt('zap', m.x, m.y);
              }
            }
          }
          break;
        case 'leaper':
          if (m.state === 'chase') {
            if (dist > TOAD.range * 0.7) steer(s, m, h.x, h.y, speed, dt, false, true);
            m.face = dx < 0 ? -1 : 1;
            if (m.cd <= 0 && dist < TOAD.from && los) {
              m.state = 'windup';
              m.t = TOAD.wind;
            }
          } else if (m.state === 'windup') {
            windup = true;
            // the landing spot follows the hero until just before it jumps, as far as it can jump
            if (m.t > TOAD.lock && !h.dead) {
              const k = Math.min(1, TOAD.range / (dist || 1));
              m.wx = m.x + dx * k;
              m.wy = m.y + dy * k;
              m.face = dx < 0 ? -1 : 1;
            }
            if (m.t <= 0) {
              // land on open ground: the spot itself, or the nearest clear one short of it
              let land: [number, number] | null = null;
              for (let f = 1; f > 0.25 && !land; f -= 0.12) {
                const x = m.x + (m.wx - m.x) * f;
                const y = m.y + (m.wy - m.y) * f;
                if (!s.hits(x, y, BODY, false)) land = [x, y];
              }
              if (!land) {
                m.state = 'recover';
                m.t = 400;
                m.cd = 800;
              } else {
                m.sx = m.x;
                m.sy = m.y;
                [m.wx, m.wy] = land;
                m.state = 'attack';
                m.t = TOAD.air;
              }
            }
          } else if (m.state === 'attack') {
            const k = 1 - Math.max(0, m.t) / TOAD.air;
            m.x = m.sx + (m.wx - m.sx) * k;
            m.y = m.sy + (m.wy - m.sy) * k;
            m.kx = m.ky = 0;
            if (m.t <= 0) {
              s.fx(w.bog(tx(m.x), tx(m.y)) ? F.Splash : F.Poof0, m.x, m.y + 2, 300);
              const storm = m.elite === 'storm';
              if (storm) s.sfxAt('zap', m.x, m.y);
              s.hurtNear(m.x, m.y, TOAD.r + 3, m.def.dmg, m.x, m.y, { poison: m.def.poison, knock: 170, slow: storm });
              m.state = 'recover';
              m.t = TOAD.rest;
              m.cd = TOAD.cd;
            }
          } else if (m.t <= 0) m.state = 'chase';
          break;
        case 'carom':
          rolling = updateCarom(s, m, h, dt, speed, toHero);
          break;
        case 'wake':
          updateWake(s, m, h, dt, speed, dist, los);
          break;
        case 'burner':
          windup = updateBurner(s, m, h, dt, speed, dist, toHero, los);
          break;
        case 'dazzler':
          windup = updateDazzler(s, m, h, dt, speed, dist, los);
          break;
        case 'swimmer': {
          const wob = Math.sin(s.clock / 120 + m.seed) * Math.min(10, dist * 0.5);
          steer(s, m, h.x - Math.sin(toHero) * wob, h.y + Math.cos(toHero) * wob, speed, dt, false, true);
          if (m.hitCd <= 0 && touchHurt(s, m, m.r + 5, { poison: m.def.poison, knock: 60 })) {
            m.hitCd = 1000;
            if (m.elite === 'vampire') {
              m.hp = Math.min(m.maxHp, m.hp + 2);
              s.fx(F.Soul, m.x, m.y - 6, 250);
            }
          }
          break;
        }
        case 'creeper':
          // it only comes on, steadily, and what it touches goes cold
          steer(s, m, h.x, h.y, speed, dt, false, true);
          if (m.hitCd <= 0 && touchHurt(s, m, m.r + 5, { slow: m.def.chill, knock: 120 })) m.hitCd = 1100;
          break;
        case 'wisp':
          if (m.state === 'windup') {
            windup = true;
            if (m.t <= 0) {
              // the flare bursts, and the wisp blinks away to somewhere else in sight of the hero
              const ring = s.add.circle(m.x, m.y - 3, WISP.r, 0xb8fff0, 0.3).setStrokeStyle(1, 0xffffff).setDepth(DEPTH.fx).setScale(0.3);
              s.tweens.add({ targets: ring, scale: 1, alpha: 0, duration: 240, onComplete: () => ring.destroy() });
              s.sfx('zap');
              s.hurtNear(m.x, m.y, WISP.r + 3, m.def.dmg, m.x, m.y, { knock: 170 });
              const n = m.def.sparks ?? 0;
              for (let i = 0; i < n; i++) {
                const a = m.seed + (i / n) * Math.PI * 2;
                s.addProj(m.x + Math.cos(a) * 6, m.y - 3 + Math.sin(a) * 6, Math.cos(a) * 92, Math.sin(a) * 92, { frame: F.Zap, dmg: Math.max(1, Math.round(m.def.dmg * 0.75)), life: 900, owner: null, spin: 8 });
              }
              for (let tries = 0; tries < 10; tries++) {
                const a = Math.random() * Math.PI * 2;
                const d = WISP.blink[0] + Math.random() * (WISP.blink[1] - WISP.blink[0]);
                const x = h.x + Math.cos(a) * d;
                const y = h.y + Math.sin(a) * d;
                if (s.hits(x, y, BODY, true) || !w.los(tx(h.x), tx(h.y), tx(x), tx(y))) continue;
                s.fx(F.Poof0, m.x, m.y, 250);
                m.x = x;
                m.y = y;
                s.fx(F.Sparkle, x, y - 4, 400);
                break;
              }
              m.state = 'recover';
              m.t = WISP.rest;
              m.cd = WISP.cd;
            }
          } else if (m.state === 'recover') {
            if (m.t <= 0) m.state = 'chase';
          } else {
            const off = Math.sin(s.clock / 330 + m.seed) * Math.min(22, dist * 0.5);
            steer(s, m, h.x - Math.sin(toHero) * off, h.y + Math.cos(toHero) * off, speed, dt, true, true);
            if (dist < WISP.from && m.cd <= 0) {
              m.state = 'windup';
              m.t = WISP.wind;
            }
          }
          break;
        case 'flyer':
          if (m.state === 'recover') {
            // a gargoyle whose eyes have just lit has not yet let go of its perch
            if (m.t <= 0) m.state = 'chase';
          } else if (m.state === 'flee') {
            steer(s, m, m.x - dx, m.y - dy, speed, dt, true, false);
            if (m.t <= 0) m.state = 'chase';
          } else {
            const off = Math.sin(s.clock / 280 + m.seed) * Math.min(26, dist * 0.6);
            steer(s, m, h.x - Math.sin(toHero) * off, h.y + Math.cos(toHero) * off, speed, dt, true, true);
            if (m.hitCd <= 0 && touchHurt(s, m, 9, { knock: m.def.shove ?? 80, slow: m.def.chill })) {
              m.hitCd = m.def.relentless ? 950 : 500;
              if (!m.def.relentless) {
                m.state = 'flee';
                m.t = 750;
              }
            }
          }
          break;
        case 'spitter':
          if (m.state === 'windup') {
            windup = true;
            if (m.t <= 0) {
              s.addProj(m.x, m.y - 2, Math.cos(toHero) * WEB_SPEED, Math.sin(toHero) * WEB_SPEED, { frame: F.Web, dmg: 1, life: (WEB_REACH / WEB_SPEED) * 1000, owner: null, web: true, spin: 6 });
              s.sfx('shoot');
              m.cd = 2600;
              m.state = 'chase';
            }
          } else {
            steer(s, m, h.x, h.y, speed, dt, false, true);
            if (m.cd <= 0 && dist < SPIDER_RANGE && dist > 26 && los) {
              m.state = 'windup';
              m.t = 420;
            }
          }
          if (m.hitCd <= 0 && touchHurt(s, m, m.r + 5)) m.hitCd = 900;
          break;
      }
    }

    // sprite
    const spr = m.spr;
    spr.setPosition(Math.round(m.x), Math.round(m.y)).setDepth(DEPTH.ent + m.y / 100);
    const lurking = !!m.def.lurks && !m.alerted;
    if (lurking) {
      // nothing to see but rings on the water
      if (spr.texture.key !== 'fx') spr.setTexture('fx', F.Ripple0).setOrigin(0.5).setScale(1);
      // rings on the water, or heaped earth that shifts now and then
      const first = m.def.lurkFx ?? F.Ripple0;
      spr.setFrame(first + (m.def.lurkFx ? Number((s.clock + m.seed * 400) % 2600 < 260) : Math.floor((s.clock + m.seed * 40) / 420) % 2)).setFlipX(false);
    } else if (spr.texture.key === 'practice-post') {
      m.x = m.homeX;
      m.y = m.homeY;
    } else if (ai !== 'generator') {
      const sheet = monsterSheet(s, m.def);
      if (spr.texture.key !== sheet) spr.setTexture(sheet, 0).setOrigin(0.5, 0.65);
      // a boss is left alone: it sets its own size, as the Drowned Priest does when he sinks and rises
      if (!m.boss) {
        const shape = bodyShape(m, stunned);
        spr.setScale((m.def.scale ?? 1) * shape.sx, (m.def.scale ?? 1) * shape.sy);
        spr.y -= shape.lift;
      }
      if (ai === 'leaper') spr.setFrame(m.state === 'attack' ? 1 : 0);
      else if (!m.boss) spr.setFrame((Math.floor(m.anim / (fly ? 110 : 230)) % 2) + (m.def.pane && !m.pane ? 2 : 0)); // a bearer whose pane is broken walks with bare hands
      spr.setFlipX(m.face < 0);
      if (!m.boss) spr.y -= idleLook(s, m, spr, Number(spr.frame.name) || 0, dt);
    }
    if (airborne) spr.y -= Math.sin((1 - Math.max(0, m.t) / TOAD.air) * Math.PI) * 12;
    if (ai === 'wisp' || ai === 'pulse') spr.y -= 3 + Math.round(Math.sin(s.clock / 240 + m.seed) * 2);
    if (m.def.phases) spr.setAlpha(0.85).y -= 2 + Math.round(Math.sin(s.clock / 300 + m.seed) * 1.5);
    const dark = !!m.def.shade && !bared(s, m);
    if (m.def.shade) {
      spr.setAlpha(dark ? 0.6 : 1);
      if (!dark) spr.setFrame(Number(spr.frame.name) + 2);
    }
    if (m.boss?.mode === 'leap') spr.y -= Math.sin((1 - Math.max(0, m.boss.t) / LEAP.air) * Math.PI) * 22; // in the air
    if (m.flashT > 0) spr.setTintFill(0xffffff);
    else if (stunned && activeMark(m, s.clock) === 'ice') spr.setTint(0xb0e8f6);
    else if (stunned || m.boss?.mode === 'stun') spr.setTint(0x9a9aa8);
    else if (m.boss?.mode === 'break') spr.setTint(Math.floor(s.clock / 90) % 2 ? 0xffe08a : 0xffffff);
    else if (m.boss && m.boss.veil > 0) spr.setTint(0x6a5aa8);
    else if (m.def.shade && !dark) spr.setTint(0xcfe8ff);
    else if (lurking) spr.clearTint();
    else if (m.burnT > 0) spr.setTint(0xffa860);
    else if (m.poisonT > 0) spr.setTint(0x9be06a);
    else if (mending) spr.setTint(Math.floor(s.clock / 90) % 2 ? 0x9be06a : 0xffffff);
    else if (m.slowT > 0) spr.setTint(0x8fc8ff);
    else if (windup) spr.setTint(m.t <= 120 ? 0xff8a7a : 0xffc0a8);
    else if (m.elite === 'spectral') spr.setTint(0x83daff);
    else if (m.elite === 'soul') spr.setTint(0xb6ffed);
    else spr.clearTint();
    if (m.burnT > 0 && !lurking && m.flashT <= 0 && !stunned) spr.setTint(Math.floor(s.clock / 110) % 2 ? 0xffa860 : 0xffd08a); // firelight flickers on it
    // it leans away from a blow and comes back
    const reel = Math.max(0, m.reelT / REEL_MS);
    if (reel > 0) {
      spr.x += Math.round(m.reelX * 2 * reel);
      spr.y += Math.round(m.reelY * 2 * reel);
      if (m.uppercut) spr.y -= Math.round(5 * 4 * reel * (1 - reel));
    }
    if (!m.boss && ai !== 'generator' && !lurking) spr.setAngle((Math.abs(m.reelX) > 0.3 ? Math.sign(m.reelX) : m.face) * 13 * reel);
    if (windup && spr.texture.key === 'practice-post') spr.setAngle(-12 * m.face);
    // a scarab on the roll turns over and over
    if (rolling) spr.setAngle(((s.clock * 0.9 + m.seed * 60) % 360) * m.face);
    dressStatus(s, m, dt, lurking);
    m.mark?.setPosition(m.x, m.y - 15);
  }

  // Keep alerted monsters from stacking, without nudging an eel off the sound.
  const separate = (m: Mon, dx: number, dy: number) => {
    if (m.boss) return;
    if (m.def.sea) s.moveAfloat(m, dx, dy, BODY);
    else s.moveBody(m, dx, dy, BODY, flies(m.def));
  };
  const live = s.mons.filter((m) => !m.dead && m.alerted && m.state !== 'down' && m.def.ai !== 'generator' && !(m.def.ai === 'leaper' && m.state === 'attack'));
  for (let i = 0; i < live.length; i++)
    for (let j = i + 1; j < live.length; j++) {
      const a = live[i];
      const b = live[j];
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const d = Math.hypot(dx, dy);
      const min = a.r + b.r;
      if (d >= min || d < 0.01) continue;
      const push = (min - d) / 2;
      separate(a, (-dx / d) * push, (-dy / d) * push);
      separate(b, (dx / d) * push, (dy / d) * push);
    }

  if (s.mons.some((m) => m.dead)) {
    for (const m of s.mons) if (m.dead) clearMon(m);
    s.mons = s.mons.filter((m) => !m.dead);
  }
}

/** Red warning shapes for attacks that are about to land, and the stars over a stunned monster. */
export function drawTelegraphs(s: GameScene, g = s.tele, seen: Uint8Array | null = null): void {
  g.clear();
  const me = s.me;
  if (!me) return;
  const w = s.world;
  const visible = seen ?? w.visible;
  drawTraps(g, w, visible);
  drawGlassfolk(s, g, visible);
  for (const m of s.mons) {
    if (m.dead) continue;
    // The patient or heap can be visible even when the caster is out of sight.
    if (m.state === 'windup' && m.aid && visible[w.idx(tx(m.aid.x), tx(m.aid.y))]) {
      const raise = !!m.def.raises;
      const lost = m.aid.dead || (raise && m.aid.state !== 'down');
      drawAid(g, m.aid.x - (raise ? 0 : 7), m.aid.y, raise, lost, m.t / (raise ? RAISE.wind : HEAL.wind));
    }
    if (!(seen ? seen[w.idx(tx(m.x), tx(m.y))] : m.spr.visible)) continue;
    if (s.def.id === 'map3' && (m.state === 'down' || m.def.shade || m.def.phases)) {
      graveSigns(g, m, !!m.def.shade && bared(s, m), w.solid(tx(m.x), tx(m.y)));
    }
    const h = m.target ?? me;
    if (m.state === 'down') continue;
    if (m.def.lurks && !m.alerted) continue;
    drawHabit(g, m, s.clock);
    if (m.slowTrail?.length) {
      for (const p of m.slowTrail) {
        if (!visible[w.idx(tx(p.x), tx(p.y))]) continue;
        const age = s.clock - p.at;
        const size = age < 150 ? 2 : 1;
        g.fillStyle(0x95dfff, 0.9 - Math.floor(age / 90) * 0.2).fillRect(p.x, p.y - Math.floor(age / 120), size, size);
      }
    }
    if (m.poisonT > 0) drawPoison(g, m.x, m.y, s.clock + m.seed * 37, m.r);
    if (m.boss?.mode === 'stun') {
      drawOpening(g, m.x, m.y, m.boss);
    }
    if (m.boss && m.def.id === 'priest') {
      drawPriest(s, g, m);
      continue;
    }
    if (m.boss && m.def.id === 'sexton') {
      drawSexton(s, g, m);
      continue;
    }
    if (m.boss && m.def.id === 'warden') {
      drawWarden(s, g, m, visible);
      continue;
    }
    if (m.boss && m.def.id === 'bell') {
      drawBell(s, g, m);
      continue;
    }
    if (m.boss && m.def.id === 'regent') {
      drawRegent(s, g, m);
      continue;
    }
    if (m.boss) {
      const b = m.boss;
      if (b.mode === 'cleaveWind') {
        warnSwing(g, m.x, m.y, b.ang, 38, 1.2, b.t);
      } else if (b.mode === 'chargeWind') {
        const path = chargePath(s, visible, m.x, m.y, b.ang, CHARGE_SPEED * CHARGE_TIME / 1000);
        warnRush(g, m.x, m.y, b.ang, path.length, 17, b.t, b.t <= CHARGE_LOCK);
        if (path.hit && b.t <= CHARGE_LOCK) {
          const { x, y } = path.hit;
          g.fillStyle(0xffedba).fillRect(x - 3, y - 2, 3, 2).fillRect(x, y, 2, 2).fillRect(x - 1, y + 2, 2, 2);
        }
      } else if (b.mode === 'whirlWind') {
        warnVolley(g, m.x, m.y - 6, Math.atan2(h.y - m.y, h.x - m.x), 10, Math.PI * 0.9, 38, b.t);
      } else if (b.mode === 'slamWind') {
        warnCircle(g, m.x, m.y, SLAM.r + 4, b.t);
      } else if (b.mode === 'leapWind' || b.mode === 'leap') {
        const aiming = b.mode === 'leapWind';
        warnCircle(g, b.tx, b.ty, LEAP.r + 4, b.t + (aiming ? LEAP.air : 0), aiming && b.t > LEAP.lock);
      } else if (b.mode === 'throwWind') {
        const enraged = b.phase >= 2;
        warnVolley(g, m.x, m.y - 6, b.ang, enraged ? 5 : 3, enraged ? 0.55 : 0.32, 120, b.t);
      }
      continue;
    }
    drawElite(g, m);
    const mark = activeMark(m, s.clock);
    if (mark) drawMark(g, Math.round(m.x) + 7, Math.round(m.y) - 16, mark);
    if (mark === 'ice') drawFrost(g, m.x, m.y, m.markUntil! - s.clock, m.r);
    if (m.stunT > 0) drawStun(g, m.x, m.y, s.clock, m.stunT);
    if (m.def.ai === 'leaper' && (m.state === 'windup' || m.state === 'attack')) {
      const aiming = m.state === 'windup';
      // On its first wind-up frame wx/wy still hold the last wander destination.
      if (!aiming || m.t < TOAD.wind) warnCircle(g, m.wx, m.wy, TOAD.r + 3, m.t + (aiming ? TOAD.air : 0), aiming && m.t > TOAD.lock);
    }
    if (guarding(m)) {
      // the shield it keeps toward whoever it is after
      const t = m.target!;
      const a = Math.atan2(t.y - m.y, t.x - m.x);
      g.lineStyle(2, m.def.heavy ? 0xf8cb3a : 0x5fa9ec, 0.75);
      g.beginPath();
      g.arc(Math.round(m.x), Math.round(m.y) - 3, m.r + 5, a - 0.8, a + 0.8);
      g.strokePath();
    }
    if (m.state !== 'windup') continue;
    if (onCoast(m.def.ai)) {
      drawHunt(g, m, m.def.ai);
    } else if (m.def.ai === 'wisp') {
      warnCircle(g, m.x, m.y, WISP.r + 3, m.t);
    } else if (m.def.ai === 'melee') {
      const swing = m.def.thrust ?? (m.def.heavy ? BRUTE : { reach: 27, half: 1.1 });
      warnSwing(g, m.x, m.y, Math.atan2(m.dirY, m.dirX), swing.reach, swing.half, m.t);
    } else if (m.def.ai === 'lunger') {
      const a = Math.atan2(h.y - m.y, h.x - m.x);
      warnRush(g, m.x, m.y, a, LUNGE_RANGE, m.r + 5, m.t, false);
      // A pair of flecks at the wolf's heels as it digs in.
      const d = 8 + Math.round((1 - m.t / 300) * 5);
      const x = Math.round(m.x - Math.cos(a) * d), y = Math.round(m.y - Math.sin(a) * d);
      g.fillStyle(0xe7c08a, 0.9).fillRect(x - 2, y, 2, 1).fillRect(x + 1, y - 2, 1, 1);
    } else if (m.def.strike && !m.aid) {
      for (const k of strikeMarks(m)) warnCircle(g, k.x, k.y, m.def.strike.r + 3, m.t);
    } else if ((m.def.ai === 'ranged' || m.def.ai === 'spitter') && !m.aid) {
      const n = m.def.volley ?? 1;
      const a = Math.atan2(h.y - m.y, h.x - m.x);
      warnVolley(g, m.x, m.y - 3, a, n, (n - 1) * VOLLEY_SPREAD / 2, Math.hypot(h.x - m.x, h.y - m.y), m.t);
    }
  }
}
