// All warnings use the attack's remaining time. A stun or hit-stop holds the drawing too.
// Eight steps keep repeated frames identical for guests receiving the graphics commands.
import type Phaser from 'phaser';
import { TILE } from '../types';
import type { BossState } from './ents';
import { GUST, type World } from './world';
import type { GameScene } from './scene';

type Pen = Phaser.GameObjects.Graphics;
const RED = 0xff3020;
const EDGE = 0xffedba;

/** The same last quarter-second for a quick strike and a slow cast. */
export function urgency(ms: number): number {
  return Math.max(0, Math.min(8, Math.ceil((240 - ms) / 30))) / 8;
}

/** The red footprint stays put while a pale ring closes on the point of impact. */
export function warnCircle(g: Pen, x: number, y: number, r: number, ms: number, tracking = false): void {
  const k = urgency(ms);
  g.fillStyle(RED, 0.2 + k * 0.13).fillCircle(x, y, r);
  g.lineStyle(1, tracking ? RED : 0xff9b72, 0.85).strokeCircle(x, y, r);
  if (k) g.lineStyle(1, EDGE, 0.9).strokeCircle(x, y, Math.max(2, Math.round(r * (1 - k))));
}

/** Two half-rings leave a true hole. A thick circle stroke overlaps itself at the inner rim. */
export function fillRing(g: Pen, x: number, y: number, inner: number, outer: number): void {
  for (const a of [0, Math.PI]) {
    g.beginPath().arc(x, y, outer, a, a + Math.PI);
    g.arc(x, y, inner, a + Math.PI, a, true).closePath().fillPath();
  }
}

/** A glint runs out to the edge of the swing, leaving its full reach visible throughout. */
export function warnSwing(g: Pen, x: number, y: number, a: number, r: number, half: number, ms: number): void {
  const k = urgency(ms);
  g.fillStyle(RED, 0.24 + 0.1 * k);
  g.slice(x, y, r, a - half, a + half, false);
  g.fillPath();
  g.lineStyle(1, 0xff9b72, 0.8).strokePath();
  if (!k) return;
  g.lineStyle(2, EDGE, 0.85).beginPath();
  g.arc(x, y, Math.round(r * (0.35 + 0.65 * k)), a - half, a + half);
  g.strokePath();
}

/** Bright rails appear when a charge stops turning. The crossbar advances until launch. */
export function warnRush(g: Pen, x: number, y: number, a: number, length: number, r: number, ms: number, locked: boolean): void {
  const k = urgency(ms);
  const dx = Math.cos(a), dy = Math.sin(a);
  const endX = x + dx * length, endY = y + dy * length;
  const ox = -dy * r, oy = dx * r;
  g.lineStyle(2 * r, RED, 0.18 + 0.1 * k).lineBetween(x, y, endX, endY);
  if (locked) {
    g.lineStyle(1, 0xff9b72, 0.85);
    g.lineBetween(x + ox, y + oy, endX + ox, endY + oy);
    g.lineBetween(x - ox, y - oy, endX - ox, endY - oy);
  }
  if (k) {
    // Keep the timing cue near the attacker even if the charge ends beyond the fog.
    const travel = Math.min(length, 48) * k;
    const cx = x + dx * travel, cy = y + dy * travel;
    g.lineStyle(2, EDGE, 0.9).lineBetween(cx - ox, cy - oy, cx + ox, cy + oy);
  }
}

/** Show each projectile in a volley, with a glint at its source just before release. */
export function warnVolley(g: Pen, x: number, y: number, a: number, n: number, spread: number, length: number, ms: number): void {
  const k = urgency(ms);
  g.lineStyle(k > 0.5 ? 2 : 1, RED, 0.48 + 0.34 * k);
  for (let i = 0; i < n; i++) {
    const angle = a + (n === 1 ? 0 : (2 * i / (n - 1) - 1) * spread);
    g.lineBetween(x, y, x + Math.cos(angle) * length, y + Math.sin(angle) * length);
  }
  if (k > 0.5) {
    const cx = Math.round(x + Math.cos(a) * 9), cy = Math.round(y + Math.sin(a) * 9);
    g.fillStyle(EDGE, 1).fillRect(cx - 2, cy, 5, 1).fillRect(cx, cy - 2, 1, 5);
  }
}

