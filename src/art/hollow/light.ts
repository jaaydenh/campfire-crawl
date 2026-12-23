import type Phaser from 'phaser';
import type { Mon } from '../../game/ents';
import { lampTeeth } from '../../game/warnings';
import { LAMP, type Obj } from '../../game/world';

type Pen = Phaser.GameObjects.Graphics;
const SOUL = 0x81ffed;
const WHITE = 0xe4ffff;

/** The outside circle always means reach. A smaller crescent drains with
 * the real timer. Lamps held alight by a solved puzzle have no countdown. */
export function vigil(g: Pen, x: number, y: number, lamp: Obj, permanent: boolean): void {
  const flame = permanent ? 1 : Math.min(1, lamp.timer / (1000 * LAMP.gutter));
  g.fillStyle(0x50eee6, 0.052 + flame * 0.04).fillCircle(x, y, LAMP.r);
  g.lineStyle(1, SOUL, 0.44 + 0.28 * flame).strokeCircle(x, y, LAMP.r);
  lampTeeth(g, x, y, LAMP.r, 0.35 + 0.65 * flame);
  g.fillStyle(0x62f6ff, 0.1 + flame * 0.09).fillCircle(x, y - 4, 10);
  if (permanent) return;
  const fraction = lamp.timer / (1000 * (lamp.def.burn ?? LAMP.burn));
  const end = 2 * Math.PI * fraction - Math.PI / 2;
  const radius = 14;
  g.lineStyle(2, 0x0b1637, 0.82).strokeCircle(x, y, radius);
  g.lineStyle(1, flame < 1 ? 0xffcb86 : SOUL, 1);
  g.beginPath().arc(x, y, radius, -Math.PI / 2, end).strokePath();
  const u = x + Math.round(Math.cos(end) * radius), v = y + Math.round(Math.sin(end) * radius);
  g.fillStyle(WHITE).fillRect(u - 1, v, 3, 1).fillRect(u, v - 1, 1, 3);
}

/** Called through the same per-player visibility gate as attack warnings. */
export function graveSigns(g: Pen, m: Mon, exposed: boolean, inWall: boolean): void {
  const x = Math.round(m.x), y = Math.round(m.y);
  if (m.state === 'down') {
    // The pile that can still get up has two red sparks in the sockets.
    // As the bones reassemble the sparks lift to either side of the skull.
    const rise = Math.max(0, Number(m.spr.frame.name) - 2);
    const width = 8 + rise;
    g.fillStyle(0x421426).fillRect(x - width - 1, y - 3 - rise, 3, 4).fillRect(x + width - 1, y - 3 - rise, 3, 4);
    g.fillStyle(0xff846a).fillRect(x - width, y - 3 - rise, 1, 3).fillRect(x + width, y - 3 - rise, 1, 3);
  } else if (m.def.phases && inWall) {
    // Short horizontal tears where the ghost passes through solid stone.
    g.fillStyle(0xd7bfff, 0.85).fillRect(x - 10, y - 6, 6, 1).fillRect(x + 4, y - 3, 7, 1);
    g.fillStyle(0x9986ff).fillRect(x - 8, y - 4, 3, 1).fillRect(x + 6, y, 2, 1);
  } else if (exposed) {
    g.fillStyle(SOUL, 0.16).fillCircle(x, y - 3, 11);
    for (const u of [x - 9, x + 9]) {
      g.fillStyle(0x177c90).fillRect(u - 2, y - 4, 5, 5);
      g.fillStyle(WHITE).fillRect(u - 1, y - 2, 3, 1).fillRect(u, y - 4, 1, 5);
    }
  }
}
