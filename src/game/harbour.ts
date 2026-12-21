// Attacks in the drowned harbour. All five commit before the hit. Their footprints drive both
// the combat test and the warning shapes sent to co-op partners.
import type Phaser from 'phaser';
import { F } from '../art/manifest';
import type { MonsterAi } from '../data/monsters';
import { TILE } from '../types';
import type { Hero, Mon } from './ents';
import { steer } from './monsters';
import type { GameScene } from './scene';
import { fillRing, urgency, warnCircle, warnRush } from './warnings';

const attacks = {
  bombard: { from: 68, wind: 660, rest: 1150 },
  pincer: { from: 28, wind: 420, rest: 840 },
  arc: { from: 52, wind: 930, rest: 990 },
  pulse: { from: 46, wind: 760, rest: 940 },
  grapple: { from: 82, wind: 740, rest: 1250 },
};
type Attack = keyof typeof attacks;
export const onCoast = (ai: MonsterAi): ai is Attack => ai in attacks;

const SHELL = { space: 19, r: 12, step: 185 };
const CLAW = { reach: 17, side: 9, r: 14 };
const WIRE = { r: 10, charge: 350 };
const SKIRT = { near: 19, far: 49 };
const HOOK = { length: 92, r: 8, slam: 25 };

function shell(m: Mon, n: number) {
  return { x: m.wx + m.dirX * SHELL.space * n, y: m.wy + m.dirY * SHELL.space * n };
}

function claw(m: Mon, n: number) {
  const d = n ? -CLAW.side : CLAW.side;
  return { x: m.x + m.dirX * CLAW.reach - m.dirY * d, y: m.y + m.dirY * CLAW.reach + m.dirX * d };
}

function wire(m: Mon) {
  return { angle: Math.atan2(m.y - m.sy, m.x - m.sx), length: Math.hypot(m.x - m.sx, m.y - m.sy) };
}

function inLine(v: Hero, x: number, y: number, angle: number, length: number, r: number) {
  const dx = v.x - x, dy = v.y - y;
  const ux = Math.cos(angle), uy = Math.sin(angle);
  const along = dx * ux + dy * uy;
  return along >= 0 && along <= length && Math.abs(dx * uy - dy * ux) <= r;
}

