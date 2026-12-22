// The Silvered Regent, mini-boss of the Scoured Waste. Nothing he does is another boss's: he is fought with the
// mausoleum's own mirrors. He never comes for the party. He stands where the hero he is after would be seen in a
// mirror laid along the seam of his hall, and walks to keep there, a little slower than they do. He never strikes
// first either: every blow that lands on him he gives back a beat later, a cut for a cut and a sliver for a shot.
// What he does of his own accord is throw discs of glass, which fly slowly and rebound off every wall and pillar.
// One that has rebounded breaks on him and leaves him reeling, so the way to open him up is to stand where your
// reflection puts him in a disc's way. As he cracks the seam turns: left for right, then up for down, then both.
import type Phaser from 'phaser';
import { F } from '../art/manifest';
import { scaleDmg } from '../data/tiers';
import { TILE } from '../types';
import { angDiff, exposeBoss, type Hero, type Mon, type Proj } from './ents';
import { steer } from './monsters';
import { DEPTH, type GameScene } from './scene';
import { urgency } from './warnings';

type Seam = 'x' | 'y' | 'both';
/** The way his hall is mirrored in each phase. */
const SEAMS: Seam[] = ['x', 'y', 'both'];
const WALK = [46, 54, 62]; // how fast he keeps his place, by phase: always slower than a hero walks
/** His answer to a blow: how long it is coming by phase, the cut he gives back, and the sliver he gives back for a shot. */
const ANSWER = { wind: [480, 420, 360], reach: 38, half: 1.2, knock: 240, cd: 900, rest: 420, shard: 215, life: 1500 };
/** His discs: the throw, how often and how many by phase, how they fly, how often they rebound, and how many may be in the air. */
const DISC = { wind: 620, cd: [4200, 3600, 3000], n: [1, 2, 3], speed: 84, life: 9500, rebounds: [4, 5, 6], r: 5, max: [2, 4, 6], off: 0.5, dmg: 4 };
const REEL = 2600; // how long his own disc leaves him reeling
/** Tier 3: how often the seam swings round, and for how long that is seen coming. */
const TURN = { every: 9000, warn: 1300 };
const SILVER = 0xe8f0f4;
const GOLD = 0xf8cb3a;

/** His cooldowns at the start of a phase. */
export const REGENT_CDS = (): Record<string, number> => ({ disc: 2400 });

/** The middle of his hall, in pixels. */
function middle(s: GameScene): { x: number; y: number } {
  const a = s.def.boss.arena;
  return { x: ((a.x0 + a.x1 + 1) / 2) * TILE, y: ((a.y0 + a.y1 + 1) / 2) * TILE };
}

/** Where a hero is seen in the hall's mirror: where he stands. Kept a little inside the walls. */
function image(s: GameScene, seam: Seam, h: { x: number; y: number }): { x: number; y: number } {
  const a = s.def.boss.arena;
  const c = middle(s);
  const x = seam === 'y' ? h.x : 2 * c.x - h.x;
  const y = seam === 'x' ? h.y : 2 * c.y - h.y;
  return { x: Math.max(a.x0 * TILE + 10, Math.min((a.x1 + 1) * TILE - 10, x)), y: Math.max(a.y0 * TILE + 12, Math.min((a.y1 + 1) * TILE - 6, y)) };
}

/** The seam as it lies now: set from his phase the first time it is asked for. */
const seamOf = (m: Mon): Seam => (m.boss!.seam ??= SEAMS[m.boss!.phase] ?? 'both');

/** The next way the seam can lie after this one. */
const nextSeam = (seam: Seam): Seam => (seam === 'x' ? 'y' : seam === 'y' ? 'both' : 'x');

function shatterFx(s: GameScene, x: number, y: number): void {
  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * Math.PI * 2;
    s.fleck(x, y, i % 2 ? 0xffffff : 0xd8f4ec, { dx: Math.cos(a) * 16, dy: Math.sin(a) * 12, rise: 6, ms: 380, size: 2 });
  }
  s.fx(F.Glint, x, y, 320);
  s.sfxAt('shatter', x, y);
}

/**
 * A blow has landed on him: he will give it back. `by` struck it, from where they stand now. Nothing is given back
 * while he reels, or while he is already answering, or for a moment after an answer: quick blows do not stack up.
 * What he gives back goes by where the striker stands and not by what they struck with: a cut for anyone within his
 * reach, a sliver for anyone beyond it. An arrow loosed at arm's length is answered with the cut.
 */
export function regentStruck(s: GameScene, m: Mon, by: Hero | null): void {
  const b = m.boss!;
  if (!by || by.dead || b.mode === 'stun' || b.mode === 'break' || b.mode === 'idle' || b.mode === 'answerWind' || (b.answerCd ?? 0) > 0 || m.hp <= 0) return;
  // out of his reach: the same reach his cut lands within, so nobody stands where the cut is chosen and misses
  const shot = Math.hypot(by.x - m.x, by.y - m.y) > ANSWER.reach;
  b.answer = { x: by.x, y: by.y, shot };
  b.mode = 'answerWind';
  b.t = ANSWER.wind[b.phase] ?? ANSWER.wind[2];
  b.ang = Math.atan2(by.y - m.y, by.x - m.x);
  s.sfxAt('chime', m.x, m.y);
  if (!b.told) {
    b.told = true;
    s.toast('He gives back every blow a beat later. Strike, then be somewhere else.', 'info');
  }
}

