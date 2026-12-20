// The Storm Warden, boss of Stormwatch: a full boss, with four phases to a mini-boss's three. Nothing he does is
// another boss's: he is fought with the pass's own wind. Behind a tower shield he brings round only slowly, he calls a
// gale across his hall that carries the party toward the drops at its sides. The lee of a pillar is shelter, and so
// is his own: braced against his own wind he cannot turn, and his back is open. Close in front he answers with the
// shield, which throws. His lightning runs along the floor in lines. When the shield goes he keeps his feet in the
// gale and the maul comes out, and in the last phase the storm strikes the pillars, so that shelter bites.
import { GALE, galeCalm, galeForce, warnCircle, warnRush, warnSwing, windStreaks } from './warnings';
import { GUST } from './world';
import type Phaser from 'phaser';
import { F } from '../art/manifest';
import { TILE } from '../types';
import { angDiff, type Hero, type Mon } from './ents';
import { steer } from './monsters';
import type { GameScene } from './scene';

const WALK = { speed: 34, bare: 44, unbound: 50 }; // behind the shield, without it, and with the storm loose
const SHIELD = { half: 1.2, turn: [1.5, 1.9], set: 6 }; // how far to either side the shield covers, how fast he brings it round in each phase (radians a second), and how fast he sets it to the wind
const BASH = { from: 30, wind: 540, lock: 240, reach: 36, half: 0.7, knock: 430, rest: 950 }; // the shield, when a hero is close: little harm and a long throw
const MAUL = { from: 32, wind: 640, lock: 260, reach: 44, half: 0.8, knock: 280, rest: 820 }; // without the shield: the maul comes down, and lightning runs on from where it lands
const LINE = { wind: 900, lock: 280, again: 560, r: 8, cd: 4800, min: 40, live: 2400, tick: 500 }; // lightning along the floor, from him to the wall. Tier 3: it stays, a fence across the hall
const CROSS = { wind: 1100, cd: 9000 }; // without the shield: a row and a column through where the hero stands
const LIVE = { every: 3600, wind: 1200, ms: 4200, r: 46, tick: 600 }; // the last phase: the storm strikes a pillar, and for a while it shocks whoever stands near it
const HERO_R = 4;

/** His cooldowns at the start of a phase. */
export const WARDEN_CDS = (phase: number): Record<string, number> => ({ line: 2200, cross: phase >= 2 ? 3600 : 1e9, gale: phase ? 4200 : 5200 });

/** True while his tower shield is up: the first two phases, while he walks or stands braced in his own gale. */
export const wardenShielded = (m: Mon): boolean => !!m.boss && m.boss.phase < 2 && (m.boss.mode === 'walk' || m.boss.mode === 'brace');

/**
 * His shield turns a blow that comes from the side he holds it to. `ux`, `uy` is the way the blow was going.
 * Returns true when it was turned.
 */
export function wardenTurns(s: GameScene, m: Mon, ux: number, uy: number, by: Hero | null): boolean {
  const b = m.boss!;
  if (!wardenShielded(m) || b.guard === undefined) return false;
  if (angDiff(Math.atan2(-uy, -ux), b.guard) >= SHIELD.half) return false;
  s.fx(F.Spark, m.x - ux * 12, m.y - 8 - uy * 12, 170);
  s.sfxAt('block', m.x, m.y);
  if (!b.told) {
    b.told = true;
    s.toast('His shield turns the blow. He brings it round slowly: strike after he swings it, or from behind. In his own gale he cannot turn.', 'info', by ?? undefined);
  }
  return true;
}

/** Fresh cooldowns after a phase breaks. The wind drops, and whatever lightning was on its way is called off. */
export function wardenBreak(s: GameScene, m: Mon): void {
  const b = m.boss!;
  b.cd = WARDEN_CDS(b.phase);
  b.marks = [];
  b.lines = [];
  b.queue = 0;
  b.fences = [];
  b.pillars = [];
  b.liveT = LIVE.every / 2;
  b.gale = null;
  if (b.phase === 2) {
    // the shield goes spinning away in pieces
    for (let i = 0; i < 10; i++) {
      const a = (i / 10) * Math.PI * 2;
      s.fleck(m.x + m.face * 10, m.y - 8, i % 2 ? 0x2f5fc0 : 0x5fa9ec, { dx: Math.cos(a) * 22, dy: Math.sin(a) * 14, rise: 8, size: 2, ms: 520 });
    }
    s.sfx('shatter');
  } else if (b.phase === 3) {
    s.sfx('thunder');
    s.flash(260, 200, 225, 255);
  }
}

