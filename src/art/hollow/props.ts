import { O, T } from '../manifest';
import type { Obj, World } from '../../game/world';
import { hash, tree, stone } from './terrain';

// Source rectangle and root measured from its left edge. The root, not
// the centre of a spreading crown, sits on the solid tile.
export const CUT = {
  split: [3, 12, 121, 100, 38],
  spire: [149, 9, 86, 103, 51],
  arch: [257, 36, 126, 76, 99],
  bare: [14, 120, 99, 104, 42],
  gate: [130, 132, 124, 92, 62],
  briar: [264, 148, 112, 76, 56],
  moon: [9, 14, 29, 34, 14],
  cross: [58, 12, 28, 36, 13],
  tablet: [105, 10, 29, 38, 14],
  angel: [6, 53, 36, 43, 18],
  tomb: [50, 69, 43, 27, 22],
  ruin: [98, 52, 44, 44, 22],
  bones: [5, 99, 37, 45, 18],
  pillar: [59, 99, 25, 45, 12],
  banner: [98, 98, 43, 46, 21],
} as const;

export type Kind = keyof typeof CUT;
export interface Prop {
  x: number;
  y: number;
  kind: Kind;
  width: number;
  flip: boolean;
}

const markers = new Map<number, Kind>([
  [O.Headstone, 'tablet'], [O.Headstone2, 'moon'], [O.Cross, 'cross'], [O.Tomb, 'tomb'], [O.Angel, 'angel'],
]);

// Keep the readable, walkable namesake stone in the normal object layer.
export const marker = (o: Obj) => o.def.type === 'decor' && o.def.solid ? markers.get(o.def.frame!) : undefined;