/** Find the closest point on the obstacle, including a pillar grazed at a corner. */
export function chargeContact(w: World, x: number, y: number) {
  let hit: { x: number; y: number } | undefined;
  let best = Infinity;
  for (const cx of [x - 8, x + 8]) for (const cy of [y - 8, y + 8]) {
    const tx = Math.floor(cx / TILE), ty = Math.floor(cy / TILE);
    if (w.walkable(tx, ty)) continue;
    const px = Math.max(tx * TILE, Math.min(Math.round(x), (tx + 1) * TILE - 1));
    const py = Math.max(ty * TILE, Math.min(Math.round(y), (ty + 1) * TILE - 1));
    const d = Math.hypot(px - x, py - y);
    if (d < best) {
      best = d;
      hit = { x: px, y: py };
    }
  }
  return hit;
}

/** Trace the Chief's eight-pixel half-width against the same solids as his dash.
 * Cut off at the edge of sight without advertising an unseen obstacle. */
export function chargePath(s: Pick<GameScene, 'world' | 'hits'>, visible: Uint8Array, x: number, y: number, a: number, max: number) {
  const dx = Math.cos(a), dy = Math.sin(a);
  const w = s.world;
  for (let d = 1; d <= max; d++) {
    const px = x + dx * d, py = y + dy * d;
    if (!visible[w.idx(Math.floor(px / TILE), Math.floor(py / TILE))]) return { length: d - 1 };
    if (!s.hits(px, py, 8, false)) continue;
    const hit = chargeContact(w, px, py);
    if (hit && visible[w.idx(Math.floor(hit.x / TILE), Math.floor(hit.y / TILE))]) return { length: d - 1, hit };
    return { length: d - 1 };
  }
  return { length: max };
}

/** The broken halves of a shield come back together as the extra-damage window runs out. */
export function drawOpening(g: Pen, x: number, y: number, b: BossState): void {
  if (!b.opening) return;
  const remaining = b.t / b.opening;
  const gap = Math.round(3 * remaining);
  x = Math.round(x);
  y = Math.round(y) - 32;
  for (const side of [-1, 1]) {
    const edge = x + side * gap;
    g.fillStyle(0x381c24).fillRect(edge + (side < 0 ? -5 : -1), y - 1, 6, 8);
    g.fillStyle(0xffbc39).fillRect(edge + (side < 0 ? -4 : 0), y, 4, 5)
      .fillRect(edge + (side < 0 ? -2 : 0), y + 5, 2, 2);
    g.fillStyle(0xfffaac).fillRect(edge + (side < 0 ? -4 : 0), y, 4, 2);
  }
  const width = Math.ceil(8 * remaining);
  g.fillStyle(0xffda71).fillRect(x - width, y + 9, width * 2, 1);
}

export function drawMark(g: Pen, x: number, y: number, mark: 'water' | 'ice'): void {
  g.fillStyle(0x13264a, 0.92).fillCircle(x, y, 4);
  if (mark === 'water') {
    g.fillStyle(0x46bbff).fillRect(x - 2, y, 5, 2).fillRect(x - 1, y - 2, 3, 5).fillRect(x, y - 3, 1, 1);
    g.fillStyle(0xe4faff).fillRect(x - 1, y, 1, 2);
  } else {
    g.fillStyle(0xd3ffff).fillRect(x - 3, y - 1, 7, 3).fillRect(x - 1, y - 3, 3, 7);
    g.fillStyle(0x274489).fillRect(x, y - 3, 1, 3).fillRect(x - 1, y, 2, 1).fillRect(x - 1, y + 1, 1, 3);
  }
}

/** A hand rising out of the chosen heap or a leaf opening above the patient. */
export function drawAid(g: Pen, x: number, y: number, raise: boolean, lost: boolean, remaining: number): void {
  x = Math.round(x);
  y = Math.round(y) - (raise ? 6 : 17) - Math.round(5 * (1 - remaining));
  if (raise) {
    g.fillStyle(0x442057).fillRect(x - 4, y - 4, 9, 7);
    g.fillStyle(0xdcb4ff).fillRect(x - 3, y - 1, 7, 3).fillRect(x - 1, y + 2, 3, 2);
    for (const i of [-3, -1, 1, 3]) {
      const h = lost ? 1 : 3 + Number(Math.abs(i) === 1);
      g.fillRect(x + i, y - 1 - h, 1, h);
    }
  } else if (!lost) {
    g.fillStyle(0x143525).fillRect(x - 4, y - 3, 9, 6);
    g.fillStyle(0xb8ff81).fillRect(x - 3, y - 1, 3, 2).fillRect(x, y - 2, 4, 2).fillRect(x, y, 1, 3);
  }
}

