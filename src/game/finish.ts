import { TILE } from '../types';
import type { Mon } from './ents';
import type { GameScene } from './scene';

const palette = {
  dawn: 0xffdf74, axe: 0xff8b3d, harrow: 0xc1a1ff, crown: 0x54ded9, wisp: 0xb6ff99,
  ice: 0x93ecff, wall: 0xe9b795, last: 0xfff7c2, charge: 0xffd488, ember: 0xff6338,
};

// The host emits a single short burst at the victim, using the usual visibility
// filtering and positional sound. No global camera or simulation pause.
export function finish(s: GameScene, m: Mon, kind: keyof typeof palette): void {
  if (!m.dead || m.boss) return;
  const x = m.x, y = m.y - 4;
  if (!s.heroes.some(h => h.visible[s.world.idx(Math.floor(x / TILE), Math.floor(m.y / TILE))])) return;
  const color = palette[kind];
  const quiet = typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
  const range = kind === 'charge' ? 29 : kind === 'last' ? 20 : 13;
  const ring = s.add.circle(x, y, range).setStrokeStyle(1, color).setDepth(38).setScale(quiet ? 0.7 : 0.2);
  s.tweens.add({ targets: ring, scale: quiet ? 0.7 : 1, alpha: 0, duration: 230, onComplete: () => ring.destroy() });
  if (!quiet) for (let i = 0; i < 8; i++) {
    const a = i * Math.PI / 4;
    const inward = kind === 'harrow' || kind === 'crown';
    const dx = Math.cos(a) * range, dy = Math.sin(a) * range * 0.7;
    s.fleck(x + (inward ? dx : 0), y + (inward ? dy : 0), i % 2 ? color : 0xffffff,
      { dx: inward ? -dx : dx, dy: inward ? -dy : dy, rise: kind === 'ice' ? 9 : 3, size: 2, ms: 260 });
  }
  if (kind !== 'last' && kind !== 'ice') s.sfxAt(kind === 'charge' || kind === 'wall' ? 'slam' : kind === 'ember' ? 'sizzle' : 'lamp', x, y);
}
