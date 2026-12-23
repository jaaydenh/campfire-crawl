// The monsters of the Scoured Waste. None of them attacks the way anything on another map does: nothing here swings,
// lunges, hops, swoops, shoots or comes straight on. A scarab caroms off the walls like a ball. A shardling walks
// round its quarry and sheds a ring of shards. A glazier walks a spot of gathered light after them. A pane bearer
// flashes its pane in their eyes, and for a moment their left is their right. (The fifth, the reflection, is in
// glass.ts with the looking-glasses.)
import type Phaser from 'phaser';
import { F } from '../art/manifest';
import { TILE } from '../types';
import { angDiff, type Hero, type Mon } from './ents';
import { steer } from './monsters';
import type { GameScene } from './scene';

const tx = (px: number): number => Math.floor(px / TILE);
const BODY = 4;

/**
 * A scarab's roll: how far toward its quarry it may bend where it strikes a wall, how far off them it sets out, how
 * many walls it strikes before it stops to unroll, how far it rolls without striking one, how long it lies unrolled,
 * and how long before its touch cuts the same hero again.
 */
export const CAROM = { bend: 1.3, launch: 0.2, bounces: 3, far: 14 * TILE, rest: 700, hit: 700, knock: 110 };
/**
 * A shardling's wake: a shard every so many pixels walked, how near one cuts, how close the ring is drawn, how far
 * round its quarry it aims at a time, how many a prism may have lying, and how long a hero just cut is left alone.
 */
export const WAKE = { every: 9, r: 6, ring: 34, lead: 0.85, cap: 64, spare: 450, from: 7 * TILE, stuck: 260 };
/**
 * A glazier's burning spot: how long it is gathered before it burns, how wide it is, how often it burns whoever
 * stands in it, from how far a glazier works, how far from its quarry the spot is set down, and the rest between.
 */
export const SPOT = { wind: 650, r: 7, tick: 600, from: 7.5 * TILE, off: 34, cd: 2600, blind: 220 };
/**
 * A pane bearer's flash: how long the pane glints first, how far the flash reaches, from how near it is tried, how
 * nearly a hero must be looking at it to be caught, how long their left is their right, and the rest between.
 */
export const FLASH = { wind: 720, reach: 4.5 * TILE, from: 3.6 * TILE, look: 1.2, turn: 2400, cd: 3600, rest: 520 };

/** A shard lying where a shardling walked. */
export interface Shard {
  x: number;
  y: number;
  until: number; // the clock at which it has worn away. Infinity for a prism's, which lie while it lives
  by: Mon;
  dmg: number;
}

/** A spot of gathered light on the floor. */
export interface Spot {
  x: number;
  y: number;
  by: Mon;
  target: Hero;
  live: boolean; // false while it is being gathered: it shows, and does not burn yet
  t: number; // ms left: of the gathering, then of the burning
  tick: number; // ms until it burns whoever stands in it again
  blind: number; // ms its glazier has been unable to see it
}

