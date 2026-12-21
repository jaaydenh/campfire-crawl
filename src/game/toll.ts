// The Sunken Bell counts blows and answers on a beat of its own if left alone. Alternate
// across the room and in and out of the surf. The bronze is most vulnerable after the last note.
import type Phaser from 'phaser';
import { F } from '../art/manifest';
import { TILE } from '../types';
import { exposeBoss, type Hero, type Mon } from './ents';
import { summon } from './monsters';
import { DEPTH, type GameScene } from './scene';
import { STROKES, TOLL, UNDERTONE, quietBand, ringing, hallOf, pealQuarter, quarterOf, strokesNeeded, tollHalf, undertoneKnock, within, type Box } from './tollzone';
import { fillRing, urgency } from './warnings';
import { HERO_R } from './world';

const center = (t: number) => t * TILE + TILE / 2;

const ECHO = { wait: 750 }; // tier 2: the walls give a toll back, into the same half
const PEAL = { wind: 950, step: 600, cd: 15000 }; // tier 3: the four quarters of the belfry, struck in turn round the bell
const GULLS = { max: 2 };
const BODY = 10; // nobody walks through it
/** One note higher with every stroke counted, so the count can be heard. */
const NOTES = ['bellEast', 'bellNorth', 'bellWest', 'bellSouth'] as const;

/** Its cooldowns at the start of a phase. */
export const BELL_CDS = (): Record<string, number> => ({ own: STROKES.own, peal: 9000 });

