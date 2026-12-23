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

type Pen = Phaser.GameObjects.Graphics;
const CRIMSON = 0xff2644, IVORY = 0xfff2cd, CLEAR = 0x65ffda;

/** Small teeth on the dangerous side keep the edge legible without colour.
 * The line itself never advances as a note approaches. */
function threshold(g: Pen, x: number, y: number, length: number, vertical: boolean, side: number) {
  g.fillStyle(IVORY);
  if (vertical) g.fillRect(x - 1, y, 2, length);
  else g.fillRect(x, y - 1, length, 2);
  const count = Math.ceil(length / 25);
  for (let i = 0; i < count; i++) {
    const p = Math.round((i + 0.5) * length / count);
    if (vertical) g.fillTriangle(x, y + p - 3, x + side * 5, y + p, x, y + p + 3);
    else g.fillTriangle(x + p - 3, y, x + p, y + side * 5, x + p + 3, y);
  }
}

function undertone(g: Pen, m: Mon, hall: Box, k: number) {
  const b = m.boss!;
  const { x, y } = m;
  const { inner, outer } = quietBand(b.wave.side === 1);
  // Cut the safe circle out of two halves of the room. The red stops at the
  // same walls as undertoneKnock, including above the washed-out stair.
  g.fillStyle(CRIMSON, 0.36 + 0.15 * k);
  for (const top of [true, false]) {
    const edge = top ? hall.y0 : hall.y1;
    g.beginPath().moveTo(hall.x0, y).lineTo(hall.x0, edge).lineTo(hall.x1, edge).lineTo(hall.x1, y)
      .lineTo(x + outer, y).arc(x, y, outer, 0, Math.PI, top).closePath().fillPath();
  }
  if (inner) g.fillCircle(x, y, inner);
  g.fillStyle(CLEAR, 0.13);
  if (inner) fillRing(g, x, y, inner, outer);
  else g.fillCircle(x, y, outer);

  for (const r of [inner, outer]) {
    if (!r) continue;
    const side = r === inner ? -1 : 1;
    g.lineStyle(2, IVORY, 1).strokeCircle(x, y, r);
    g.fillStyle(IVORY);
    for (let i = 0; i < (r === outer ? 12 : 8); i++) {
      const a = (i + 0.5) * Math.PI * 2 / (r === outer ? 12 : 8);
      const dx = Math.cos(a), dy = Math.sin(a);
      const u = x + Math.round(dx * r), v = y + Math.round(dy * r);
      const ex = Math.round(-dy * 3), ey = Math.round(dx * 3);
      g.fillTriangle(u - ex, v - ey, u + ex, v + ey, u + Math.round(dx * 5) * side, v + Math.round(dy * 5) * side);
    }
  }
  if (b.wave.gap > 0) {
    const next = quietBand(b.wave.side === 0);
    for (const r of [next.inner, next.outer]) if (r) g.lineStyle(1, CLEAR, 0.72).strokeCircle(x, y, r);
  }
}

/** The host sends these same marks to each partner who can see the Bell. */
export function drawBell(s: GameScene, g: Pen, m: Mon): void {
  const b = m.boss!;
  if (b.mode === 'idle' || b.mode === 'break') return;
  const fill = (box: Box, colour: number, alpha: number) => g.fillStyle(colour, alpha).fillRect(box.x0, box.y0, box.x1 - box.x0, box.y1 - box.y0);
  const k = urgency(b.t);
  const arena = s.def.boss.arena;
  const hall = hallOf(arena);
  const side = b.wave.side;
  if (b.mode === 'undertone') {
    undertone(g, m, hall, k);
  } else if (b.mode === 'tollWind' || b.mode === 'echoWind') {
    const box = tollHalf(arena, m, side);
    const vertical = side < 2;
    const dir = side % 2 ? 1 : -1;
    const edge = vertical ? (dir > 0 ? box.x0 : box.x1) : (dir > 0 ? box.y0 : box.y1);
    fill(box, b.mode === 'echoWind' ? 0xff5938 : CRIMSON, 0.34 + 0.16 * k);
    const safe = { ...hall };
    if (vertical) safe[dir > 0 ? 'x1' : 'x0'] = edge;
    else safe[dir > 0 ? 'y1' : 'y0'] = edge;
    fill(safe, CLEAR, 0.11);
    if (vertical) threshold(g, edge, hall.y0, hall.y1 - hall.y0, true, dir);
    else threshold(g, hall.x0, edge, hall.x1 - hall.x0, false, dir);
    if (b.mode === 'tollWind' && b.wave.gap > 0) {
      const next = tollHalf(arena, m, side ^ 1);
      g.lineStyle(1, 0xff9b72, 0.74).strokeRect(next.x0 + 1.5, next.y0 + 1.5, next.x1 - next.x0 - 3, next.y1 - next.y0 - 3);
    }
  } else if (b.mode === 'pealWind') {
    const box = pealQuarter(arena, m, side);
    fill(box, CRIMSON, 0.37 + 0.15 * k);
    if (b.wave.gap > 0) {
      const next = pealQuarter(arena, m, (side + 1) % 4);
      fill(next, 0xff9b50, 0.12);
      g.lineStyle(1, 0xffb563, 0.84).strokeRect(next.x0 + 1, next.y0 + 1, next.x1 - next.x0 - 2, next.y1 - next.y0 - 2);
    }
    threshold(g, m.x, box.y0, box.y1 - box.y0, true, box.x0 === m.x ? 1 : -1);
    threshold(g, box.x0, m.y, box.x1 - box.x0, false, box.y0 === m.y ? 1 : -1);
  } else if (b.mode === 'stun' && b.opening) {
    // Paired gold brackets close on the casting during the broken-guard window.
    const x = Math.round(m.x), y = Math.round(m.y) - 7;
    const reach = 17 + Math.ceil(5 * b.t / b.opening);
    for (const dir of [-1, 1]) {
      const a = x + dir * reach;
      g.lineStyle(4, 0x492136, 0.85).beginPath().moveTo(a, y - 6).lineTo(a - dir * 4, y).lineTo(a, y + 6).strokePath();
      g.lineStyle(2, 0xffe055, 1).beginPath().moveTo(a, y - 6).lineTo(a - dir * 4, y).lineTo(a, y + 6).strokePath();
      g.fillStyle(IVORY).fillRect(a - dir * 4 - 1, y - 1, 2, 2);
    }
  }
  // The count of blows towards its answer. Leave the broken guard visible.
  const need = strokesNeeded(b.phase);
  const x0 = Math.round(m.x - (need * 6 - 2) / 2);
  const y = m.y - (b.mode === 'stun' ? 39 : 30);
  for (let i = 0; i < need; i++) {
    const x = x0 + i * 6;
    g.fillStyle(0x110e22, 0.95).fillRect(x - 1, y - 1, 5, 6);
    g.fillStyle(i < b.chain ? 0xffcb3a : 0x797493).fillRect(x, y, 3, 4);
    g.fillStyle(i < b.chain ? IVORY : 0xb4b1bf).fillRect(x, y, 3, 1);
  }
}