/** One frame of a scarab. It is a ball on a table: it goes straight, and comes off whatever it strikes. */
export function updateCarom(s: GameScene, m: Mon, h: Hero, dt: number, speed: number, toHero: number): boolean {
  if (m.state === 'recover') {
    // unrolled, on its back: the moment to hit it
    if (m.t <= 0) m.state = 'chase';
    return false;
  }
  if (m.state !== 'attack') {
    // it sets out a little wide of them, so that the first they see of it is off a wall
    const a = toHero + (Math.floor(m.seed * 7 + s.clock / 900) % 2 ? 1 : -1) * CAROM.launch;
    m.dirX = Math.cos(a);
    m.dirY = Math.sin(a);
    m.chain = 0;
    m.sx = 0;
    m.state = 'attack';
  }
  const step = (speed * dt) / 1000;
  const n = Math.max(1, Math.ceil(step / 3));
  let struck = false;
  for (let i = 0; i < n; i++) {
    const dx = (m.dirX * step) / n;
    const dy = (m.dirY * step) / n;
    let hitX = false;
    let hitY = false;
    if (s.hits(m.x + dx, m.y, BODY, false)) hitX = true;
    else m.x += dx;
    if (s.hits(m.x, m.y + dy, BODY, false)) hitY = true;
    else m.y += dy;
    if (!hitX && !hitY) continue;
    // off the wall like a ball off a cushion, and only here does it turn toward them: by so much and no more
    if (hitX) m.dirX = -m.dirX;
    if (hitY) m.dirY = -m.dirY;
    const cur = Math.atan2(m.dirY, m.dirX);
    const want = Math.atan2(h.y - m.y, h.x - m.x);
    const turn = Math.atan2(Math.sin(want - cur), Math.cos(want - cur));
    const a = cur + Math.max(-CAROM.bend, Math.min(CAROM.bend, h.dead ? 0 : turn));
    let nx = Math.cos(a);
    let ny = Math.sin(a);
    // never back into the wall it has just come off
    if (hitX && Math.sign(nx) !== Math.sign(m.dirX)) nx = Math.sign(m.dirX) * 0.25;
    if (hitY && Math.sign(ny) !== Math.sign(m.dirY)) ny = Math.sign(m.dirY) * 0.25;
    const len = Math.hypot(nx, ny) || 1;
    m.dirX = nx / len;
    m.dirY = ny / len;
    m.chain++;
    m.sx = 0;
    struck = true;
    break;
  }
  m.sx += step;
  m.face = m.dirX < 0 ? -1 : 1;
  if (struck && m.spr.visible) s.fx(F.Glint, m.x, m.y - 2, 140);
  if (m.hitCd <= 0) {
    for (const v of s.heroes) {
      if (!v.dead && Math.hypot(v.x - m.x, v.y - m.y) < m.r + 5 && s.hurtHero(v, m.def.dmg, m.x, m.y, { knock: CAROM.knock, glass: true })) m.hitCd = CAROM.hit;
    }
  }
  if (m.chain >= CAROM.bounces || m.sx > CAROM.far) {
    m.state = 'recover';
    m.t = CAROM.rest;
    m.chain = 0;
  }
  return true;
}

/**
 * One frame of a shardling. It never comes at its quarry: it walks round them, drawing the ring in, and sheds as it
 * goes. Its body hurts nobody. What it has shed does.
 */
export function updateWake(s: GameScene, m: Mon, h: Hero, dt: number, speed: number, dist: number, los: boolean): void {
  if (m.state === 'recover') {
    if (m.t <= 0) m.state = 'chase';
    return;
  }
  m.orbit ??= m.seed % 2 < 1 ? 1 : -1;
  const x0 = m.x;
  const y0 = m.y;
  if (dist > WAKE.from || !los) steer(s, m, h.x, h.y, speed, dt, false, true);
  else {
    const a = Math.atan2(m.y - h.y, m.x - h.x) + m.orbit * WAKE.lead;
    const r = Math.max(WAKE.ring, dist - 12);
    steer(s, m, h.x + Math.cos(a) * r, h.y + Math.sin(a) * r, speed, dt, false, false);
  }
  const moved = Math.hypot(m.x - x0, m.y - y0);
  // a wall in the way round: it goes round the other way
  if (moved < (speed * dt) / 1000 * 0.3) {
    m.chain += dt;
    if (m.chain > WAKE.stuck) {
      m.orbit = -m.orbit;
      m.chain = 0;
    }
  } else m.chain = 0;
  if (dist > WAKE.from) return;
  m.shed = (m.shed ?? 0) + moved;
  if (m.shed < WAKE.every) return;
  m.shed = 0;
  const keeps = !!m.def.wake?.keeps;
  s.shards.push({ x: Math.round(m.x), y: Math.round(m.y + 2), until: keeps ? Infinity : s.clock + (m.def.wake?.ms ?? 3000) * (m.elite === 'annealed' ? 2 : 1), by: m, dmg: m.def.dmg });
  if (keeps) {
    // a prism's wake has an end too: the oldest of it goes as the newest is laid
    let mine = 0;
    for (const p of s.shards) if (p.by === m) mine++;
    if (mine > WAKE.cap) s.shards.splice(s.shards.findIndex((p) => p.by === m), 1);
  }
}

