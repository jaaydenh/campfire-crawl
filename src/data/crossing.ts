import { T } from '../art/manifest';
import type { MapBuilder } from '../world/mapdef';

/** Place a tree by its foot. The crown never contributes to collision or sight. */
export const TREES = [
  { x: 5, y: 51, kind: 'young' },
  { x: 15, y: 52, kind: 'oak' },
  { x: 20, y: 51, kind: 'young' },
  { x: 23, y: 52, kind: 'split' },
  { x: 29, y: 52, kind: 'willow' },
] as const;

// These roots already belong to the solid forest edge. The branches reach across
// the path without adding a single obstacle to the authored routes on any tier.
export const VERGE_TREES = [
  { x: 35, y: 47, kind: 'willow' },
  { x: 42, y: 43, kind: 'young' },
  { x: 49, y: 43, kind: 'split' },
  { x: 55, y: 44, kind: 'young' },
  { x: 61, y: 36, kind: 'young' },
  { x: 66, y: 33, kind: 'willow' },
  { x: 76, y: 32, kind: 'young' },
  { x: 82, y: 29, kind: 'split' },
  { x: 89, y: 25, kind: 'young' },
  { x: 95, y: 25, kind: 'willow' },
  { x: 102, y: 22, kind: 'young' },
  { x: 108, y: 29, kind: 'split' },
  { x: 109, y: 15, kind: 'young' },
  { x: 115, y: 31, kind: 'willow' },
  { x: 121, y: 28, kind: 'young' },
  { x: 118, y: 35, kind: 'young' },
] as const;

// The north bank occupies 32 x 18 tiles. The little grove starts at the far end of the bridge.
export const inCrossing = (x: number, y: number): boolean =>
  (x < 32 && y >= 40 && y < 58) || (x === 32 && y >= 47 && y < 58) ||
  (x < 33 && y === 58) || (x >= 21 && x < 33 && y > 58 && y < 65);

/** The worn trail, roots, cliff and water share coordinates with the two painted banks.
 * Use explicit tiles so this pass never changes the seeded layout of the rest of the map. */
export function streamCrossing(b: MapBuilder): void {
  // Low undergrowth at the north edge lets the eye travel up the trees behind it.
  const verge = [48, 48, 48, 48, 48, 48, 48, 47, 48, 48, 48, 47, 46, 46, 46, 46,
    46, 47, 47, 48, 48, 48, 48, 48, 48, 48, 47, 47, 46, 45, 44, 44];
  for (let x = 2; x < 32; x++) {
    if (x < 29) b.rect(x, 42, x, verge[x] - 1, T.Bush);
    b.rect(x, verge[x], x, 53, T.Grass);
  }
  b.rect(2, 47, 2, 53, T.Bush);
  b.set(7, 46, T.Tree); // the door in the hollow oak
  b.set(3, 48, T.Bush);
  b.set(3, 53, T.Bush);
  // A continuous path to the first skirmish, and a two-tile crossing into the side grove.
  const trail = [49, 49, 50, 50, 50, 49, 49, 49, 49, 49, 50, 50, 50, 50, 49, 48, 48, 47, 46, 45];
  trail.forEach((y, i) => b.set(12 + i, y, T.Dirt));
  b.rect(26, 50, 26, 53, T.Dirt);
  b.rect(2, 54, 31, 55, T.Rock);
  b.rect(2, 56, 31, 57, T.Water);
  b.rect(26, 54, 27, 58, T.Planks);
  // Pebble shallows at the landing. Keep the Veteran passage at (32, 60) intact.
  b.rect(24, 58, 25, 58, T.Puddle);
  b.rect(28, 58, 29, 58, T.Puddle);
  for (let x = 22; x <= 31; x++) for (let y = 58; y <= 63; y++) {
    if (b.get(x, y) === T.Tree || b.get(x, y) === T.Tree2) b.set(x, y, T.Bush);
  }
  b.rect(23, 59, 23, 61, T.Grass);
  b.rect(24, 62, 29, 62, T.Grass);
  b.rect(26, 63, 28, 63, T.Grass);
  for (const { x, y } of TREES) b.set(x, y, T.Tree);
}