/** Only fixed lamps carry these marks. The same four fly off the stripped veil. */
export function lampTeeth(g: Pen, x: number, y: number, r: number, k: number): void {
  for (const [dx, dy] of DIRS) {
    const cx = Math.round(x + dx * r), cy = Math.round(y + dy * r);
    g.fillStyle(0x546499, k).fillRect(cx - 2, cy - 2, 5, 5);
    g.fillStyle(0xe0fcff, k).fillRect(cx - 1, cy - 1, 3, 3).fillRect(cx - dx * 3, cy - dy * 3, 1, 1);
  }
}

const DIRS = [[0, 1], [-1, 0], [0, -1], [1, 0]];

/** The target ring still closes on the hit. Keep the bolt above the centre
 * so neither the hero nor the approach of the timing ring is obscured. */
export function warnStrike(g: Pen, x: number, y: number, r: number, ms: number): void {
  g.lineStyle(3, 0x44102d, 0.9).strokeCircle(x, y, r);
  warnCircle(g, x, y, r, ms);
  strikeGlyph(g, x, y - r, ms);
}

export function strikeGlyph(g: Pen, x: number, y: number, ms: number): void {
  const u = Math.round(x), v = Math.round(y);
  for (const width of [4, 2]) {
    g.lineStyle(width, width === 4 ? 0x380e2e : ms < 240 ? 0xffffff : 0xffdb52, 1);
    g.beginPath().moveTo(u + 2, v - 6).lineTo(u - 2, v).lineTo(u + 2, v).lineTo(u - 2, v + 5).strokePath();
  }
}

/** A dark edge against snow, a bright edge against paving, and a boss
 * in the middle of the shield showing precisely where the guard faces. */
export function guardArc(g: Pen, x: number, y: number, r: number, a: number, half: number, heavy = false): void {
  x = Math.round(x);
  y = Math.round(y);
  const rim = heavy ? 0xffda66 : 0xa0f8ff;
  const u = Math.round(x + Math.cos(a) * r), v = Math.round(y + Math.sin(a) * r);
  g.lineStyle(4, 0x11132c, 0.9).beginPath().arc(x, y, r, a - half, a + half).strokePath();
  g.lineStyle(2, heavy ? 0xb85c27 : 0x326cc9, 1).beginPath().arc(x, y, r, a - half, a + half).strokePath();
  g.lineStyle(1, rim, 1).beginPath().arc(x, y, r + 1, a - half, a + half).strokePath();
  g.fillStyle(0x11132c).fillRect(u - 2, v - 2, 5, 5);
  g.fillStyle(rim).fillRect(u - 1, v - 1, 3, 3).fillStyle(0xffffff).fillRect(u, v, 1, 1);
}

/** How hard a gust is blowing, 0 to 1, `t` ms into its cycle: it rises, holds and falls away. */
export const gustForce = (t: number): number => (t < GUST.blow ? Math.max(0, Math.min(1, t / GUST.ramp, (GUST.blow - t) / GUST.ramp)) : 0);

/** The Storm Warden's gale across his hall: how long it shows, blows and rests, how long it drops for when it turns, and how many tiles of calm lie behind a pillar and behind him. It pushes as hard as a gust does. */
export const GALE = { warn: 1100, ms: 3400, cd: 11500, lull: 600, ramp: 300, lee: 6, own: 3 };
/** How hard the gale is blowing, 0 to 1, `t` ms into a blow `len` ms long: it rises, holds and falls away. */
export const galeForce = (t: number, len: number): number => Math.max(0, Math.min(1, t / GALE.ramp, (len - t) / GALE.ramp));
/**
 * True where the gale does not reach: within a few tiles downwind of a pillar of the hall `ar`, or of the Warden
 * himself, at `brace`, while he stands braced against it. `dir` is the way the wind blows: 1 east, -1 west.
 */
