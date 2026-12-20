// The Sunken Bell, mini-boss of the drowned town. It hangs where it has always hung and goes nowhere: the fight is
// in when it sounds. Every blow that lands on it rings it, and on the fourth it answers with a toll that fills
// one half of the belfry, the half its last striker stands in. So the party sets the pace of its own danger:
// strike, count, and be on the far side of the bell before it answers.
import type Phaser from 'phaser';
import { F } from '../art/manifest';
import { TILE } from '../types';
import type { Hero, Mon } from './ents';
import { summon } from './monsters';
import { DEPTH, type GameScene } from './scene';
import { STROKES, TOLL, hallOf, pealQuarter, quarterOf, strokesNeeded, tollHalf, within, type Box } from './tollzone';
import { urgency } from './warnings';

const center = (t: number) => t * TILE + TILE / 2;

const ECHO = { wait: 900 }; // tier 2: the walls give a toll back, into the same half
const PEAL = { wind: 950, step: 600, cd: 15000 }; // tier 3: the four quarters of the belfry, struck in turn round the bell
const GULLS = { max: 2 }; // each toll from the second phase on startles one off the rafters, up to this many and one more in the last phase
const BODY = 10; // nobody walks through it
/** One note higher with every stroke counted, so the count can be heard. */
const NOTES = ['bellEast', 'bellNorth', 'bellWest', 'bellSouth'] as const;

/** Its cooldowns at the start of a phase. */
export const BELL_CDS = (): Record<string, number> => ({ own: STROKES.own, peal: 9000 });

/** Fresh cooldowns after a phase breaks, and the count begun again. */
export function bellBreak(_s: GameScene, m: Mon): void {
  const b = m.boss!;
  b.cd = BELL_CDS();
  b.chain = 0;
  b.near = 0;
  b.sx = 0;
}

/** A blow has landed on the bell: it rings, and the blow is counted toward its answer unless it is already answering. */
export function bellStruck(s: GameScene, m: Mon, by: Hero | null): void {
  const b = m.boss!;
  if (b.near > 0 || (b.mode !== 'walk' && b.mode !== 'recover' && b.mode !== 'stun')) return;
  b.near = STROKES.apart;
  b.chain = Math.min(strokesNeeded(b.phase), b.chain + 1);
  s.sfx(NOTES[Math.min(NOTES.length - 1, b.chain - 1 + (strokesNeeded(b.phase) < STROKES.need ? 1 : 0))]);
  if (by && !by.dead) m.target = by;
}

/** Everyone in a part of the belfry is struck by the bell's voice, and thrown back from it. */
function sound(s: GameScene, m: Mon, box: Box, dmg: number, tint: number): void {
  const flash = s.add.rectangle((box.x0 + box.x1) / 2, (box.y0 + box.y1) / 2, box.x1 - box.x0, box.y1 - box.y0, tint, 0.34).setDepth(DEPTH.floor + 4);
  s.tweens.add({ targets: flash, alpha: 0, duration: 320, onComplete: () => flash.destroy() });
  // the note going out through the air it fills
  for (let i = 0; i < 7; i++) s.fx(F.Spark, box.x0 + Math.random() * (box.x1 - box.x0), box.y0 + Math.random() * (box.y1 - box.y0), 260 + i * 30);
  s.sfx('toll');
  s.shake(240, 0.006);
  for (const v of s.heroes) if (!v.dead && within(box, v.x, v.y)) s.hurtHero(v, dmg, m.x, m.y, { knock: TOLL.knock });
}

