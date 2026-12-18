// These cues follow simulation time, so pausing or refreshing an effect also holds or refreshes its drawing.
import type Phaser from 'phaser';

type Pen = Phaser.GameObjects.Graphics;

export const flameScale = (ms: number): number => Math.min(1, Math.max(0, ms / 600));

/** The heap shakes for the last second and spends its last 540 ms knitting itself together. */
export function boneFrame(ms: number): number {
  return ms > 540 ? 2 : ms > 360 ? 3 : ms > 180 ? 4 : 5;
}

/** A bead drops below a curl of vapour. On the opposite side a bubble swells and pops. */
export function drawPoison(g: Pen, x: number, y: number, time: number, radius: number): void {
  const r = Math.round(radius);
  const drop = time % 640 / 640;
  const dx = Math.round(x) - r - 1;
  const dy = Math.round(y - 6 + 10 * drop * drop);
  g.fillStyle(0x173d2a).fillRect(dx - 1, dy, 3, 3).fillRect(dx, dy - 2, 1, 2);
  g.fillStyle(0x91de49).fillRect(dx - 1, dy, 2, 2).fillRect(dx, dy - 1, 1, 1);
  g.fillStyle(0xe1ff9a).fillRect(dx - 1, dy, 1, 1);

  const bubble = time % 840 / 840;
  const bx = Math.round(x + r + 1 + Math.sin(bubble * 6) * 2);
  const by = Math.round(y - 3 - bubble * 12);
  const b = bubble < 0.35 ? 1 : 2;
  g.fillStyle(0x173d2a, 0.65).fillCircle(bx, by, b);
  g.fillStyle(0xa6ed65, bubble > 0.88 ? 0.45 : 1)
    .fillRect(bx - b + 1, by - b, b * 2 - 1, 1).fillRect(bx - b + 1, by + b, b * 2 - 1, 1)
    .fillRect(bx - b, by - b + 1, 1, b * 2 - 1).fillRect(bx + b, by - b + 1, 1, b * 2 - 1);
  g.fillStyle(0xe1ff9a).fillRect(bx - 1, by - 1, 1, 1);
  for (let i = 0; i < 3; i++) {
    const t = (time + i * 320) % 960 / 960;
    const px = Math.round(x - r - 1 + 2 * Math.sin(t * 7));
    const py = Math.round(y - 7 - t * 12);
    g.fillStyle(0xa5ef49, 0.17 * (3 - Math.floor(t * 3))).fillCircle(px, py, 1 + Math.floor(t * 3));
  }
}

/** The two stars wink out in succession, with a last glint until the stun actually ends. */
export function drawStun(g: Pen, x: number, y: number, time: number, ms: number): void {
  for (let i = 0; i < 2; i++) {
    const left = ms - i * 110;
    if (left <= 0) continue;
    const a = time / 130 + i * Math.PI;
    const px = Math.round(x + Math.cos(a) * 4);
    const py = Math.round(y - 14 + Math.sin(a) * 3);
    const r = left < 45 ? 0 : left < 95 ? 1 : 2;
    if (r) g.fillStyle(0xf8cb3a).fillRect(px - r, py, r * 2 + 1, 1).fillRect(px, py - r, 1, r * 2 + 1);
    g.fillStyle(0xfff3a8).fillRect(px, py, 1, 1);
  }
}

/** Crystals cling to the feet, then chip off in short arcs as the ice wears away. */
export function drawFrost(g: Pen, x: number, y: number, ms: number, radius: number): void {
  for (const side of [-1, 1]) {
    const left = ms - (side < 0 ? 150 : 0);
    if (left <= 0) continue;
    const k = Math.max(0, 1 - left / 330);
    const px = Math.round(x + side * (radius - 1 + 7 * k));
    const py = Math.round(y + 2 - 16 * k * (1 - k) + 2 * k);
    g.fillStyle(0x5fa9ec).fillRect(px - 1, py, 3, k ? 1 : 3);
    g.fillStyle(0xb0e8f6).fillRect(px, py - 2, 1, k ? 2 : 4);
    if (!k) g.fillRect(px + side, py - 1, 1, 3).fillRect(px - side * 2, py + 1, 1, 2);
    g.fillStyle(0xffffff).fillRect(px + Math.round(side * k * 3), py - 1 - Math.round(k * 3), 1, 1);
  }
}