/** One frame of a glazier. It stands off, gathers the light, and walks the spot after its quarry while it can see it. */
export function updateBurner(s: GameScene, m: Mon, h: Hero, dt: number, speed: number, dist: number, toHero: number, los: boolean): boolean {
  m.face = h.x < m.x ? -1 : 1;
  const mine = s.spots.some((p) => p.by === m);
  if (m.state === 'windup') {
    if (!mine) {
      // staggered while it gathered, or its quarry got out of its sight: nothing comes of it
      m.state = 'recover';
      m.t = 420;
      m.cd = SPOT.cd * 0.6;
      return false;
    }
    if (m.t <= 0) {
      m.state = 'attack';
      for (const p of s.spots) {
        if (p.by !== m) continue;
        p.live = true;
        p.t = m.def.spot!.ms;
      }
      s.sfxAt('sunlit', m.x, m.y);
    }
    return true;
  }
  if (m.state === 'attack') {
    // it holds the glass up for as long as a spot of its own is out
    if (!mine) {
      m.state = 'recover';
      m.t = 420;
      m.cd = SPOT.cd;
    }
    return false;
  }
  if (m.state === 'recover') {
    if (m.t <= 0) m.state = 'chase';
    return false;
  }
  if (dist > SPOT.from || !los) steer(s, m, h.x, h.y, speed, dt, false, true);
  if (m.cd > 0 || !los || dist > SPOT.from + TILE || h.dead || mine) return false;
  // set down beside them, on the glazier's side, where it can be seen coming
  const n = m.def.spot!.n;
  const back = toHero + Math.PI;
  // light falls only where the glazier can see: never inside a wall, and never round a corner from it
  const lit = (x: number, y: number): boolean => !s.world.solid(tx(x), tx(y)) && s.world.los(tx(m.x), tx(m.y), tx(x), tx(y));
  for (let i = 0; i < n; i++) {
    const side = n === 1 ? (m.seed % 2 < 1 ? 1 : -1) : i ? 1 : -1;
    const wide = n === 1 ? 1.05 : 1.45;
    // out to its side if that ground is lit; if not, nearer the line between them, which is
    const a = [wide, wide * 0.5, 0].map((k) => back + side * k).find((k) => lit(h.x + Math.cos(k) * SPOT.off, h.y + Math.sin(k) * SPOT.off)) ?? back;
    s.spots.push({ x: h.x + Math.cos(a) * SPOT.off, y: h.y + Math.sin(a) * SPOT.off, by: m, target: h, live: false, t: SPOT.wind, tick: 0, blind: 0 });
  }
  m.state = 'windup';
  m.t = SPOT.wind;
  return true;
}

/**
 * One frame of a pane bearer. It walks up, its pane glints, and it flashes: whoever is near, in sight and looking
 * at it is cut a little and turned about. Without its pane it has nothing to fight with, and keeps away.
 */
export function updateDazzler(s: GameScene, m: Mon, h: Hero, dt: number, speed: number, dist: number, los: boolean): boolean {
  const w = s.world;
  if (!m.pane) {
    if (dist < 6 * TILE) steer(s, m, m.x - (h.x - m.x), m.y - (h.y - m.y), speed * 1.15, dt, false, false);
    return false;
  }
  if (m.state === 'recover') {
    if (m.t <= 0) m.state = 'chase';
    return false;
  }
  if (m.state === 'windup') {
    m.face = h.x < m.x ? -1 : 1;
    if (m.t > 0) return true;
    s.fx(F.Glint, m.x + m.face * 5, m.y - 6, 260);
    s.fx(F.Sparkle, m.x + m.face * 5, m.y - 6, 320);
    s.sfxAt('chime', m.x, m.y);
    let caught: Hero | null = null;
    for (const v of s.heroes) {
      if (v.dead || Math.hypot(v.x - m.x, v.y - m.y) > FLASH.reach || !w.los(tx(m.x), tx(m.y), tx(v.x), tx(v.y))) continue;
      // looked away in time: it is only a light at their back
      if (angDiff(v.aim, Math.atan2(m.y - v.y, m.x - v.x)) > FLASH.look) continue;
      if (!s.hurtHero(v, m.def.dmg, m.x, m.y, { knock: 30, glass: true })) continue;
      if (!v.stats.ward) v.turnT = FLASH.turn;
      s.flash(140, 255, 255, 255, v);
      caught ??= v;
      if (!s.toldFlash) {
        s.toldFlash = true;
        s.toast('The pane flashes in your eyes: left is right until they clear. Look away when a pane glints.', 'info', v);
      }
    }
    if (caught && m.def.swaps && !caught.dead && !caught.dash) {
      // a mirror knight is where they were, and they are where it was
      const [hx, hy] = [caught.x, caught.y];
      s.fx(F.Sparkle, hx, hy - 6, 380);
      s.fx(F.Sparkle, m.x, m.y - 6, 380);
      caught.x = m.x;
      caught.y = m.y;
      caught.kx = caught.ky = 0;
      m.x = hx;
      m.y = hy;
      m.kx = m.ky = 0;
    }
    m.state = 'recover';
    m.t = FLASH.rest;
    m.cd = FLASH.cd;
    return false;
  }
  if (dist > FLASH.from * 0.75 || !los) steer(s, m, h.x, h.y, speed, dt, false, true);
  if (m.cd <= 0 && los && dist < FLASH.from && !h.dead) {
    m.state = 'windup';
    m.t = FLASH.wind;
  }
  return false;
}