type Arena = { x0: number; y0: number; x1: number; y1: number };
type Line = { x: number; y: number; a: number; len: number };

const inHall = (ar: Arena, x: number, y: number): boolean => x >= ar.x0 * TILE && x < (ar.x1 + 1) * TILE && y >= ar.y0 * TILE && y < (ar.y1 + 1) * TILE;

/** The pillars of the hall, by the pixel at the middle of each. */
function pillarsOf(s: GameScene, ar: Arena): { x: number; y: number }[] {
  const out: { x: number; y: number }[] = [];
  for (let y = ar.y0 + 1; y < ar.y1; y++)
    for (let x = ar.x0 + 1; x < ar.x1; x++) if (s.world.solid(x, y) && !s.world.solid(x - 1, y) && !s.world.solid(x, y - 1)) out.push({ x: (x + 1) * TILE, y: (y + 1) * TILE });
  return out;
}

/** How far lightning runs along the floor from (x, y) the way of `a`: to the first wall or pillar, or the end of the hall. Drops do not stop it. */
function runOf(s: GameScene, ar: Arena, x: number, y: number, a: number): number {
  const dx = Math.cos(a);
  const dy = Math.sin(a);
  let d = 10;
  for (; d < 640; d += 4) {
    const px = x + dx * d;
    const py = y + dy * d;
    if (!inHall(ar, px, py) || s.world.solid(Math.floor(px / TILE), Math.floor(py / TILE))) break;
  }
  return d;
}

/** How far (x, y) is from the line. */
function offLine(l: Line, x: number, y: number): number {
  const dx = Math.cos(l.a);
  const dy = Math.sin(l.a);
  const along = Math.max(0, Math.min(l.len, (x - l.x) * dx + (y - l.y) * dy));
  return Math.hypot(x - (l.x + dx * along), y - (l.y + dy * along));
}

