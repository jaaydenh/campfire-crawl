import { flies } from '../data/monsters';
import { F } from '../art/manifest';
import { TILE } from '../types';
import type { Mon } from './ents';
import type { GameScene } from './scene';
import type { World } from './world';
import type { damageMon } from './monsters';

const tile = (n: number) => Math.floor(n / TILE);
export function edge(w: Pick<World, 'solid' | 'pit' | 'deep'>, x: number, y: number, swims: boolean) {
  if (w.solid(x, y)) return 'wall';
  if (w.pit(x, y)) return 'pit';
  if (w.deep(x, y)) return swims ? 'water' : 'sink';
}

// Resolve only a strong, player-driven throw. Keep the victim and its loot on
// the near bank, even when the splash or the falling bones cross the edge.
export function throwBody(s: GameScene, m: Mon, sec: number, radius: number, hurt: typeof damageMon): boolean {
  const by = m.thrownBy;
  const speed = Math.hypot(m.kx, m.ky);
  if (!by || speed < 48 || m.def.heavy || m.boss || m.def.phases || m.def.shade || m.def.ai === 'generator') {
    m.thrownBy = undefined;
    return false;
  }
  const w = s.world;
  const n = Math.max(1, Math.ceil(speed * sec / 3));
  const dx = m.kx * sec / n, dy = m.ky * sec / n;
  const stop = () => {
    m.thrownBy = undefined;
    m.kx = m.ky = 0;
  };
  for (let i = 0; i < n; i++) {
    const nx = m.x + dx, ny = m.y + dy;
    const left = tile(nx - radius), right = tile(nx + radius);
    const top = tile(ny - radius), bottom = tile(ny + radius);
    let spikes = false;
    for (const obj of w.objs) {
      if (!obj.exists || obj.x < left || obj.x > right || obj.y < top || obj.y > bottom) continue;
      if (obj.def.type === 'pot' && !obj.open) s.hitObject(obj, false);
      if (obj.def.type === 'spikes' && obj.up) spikes = true;
    }
    let contact: ReturnType<typeof edge>;
    for (let y = top; y <= bottom; y++) for (let x = left; x <= right; x++) {
      const kind = edge(w, x, y, !!m.def.swims);
      if (kind === 'wall' || (contact !== 'wall' && (kind === 'pit' || kind === 'sink'))) contact = kind;
    }
    if (contact === 'wall') {
      stop();
      const crack = s.add.image(m.x, m.y, 'fx', F.Furrow).setRotation(Math.atan2(dy, dx)).setDepth(3);
      s.tweens.add({ targets: crack, alpha: 0, duration: 750, onComplete: () => crack.destroy() });
      for (let j = -2; j <= 2; j++) s.fleck(m.x, m.y, 0xb7a79a, { dx: j * 4, dy: 3, rise: 7 - Math.abs(j), ms: 260 });
      s.sfxAt('thud', m.x, m.y);
      hurt(s, m, 2, 0, 0, Math.max(0, m.stunT) + 220, by);
      return true;
    }
    if (contact === 'pit' || contact === 'sink') {
      const water = contact === 'sink';
      stop();
      s.fx(water ? F.Splash : F.Poof0, nx + Math.sign(dx) * 6, ny + Math.sign(dy) * 6, 320);
      s.sfxAt(water ? 'splash' : m.def.revives ? 'bones' : 'crumble', nx, ny);
      if (m.def.revives) {
        const bones = s.add.image(m.x, m.y, m.spr.texture.key, m.spr.frame.name).setDepth(12);
        s.tweens.add({ targets: bones, x: nx + Math.sign(dx) * 9, y: ny + Math.sign(dy) * 9,
          angle: 180, scale: 0, duration: 260, onComplete: () => bones.destroy() });
      }
      hurt(s, m, m.hp, 0, 0, 0, by, true);
      return true;
    }
    if (spikes) {
      stop();
      s.sfxAt('spikesUp', nx, ny);
      hurt(s, m, 4 + s.tier.trapDmg, 0, 0, 300, by);
      return true;
    }
    const other = s.mons.find(o => o !== m && !o.dead && !o.boss && !o.def.phases && !o.def.shade &&
      o.def.ai !== 'generator' && !flies(o.def) && o.state !== 'down' && o.state !== 'attack' &&
      (o.x - m.x) * dx + (o.y - m.y) * dy > 0 && Math.hypot(o.x - nx, o.y - ny) < m.r + o.r &&
      w.los(tile(m.x), tile(m.y), tile(o.x), tile(o.y)));
    if (other) {
      const scale = Math.min(100 / speed, 0.55);
      hurt(s, other, 1, m.kx * scale, m.ky * scale, 240, by);
      stop();
      hurt(s, m, 1, 0, 0, 220, by);
      s.sfxAt('punch', nx, ny);
      return true;
    }
    // Swimming foes survive at the shore. Their usual pathfinding still needs a walkable tile.
    // What lives in the sound is thrown across it, and stops at its edge.
    if (!(m.def.sea ? s.moveAfloat(m, dx, dy, radius) : s.moveBody(m, dx, dy, radius, false))) { stop(); break; }
  }
  return true;
}