/** What the glass folk leave lying: shards wear away and cut, spots are walked after their quarry and burn. */
export function updateGlassfolk(s: GameScene, dt: number): void {
  const w = s.world;
  for (const h of s.heroes) if (h.shardT) h.shardT = Math.max(0, h.shardT - dt);
  if (s.shards.length) {
    for (const h of s.heroes) {
      if (h.dead || h.dash || (h.shardT ?? 0) > 0) continue;
      const i = s.shards.findIndex((p) => Math.hypot(p.x - h.x, p.y - h.y) < WAKE.r);
      if (i < 0) continue;
      const p = s.shards[i];
      if (!s.hurtHero(h, p.dmg, p.x, p.y, { knock: 50, glass: true })) continue;
      // it is trodden to dust, and leaves a gap in the ring
      s.shards.splice(i, 1);
      h.shardT = WAKE.spare;
      s.sfxAt('shatter', p.x, p.y);
      for (let k = 0; k < 4; k++) s.fleck(p.x, p.y, k % 2 ? 0xffffff : 0x9fe0d0, { dx: (k - 1.5) * 5, dy: -3, rise: 5, ms: 300, size: 1 });
      if (!s.toldWake) {
        s.toldWake = true;
        s.toast('Shards underfoot. A shardling sheds where it walks: do not let it ring you in.', 'info', h);
      }
    }
    s.shards = s.shards.filter((p) => (p.until === Infinity ? !p.by.dead : p.until > s.clock));
  }
  for (const p of s.spots) {
    const m = p.by;
    p.tick -= dt;
    // its glazier is felled or staggered, or cannot see it: it goes out
    p.blind = w.los(tx(m.x), tx(m.y), tx(p.x), tx(p.y)) ? 0 : p.blind + dt;
    if (m.dead || m.stunT > 0 || !m.alerted || p.blind > SPOT.blind) {
      p.t = 0;
      continue;
    }
    if (!p.live) continue; // its glazier says when it is gathered
    p.t -= dt;
    if (p.t <= 0) continue;
    let q = p.target;
    if (q.dead) {
      const other = s.heroes.filter((v) => !v.dead).sort((a, b) => Math.hypot(a.x - p.x, a.y - p.y) - Math.hypot(b.x - p.x, b.y - p.y))[0];
      if (!other) {
        p.t = 0;
        continue;
      }
      q = p.target = other;
    }
    const d = Math.hypot(q.x - p.x, q.y - p.y);
    const step = Math.min(d, (m.def.spot!.speed * (m.elite === 'gaffer' ? 1.2 : 1) * dt) / 1000);
    if (d > 0.5) {
      p.x += ((q.x - p.x) / d) * step;
      p.y += ((q.y - p.y) / d) * step;
    }
    if (p.tick > 0) continue;
    for (const v of s.heroes) {
      if (v.dead || Math.hypot(v.x - p.x, v.y - p.y) > SPOT.r + 2) continue;
      // it burns often, so each burn is half a blow: standing in it is what kills
      if (!s.hurtHero(v, Math.max(1, Math.round(m.def.dmg * 0.5)), p.x, p.y + 4, { knock: 20, beam: true })) continue;
      p.tick = SPOT.tick;
      s.sfxAt('sizzle', p.x, p.y);
      if (!s.toldSpot) {
        s.toldSpot = true;
        s.toast('A burning glass is on you. Keep moving, or put something solid between you and the glazier.', 'info', v);
      }
    }
  }
  if (s.spots.length) s.spots = s.spots.filter((p) => p.t > 0);
}

