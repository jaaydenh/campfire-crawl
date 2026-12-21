import { F } from '../art/manifest';
import { TILE } from '../types';
import type { Coast } from '../world/mapdef';
import type { Hero } from './ents';
import type { GameScene } from './scene';

export const TIDE = { period: 9200, low: 5400, dive: 750 };
const mid = (t: number) => (t + 0.5) * TILE;

/** Row along the bright stream. At its edges the flood doubles back, carrying skiffs west.
 * The painter, the host and a guest predicting its strokes all sample the same flow. */
export function streamAt(race: Coast['race'], x: number) {
  const t = x / TILE - race.x - 0.5;
  const i = Math.floor(t);
  if (i < 0 || i + 1 >= race.ys.length) return;
  const slope = race.ys[i + 1] - race.ys[i];
  return { y: mid(race.ys[i] + slope * (t - i)), slope };
}

export const RACE_RADIUS = 1.6 * TILE;
export function current(race: Coast['race'], x: number, y: number) {
  const line = streamAt(race, x);
  if (!line) return;
  const distance = Math.abs(y - line.y);
  // The channel includes the tiles centred at both limits. Carry boats to their outer edges.
  if (distance > (race.halfWidth + 0.5) * TILE) return;
  const vx = distance < RACE_RADIUS ? 58 : -94;
  return { vx, vy: line.slope * vx * 0.84 };
}

/** A still boat sinks through the well. Each end is also the way back, once the hero has stepped clear. */
export function driftThrough(s: GameScene, h: Hero, coast: Coast, dt: number): void {
  const w = s.world;
  const i = w.idx(Math.floor(h.x / TILE), Math.floor(h.y / TILE));
  const pair = coast.pools.find(([a, b]) => a === i || b === i);
  if (!pair) {
    h.well = undefined;
    return;
  }
  if (h.well?.i === i && h.well.arrived) return;
  if (h.input.mx || h.input.my || h.dash || h.dead || Math.hypot(h.kx, h.ky) > 4) {
    h.well = undefined;
    return;
  }
  if (h.well?.i !== i) h.well = { i, ms: 0 };
  const well = h.well;
  if (well.ms === 0) s.fx(F.Ripple0, h.x, h.y, TIDE.dive);
  well.ms += dt;
  if (well.ms < TIDE.dive) return;
  const dest = pair[0] === i ? pair[1] : pair[0];
  s.fx(F.Splash, h.x, h.y, 300);
  h.x = h.safeX = mid(dest % w.w);
  h.y = h.safeY = mid(Math.floor(dest / w.w));
  h.kx = h.ky = 0;
  h.well = { i: dest, ms: 0, arrived: true };
  h.iframes = Math.max(h.iframes, 750);
  s.sfxAt('splash', h.x, h.y);
  s.fx(F.Splash, h.x, h.y, 420);
  if (dest === pair[1]) s.toast('Step clear, then rest in the spiral to return.', 'info', h);
}