/** One of his discs has rebounded for the first time: on tier 2 and up it breaks in two, and the halves part. */
export function splitDisc(s: GameScene, p: Proj): void {
  p.disc = 'half';
  const a = Math.atan2(p.vy, p.vx);
  const sp = Math.hypot(p.vx, p.vy);
  p.vx = Math.cos(a + 0.32) * sp;
  p.vy = Math.sin(a + 0.32) * sp;
  const q = s.addProj(p.x, p.y, Math.cos(a - 0.32) * sp, Math.sin(a - 0.32) * sp, { frame: F.Disc1, dmg: p.dmg, life: p.life, owner: null, spin: -p.spin, r: p.r - 1, bounces: p.bounces, glass: true, disc: 'half' });
  q.bounced = p.bounced;
  p.r -= 1;
  p.spr.setScale(0.8);
  q.spr.setScale(0.8);
  s.fx(F.Glint, p.x, p.y, 220);
}

export function regentBreak(_s: GameScene, m: Mon): void {
  const b = m.boss!;
  b.seam = SEAMS[b.phase] ?? 'both';
  b.answer = null;
  b.answerCd = 0;
  b.turnT = TURN.every;
  b.turnTo = undefined;
  b.cd = REGENT_CDS();
}

export function updateRegent(s: GameScene, m: Mon, h: Hero, dt: number, _dist: number, toHero: number, _los: boolean): void {
  const b = m.boss!;
  const phase = Math.min(b.phase, 2);
  const moves = s.tier.bossMoves.regent ?? [];
  const seam = seamOf(m);
  const awake = b.mode !== 'idle' && b.mode !== 'break';
  b.t -= dt;
  if (awake) {
    b.cd.disc -= dt;
    b.answerCd = (b.answerCd ?? 0) - dt;
  }
  // a disc that has rebounded breaks on him
  if (awake && b.mode !== 'stun') {
    for (const p of s.projs) {
      if (!p.disc || p.bounced < 1 || p.life <= 0 || Math.hypot(p.x - m.x, p.y - (m.y - 6)) > m.r + p.r + 2) continue;
      p.life = 0;
      shatterFx(s, p.x, p.y);
      s.shake(220, 0.006);
      exposeBoss(b, REEL);
      b.answer = null;
      if (!s.toldDisc) {
        s.toldDisc = true;
        s.toast('His own disc breaks on him. Strike now, while he reels!', 'good');
      }
      break;
    }
  }
  // tier 3: the seam swings round, and where he stands swings with it
  if (moves.includes('turn') && awake) {
    b.turnT = (b.turnT ?? TURN.every) - dt;
    if (b.turnT <= TURN.warn && !b.turnTo) {
      b.turnTo = nextSeam(seam);
      s.sfx('pivot');
    }
    if (b.turnT <= 0) {
      b.seam = b.turnTo ?? nextSeam(seam);
      b.turnTo = undefined;
      b.turnT = TURN.every;
      s.flash(120, 232, 240, 244);
    }
  }
  switch (b.mode) {
    case 'idle':
      break;
    case 'break':
    case 'recover':
    case 'stun':
      if (b.t <= 0) b.mode = 'walk';
      break;
    case 'walk': {
      if (h.dead) break;
      const at = image(s, seamOf(m), h);
      steer(s, m, at.x, at.y, WALK[phase] * (m.slowT > 0 ? 0.6 : 1), dt, false, false);
      if (b.cd.disc <= 0 && s.projs.filter((p) => p.disc).length < DISC.max[phase]) {
        b.mode = 'discWind';
        b.t = DISC.wind;
        b.ang = toHero;
      }
      break;
    }
    case 'discWind':
      if (b.t > 200 && !h.dead) b.ang = toHero;
      if (b.t <= 0) {
        // never straight at them: a disc is something to be read off the walls, not dodged point-blank
        const n = DISC.n[phase];
        b.chain++;
        for (let i = 0; i < n; i++) {
          // one to a side, turn about; two, one to either side; a third goes wider still, on the side that turns about
          const turn = b.chain % 2 ? 1 : -1;
          const side = n === 1 ? turn : i === 0 ? -1 : i === 1 ? 1 : 2 * turn;
          const a = b.ang + side * DISC.off;
          s.addProj(m.x + Math.cos(a) * 12, m.y - 6 + Math.sin(a) * 12, Math.cos(a) * DISC.speed, Math.sin(a) * DISC.speed, {
            frame: F.Disc0, dmg: scaleDmg(DISC.dmg, s.tier), life: DISC.life, owner: null, spin: 9, r: DISC.r, bounces: DISC.rebounds[phase], glass: true, disc: moves.includes('split') ? 'whole' : 'half',
          });
        }
        s.sfx('swing');
        b.cd.disc = DISC.cd[phase];
        b.mode = 'recover';
        b.t = 360;
      }
      break;
    case 'answerWind':
      if (b.t <= 0) {
        const ans = b.answer;
        b.answer = null;
        b.answerCd = ANSWER.cd;
        b.mode = 'recover';
        b.t = ANSWER.rest;
        if (!ans) break;
        if (ans.shot) {
          // a sliver, back along the line the shot came by
          const a = Math.atan2(ans.y - 3 - (m.y - 6), ans.x - m.x);
          s.addProj(m.x + Math.cos(a) * 10, m.y - 6 + Math.sin(a) * 10, Math.cos(a) * ANSWER.shard, Math.sin(a) * ANSWER.shard, { frame: F.Shard, dmg: scaleDmg(4, s.tier), life: ANSWER.life, owner: null, bounces: 1, glass: true, scale: 1.3 });
          s.sfx('shoot');
        } else {
          // the cut he was given, given back toward where it came from
          s.sfx('swing');
          const spr = s.add.image(m.x + Math.cos(b.ang) * 17, m.y - 6 + Math.sin(b.ang) * 17, 'fx', F.Slash0).setRotation(b.ang).setScale(2).setTint(SILVER).setDepth(DEPTH.fx);
          s.tweens.add({ targets: spr, alpha: 0, duration: 180, onComplete: () => spr.destroy() });
          for (const v of s.heroes) {
            if (v.dead || Math.hypot(v.x - m.x, v.y - m.y) > ANSWER.reach || angDiff(Math.atan2(v.y - m.y, v.x - m.x), b.ang) > ANSWER.half) continue;
            s.hurtHero(v, m.def.dmg, m.x, m.y, { knock: ANSWER.knock, glass: true });
          }
        }
      }
      break;
  }
  const wind = b.mode === 'discWind' || b.mode === 'answerWind';
  const base = phase * 3;
  m.spr.setFrame(wind ? base + 2 : base + (b.mode === 'walk' ? Math.floor(m.anim / 220) % 2 : 0));
  if (Math.abs(h.x - m.x) > 3) m.face = h.x < m.x ? -1 : 1;
}