export function galeCalm(w: Pick<World, 'solid'>, ar: { x0: number; x1: number }, dir: number, x: number, y: number, brace: { x: number; y: number } | null): boolean {
  const tx = Math.floor(x / TILE);
  const ty = Math.floor(y / TILE);
  for (let i = 1; i <= GALE.lee; i++) {
    const cx = tx - dir * i;
    if (cx <= ar.x0 || cx >= ar.x1) break;
    if (w.solid(cx, ty)) return true;
  }
  if (!brace) return false;
  const back = (x - brace.x) * dir;
  return back > 0 && back <= GALE.own * TILE && Math.abs(y - brace.y) < 12;
}

/**
 * Streaks of wind over the ground `zw` by `zh` pixels at (zx, zy), going the way of DIRS[dir]: a few, short, while it
 * gathers, and many long ones while it blows. `t` is how far along it is, in ms, and `k` how strong, 0 to 1. Nothing is
 * drawn where `calm` says the air is still.
 */
export function windStreaks(g: Pen, w: World, visible: Uint8Array, zx: number, zy: number, zw: number, zh: number, dir: number, blowing: boolean, t: number, k: number, seed: number, density = 1, calm?: (x: number, y: number) => boolean): void {
  const [dx, dy] = DIRS[dir];
  const along = dx ? zw : zh, across = dx ? zh : zw;
  // A single chevron at the upwind edge while gathering, paired chevrons
  // when pushing. Honour the very same sight and shelter tests as the streaks.
  const lanes = Math.max(2, Math.round(across / (calm ? 70 : 32)));
  const rows = calm ? 5 : 1;
  for (let lane = 0; lane < lanes; lane++) for (let row = 0; row < rows; row++) {
    const side = Math.round((lane + 0.5) * across / lanes);
    const d = calm ? Math.round((row + 0.5) * along / rows) : 8;
    const x = zx + (dx ? dx > 0 ? d : along - d : side);
    const y = zy + (dy ? dy > 0 ? d : along - d : side);
    const tx = Math.floor(x / TILE), ty = Math.floor(y / TILE);
    if (!visible[w.idx(tx, ty)] || calm?.(x, y) || w.solid(tx, ty)) continue;
    for (let n = 0; n < (blowing ? 2 : 1); n++) {
      const u = x + n * dx * 5, v = y + n * dy * 5;
      for (const width of [3, 1.5]) {
        g.lineStyle(width, width === 3 ? 0x112442 : blowing ? 0xeaffff : 0x58edff, 0.65 + k * 0.35);
        g.beginPath().moveTo(u - dx * 3 + dy * 4, v - dy * 3 + dx * 4)
          .lineTo(u + dx, v + dy).lineTo(u - dx * 3 - dy * 4, v - dy * 3 - dx * 4).strokePath();
      }
    }
  }
  const n = Math.max(3, Math.round(((zw * zh) / 256) * (blowing ? 0.7 : 0.3) * density));
  for (let i = 0; i < n; i++) {
    const hash = (Math.imul(i + 1, 73856093) ^ Math.imul(seed, 19349663)) >>> 0;
    const run = ((hash % 1000) / 1000) * along + t * 0.17 * (0.7 + ((hash >>> 10) % 100) / 160);
    const pos = ((run % along) + along) % along;
    const side = (((hash >>> 4) % 1000) / 1000) * across;
    const px = zx + (dx ? (dx > 0 ? pos : along - pos) : side);
    const py = zy + (dy ? (dy > 0 ? pos : along - pos) : side);
    if (!visible[w.idx(Math.floor(px / TILE), Math.floor(py / TILE))] || calm?.(px, py)) continue;
    // long and bright, so that it is never taken for the rain of a storm, which falls short and aslant
    const len = blowing ? 8 + ((hash >>> 7) % 8) : 3;
    g.fillStyle(blowing ? 0xf4ffff : 0x57edff, (blowing ? 0.8 : 0.85) * k);
    if (dx) g.fillRect(Math.round(px) - (dx > 0 ? len : 0), Math.round(py), len, 1);
    else g.fillRect(Math.round(px), Math.round(py) - (dy > 0 ? len : 0), 1, len);
  }
}