export function updateWarden(s: GameScene, m: Mon, h: Hero, dt: number, dist: number, toHero: number, los: boolean): void {
  const b = m.boss!;
  const bare = b.phase >= 2;
  const unbound = b.phase >= 3;
  const fast = unbound ? 0.78 : bare ? 0.88 : 1;
  const moves = s.tier.bossMoves.warden ?? [];
  const dmg = m.def.dmg;
  const ar = s.def.boss.arena;
  const awake = b.mode !== 'idle' && b.mode !== 'break';
  b.t -= dt;
  if (awake) for (const k of Object.keys(b.cd)) b.cd[k] -= dt;
  /** Brings the shield round toward `to`, no faster than `rate` radians a second. */
  const turn = (to: number, rate: number) => {
    const from = b.guard ?? to;
    const d = Math.atan2(Math.sin(to - from), Math.cos(to - from));
    const step = (rate * dt) / 1000;
    b.guard = Math.abs(d) <= step ? to : from + Math.sign(d) * step;
  };
  const strikeLine = (l: Line) => {
    const ex = l.x + Math.cos(l.a) * l.len;
    const ey = l.y + Math.sin(l.a) * l.len;
    s.bolt(l.x, l.y - 3, ex, ey - 3, 0xb0e8f6);
    s.bolt(l.x, l.y - 1, ex, ey - 1, 0xffffff);
    s.lightning(ex, ey);
    for (const v of s.heroes) {
      if (v.dead || offLine(l, v.x, v.y) > LINE.r + HERO_R) continue;
      s.hurtHero(v, dmg, v.x - Math.sin(l.a) * 4, v.y + Math.cos(l.a) * 4 + 4, { knock: 90, shock: true });
    }
    if (moves.includes('live')) (b.fences ??= []).push({ ...l, t: LINE.live, tick: LINE.tick });
  };

  // the gale: called while he walks, and it blows whatever he does after
  let gale = b.gale ?? null;
  if (!gale && awake && b.mode === 'walk' && b.cd.gale <= 0 && !h.dead) {
    const mid = ((ar.x0 + ar.x1 + 1) / 2) * TILE;
    // behind the shield he sends the hero the long way across the hall; later the storm does as it likes
    const dir = bare ? (Math.random() < 0.5 ? 1 : -1) : h.x < mid ? 1 : -1;
    const veer = moves.includes('veer');
    gale = b.gale = { dir, warn: GALE.warn, lead: GALE.warn, t: 0, len: veer ? GALE.ms / 2 : GALE.ms, again: veer };
    s.sfx('bossRoar');
    if (!bare) b.mode = 'brace';
  }
  if (gale) {
    if (gale.warn > 0) {
      gale.warn -= dt;
      if (gale.warn <= 0) s.sfx('gust');
    } else {
      const step = (GUST.push * galeForce(gale.t, gale.len) * dt) / 1000;
      for (const v of s.heroes) {
        if (v.dead || v.dash || v.stoneT > 0 || v.gustT || v.stats.surefoot || !inHall(ar, v.x, v.y) || galeCalm(s.world, ar, gale.dir, v.x, v.y, b.mode === 'brace' ? m : null)) continue;
        // as on the ledges, the wind takes a hero out over a drop
        s.moveBody(v, gale.dir * step, 0, HERO_R, true);
        v.blownAt = s.clock;
      }
      gale.t += dt;
      if (gale.t >= gale.len) {
        if (gale.again) {
          // tier 2: it drops for a breath and comes back the other way
          gale.again = false;
          gale.dir = gale.dir > 0 ? -1 : 1;
          gale.warn = gale.lead = GALE.lull;
          gale.t = 0;
        } else {
          b.gale = gale = null;
          b.cd.gale = GALE.cd * fast;
          if (b.mode === 'brace') b.mode = 'walk';
        }
      }
    }
  }

  // tier 3: lines of lightning that stay
  if (b.fences?.length) {
    for (const f of b.fences) {
      f.t -= dt;
      f.tick -= dt;
      if (f.tick > 0) continue;
      f.tick = LINE.tick;
      for (const v of s.heroes) if (!v.dead && offLine(f, v.x, v.y) <= LINE.r - 2 + HERO_R) s.hurtHero(v, Math.ceil(dmg / 2), v.x, v.y + 4, { knock: 60, shock: true });
    }
    b.fences = b.fences.filter((f) => f.t > 0);
  }

  // the last phase: the storm strikes the pillars, and a struck pillar is no place to shelter
  if (unbound && awake) {
    const live = (b.pillars ??= []);
    b.liveT = (b.liveT ?? LIVE.every / 2) - dt;
    if (b.liveT <= 0) {
      b.liveT = LIVE.every;
      const near = (p: { x: number; y: number }) => Math.min(...s.heroes.filter((v) => !v.dead).map((v) => Math.hypot(v.x - p.x, v.y - p.y)), 1e9);
      const next = pillarsOf(s, ar).filter((p) => !live.some((k) => k.x === p.x && k.y === p.y)).sort((p, q) => near(p) - near(q))[0];
      if (next) live.push({ ...next, wind: LIVE.wind, t: LIVE.ms, tick: 0 });
    }
    for (const p of live) {
      if (p.wind > 0) {
        p.wind -= dt;
        if (p.wind <= 0) {
          s.lightning(p.x, p.y);
          s.shake(160, 0.005);
        }
        continue;
      }
      p.t -= dt;
      p.tick -= dt;
      if (p.tick > 0) continue;
      p.tick = LIVE.tick;
      for (const v of s.heroes) {
        if (v.dead || Math.hypot(v.x - p.x, v.y - p.y) > LIVE.r) continue;
        if (s.hurtHero(v, Math.ceil(dmg / 2), p.x, p.y, { knock: 150, shock: true })) s.bolt(p.x, p.y - 8, v.x, v.y - 6, 0xb0e8f6);
      }
    }
    b.pillars = live.filter((p) => p.t > 0);
  }

  switch (b.mode) {
    case 'idle':
      break;
    case 'break':
    case 'recover':
    case 'stun':
      if (b.t <= 0) b.mode = 'walk';
      break;
    case 'brace':
      // shield to the wind, and he cannot bring it round until the wind drops
      if (gale) turn(gale.dir > 0 ? Math.PI : 0, SHIELD.set);
      else b.mode = 'walk';
      break;
    case 'walk':
      if (h.dead) break;
      if (!bare) turn(toHero, SHIELD.turn[b.phase] ?? SHIELD.turn[1]);
      steer(s, m, h.x, h.y, (unbound ? WALK.unbound : bare ? WALK.bare : WALK.speed) * (m.slowT > 0 ? 0.6 : 1), dt, false, true);
      if (dist < (bare ? MAUL.from : BASH.from)) {
        b.mode = bare ? 'maulWind' : 'bashWind';
        b.t = (bare ? MAUL.wind : BASH.wind) * fast;
        b.ang = toHero;
        b.lines = [];
        s.sfx('heave');
      } else if (bare && b.cd.cross <= 0 && los && inHall(ar, h.x, h.y)) {
        // a row and a column of lightning through where the hero stands, from wall to wall
        b.mode = 'crossWind';
        b.t = CROSS.wind * fast;
        b.lines = [
          { x: ar.x0 * TILE, y: h.y, a: 0, len: (ar.x1 + 1 - ar.x0) * TILE },
          { x: h.x, y: ar.y0 * TILE, a: Math.PI / 2, len: (ar.y1 + 1 - ar.y0) * TILE },
        ];
        s.sfx('bossRoar');
      } else if (b.cd.line <= 0 && los && dist > LINE.min) {
        b.mode = 'lineWind';
        b.t = LINE.wind * fast;
        b.ang = toHero;
        b.queue = (b.phase >= 1 ? 1 : 0) + (unbound ? 1 : 0);
        b.lines = [{ x: m.x, y: m.y, a: b.ang, len: runOf(s, ar, m.x, m.y, b.ang) }];
        s.sfx('zap');
      }
      break;
    case 'bashWind':
      // he swings the shield out at whoever is close, wherever they stand
      if (b.t > BASH.lock) b.ang = toHero;
      b.guard = b.ang;
      if (b.t <= 0) {
        s.sfx('block');
        s.shake(140, 0.005);
        s.fx(F.Punch, m.x + Math.cos(b.ang) * 16, m.y - 6 + Math.sin(b.ang) * 16, 220);
        for (const v of s.heroes) {
          const a = Math.atan2(v.y - m.y, v.x - m.x);
          if (!v.dead && Math.hypot(v.x - m.x, v.y - m.y) < BASH.reach && angDiff(a, b.ang) < BASH.half) s.hurtHero(v, Math.ceil(dmg / 2), m.x, m.y, { knock: BASH.knock });
        }
        b.mode = 'recover';
        b.t = BASH.rest * fast;
      }
      break;
    case 'maulWind':
      if (b.t > MAUL.lock) b.ang = toHero;
      b.lines = [{ x: m.x, y: m.y, a: b.ang, len: runOf(s, ar, m.x, m.y, b.ang) }];
      if (b.t <= 0) {
        s.sfx('slam');
        s.shake(180, 0.006);
        s.fx(F.Punch, m.x + Math.cos(b.ang) * 22, m.y - 6 + Math.sin(b.ang) * 22, 240);
        // the maul comes down on whoever is under it, and the floor carries the rest on to the wall
        for (const v of s.heroes) {
          const a = Math.atan2(v.y - m.y, v.x - m.x);
          if (!v.dead && Math.hypot(v.x - m.x, v.y - m.y) < MAUL.reach && angDiff(a, b.ang) < MAUL.half) s.hurtHero(v, dmg + 1, m.x, m.y, { knock: MAUL.knock });
        }
        for (const l of b.lines) strikeLine(l);
        b.lines = [];
        b.mode = 'recover';
        b.t = MAUL.rest * fast;
      }
      break;
    case 'lineWind':
      if (b.t > LINE.lock) {
        b.ang = toHero;
        b.lines = [{ x: m.x, y: m.y, a: b.ang, len: runOf(s, ar, m.x, m.y, b.ang) }];
      }
      if (b.t <= 0) {
        for (const l of b.lines ?? []) strikeLine(l);
        s.shake(140, 0.004);
        b.cd.line = LINE.cd * fast;
        if ((b.queue ?? 0) > 0 && !h.dead) {
          // and again, at where the hero has got to
          b.queue = (b.queue ?? 0) - 1;
          b.t = LINE.again;
          b.ang = toHero;
          b.lines = [{ x: m.x, y: m.y, a: b.ang, len: runOf(s, ar, m.x, m.y, b.ang) }];
        } else {
          b.lines = [];
          b.mode = 'recover';
          b.t = 760 * fast;
        }
      }
      break;
    case 'crossWind':
      if (b.t <= 0) {
        for (const l of b.lines ?? []) strikeLine(l);
        s.shake(160, 0.005);
        b.cd.cross = CROSS.cd * fast;
        b.lines = [];
        b.mode = 'recover';
        b.t = 820 * fast;
      }
      break;
  }

  const raised = b.mode === 'bashWind' || b.mode === 'maulWind' || b.mode === 'lineWind' || b.mode === 'crossWind';
  const base = b.phase * 3;
  m.spr.setFrame(raised ? base + 2 : base + (b.mode === 'walk' ? Math.floor(m.anim / 230) % 2 : 0));
  // behind the shield he looks where he holds it; without it, at whoever he is after
  if (!bare && b.guard !== undefined) {
    if (Math.abs(Math.cos(b.guard)) > 0.15) m.face = Math.cos(b.guard) < 0 ? -1 : 1;
  } else if (b.mode !== 'stun' && Math.abs(h.x - m.x) > 3) m.face = h.x < m.x ? -1 : 1;
}