/** A small stud of light on the floor. */
function stud(g: Phaser.GameObjects.Graphics, x: number, y: number, tint: number, alpha: number): void {
  g.fillStyle(tint, alpha).fillRect(Math.round(x) - 1, Math.round(y), 3, 1).fillRect(Math.round(x), Math.round(y) - 1, 1, 3);
}

/** The studs that mark a seam: a column of them, a row, or for a hall mirrored both ways, a ring about its middle. */
function drawSeam(s: GameScene, g: Phaser.GameObjects.Graphics, seam: Seam, tint: number, alpha: number): void {
  const a = s.def.boss.arena;
  const c = middle(s);
  if (seam === 'x') for (let y = a.y0 * TILE + 8; y < (a.y1 + 1) * TILE; y += TILE) stud(g, c.x, y, tint, alpha);
  else if (seam === 'y') for (let x = a.x0 * TILE + 8; x < (a.x1 + 1) * TILE; x += TILE) stud(g, x, c.y, tint, alpha);
  else for (let i = 0; i < 10; i++) stud(g, c.x + Math.cos((i / 10) * Math.PI * 2) * 15, c.y + Math.sin((i / 10) * Math.PI * 2) * 15, tint, alpha);
}

/**
 * What the fight shows on the floor: the seam of the hall, the place his quarry's reflection stands, and the two
 * things he winds up. Neither wind-up shows where it will land, only that it is coming: a cut comes back to where
 * the blow came from, and a disc is read off the walls once it is in the air.
 */
export function drawRegent(s: GameScene, g: Phaser.GameObjects.Graphics, m: Mon): void {
  const b = m.boss!;
  if (b.mode === 'idle') return;
  const seam = seamOf(m);
  drawSeam(s, g, seam, SILVER, 0.5);
  // the seam it is about to become blinks in over it
  if (b.turnTo && Math.floor(s.clock / 110) % 2) drawSeam(s, g, b.turnTo, GOLD, 0.9);
  const h = m.target;
  if (h && !h.dead && b.mode !== 'break') {
    const at = image(s, seam, h);
    const x = Math.round(at.x);
    const y = Math.round(at.y);
    g.lineStyle(1, SILVER, 0.55).strokeCircle(x, y, 5);
    stud(g, x, y, 0xffffff, 0.8);
  }
  const hx = Math.round(m.x + m.face * 9);
  const hy = Math.round(m.y - 17);
  if (b.mode === 'answerWind' || b.mode === 'discWind') {
    // a ring closes on his raised hand: silver for a disc, red for a blow given back. No arc is drawn for the cut,
    // as it is for every other boss's swing: it comes back to where the blow came from, and that is all there is to know
    const whole = b.mode === 'discWind' ? DISC.wind : ANSWER.wind[Math.min(b.phase, 2)];
    g.lineStyle(1, b.mode === 'discWind' ? SILVER : 0xff9b72, 0.9).strokeCircle(hx, hy, 2 + Math.round(9 * Math.max(0, b.t / whole)));
    if (urgency(b.t)) stud(g, hx, hy, 0xffffff, 1);
  }
}
