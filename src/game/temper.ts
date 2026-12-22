import { seeded } from '../rng';
import type { Mon } from './ents';
import type { GameScene } from './scene';

const traits = {
  bandit: 'timid', archer: 'sleepy', marksman: 'sleepy',
  slime: 'collector', brood: 'collector', wolf: 'circler', dire: 'circler',
  lizard: 'angler', stalker: 'angler', shaman: 'sleepy', witch: 'sleepy',
  skeleton: 'gardener', boneknight: 'gardener', caller: 'timid', prelate: 'timid',
  watchman: 'sleepy', bulwark: 'sleepy', stormcaller: 'timid', tempest: 'timid',
  glazier: 'timid', master: 'timid', bearer: 'sleepy', knight: 'sleepy',
} as const;
export type Trait = typeof traits[keyof typeof traits];

export function disposition(seed: number, spawn: string, type: string): Trait | undefined {
  return seeded(seed, 'temper:' + spawn).chance(0.24) ? traits[type as keyof typeof traits] : undefined;
}

export function startle(s: GameScene, m: Mon): void {
  const trait = m.trait;
  if (!trait || m.surprised || m.hp <= 0) return;
  m.surprised = true;
  const words = trait === 'timid' ? 'Wait! I was just leaving!'
    : trait === 'sleepy' ? 'I was watching. Mostly.'
    : trait === 'angler' ? 'You scared the fish!'
    : trait === 'gardener' ? 'Mind the flowers.' : '';
  if (words) s.speak(-20 - s.mons.indexOf(m), m.x, m.y, 19, words, -1, 1300, 1.1);
  if (trait === 'timid' && m.state === 'chase') {
    m.state = 'recover';
    m.t = 430;
  }
}

// These props share the telegraph visibility check on each player's screen.
export function drawHabit(g: Phaser.GameObjects.Graphics, m: Mon, now: number): void {
  if (!m.trait || m.alerted || m.chat || m.doze) return;
  const x = Math.round(m.x), y = Math.round(m.y);
  const side = m.face;
  const beat = Math.round(Math.sin(now / 270 + m.seed));
  switch (m.trait) {
    case 'gardener':
      g.fillStyle(0x7ec575).fillRect(x + side * 6, y - 9, 1, 7);
      g.fillStyle(0xffadcc).fillRect(x + side * 6 - 2, y - 10, 5, 2);
      g.fillStyle(0xffef96).fillRect(x + side * 6, y - 11, 1, 4);
      break;
    case 'angler':
      g.lineStyle(1, 0xe4b57a).lineBetween(x + side * 4, y - 3, x + side * 10, y - 14);
      g.lineStyle(1, 0xceeee9, 0.7).lineBetween(x + side * 10, y - 14, x + side * 12, y + beat);
      g.fillStyle(0xf88055).fillRect(x + side * 12 - 1, y + beat, 3, 2);
      break;
    case 'collector':
      g.fillStyle(0xffcf45).fillRect(x - 1, y - 12 + beat * 3, 3, 3);
      g.fillStyle(0xfffee0).fillRect(x, y - 12 + beat * 3, 1, 2);
      break;
    case 'sleepy':
      g.fillStyle(0xcde3ff).fillRect(x + 3, y - 17 + beat, 3, 1).fillRect(x + 4, y - 16 + beat, 1, 1).fillRect(x + 3, y - 15 + beat, 3, 1);
  }
}