/** Only scenery. Never choose a silhouette, shadow or detail based on a spawn. */
export function plant(w: World): Prop[] {
  const props: Prop[] = [];
  const add = (x: number, y: number, kind: Kind, width: number, flip = false) => props.push({ x, y, kind, width, flip });
  const wood = (x: number, y: number) => tree(w.tile(x, y));
  const open = (x: number, y: number) => w.inside(x, y) && !wood(x, y) && !stone(w.tile(x, y)) && w.tile(x, y) !== T.Fence;
  const trunks: Prop[] = [];
  const yew = (x: number, y: number, kind: Kind, width: number, flip = false) => {
    if (!wood(x, y)) return;
    const p = { x, y, kind, width, flip };
    trunks.push(p);
    props.push(p);
  };

  // The lych gate spans exactly three open tiles. Leave the old wreath on the
  // crooked tree to its left, and a clear view of the Gravedigger opposite it.
  add(14, 97, 'gate', 124);
  yew(11, 100, 'bare', 78);
  yew(17, 100, 'arch', 100, true);
  yew(8, 103, 'split', 87, true);
  yew(20, 104, 'spire', 65, true);
  yew(16, 108, 'arch', 80, true);
  yew(9, 108, 'spire', 57);
  // Two long, opposed sweeps on the Yew Walk.
  yew(78, 20, 'split', 106);
  yew(86, 21, 'arch', 114);
  yew(92, 23, 'spire', 86);
  yew(81, 25, 'arch', 75);
  yew(97, 27, 'split', 80);

  for (let y = 1; y < w.h - 1; y++) for (let x = 1; x < w.w - 1; x++) {
    const tile = w.tile(x, y), seed = hash(x, y);
    if (tree(tile)) {
      const north = open(x, y + 1), south = open(x, y - 1);
      const east = open(x - 1, y), west = open(x + 1, y);
      if (!north && !south && !east && !west) continue;
      if (y >= 95 && y <= 101 && x >= 9 && x <= 19) continue;
      if (w.objAt(x, y, 'hidden')) continue;
      const close = trunks.some(t => (t.x - x) ** 2 + (t.y - y) ** 2 < 12);
      if (!close && seed % 5 && (!south || seed % 3 === 0)) {
        const type = (['split', 'arch', 'spire', 'bare', 'split', 'arch'] as const)[seed % 6];
        const scale = north ? 0.64 : south ? 0.4 : 0.49;
        const left = west || (!east && !!(seed & 64));
        yew(x, y, type, Math.round(CUT[type][2] * (scale + (seed % 23) / 100)), type === 'arch' ? !left : left);
      } else if (seed % 3 === 0 && !trunks.some(t => t.x === x && t.y === y)) {
        const chapel = x >= 97 && x < 111 && y <= 25;
        add(x, y, chapel && north ? 'ruin' : 'briar', (north ? 33 : 19) + seed % 14, !!(seed & 32));
      }
    } else if (y === 46 && Math.abs(x - 136) <= 2 && tile === T.CryptWall) {
      // The crypt entrance is approached from the north. Its jambs sit on
      // the near wall, with the original keyed door visible in the gap.
      if (x === 135 || x === 137) add(x, y, 'pillar', 17);
      else add(x, y, 'banner', 23, x < 136);
    } else if (tile === T.CryptWallFace) {
      // Always leave a full tile for the real candles and dart ports. A sealed
      // passage uses the same ordinary masonry as the rest of its wall.
      if (w.objAt(x, y) || w.tile(x - 1, y) === T.CryptCracked || w.tile(x + 1, y) === T.CryptCracked) continue;
      const niches = x >= 44 && x <= 71 && y >= 88 && y <= 106;
      if (y === 61 && x >= 80 && x <= 97) {
        // These bays flank all three possible dart ports, whether armed or empty.
        if (x === 82 || x === 96) add(x, y, 'bones', x === 82 ? 32 : 37);
        else if (x === 87) add(x, y, 'pillar', 22);
        else if (x === 91) add(x, y, 'banner', 36);
      } else if (y === 85 && x >= 50 && x <= 66) {
        // Leave the three candle brackets equally easy to inspect on every tier.
        if (x === 50 || x === 66) add(x, y, 'pillar', 21);
        else if (x === 55 || x === 61) add(x, y, 'bones', 35, x === 61);
      } else if (niches) {
        if ((x - 48) % 5 === 0) add(x, y, seed % 5 ? 'bones' : 'banner', 33);
      } else if (y === 70 && x >= 132 && x <= 142) {
        if (x === 132 || x === 142) add(x, y, 'pillar', 21);
      } else if (x >= 66 && x <= 69 && y === 73) {
        if (x === 67) add(x, y, 'bones', 39);
      } else if (y === 49 && Math.abs(x - 136) <= 2) {
        if (x === 135 || x === 137) add(x, y, 'pillar', 17);
      } else if (x % 3 === 0 && stone(w.tile(x - 1, y)) && stone(w.tile(x + 1, y))) {
        // Break up the long bone shelves with bare bays and hanging cloth.
        const bay = (x / 3 + y) % 5;
        if (y === 86 && x >= 128) add(x, y, bay % 2 ? 'banner' : 'pillar', bay % 2 ? 32 : 20);
        else if (x < 40 || y < 45) add(x, y, 'ruin', 25 + seed % 9, !!(seed & 256));
        else if (bay === 0) add(x, y, 'pillar', 22);
        else if (bay === 2) add(x, y, 'banner', 36);
        else if (bay !== 4) add(x, y, 'bones', 27 + seed % 10, !!(seed & 256));
      } else if (!stone(w.tile(x - 1, y)) || !stone(w.tile(x + 1, y))) add(x, y, 'pillar', 16);
    }
  }
  for (const o of w.objs) {
    const kind = marker(o);
    if (!kind) continue;
    const seed = hash(o.x, o.y);
    const width = kind === 'angel' ? 28 : kind === 'tomb' ? 29 : 15 + seed % 6;
    add(o.x, o.y, kind, width, kind !== 'tomb' && !!(seed & 16));
  }
  return props;
}