/** Fresh cooldowns after a phase breaks, and the count begun again. */
export function bellBreak(_s: GameScene, m: Mon): void {
  const b = m.boss!;
  b.cd = BELL_CDS();
  b.answers = 0;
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
  // A Storm Mantle can crack the Bell during a hit. Keep the new phase's protected arrival.
  const phase = b.phase;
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
    if (!v.dead && d < BODY && d > 0.01) s.moveBody(v, ((v.x - m.x) / d) * (BODY - d), ((v.y - m.y) / d) * (BODY - d), HERO_R, false, true);
  }
  const rest = () => {
    exposeBoss(b, TOLL.rest * fast);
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
      if (moves.includes('peal') && b.cd.peal <= 0) {
        b.mode = 'pealWind';
        b.t = PEAL.wind * fast;
        b.wave = { side: (quarterOf(m, h) + 1) % 4, gap: 3 };
        s.sfx('bossRoar');
      } else if (b.chain >= strokesNeeded(b.phase) || b.cd.own <= 0) {
        const n = b.answers ?? 0;
        b.answers = n + 1;
        if (n % 2 === 1) {
          b.mode = 'undertone';
          b.t = UNDERTONE.wind * fast;
          b.wave = { side: 0, gap: b.phase };
          s.sfx('valve');
        } else {
          const vertical = b.phase >= 1 && (n + b.phase) % 4 >= 2;
          const side = vertical ? 2 + Number(h.y >= m.y) : Number(h.x >= m.x);
          b.mode = 'tollWind';
          b.t = TOLL.wind * fast;
          b.wave = { side, gap: b.phase >= 1 ? 1 : 0 };
        }
        if (!b.told) s.toast('Leave the red floor. Strike when the bronze goes quiet.', 'info');
        b.told = true;
      }
      break;
    }
    case 'undertone':
      if (b.t <= 0) {
        const hall = hallOf(s.def.boss.arena);
        const band = quietBand(b.wave.side === 1);
        s.sfx('toll');
        s.shake(200, 0.005);
        for (let i = 0; i < 16; i++) {
          const a = i * Math.PI / 8;
          s.fx(F.Splash, m.x + band.outer * Math.cos(a), m.y + band.outer * Math.sin(a), 300);
        }
        b.sx = 220;
        for (const v of s.heroes) {
          if (v.dead) continue;
          const knock = undertoneKnock(hall, m, v, band);
          if (knock) s.hurtHero(v, m.def.dmg, m.x, m.y, { ground: true, knock });
        }
        if (m.dead || b.phase !== phase) break;
        if (b.wave.gap > 0) {
          b.wave = { side: 1 - b.wave.side, gap: b.wave.gap - 1 };
          b.t = UNDERTONE.second * fast;
        } else rest();
      }
      break;
    case 'tollWind':
      if (b.t <= 0) {
        sound(s, m, tollHalf(s.def.boss.arena, m, b.wave.side), m.def.dmg, 0xfff3a8);
        if (m.dead || b.phase !== phase) break;
        b.sx = 260;
        if (b.phase >= 1 && b.wave.gap > 0) {
          const ar = s.def.boss.arena;
          const gulls = s.mons.filter((o) => !o.dead && !o.spawnId && o.def.id === 'gull').length;
          if (gulls < GULLS.max) summon(s, 'gull', center(b.wave.side % 2 ? ar.x0 + 2 : ar.x1 - 2), center(ar.y0 + 2), null);
        }
        if (b.wave.gap > 0) {
          b.wave = { side: b.wave.side ^ 1, gap: b.wave.gap - 1 };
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
        if (m.dead || b.phase !== phase) break;
        b.sx = 200;
        rest();
      }
      break;
    case 'pealWind':
      if (b.t <= 0) {
        sound(s, m, pealQuarter(s.def.boss.arena, m, b.wave.side), m.def.dmg, 0xfff3a8);
        if (m.dead || b.phase !== phase) break;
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
  const winding = ringing(b.mode);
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
  if (b.mode === 'undertone') {
    const { inner, outer } = quietBand(b.wave.side === 1);
    const alpha = 0.22 + 0.19 * k;
    const hall = hallOf(s.def.boss.arena);
    const reach = Math.max(m.x - hall.x0, hall.x1 - m.x, m.y - hall.y0, hall.y1 - m.y);
    g.fillStyle(0xff3020, alpha);
    if (inner) g.fillCircle(m.x, m.y, inner);
    fillRing(g, m.x, m.y, outer, reach + TILE);
    for (const r of [inner, outer]) if (r) g.lineStyle(1, 0xfff5d3, 0.95).strokeCircle(m.x, m.y, r);
    if (b.wave.gap > 0) {
      const next = quietBand(b.wave.side === 0);
      for (const r of [next.inner, next.outer]) if (r) g.lineStyle(1, 0x90feff, 0.6).strokeCircle(m.x, m.y, r);
    }
  } else if (b.mode === 'tollWind' || b.mode === 'echoWind') {
    const box = tollHalf(s.def.boss.arena, m, b.wave.side);
    fill(box, b.mode === 'echoWind' ? 0xff7a50 : 0xff3020, 0.16 + 0.2 * k);
    // where its voice stops
    g.fillStyle(0xfff5d3, 0.95);
    if (b.wave.side < 2) g.fillRect(b.wave.side === 0 ? box.x1 : box.x0 - 1, box.y0, 1, box.y1 - box.y0);
    else g.fillRect(box.x0, b.wave.side === 2 ? box.y1 : box.y0 - 1, box.x1 - box.x0, 1);
    // the half it will fill next, so the way back can be planned
    if (b.mode === 'tollWind' && b.wave.gap > 0) {
      const next = tollHalf(s.def.boss.arena, m, b.wave.side ^ 1);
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
  const x0 = Math.round(m.x - (need * 5 - 2) / 2);
  const y = m.y - (b.mode === 'stun' ? 39 : 30); // leave the broken guard visible
  for (let i = 0; i < need; i++) {
    g.fillStyle(0x1b1424, 0.9).fillRect(x0 + i * 5 - 1, y - 1, 5, 5);
    g.fillStyle(i < b.chain ? 0xf8cb3a : 0x45405a, 1).fillRect(x0 + i * 5, y, 3, 3);
  }
}