type Pen = Phaser.GameObjects.Graphics;

/** Shards, spots, a glinting pane and the mark over a hero whose left is their right: all on the warnings layer. */
export function drawGlassfolk(s: GameScene, g: Pen, visible: Uint8Array): void {
  const w = s.world;
  const sees = (x: number, y: number): boolean => !!visible[w.idx(tx(x), tx(y))];
  for (const p of s.shards) {
    if (!sees(p.x, p.y)) continue;
    const left = p.until - s.clock;
    if (left < 600 && Math.floor(s.clock / 70) % 2) continue; // wearing away
    const k = Math.floor(p.x * 7 + p.y * 13) % 3;
    const twinkle = (s.clock + p.x * 31 + p.y * 17) % 900 < 120;
    // A hot cutting edge distinguishes the wake from flecks of cold glaze.
    g.fillStyle(0x321d3e, 0.95).fillRect(p.x - 2, p.y - 1, 5, 3).fillRect(p.x - 1 + k, p.y - 3, 2, 4);
    g.fillStyle(twinkle ? 0xffffff : 0xff7976, 1).fillRect(p.x - 2, p.y, 4, 1).fillRect(p.x - 1, p.y - 1, 2, 1);
    g.fillStyle(0xffffff, 1).fillRect(p.x + k - 1, p.y - 2, 1, 2);
  }
  for (const p of s.spots) {
    if (!sees(p.x, p.y)) continue;
    const x = Math.round(p.x);
    const y = Math.round(p.y);
    if (!p.live) {
      // being gathered: a point of light that swells, and does not burn yet
      const k = 1 - Math.max(0, Math.min(1, p.by.t / SPOT.wind));
      g.fillStyle(0xfff3a8, 0.35 + 0.3 * k).fillCircle(x, y, 1 + Math.round(k * (SPOT.r - 3)));
      continue;
    }
    const ending = p.t < 500 && Math.floor(s.clock / 80) % 2;
    const flick = Math.floor(s.clock / 60) % 2;
    g.fillStyle(0xb33332, ending ? 0.36 : 0.85).fillCircle(x, y, SPOT.r + flick);
    g.fillStyle(0xffad32, ending ? 0.4 : 0.95).fillCircle(x, y, SPOT.r - 1);
    g.fillStyle(0xffffff, ending ? 0.5 : 0.95).fillCircle(x, y, SPOT.r - 3);
    // motes of light on the way down from its glass, so that it is plain whose it is
    const m = p.by;
    if (sees(m.x, m.y)) {
      for (let i = 1; i <= 4; i++) {
        const f = ((s.clock / 700 + i / 4) % 1);
        g.fillStyle(0xfff3a8, 0.7 * (1 - f * 0.5)).fillRect(Math.round(m.x + m.face * 5 + (p.x - m.x - m.face * 5) * f), Math.round(m.y - 9 + (p.y - m.y + 9) * f), 1, 1);
      }
    }
  }
  for (const m of s.mons) {
    if (m.dead || m.def.ai !== 'dazzler' || m.state !== 'windup' || !m.pane || !sees(m.x, m.y)) continue;
    // the glint on the pane: a star that grows until the flash
    const k = 1 - Math.max(0, m.t) / FLASH.wind;
    const x = Math.round(m.x + m.face * 5);
    const y = Math.round(m.y - 6);
    const arm = 1 + Math.round(k * 5);
    g.fillStyle(0xffffff, 0.95).fillRect(x - arm, y, arm * 2 + 1, 1).fillRect(x, y - arm, 1, arm * 2 + 1);
    g.fillStyle(0xfff3a8, 0.9).fillRect(x - 1, y - 1, 3, 3);
  }
  for (const h of s.heroes) {
    if (h.dead || !(h.turnT > 0) || !sees(h.x, h.y)) continue;
    // two little arrows over their head, pointing past each other
    const x = Math.round(h.x);
    const y = Math.round(h.y) - 21 - (Math.floor(s.clock / 160) % 2);
    g.fillStyle(0xfff3a8, 1).fillRect(x - 4, y, 4, 1).fillRect(x - 4, y - 1, 1, 3).fillRect(x + 1, y + 3, 4, 1).fillRect(x + 4, y + 2, 1, 3);
  }
}
