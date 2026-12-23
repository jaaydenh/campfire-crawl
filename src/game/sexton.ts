// The Pale Sexton, mini-boss of the crypt. He comes on steadily with his scythe, throws bones, and calls dead hands
// up through the floor. From his second phase he draws the dark round himself: nothing hurts him in it, and only
// the light of a soul lamp strips it off. He puts the hall's lamps out as he does it, so one has to be lit again.
import { lampTeeth, urgency, warnCircle, warnVolley, warnSwing } from './warnings';
import type Phaser from 'phaser';
import { F } from '../art/manifest';
import { TILE } from '../types';
import { angDiff, exposeBoss, type Hero, type Mon } from './ents';
import { steer } from './monsters';
import { DEPTH, type GameScene } from './scene';

const WALK = { speed: 36, enraged: 46, veiled: 1.35 }; // he walks the hero down, faster in the dark
const SWEEP = { from: 30, wind: 560, reach: 44, half: 1.35, knock: 240, rest: 650 }; // the scythe, when the hero is close
const BONES = { wind: 460, speed: 122, life: 2300, cd: 2900, min: 46 }; // a fan of thrown bones
const HANDS = { wind: 900, r: 12, cd: 5600, spread: 52 }; // hands from the floor: one under each hero, the rest around the one he is after
const VEIL = { wind: 900, ms: 9000, cd: 15000, burnt: 2200, snuff: 340 }; // the dark he draws round him, and how long he reels when light strips it
const REAP = { wind: 720, lock: 260, wait: 430, r: 40, cd: 9500, min: 50, behind: 22 }; // tier 2: he steps out of the dark beside the hero and cuts all the way round
const STORM = { wind: 950, ms: 2600, every: 105, turn: 0.4, speed: 96, life: 2300, cd: 15000 }; // tier 3: he stands and throws bones in a turning spiral

/** His cooldowns at the start of a phase. */
export const SEXTON_CDS = (phase: number): Record<string, number> => ({ bones: 1800, hands: 3400, veil: phase >= 1 ? 3200 : 1e9, reap: 5200, storm: 8000 });

/** Fresh cooldowns after a phase breaks. The dark he had about him goes with his guard. */
export function sextonBreak(s: GameScene, m: Mon): void {
  const b = m.boss!;
  b.cd = SEXTON_CDS(b.phase);
  b.marks = [];
  b.veil = 0;
  m.spr.setAlpha(1);
}

/** Soul light, or the toll of a bell, tears the dark off him and leaves him reeling. */
export function stripVeil(s: GameScene, m: Mon): void {
  const b = m.boss!;
  if (b.veil <= 0 || b.mode === 'break') return;
  b.veil = 0;
  exposeBoss(b, VEIL.burnt);
  b.marks = [];
  const ring = s.add.circle(m.x, m.y - 6, 30, 0xcfe8ff, 0.3).setStrokeStyle(2, 0xffffff).setDepth(DEPTH.fx).setScale(0.3);
  s.tweens.add({ targets: ring, scale: 1, alpha: 0, duration: 280, onComplete: () => ring.destroy() });
  for (let n = 0; n < 6; n++) s.fx(F.Soul, m.x + (Math.random() - 0.5) * 22, m.y - 8 + (Math.random() - 0.5) * 18, 500);
  s.sfx('wail');
  s.shake(220, 0.005);
  s.toast('The light strips the dark from him. Strike now!', 'good');
}

/** How many bones he throws in a fan. */
const fan = (phase: number): [number, number] => (phase >= 2 ? [5, 0.52] : [3, 0.3]);

