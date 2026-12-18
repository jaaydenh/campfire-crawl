// All warnings use the attack's remaining time. A stun or hit-stop holds the drawing too.
// Eight steps keep repeated frames identical for guests receiving the graphics commands.
import type Phaser from 'phaser';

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