/** Red warnings for what the Warden is about to do, the shield he holds up, the wind in his hall and the storm on its pillars. */
export function drawWarden(s: GameScene, g: Phaser.GameObjects.Graphics, m: Mon, visible: Uint8Array): void {
  const b = m.boss!;
  const ar = s.def.boss.arena;
  const gale = b.gale;
  if (gale) {
    const blowing = gale.warn <= 0;
    const k = blowing ? Math.max(0.25, galeForce(gale.t, gale.len)) : 0.35 + 0.4 * (1 - Math.max(0, gale.warn) / gale.lead);
    windStreaks(g, s.world, visible, ar.x0 * TILE, ar.y0 * TILE, (ar.x1 + 1 - ar.x0) * TILE, (ar.y1 + 1 - ar.y0) * TILE, gale.dir > 0 ? 3 : 1, blowing, blowing ? gale.t : -gale.warn, k, 4801, 0.3,
      (x, y) => galeCalm(s.world, ar, gale.dir, x, y, b.mode === 'brace' ? m : null));
  }
  if (wardenShielded(m) && b.guard !== undefined) {
    // the tower shield, the way he holds it
    g.lineStyle(3, 0x2f5fc0, 0.85);
    g.beginPath();
    g.arc(Math.round(m.x), Math.round(m.y) - 6, 17, b.guard - 1, b.guard + 1);
    g.strokePath();
    g.lineStyle(1, 0xb0e8f6, 0.9);
    g.beginPath();
    g.arc(Math.round(m.x), Math.round(m.y) - 6, 18, b.guard - 0.9, b.guard + 0.9);
    g.strokePath();
  }
  const flick = (n: number) => ((Math.floor(s.clock / 70) * 7 + n * 13) % 10) / 10;
  for (const p of b.pillars ?? []) {
    if (p.wind > 0) {
      warnCircle(g, p.x, p.y, LIVE.r, p.wind);
      continue;
    }
    // a struck pillar: the air round it is alive
    g.lineStyle(1, 0xb0e8f6, 0.35 + 0.4 * flick(1)).strokeCircle(p.x, p.y, LIVE.r);
    g.fillStyle(0xb0e8f6, 0.1 + 0.08 * flick(2)).fillCircle(p.x, p.y, LIVE.r);
    for (let i = 0; i < 5; i++) {
      const a = flick(i + 3) * Math.PI * 2 + i;
      const r = 20 + flick(i + 9) * (LIVE.r - 22);
      g.fillStyle(0xffffff, 0.9).fillRect(Math.round(p.x + Math.cos(a) * r), Math.round(p.y + Math.sin(a) * r), 1, 3);
    }
  }
  for (const f of b.fences ?? []) {
    const ex = f.x + Math.cos(f.a) * f.len;
    const ey = f.y + Math.sin(f.a) * f.len;
    g.lineStyle(2 * (LINE.r - 2), 0xb0e8f6, (0.14 + 0.12 * flick(4)) * Math.min(1, f.t / 400)).lineBetween(f.x, f.y, ex, ey);
    g.lineStyle(1, 0xffffff, 0.5 + 0.4 * flick(5)).lineBetween(f.x, f.y - 1 + Math.round(flick(6) * 2), ex, ey - 1 + Math.round(flick(7) * 2));
  }
  if (b.mode === 'bashWind') warnSwing(g, m.x, m.y, b.ang, BASH.reach, BASH.half, b.t);
  else if (b.mode === 'maulWind') warnSwing(g, m.x, m.y, b.ang, MAUL.reach, MAUL.half, b.t);
  if (b.mode === 'maulWind' || b.mode === 'lineWind' || b.mode === 'crossWind') {
    const locked = b.mode === 'crossWind' || b.t <= (b.mode === 'maulWind' ? MAUL.lock : LINE.lock);
    for (const l of b.lines ?? []) warnRush(g, l.x, l.y, l.a, l.len, LINE.r, b.t, locked);
  }
}