export function updateSexton(s: GameScene, m: Mon, h: Hero, dt: number, dist: number, toHero: number, los: boolean): void {
  const b = m.boss!;
  const enraged = b.phase >= 2;
  const fast = enraged ? 0.8 : 1;
  const moves = s.tier.bossMoves.sexton ?? [];
  const dmg = m.def.dmg;
  b.t -= dt;
  if (b.mode !== 'idle' && b.mode !== 'break') for (const k of Object.keys(b.cd)) b.cd[k] -= dt;
  const bone = (a: number, speed: number, life: number) =>
    s.addProj(m.x + Math.cos(a) * 10, m.y - 6 + Math.sin(a) * 10, Math.cos(a) * speed, Math.sin(a) * speed, { frame: F.Bone, dmg: Math.max(1, Math.round(dmg * 0.7)), life, owner: null, spin: 10, r: 4 });
  const burst = (x: number, y: number, r: number, color: number) => {
    const ring = s.add.circle(x, y, r, color, 0.3).setStrokeStyle(2, 0xffffff).setDepth(DEPTH.fx).setScale(0.3);
    s.tweens.add({ targets: ring, scale: 1, alpha: 0, duration: 280, onComplete: () => ring.destroy() });
  };

  // the dark about him: it runs out in time, and a soul lamp's light strips it at once and leaves him reeling
  if (b.veil > 0 && b.mode !== 'break') {
    b.veil -= dt;
    // only a lamp's light is strong enough: the little light a hero may carry does not reach through it
    if (s.world.lampLight(m.x, m.y)) stripVeil(s, m);
    else if (b.veil <= 0) s.sfx('snuff');
  }
  const veiled = b.veil > 0;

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
      steer(s, m, h.x, h.y, (enraged ? WALK.enraged : WALK.speed) * (veiled ? WALK.veiled : 1) * (m.slowT > 0 ? 0.6 : 1), dt, false, true);
      if (b.phase >= 1 && !veiled && b.cd.veil <= 0) {
        b.mode = 'veilWind';
        b.t = VEIL.wind * fast;
        s.sfx('bossRoar');
      } else if (moves.includes('storm') && b.cd.storm <= 0 && los) {
        b.mode = 'stormWind';
        b.t = STORM.wind * fast;
        s.sfx('bossRoar');
      } else if (moves.includes('reap') && b.cd.reap <= 0 && dist > REAP.min) {
        b.mode = 'reapWind';
        b.t = REAP.wind * fast;
        b.tx = h.x;
        b.ty = h.y;
        s.sfx('wail');
      } else if (dist < SWEEP.from) {
        b.mode = 'sweepWind';
        b.t = SWEEP.wind * fast;
        b.ang = toHero;
      } else if (b.cd.hands <= 0 && los) {
        b.mode = 'handsWind';
        b.t = HANDS.wind * fast;
        b.marks = s.heroes.filter((v) => !v.dead).map((v) => ({ x: v.x, y: v.y, r: HANDS.r }));
        for (let tries = 0; tries < 30 && b.marks.length < 3 + b.phase + s.heroes.length; tries++) {
          const a = Math.random() * Math.PI * 2;
          const d = 20 + Math.random() * (HANDS.spread - 20);
          const x = h.x + Math.cos(a) * d;
          const y = h.y + Math.sin(a) * d;
          if (s.world.walkable(Math.floor(x / TILE), Math.floor(y / TILE)) && b.marks.every((k) => Math.hypot(k.x - x, k.y - y) > HANDS.r * 1.5)) b.marks.push({ x, y, r: HANDS.r });
        }
      } else if (b.cd.bones <= 0 && dist > BONES.min && los) {
        b.mode = 'bonesWind';
        b.t = BONES.wind * fast;
        b.ang = toHero;
      }
      break;
    case 'sweepWind':
      if (b.t > 260) b.ang = toHero;
      if (b.t <= 0) {
        s.sfx('swing');
        const spr = s.add.image(m.x + Math.cos(b.ang) * 20, m.y - 6 + Math.sin(b.ang) * 20, 'fx', F.Slash0).setRotation(b.ang).setScale(2.6).setTint(0xcfd8ff).setDepth(DEPTH.fx);
        s.tweens.add({ targets: spr, alpha: 0, duration: 190, onComplete: () => spr.destroy() });
        // the scythe cuts whoever is in its arc, not only the hero he was looking at
        for (const v of s.heroes) {
          const a = Math.atan2(v.y - m.y, v.x - m.x);
          if (!v.dead && Math.hypot(v.x - m.x, v.y - m.y) < SWEEP.reach && angDiff(a, b.ang) < SWEEP.half) s.hurtHero(v, dmg, m.x, m.y, { knock: SWEEP.knock });
        }
        b.mode = 'recover';
        b.t = SWEEP.rest * fast;
      }
      break;
    case 'bonesWind':
      if (b.t > 160) b.ang = toHero;
      if (b.t <= 0) {
        const [n, spread] = fan(b.phase);
        for (let i = 0; i < n; i++) bone(b.ang + (i / (n - 1) - 0.5) * 2 * spread, BONES.speed, BONES.life);
        s.sfx('shoot');
        b.cd.bones = BONES.cd * fast;
        b.mode = 'recover';
        b.t = 360;
      }
      break;
    case 'handsWind':
      if (b.t <= 0) {
        s.sfx('rise');
        for (const k of b.marks) {
          s.fx(F.Hand, k.x, k.y - 4, 520);
          s.hurtNear(k.x, k.y, k.r + 3, dmg, k.x, k.y + 4, { knock: 0, slow: true });
        }
        s.shake(140, 0.004);
        b.marks = [];
        b.cd.hands = HANDS.cd * fast;
        b.mode = 'recover';
        b.t = 800 * fast;
      }
      break;
    case 'veilWind':
      if (b.t <= 0) {
        b.veil = VEIL.ms + (enraged ? 3000 : 0);
        b.told = false;
        b.cd.veil = VEIL.cd * fast + b.veil;
        s.snuffLamps(m.x, m.y, VEIL.snuff);
        burst(m.x, m.y - 6, 34, 0x6a5aa8);
        s.sfx('wail');
        s.toast('The Sexton pulls the dark about him, and the lamps go out. Light one and draw him into it.', 'bad');
        b.mode = 'recover';
        b.t = 500;
      }
      break;
    case 'reapWind':
      // where he means to step out follows the hero until just before he goes
      if (b.t > REAP.lock && !h.dead) {
        b.tx = h.x;
        b.ty = h.y;
      }
      if (b.t <= 0) {
        // out of the dark behind the hero's back, or as near to it as there is room
        const back = h.aim + Math.PI;
        const spots = [0, 0.8, -0.8, 1.6, -1.6, 2.4, -2.4, Math.PI].map((o) => [b.tx + Math.cos(back + o) * REAP.behind, b.ty + Math.sin(back + o) * REAP.behind]);
        const spot = spots.find(([x, y]) => !s.hits(x, y, 8, false));
        if (!spot) {
          b.mode = 'walk';
          b.cd.reap = 2500;
          break;
        }
        s.fx(F.Poof0, m.x, m.y - 6, 300);
        [m.x, m.y] = spot;
        m.kx = m.ky = 0;
        b.mode = 'reap';
        b.t = REAP.wait * fast;
        s.sfx('dash');
      }
      break;
    case 'reap':
      if (b.t <= 0) {
        burst(m.x, m.y, REAP.r, 0xcfd8ff);
        s.sfx('swing');
        s.shake(200, 0.006);
        s.hurtNear(m.x, m.y, REAP.r + 3, dmg + 1, m.x, m.y, { knock: 280 });
        b.cd.reap = REAP.cd * fast;
        b.mode = 'recover';
        b.t = 800 * fast;
      }
      break;
    case 'stormWind':
      if (b.t <= 0) {
        b.mode = 'storm';
        b.t = STORM.ms;
        b.ang = toHero + 0.8;
        b.chain = Math.random() < 0.5 ? 1 : -1; // which way it turns
        b.near = 0;
      }
      break;
    case 'storm': {
      b.near += dt;
      const arms = enraged ? 3 : 2;
      while (b.near >= STORM.every) {
        b.near -= STORM.every;
        for (let i = 0; i < arms; i++) bone(b.ang + (i / arms) * Math.PI * 2, STORM.speed, STORM.life);
        b.ang += STORM.turn * b.chain;
        s.sfx('shoot');
      }
      if (b.t <= 0) {
        b.cd.storm = STORM.cd * fast;
        b.near = 0;
        b.chain = 0;
        b.mode = 'recover';
        b.t = 1000;
      }
      break;
    }
  }

  const raised = b.mode === 'sweepWind' || b.mode === 'bonesWind' || b.mode === 'handsWind' || b.mode === 'veilWind' || b.mode === 'reap' || b.mode === 'stormWind' || b.mode === 'storm';
  const base = b.phase * 3;
  m.spr.setFrame(raised ? base + 2 : base + (b.mode === 'walk' ? Math.floor(m.anim / 240) % 2 : 0));
  // going into the dark to reap he thins to almost nothing; veiled, he is a shape in smoke
  const fade = b.mode === 'reapWind' ? 0.2 + 0.6 * Math.max(0, b.t / (REAP.wind * fast)) : b.veil > 0 ? 0.72 : 1;
  m.spr.setAlpha(fade);
  if (b.mode !== 'storm' && Math.abs(h.x - m.x) > 3) m.face = h.x < m.x ? -1 : 1;
}