/** The wind across each gust's ledge. */
function drawGusts(g: Pen, w: World, visible: Uint8Array): void {
  for (const o of w.objs) {
    if (o.def.type !== 'gust') continue;
    const period = o.def.period ?? GUST.period;
    const blowing = o.timer < GUST.blow;
    if (!blowing && o.timer < period - GUST.warn) continue;
    // the same streaks carry on from the gathering into the blow
    const t = blowing ? o.timer : o.timer - period;
    const k = blowing ? Math.max(0.25, gustForce(o.timer)) : 0.35 + (0.4 * (o.timer - (period - GUST.warn))) / GUST.warn;
    windStreaks(g, w, visible, o.x * TILE, o.y * TILE, (o.def.w ?? 1) * TILE, (o.def.h ?? 1) * TILE, o.def.dir ?? 0, blowing, t, k, o.x * 31 + o.y);
  }
}

/**
 * Sunbeams: a hard white line in a soft gold one, from each lens to whatever stops it. Drawn tile by tile, so that
 * only the lengths a screen's hero can see are shown.
 */
const BEAM_LAYERS: [half: number, colour: number, alpha: number][] = [[3, 0xf8cb3a, 0.3], [2, 0xfff3a8, 0.6], [1, 0xffffff, 0.95]];
/** True for a point in the middle of a tile, where a beam turns, starts or comes to rest: not on a tile's edge. */
const mid = (x: number, y: number): boolean => x % 1 !== 0 && y % 1 !== 0;

function drawBeams(g: Pen, w: World, visible: Uint8Array): void {
  for (const b of w.beams) {
    for (const s of b.segs) {
      if (!visible[s.i]) continue;
      const sx = Math.sign(s.bx - s.ax);
      const sy = Math.sign(s.by - s.ay);
      // A piece that ends in the middle of a tile ends at a mirror (or a seal): it runs on by half its own width,
      // which squares off the outside of the elbow. The piece that leaves the mirror starts that much later, so
      // the two never lie over one another and the corner is no brighter than the rest.
      const from = mid(s.ax, s.ay);
      const to = mid(s.bx, s.by);
      for (const [hw, colour, alpha] of BEAM_LAYERS) {
        const x0 = s.ax * TILE + (from ? sx * hw : 0);
        const y0 = s.ay * TILE + (from ? sy * hw : 0);
        const x1 = s.bx * TILE + (to ? sx * hw : 0);
        const y1 = s.by * TILE + (to ? sy * hw : 0);
        g.fillStyle(colour, alpha).fillRect(Math.round(Math.min(x0, x1)) - (sx ? 0 : hw), Math.round(Math.min(y0, y1)) - (sy ? 0 : hw), sx ? Math.round(Math.abs(x1 - x0)) : hw * 2, sy ? Math.round(Math.abs(y1 - y0)) : hw * 2);
      }
    }
  }
}

export function drawTraps(g: Pen, w: World, visible: Uint8Array): void {
  drawGusts(g, w, visible);
  drawBeams(g, w, visible);
  for (const [i, c] of w.crumbling) {
    if (c.gone || !visible[i]) continue;
    const x = (i % w.w) * TILE, y = Math.floor(i / w.w) * TILE;
    const stage = Math.min(3, 1 + Math.floor(3 * (1 - c.t / c.duration)));
    for (let n = 0; n < stage; n++) {
      // Break from the edges inward, leaving the hero's silhouette clear.
      const sx = x + (n === 0 ? 1 : n === 1 ? 12 : 6), sy = y + (n === 2 ? 10 : 2);
      g.fillStyle(0xffde8b).fillRect(sx, sy, stage + 1, 4).fillRect(sx + 1, sy + 3, 3, 2);
      g.fillStyle(0x271626).fillRect(sx + 1, sy, stage, 3).fillRect(sx + 2, sy + 3, 2, 1);
    }
  }
  for (const o of w.objs) {
    if (o.def.type !== 'arrowtrap' || !o.exists || !visible[w.idx(o.x, o.y)]) continue;
    const k = urgency((o.def.period ?? 1500) - o.timer);
    if (!k) continue;
    const [dx, dy] = DIRS[o.def.dir ?? 0];
    const d = 5 + Math.round(k * 6);
    const x = o.x * TILE + 8 + dx * d, y = o.y * TILE + 8 + dy * d;
    g.fillStyle(0x391625).fillRect(x - 2, y - 2, 5, 5);
    g.fillStyle(0xff8645).fillRect(x - 1, y - 1, 3, 3).fillRect(x + dx * 2, y + dy * 2, 1, 1);
  }
}