export function updateBell(s: GameScene, m: Mon, h: Hero, dt: number): void {
  const b = m.boss!;
  const fast = b.phase >= 2 ? 0.82 : 1;
  const moves = s.tier.bossMoves.bell ?? [];
  b.t -= dt;
  b.near -= dt;
  b.sx -= dt; // ms left of the look of having just sounded
  if (b.mode !== 'idle' && b.mode !== 'break') for (const k of Object.keys(b.cd)) b.cd[k] -= dt;
  // it hangs where it hangs
  m.x = m.homeX;
  m.y = m.homeY;
  m.kx = m.ky = 0;
  for (const v of s.heroes) {
    const d = Math.hypot(v.x - m.x, v.y - m.y);
    if (!v.dead && d < BODY && d > 0.01) s.moveBody(v, ((v.x - m.x) / d) * (BODY - d), ((v.y - m.y) / d) * (BODY - d), 4, false, true);
  }
  const rest = () => {
    b.mode = 'recover';
    b.t = TOLL.rest * fast;
    b.chain = 0;
    b.cd.own = STROKES.own * fast;
  };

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
      if (b.chain >= strokesNeeded(b.phase) || b.cd.own <= 0) {
        // it answers whoever struck it last: their half first, and from its second phase the other half after
        b.mode = 'tollWind';
        b.t = TOLL.wind * fast;
        b.wave = { side: h.x >= m.x ? 1 : 0, gap: b.phase >= 1 ? 1 : 0 };
        if (!b.told) s.toast(`The bell answers every ${strokesNeeded(b.phase) === 4 ? 'fourth' : 'third'} blow. Its voice fills half the belfry: be on the far side of it.`, 'info');
        b.told = true;
      } else if (moves.includes('peal') && b.cd.peal <= 0) {
        // the quarter after the one its quarry stands in goes first, and theirs last
        b.mode = 'pealWind';
        b.t = PEAL.wind * fast;
        b.wave = { side: (quarterOf(m, h) + 1) % 4, gap: 3 };
        s.sfx('bossRoar');
      }
      break;
    }
    case 'tollWind':
      if (b.t <= 0) {
        sound(s, m, tollHalf(s.def.boss.arena, m, b.wave.side), m.def.dmg, 0xfff3a8);
        b.sx = 260;
        if (b.phase >= 1) {
          const ar = s.def.boss.arena;
          const gulls = s.mons.filter((o) => !o.dead && !o.spawnId && o.def.id === 'gull').length;
          if (gulls < GULLS.max + (b.phase >= 2 ? 1 : 0)) summon(s, 'gull', center(b.wave.side ? ar.x0 + 1 : ar.x1 - 1), center(ar.y0 + 1), null);
        }
        if (b.wave.gap > 0) {
          b.wave = { side: 1 - b.wave.side, gap: b.wave.gap - 1 };
          b.t = TOLL.second * fast;
        } else if (moves.includes('echo')) {
          b.mode = 'echoWind';
          b.t = ECHO.wait * fast;
        } else rest();
      }
      break;
    case 'echoWind':
      if (b.t <= 0) {
        sound(s, m, tollHalf(s.def.boss.arena, m, b.wave.side), Math.max(1, m.def.dmg - 2), 0xb0e8f6);
        b.sx = 200;
        rest();
      }
      break;
    case 'pealWind':
      if (b.t <= 0) {
        sound(s, m, pealQuarter(s.def.boss.arena, m, b.wave.side), m.def.dmg, 0xfff3a8);
        b.sx = 200;
        if (b.wave.gap > 0) {
          b.wave = { side: (b.wave.side + 1) % 4, gap: b.wave.gap - 1 };
          b.t = PEAL.step * fast;
        } else {
          b.cd.peal = PEAL.cd * fast;
          rest();
        }
      }
      break;
  }

  // it draws back toward the half it is about to fill, and is thrown the other way as it sounds
  const base = b.phase * 3;
  const winding = b.mode === 'tollWind' || b.mode === 'echoWind' || b.mode === 'pealWind';
  const east = b.mode === 'pealWind' ? b.wave.side < 2 : b.wave.side === 1;
  if (b.sx > 0) {
    m.spr.setFrame(base + 2);
    m.face = east ? 1 : -1;
  } else if (winding) {
    m.spr.setFrame(base + 1);
    m.face = east ? 1 : -1;
  } else {
    m.spr.setFrame(base);
    m.face = 1;
  }
}

/** Red over what the bell is about to fill, a chalk line where its voice stops, and the count of blows over it. */
export function drawBell(s: GameScene, g: Phaser.GameObjects.Graphics, m: Mon): void {
  const b = m.boss!;
  const fill = (box: Box, colour: number, alpha: number) => g.fillStyle(colour, alpha).fillRect(box.x0, box.y0, box.x1 - box.x0, box.y1 - box.y0);
  const k = urgency(b.t);
  if (b.mode === 'tollWind' || b.mode === 'echoWind') {
    const box = tollHalf(s.def.boss.arena, m, b.wave.side);
    fill(box, b.mode === 'echoWind' ? 0xff7a50 : 0xff3020, 0.16 + 0.2 * k);
    // where its voice stops
    const edge = b.wave.side === 0 ? box.x1 : box.x0 - 1;
    g.fillStyle(0xfff5d3, 0.95).fillRect(edge, box.y0, 1, box.y1 - box.y0);
    // the half it will fill next, so the way back can be planned
    if (b.mode === 'tollWind' && b.wave.gap > 0) {
      const next = tollHalf(s.def.boss.arena, m, 1 - b.wave.side);
      g.lineStyle(1, 0xff9b72, 0.55).strokeRect(next.x0 + 1.5, next.y0 + 1.5, next.x1 - next.x0 - 3, next.y1 - next.y0 - 3);
    }
  } else if (b.mode === 'pealWind') {
    fill(pealQuarter(s.def.boss.arena, m, b.wave.side), 0xff3020, 0.16 + 0.2 * k);
    if (b.wave.gap > 0) fill(pealQuarter(s.def.boss.arena, m, (b.wave.side + 1) % 4), 0xff3020, 0.07);
    const h = hallOf(s.def.boss.arena);
    g.fillStyle(0xfff5d3, 0.8).fillRect(Math.round(m.x), h.y0, 1, h.y1 - h.y0).fillRect(h.x0, Math.round(m.y), h.x1 - h.x0, 1);
  }
  if (b.mode === 'idle' || b.mode === 'break') return;
  // the count: a pip for each blow it has taken toward its answer
  const need = strokesNeeded(b.phase);
  const x0 = Math.round(m.x) - (need * 5 - 2) / 2;
  for (let i = 0; i < need; i++) {
    g.fillStyle(0x1b1424, 0.9).fillRect(x0 + i * 5 - 1, m.y - 31, 5, 5);
    g.fillStyle(i < b.chain ? 0xf8cb3a : 0x45405a, 1).fillRect(x0 + i * 5, m.y - 30, 3, 3);
  }
}