export function hunt(s: GameScene, m: Mon, h: Hero, ai: Attack, dt: number, speed: number, dist: number, a: number, los: boolean): void {
  const p = attacks[ai];
  if (m.state === 'recover') {
    if (m.t <= 0) m.state = 'chase';
    return;
  }
  if (m.state === 'chase') {
    if (ai === 'arc' && !s.afloat(h)) {
      steer(s, m, m.homeX, m.homeY, speed * 0.5, dt, false, false);
      return;
    }
    if (!los || dist > p.from || m.cd > 0) {
      const side = ai === 'pincer' && dist < 68 ? Math.sin(m.anim / 260 + m.seed) * 24 : 0;
      steer(s, m, h.x - Math.sin(a) * side, h.y + Math.cos(a) * side, speed, dt, ai === 'pulse' || ai === 'bombard', true);
      return;
    }
    m.state = 'windup';
    m.t = p.wind;
    m.chain = 0;
    m.sx = m.x;
    m.sy = m.y;
    m.wx = h.x;
    m.wy = h.y;
    m.dirX = Math.cos(a);
    m.dirY = Math.sin(a);
    m.face = h.x < m.x ? -1 : 1;
    if (ai === 'grapple') {
      // The hook catches on solid masonry, even if the hero has already sidestepped it.
      let reach = 0;
      while (reach < HOOK.length && !s.hits(m.x + m.dirX * reach, m.y + m.dirY * reach, 1, true)) reach += 2;
      m.wx = reach;
    }
    return;
  }
  // A gull flies right through the marked row. An eel writes the charged line with its body,
  // then holds still long enough for even a slow skiff to row across it.
  if (ai === 'bombard') steer(s, m, m.wx + m.dirX * 46, m.wy + m.dirY * 46, speed, dt, true, false);
  if (ai === 'arc' && m.t > WIRE.charge) {
    const step = speed * 1.75 * dt / 1000;
    s.moveAfloat(m, m.dirX * step, m.dirY * step, 4);
  }
  if (m.t > 0) return;
  const dmg = m.def.dmg;
  const clear = (v: Hero) => !v.dead && s.world.los(Math.floor(m.x / TILE), Math.floor(m.y / TILE), Math.floor(v.x / TILE), Math.floor(v.y / TILE));
  switch (ai) {
    case 'bombard': {
      const pt = shell(m, m.chain - 1);
      s.fx(F.Punch, pt.x, pt.y, 220);
      s.sfxAt('thud', pt.x, pt.y);
      s.hurtNear(pt.x, pt.y, SHELL.r, dmg, m.x, m.y, { knock: 65 });
      if (++m.chain < 3) { m.t = SHELL.step; return; }
      break;
    }
    case 'pincer': {
      const pt = claw(m, m.chain);
      s.sfxAt('punch', pt.x, pt.y);
      s.fx(F.Punch, pt.x, pt.y, 160);
      for (const v of s.heroes) if (clear(v) && Math.hypot(v.x - pt.x, v.y - pt.y) <= CLAW.r)
        s.hurtHero(v, dmg, m.x, m.y, { melee: m, knock: 100 });
      if (++m.chain < 2) { m.t = 290; return; }
      break;
    }
    case 'arc': {
      const { angle, length } = wire(m);
      s.bolt(m.sx, m.sy, m.x, m.y, 0xafffff);
      s.sfxAt('zap', m.x, m.y);
      for (const v of s.heroes) if (s.afloat(v) && inLine(v, m.sx, m.sy, angle, length, WIRE.r))
        s.hurtHero(v, dmg, m.x, m.y, { shock: true });
      break;
    }
    case 'pulse':
      for (let i = 0; i < 12; i++) s.fx(F.Spark, m.x + Math.cos(i * Math.PI / 6) * 34, m.y + Math.sin(i * Math.PI / 6) * 34, 230);
      s.sfxAt('lamp', m.x, m.y);
      for (const v of s.heroes) {
        const d = Math.hypot(v.x - m.x, v.y - m.y);
        if (d >= SKIRT.near && d <= SKIRT.far && clear(v)) s.hurtHero(v, dmg, m.x, m.y);
      }
      break;
    case 'grapple':
      if (!m.chain) {
        s.bolt(m.x, m.y, m.x + m.dirX * m.wx, m.y + m.dirY * m.wx, 0xffce71);
        s.sfxAt('heave', m.x, m.y);
        for (const v of s.heroes) {
          if (!clear(v) || !inLine(v, m.x, m.y, Math.atan2(m.dirY, m.dirX), m.wx, HOOK.r)) continue;
          const pull = Math.max(0, Math.hypot(v.x - m.x, v.y - m.y) - 11) * 10;
          s.hurtHero(v, dmg - 2, m.x, m.y, { knock: -pull });
        }
        m.chain = 1;
        m.t = 1080;
        return;
      }
      s.sfxAt('slam', m.x, m.y);
      s.fx(F.Punch, m.x, m.y, 320);
      s.hurtNear(m.x, m.y, HOOK.slam, dmg, m.x, m.y, { knock: 220 });
      break;
  }
  m.state = 'recover';
  m.t = p.rest;
  m.cd = p.rest + 230;
}

export function drawHunt(g: Phaser.GameObjects.Graphics, m: Mon, ai: Attack): void {
  switch (ai) {
    case 'bombard':
      for (let i = m.chain; i < 3; i++) {
        const pt = shell(m, i - 1);
        const ms = m.t + SHELL.step * (i - m.chain);
        warnCircle(g, pt.x, pt.y, SHELL.r, ms);
        const y = pt.y - Math.round(Math.min(22, ms / 20));
        g.fillStyle(0x361f31).fillRect(pt.x - 2, y - 2, 5, 5).fillStyle(0xffefd3).fillRect(pt.x - 1, y - 1, 3, 2);
      }
      break;
    case 'pincer':
      for (let n = m.chain; n < 2; n++) {
        const pt = claw(m, n);
        warnCircle(g, pt.x, pt.y, CLAW.r, m.t + (n - m.chain) * 290);
      }
      break;
    case 'arc': {
      const line = wire(m);
      warnRush(g, m.sx, m.sy, line.angle, line.length, WIRE.r, m.t, m.t <= WIRE.charge);
      g.lineStyle(2, 0x93ffff, 0.85).lineBetween(m.sx, m.sy, m.x, m.y);
      break;
    }
    case 'pulse': {
      g.fillStyle(0xff3861, 0.24 + 0.2 * urgency(m.t));
      fillRing(g, m.x, m.y, SKIRT.near, SKIRT.far);
      for (const r of [SKIRT.near, SKIRT.far]) g.lineStyle(1, 0xffc4de, 0.95).strokeCircle(m.x, m.y, r);
      break;
    }
    case 'grapple':
      if (m.chain) warnCircle(g, m.x, m.y, HOOK.slam, m.t);
      else warnRush(g, m.x, m.y, Math.atan2(m.dirY, m.dirX), m.wx, HOOK.r, m.t, true);
  }
}