/** Red warnings for what the Sexton is about to do, and the dark he wears. */
export function drawSexton(s: GameScene, g: Phaser.GameObjects.Graphics, m: Mon): void {
  const b = m.boss!;
  const k = urgency(b.t);
  const flash = 0.18 + 0.22 * k;
  // Follow the lantern arm's existing poses. It disappears with him in the dark.
  if (b.veil <= 0 && b.mode !== 'reapWind' && b.mode !== 'reap') {
    const x = Math.round(m.x) + (m.spr.flipX ? 12 : -13);
    const y = Math.round(m.y) + (Number(m.spr.frame.name) % 3 === 0 ? 3 : 4);
    const flame = b.phase === 2 ? 0xff66ad : 0x70fff5;
    g.fillStyle(flame, 0.11).fillCircle(x, y, 12);
    g.fillStyle(flame, 0.2).fillCircle(x, y, 6);
  }
  if (b.mode === 'stun' && b.opening) {
    const fade = Math.max(0, 1 - (b.opening - b.t) / 500);
    if (fade) lampTeeth(g, m.x, m.y - 6, 23 - Math.round(10 * fade), fade);
  }
  if (b.veil > 0) {
    // smoke turning round him, thinning as it runs out
    const k = Math.min(1, b.veil / 1500);
    g.lineStyle(2, 0x8a6cff, 0.55 * k);
    for (let n = 0; n < 3; n++) {
      const a = s.clock / 260 + n * 2.1;
      g.beginPath();
      g.arc(m.x, m.y - 6, 15, a, a + 1.3);
      g.strokePath();
    }
  }
  if (b.mode === 'sweepWind') {
    warnSwing(g, m.x, m.y, b.ang, SWEEP.reach, SWEEP.half, b.t);
  } else if (b.mode === 'bonesWind') {
    const [n, spread] = fan(b.phase);
    warnVolley(g, m.x, m.y - 6, b.ang, n, spread, 130, b.t);
  } else if (b.mode === 'handsWind') {
    for (const mark of b.marks) {
      warnCircle(g, mark.x, mark.y, mark.r + 3, b.t);
      const x = Math.round(mark.x), y = Math.round(mark.y) - Math.round(4 * k);
      g.fillStyle(0xcfd8ff, 0.9).fillRect(x - 3, y, 1, 3).fillRect(x, y - 2, 1, 5).fillRect(x + 3, y, 1, 3);
    }
  } else if (b.mode === 'veilWind') {
    g.fillStyle(0x8a6cff, flash);
    g.fillCircle(m.x, m.y - 6, 20);
  } else if (b.mode === 'reapWind') {
    warnCircle(g, b.tx, b.ty, REAP.r + 3, b.t + REAP.wait, b.t > REAP.lock);
  } else if (b.mode === 'reap') {
    warnCircle(g, m.x, m.y, REAP.r + 3, b.t);
  } else if (b.mode === 'stormWind') {
    warnCircle(g, m.x, m.y - 4, 24, b.t);
  }
}
