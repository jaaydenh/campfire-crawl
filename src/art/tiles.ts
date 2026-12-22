// Terrain tiles (sheet 'tiles'), in enum T order. All fully opaque and seamless.

import { BO, C, D, D_COUNT, FRINGES, FRINGE_SHAPES, M, MIRROR_H, RIPPLE_FRAMES, SWAY_TOPS, T, rippleTile, swayTile, swayTop, type FringeKind } from './manifest';
import { type Img, blank, runs, get, lean, ol, outline, over, ripple, rng, set, setWrap, spr, stand, stillWater } from './draw';
import { CRAG_WALL, CRYPT_WALL, FORT_WALL, type FringeStyle, GLASS_WALL, MIRROR_WALL, ROCK_WALL, TEMPLE_WALL, bogAtMurk, faceEdges, fringe, glazeOnGrit, grassAtWater, grassOnDirt, gritOnRoad, mudAtBog, mudAtMurk, mudOnDirt, rockAtPool, slabAtPool, screeOnDirt, snowOnScree, sodAtPuddle, sodOnDirt, stoneAtBog, stoneAtDrained, stoneAtFlood, wallEdges, wallLips } from './edges';
import { addGraveTiles, cobweb, cryptWallTop, sodBase } from './graves';
import { addMireTiles, bogBase, mudBase, reeds, templeWallTop } from './mire';
import { addStormDetail, addStormTiles, cragWallTop, fortWallTop, screeBase, snowBase } from './storm';
import { addGlassDetail, addGlassTiles, glassWallTop, glazeBase, gritBase, mirrorWallTop } from './glass';
import { addSeaTiles, roofAtSea, sandAtSea, sandAtShoal, sandAtSwell, sandBase, seaAtSwell, seaBase, shoalAtSea, shoalBase } from './sea';
import { DUSK, IN_FOREST, IN_GRAVES, IN_SWAMP, ON_GRASS, PITCH, bareBough, bareTree, bush, deadTree, leafBough, leafTree, mireTree, pineTree, treeFoot, treeTop, yewTree } from './trees';

function speckle(img: Img, rand: () => number, key: string, n: number): void {
  for (let i = 0; i < n; i++) set(img, Math.floor(rand() * img.w), Math.floor(rand() * img.h), key);
}

// ---------------------------------------------------------------- grass

function grassBase(seed: number): Img {
  const img = blank(16, 16, 'h');
  const r = rng(seed);
  speckle(img, r, 'j', 18);
  // a few two-pixel blades
  for (let i = 0; i < 4; i++) {
    const x = Math.floor(r() * 16);
    const y = Math.floor(r() * 16);
    setWrap(img, x, y, 'j');
    setWrap(img, x, y + 1, 'j');
  }
  return img;
}

/** `bend` is how far the wind pushes the tips: a pixel left or right, or not at all. */
function grassTufts(bend = 0): Img {
  const img = grassBase(202);
  const tuft = (x: number, y: number) => {
    setWrap(img, x + bend, y, 'H');
    setWrap(img, x + 2 + bend, y, 'H');
    setWrap(img, x + 1, y + 1, 'H');
    setWrap(img, x, y + 1, 'j');
    setWrap(img, x + 2, y + 1, 'j');
    setWrap(img, x + 1, y + 2, 'G');
  };
  tuft(2, 3);
  tuft(10, 2);
  tuft(6, 9);
  tuft(12, 11);
  return img;
}

function grassFlowers(bend = 0): Img {
  const img = grassBase(303);
  const flower = (x: number, y: number, petal: string) => {
    setWrap(img, x + bend, y, petal);
    setWrap(img, x, y + 1, 'G');
  };
  flower(3, 4, '5');
  flower(11, 3, 'O');
  flower(7, 10, '5');
  flower(13, 12, 'O');
  flower(2, 12, 'Y');
  return img;
}

// ---------------------------------------------------------------- dirt

function dirtBase(seed: number): Img {
  const img = blank(16, 16, 'd');
  const r = rng(seed);
  speckle(img, r, 'e', 22);
  speckle(img, r, 'D', 5);
  // trodden streaks
  for (let i = 0; i < 4; i++) {
    const x = Math.floor(r() * 16);
    const y = Math.floor(r() * 16);
    setWrap(img, x, y, 'e');
    setWrap(img, x + 1, y, 'e');
    setWrap(img, x + 2, y, 'e');
  }
  return img;
}

function dirtPebbles(): Img {
  const img = dirtBase(505);
  const pebble = (x: number, y: number, big: boolean) => {
    setWrap(img, x, y, '4');
    setWrap(img, x, y + 1, 'B');
    if (big) {
      setWrap(img, x + 1, y, '3');
      setWrap(img, x + 1, y + 1, 'B');
    }
  };
  pebble(3, 3, true);
  pebble(11, 5, false);
  pebble(7, 11, true);
  pebble(13, 12, false);
  pebble(2, 9, false);
  return img;
}

// ---------------------------------------------------------------- outdoor solids

const BOULDER = `
................
................
................
......4444......
....44554443....
...4455444433...
..445444444332..
..444444443332..
..444443433322..
..344333333322..
..333333332222..
...3322222222...
....22222222....
................
................
................
`;

/** `shown` is the same thing leaning in the wind: its shadow stays where the thing itself stands. */
function onGrass(sprite: Img, seed: number, shown: Img = sprite): Img {
  const g = grassBase(seed);
  // a shadow on the grass under the object, falling a little to the right
  for (let x = 2; x < 15; x++) {
    for (let y = 15; y >= 0; y--) {
      if (get(sprite, x, y) === '.' && get(sprite, x - 1, y) === '.') continue;
      if (y + 1 < 16) set(g, x, y + 1, 'G');
      if (y + 2 < 16 && x > 4 && x < 13 && (x + y) % 2 === 0) set(g, x, y + 2, 'G');
      break;
    }
  }
  return over(g, shown);
}

// ---------------------------------------------------------------- water

const WATER = `
uuuuuuuuuuuuuuuu
uuUUUuuuuuuuuuuu
uuuuuuuuuunnuuuu
uuuuuuuuuuuuuuuu
uuuuuuuuUUUcuuuu
unnuuuuuuuuuuuuu
uuuuuuuuuuuuuuuu
uuuuUUuuuuuuuunn
uuuuuuuuuuuuuuuu
uuuuuuuuuuUUUuuu
uucUUuuuuuuuuuuu
uuuuuuunnuuuuuuu
uuuuuuuuuuuuuuuu
UuuuuuuuuuuuuUUU
uuuuunnuuuuuuuuu
uuuuuuuuuuuuuuuu
`;

/** A seep on the floor of a cave or a crypt. */
const pool = (): Img => stillWater(717, ['n', '7', '9', '6']);

// ---------------------------------------------------------------- cave

function caveFloorBase(seed: number): Img {
  const img = blank(16, 16, 'V');
  const r = rng(seed);
  speckle(img, r, 'v', 16);
  speckle(img, r, 'x', 9);
  return img;
}

function caveFloorCracks(): Img {
  const img = caveFloorBase(707);
  const pts: Array<[number, number]> = [
    [3, 2], [4, 3], [4, 4], [5, 5], [5, 6], [6, 7], [7, 7], [8, 8], [8, 9], [9, 10],
    [6, 8], [5, 9], [5, 10], [4, 11],
    [11, 3], [12, 4], [12, 5], [13, 6],
  ];
  for (const [x, y] of pts) set(img, x, y, '1');
  for (const [x, y] of pts) if (get(img, x + 1, y) !== '1') set(img, x + 1, y, 'x');
  return img;
}

function caveFloorPebbles(): Img {
  const img = caveFloorBase(808);
  const pebble = (x: number, y: number, big: boolean) => {
    setWrap(img, x, y, '3');
    setWrap(img, x, y + 1, '1');
    if (big) {
      setWrap(img, x + 1, y, '2');
      setWrap(img, x + 1, y + 1, '1');
    }
  };
  pebble(4, 3, true);
  pebble(12, 4, false);
  pebble(8, 10, true);
  pebble(2, 12, false);
  pebble(13, 12, false);
  return img;
}

/** Dark top of solid rock: wrap-around Voronoi lumps with crevices and a faint top-left highlight. */
function caveWallTop(): Img {
  const img = blank(16, 16, '1');
  const r = rng(909);
  // scattered seeds, rejected when too close together (distance measured on the torus)
  const pts: Array<[number, number]> = [];
  const torus = (ax: number, ay: number, bx: number, by: number): number => {
    let dx = Math.abs(ax - bx);
    let dy = Math.abs(ay - by);
    if (dx > 8) dx = 16 - dx;
    if (dy > 8) dy = 16 - dy;
    return Math.hypot(dx, dy);
  };
  for (let tries = 0; tries < 400 && pts.length < 11; tries++) {
    const x = r() * 16;
    const y = r() * 16;
    if (pts.every(([px, py]) => torus(x, y, px, py) > 3.6)) pts.push([x, y]);
  }
  const crevice = (x: number, y: number): boolean => {
    const xx = ((x % 16) + 16) % 16;
    const yy = ((y % 16) + 16) % 16;
    let d1 = 99;
    let d2 = 99;
    for (const [px, py] of pts) {
      let dx = Math.abs(xx - px);
      let dy = Math.abs(yy - py);
      if (dx > 8) dx = 16 - dx;
      if (dy > 8) dy = 16 - dy;
      const d = Math.hypot(dx, dy);
      if (d < d1) {
        d2 = d1;
        d1 = d;
      } else if (d < d2) d2 = d;
    }
    return d2 - d1 < 0.95;
  };
  for (let y = 0; y < 16; y++) {
    for (let x = 0; x < 16; x++) {
      if (crevice(x, y)) set(img, x, y, '0');
      else if (crevice(x - 1, y - 1) && !crevice(x + 1, y + 1)) set(img, x, y, '2');
    }
  }
  return img;
}

const WALL_FACE = `
4444344444443444
4333333343333333
3333323333333233
3323333333323333
3233333433233333
3233334333233332
3323333333323332
3332333333332333
3333233333333233
4333323334333323
3333332333333323
3323332333233332
2333323233333322
2232322223232232
2222222222222222
1111111111111111
`;

// Tree roots come through the rock and hanging down the face of it.
const ROOTS = `
...b......b.....
...B......b..b..
...B.....bB..B..
...b.....B...B..
...B.....B...b..
..bB.....b...B..
..B.b....B......
..B.B....B......
..b.b...b.......
....B...B.......
....b...........
................
................
................
................
................
`;

/** Roots down a cave wall. `bend` is the way the draught blows their loose ends: a pixel left or right, or not at all. */
function roots(bend = 0): Img {
  return lean(spr('Roots', ROOTS), (y) => (y >= 5 ? bend : 0));
}

const CRACKS = `
................
.......0........
.......0........
......00....0...
......0....0....
...0..00..00....
....00.000......
.....0000.......
......0100......
.....00.00......
....00...0.0....
...00....000....
...0......0.....
..........00....
................
................
`;

const RUBBLE = `
................
................
.....33.........
....3442....43..
....3332...4432.
.43..22.....22..
.32.......3.....
......443.......
.....44332...3..
.....33322..342.
..3...222...22..
.342............
..22....43......
.......4332.....
........22......
................
`;

const PIT = `
0000000000000000
0000000000000000
0010000000000000
0010000000010000
0000000000010000
0000000000000000
0000001000000000
0000001000000000
0000000000000000
0000000000000100
0100000000000100
0100000000000000
0000000010000000
0000000010000000
0000000000000000
0000000000000000
`;

const PIT_EDGE = `
xxxVxxxxxxVxxxxx
3323333233333233
2232222322232223
2212222212221222
1121211112112112
0110100110100110
0100000010000100
0000000010000000
0000000000000000
0000000000000100
0100000000000100
0100000000000000
0000000010000000
0000000010000000
0000000000000000
0000000000000000
`;

const PLANKS = `
dddddddddddddddd
BBBBBBBBBbBBBBBB
BBBeBBBBBbBBBeBB
bbbbbbbbbbbbbbbb
dddddddddddddddd
BBBbBBBBBBBBBBBB
BBBbBBBBeBBBBBBB
bbbbbbbbbbbbbbbb
dddddddddddddddd
BBBBBBBBBBBBbBBB
BeBBBBBBBBBBbBBB
bbbbbbbbbbbbbbbb
dddddddddddddddd
BBBBBBbBBBBBBBBB
BBBBBBbBBBBeBBBB
bbbbbbbbbbbbbbbb
`;

export const wallFaceTile = (): Img => spr('WallFace', WALL_FACE);

const LEAF_SEEDS = [1301, 1402]; // the two leafy trees

/** Scenery laid straight over the terrain (sheet 'detail', in enum D order). */
export function buildDetail(): Img[] {
  const d: Img[] = new Array<Img>(D_COUNT);
  const leaf2 = leafTree(LEAF_SEEDS[1]);
  d[D.LeafDeep] = treeFoot(leafTree(LEAF_SEEDS[0]), grassBase(131), IN_FOREST);
  d[D.Leaf2] = treeFoot(leaf2, grassBase(141), ON_GRASS);
  d[D.Leaf2Deep] = treeFoot(leaf2, grassBase(141), IN_FOREST);
  d[D.PineDeep] = treeFoot(pineTree(), grassBase(151), IN_FOREST);
  d[D.MireDeep] = treeFoot(mireTree(), mudBase(1401), IN_SWAMP);
  d[D.DeadDeep] = treeFoot(deadTree(), mudBase(1411), { ...IN_SWAMP, leafy: false });
  d[D.YewDeep] = treeFoot(yewTree(), sodBase(3401), IN_GRAVES);
  d[D.BareDeep] = treeFoot(bareTree(), sodBase(3411), { ...IN_GRAVES, leafy: false });
  const rock = ROCK_WALL(caveWallTop());
  const temple = TEMPLE_WALL(templeWallTop());
  const crypt = CRYPT_WALL(cryptWallTop());
  [...wallEdges(rock), ...faceEdges(rock), ...wallEdges(temple), ...faceEdges(temple), ...wallEdges(crypt), ...faceEdges(crypt)].forEach((img, i) => (d[D.CaveEdgeW + i] = img));
  const crag = CRAG_WALL(cragWallTop(caveWallTop()));
  const fort = FORT_WALL(fortWallTop());
  [...wallEdges(crag), ...faceEdges(crag), ...wallEdges(fort), ...faceEdges(fort)].forEach((img, i) => (d[D.CragEdgeW + i] = img));
  addStormDetail(d);
  const glass = GLASS_WALL(glassWallTop());
  const mirror = MIRROR_WALL(mirrorWallTop());
  [...wallEdges(glass), ...faceEdges(glass), ...wallEdges(mirror), ...faceEdges(mirror)].forEach((img, i) => (d[D.GlassEdgeW + i] = img));
  addGlassDetail(d);
  // The little door, the ferryman's drying net and the memorial wreath sit against exposed trunks.
  d[D.HollowDoor] = runs('HollowDoor', 16, 16, [
    [[5, 'gbbbbg']], [[4, 'bdeeedb']], [[3, 'bd0000eb']], [[3, 'be0YO0Bb']],
    [[3, 'be0OO0Bb']], [[3, 'bd0000Bb']], [[3, 'bedBeOeb']], [[3, 'bedBebBb']],
    [[2, 'gbbbbbbbbg']], [[2, 'gGGg..ggGGg']],
  ], 5);
  d[D.FishingNet] = runs('FishingNet', 16, 16, [
    [[1, 'de'], [13, 'ed']], [[2, 'eDd'], [11, 'dDe']], [[3, 'd.eDsDdsD.d']],
    [[3, 'e.d.e.e.d.e']], [[4, 'd.d.d.d.d']], [[4, 'dA.d.d.Ad']],
    [[5, 'd.d.d.d']], [[5, 'e.e.e.e']], [[6, 'deded']], [[6, '23232']],
  ], 4);
  d[D.Wreath] = runs('Wreath', 16, 16, [
    [[7, 'ee']], [[7, 'dd']], [[5, 'gAyHtg']], [[4, 'gHyGGAzg']], [[3, 'gHz....AIg']],
    [[3, 'gy.....Hzg']], [[3, 'gIH....yGg']], [[4, 'gHyjHAtg']], [[5, 'gpTqPg']],
    [[6, 'T..P']], [[5, 'pT..Tp']],
  ], 3);
  d[D.Brackets] = runs('Brackets', 16, 16, [
    [[9, 'DD']], [[8, 'Seeb']], [[9, 'bb']], [[3, 'DDD']], [[2, 'eSeeb']], [[3, 'bbb']],
  ], 7);
  d[D.Toadstools] = runs('Toadstools', 16, 16, [
    [[5, 'Ro']], [[4, 'RDRr'], [10, 'o']], [[4, 'rrrb'], [9, 'Ror']], [[5, 'D'], [10, 'D']], [[4, 'jGjj.jGj']],
  ], 7);
  d[D.Rushes] = runs('Rushes', 16, 16, [
    [[7, 'e']], [[4, 'd..B']], [[4, 'e..Z..W']], [[5, 'Z.Z.Z']], [[5, 'WZWZ']], [[3, 'NNXXWNN']],
  ], 5);
  d[D.FallenLeaves] = runs('FallenLeaves', 16, 16, [
    [[9, 'ez']], [[8, 'Mz']], [], [[4, 'zz'], [11, 'z']], [[3, 'Me'], [10, 'eM']],
  ], 6);
  // Broken joints, kept dimmer than breakable walls.
  for (const [frame, dark, light] of [[D.CaveSeam, 'v', 'x'], [D.TempleSeam, 'f', 'I'], [D.CryptSeam, '7', '9'], [D.FortSeam, 'Í', 'Ï'], [D.MirrorSeam, 'á', 'â']] as const) {
    const joint = blank();
    [10, 9, 9, 8, 7, 7, 8, 8, 7, 6, 6, 6, 5, 4, 4, 5].forEach((y, x) => {
      set(joint, x, y, dark);
      if (x % 3) set(joint, x, y + 1, light);
    });
    d[frame] = joint;
  }
  d[D.Crystal] = runs('Crystal', 16, 16, [
    [[6, '4']], [[6, 'TP']], [[5, '4TPp'], [11, 'P']], [[5, 'TPPp.Pp']], [[3, 'PTPPpPpp']],
    [[3, '2pPpPpp1']], [[4, '221121']],
  ], 8);
  d[D.Mask] = runs('Mask', 16, 16, [
    [[5, 'IIIIII']], [[4, 'IAFFAIFC']], [[4, 'FCCIFCCf']], [[4, 'fllFFllC']],
    [[5, 'fIAFfC']], [[5, 'ICCCCf']], [[5, 'IfIfFf']], [[6, 'fCfC']],
  ], 5);
  d[D.Ossuary] = runs('Ossuary', 16, 16, [
    [[5, '666666']], [[4, '60000006']], [[3, '6000E99006']], [[3, '600E989806']],
    [[3, '60E9890806']], [[3, '6096886986']], [[3, '6008908806']], [[3, '7999999987']], [[4, '67777776']],
  ], 4);
  // what hangs down a wall under a roof: still, then blown left and right
  [0, -1, 1].forEach((bend, i) => {
    d[D.Roots + i] = roots(bend);
    d[D.Web + i] = cobweb(bend);
  });
  const turf = grassBase(161);
  const mud = mudBase(1161);
  const styles: Record<FringeKind, FringeStyle> = {
    grassDirt: grassOnDirt(turf),
    grassWater: grassAtWater(turf),
    mudDirt: mudOnDirt(mud),
    mudBog: mudAtBog(mud),
    mudMurk: mudAtMurk(mud),
    bogMurk: bogAtMurk(bogBase(1661)),
    stoneBog: stoneAtBog,
    stoneFlood: stoneAtFlood,
    stoneDrained: stoneAtDrained,
    sodDirt: sodOnDirt(sodBase(3161)),
    sodPuddle: sodAtPuddle(sodBase(3171)),
    rockPool: rockAtPool(caveFloorBase(626)),
    sandShoal: sandAtShoal(sandBase(5161)),
    sandSea: sandAtSea(sandBase(5171)),
    shoalSea: shoalAtSea(shoalBase(5461)),
    roofSea: roofAtSea,
    seaSwell: seaAtSwell(seaBase(5561)),
    sandSwell: sandAtSwell(sandBase(5181)),
    slabPool: slabAtPool,
    screeDirt: screeOnDirt(screeBase(4161)),
    snowScree: snowOnScree(snowBase(4171)),
    gritRoad: gritOnRoad(gritBase(7161)),
    glazeGrit: glazeOnGrit(glazeBase(7171)),
  };
  FRINGES.forEach((kind, k) => FRINGE_SHAPES.forEach((shape, i) => (d[D.Fringe + k * FRINGE_SHAPES.length + i] = fringe(shape, styles[kind]))));
  return d;
}

/** Whatever stands over the tile behind it (sheet 'canopy', in enum C order). */
export function buildCanopy(): Img[] {
  const c: Img[] = [];
  c[C.Leaf] = treeTop(leafTree(LEAF_SEEDS[0]));
  c[C.Leaf2] = treeTop(leafTree(LEAF_SEEDS[1]));
  c[C.Pine] = treeTop(pineTree());
  c[C.Mire] = treeTop(mireTree());
  c[C.Dead] = treeTop(deadTree());
  c[C.Yew] = treeTop(yewTree());
  c[C.Bare] = treeTop(bareTree());
  wallLips(ROCK_WALL(caveWallTop())).forEach((img, i) => (c[C.CaveLip + i] = img));
  wallLips(TEMPLE_WALL(templeWallTop())).forEach((img, i) => (c[C.TempleLip + i] = img));
  wallLips(CRYPT_WALL(cryptWallTop())).forEach((img, i) => (c[C.CryptLip + i] = img));
  wallLips(CRAG_WALL(cragWallTop(caveWallTop()))).forEach((img, i) => (c[C.CragLip + i] = img));
  wallLips(FORT_WALL(fortWallTop())).forEach((img, i) => (c[C.FortLip + i] = img));
  wallLips(GLASS_WALL(glassWallTop())).forEach((img, i) => (c[C.GlassLip + i] = img));
  wallLips(MIRROR_WALL(mirrorWallTop())).forEach((img, i) => (c[C.MirrorLip + i] = img));
  // The same treetops in the wind. A crown bends most at its top: the rows that meet the tree's own tile stay put,
  // so the top and the foot never part.
  const whole: Record<number, Img> = { [C.Leaf]: leafTree(LEAF_SEEDS[0]), [C.Leaf2]: leafTree(LEAF_SEEDS[1]), [C.Pine]: pineTree(), [C.Mire]: mireTree(), [C.Yew]: yewTree() };
  for (const top of SWAY_TOPS) {
    for (const by of [-1, -2, 1, 2]) c[swayTop(top, by)] = treeTop(lean(whole[top], (y) => (Math.abs(by) > 1 ? (y < 3 ? by : y < 8 ? by / 2 : 0) : y < 6 ? by : 0)));
  }
  return c;
}

/** What stands at the water's edge, whole (sheet 'mirror', in enum M order): the scene draws these upside down on the water. */
export function buildMirror(): Img[] {
  const m: Img[] = [];
  m[M.Leaf] = leafTree(LEAF_SEEDS[0]);
  m[M.Leaf2] = leafTree(LEAF_SEEDS[1]);
  m[M.Pine] = pineTree();
  m[M.Mire] = mireTree();
  m[M.Dead] = deadTree();
  m[M.Yew] = yewTree();
  m[M.Bare] = bareTree();
  m[M.Reeds] = stand(reeds(), MIRROR_H);
  m[M.Bush] = stand(bush(), MIRROR_H);
  m[M.Rock] = stand(boulder(), MIRROR_H);
  return m;
}

const boulder = (): Img => ol('Boulder', BOULDER, '1');
/** A bush with the wind in it: only its top gives. */
const bushBent = (bend: number): Img => lean(bush(), (y) => (y < 7 ? bend : 0));

export function buildBoughs(): Img[] {
  const b: Img[] = [];
  b[BO.Leaf] = leafBough(211, DUSK);
  b[BO.Leaf2] = leafBough(223, DUSK);
  b[BO.Leaf3] = leafBough(239, DUSK);
  b[BO.Yew] = leafBough(251, PITCH);
  b[BO.Yew2] = leafBough(263, PITCH);
  b[BO.Bare] = bareBough(271);
  b[BO.Bare2] = bareBough(283);
  return b;
}

export function buildTiles(): Img[] {
  const t: Img[] = [];
  t[T.Void] = blank(16, 16, 'K');
  t[T.Grass] = grassBase(101);
  t[T.Grass2] = grassTufts();
  t[T.Grass3] = grassFlowers();
  t[T.Dirt] = dirtBase(404);
  t[T.Dirt2] = dirtPebbles();
  t[T.Tree] = treeFoot(leafTree(LEAF_SEEDS[0]), grassBase(131), ON_GRASS);
  t[T.Tree2] = treeFoot(pineTree(), grassBase(151), ON_GRASS);
  t[T.Bush] = onGrass(bush(), 111);
  t[T.Rock] = onGrass(boulder(), 121);
  t[T.Water] = spr('Water', WATER);
  t[T.CaveFloor] = caveFloorBase(606);
  t[T.CaveFloor2] = caveFloorCracks();
  t[T.CaveFloor3] = caveFloorPebbles();
  t[T.CaveWall] = caveWallTop();
  t[T.CaveWallFace] = wallFaceTile();
  t[T.Cracked] = over(wallFaceTile(), spr('Cracks', CRACKS));
  t[T.Rubble] = over(caveFloorBase(616), outline(spr('Rubble', RUBBLE), '1'));
  t[T.Pit] = spr('Pit', PIT);
  t[T.PitEdge] = spr('PitEdge', PIT_EDGE);
  t[T.Planks] = spr('Planks', PLANKS);
  addMireTiles(t, spr('Cracks', CRACKS), outline(spr('Rubble', RUBBLE), '1'));
  addGraveTiles(t, spr('Cracks', CRACKS), outline(spr('Rubble', RUBBLE), '1'));
  addStormTiles(t, spr('Cracks', CRACKS), outline(spr('Rubble', RUBBLE), '1'), caveWallTop(), wallFaceTile(), boulder());
  addSeaTiles(t);
  addGlassTiles(t);
  // the frames that make the ground move: tufts, flowers and bushes bent by the wind, and the pond's glints sliding
  for (const bend of [-1, 1]) {
    t[swayTile(T.Grass2, bend)] = grassTufts(bend);
    t[swayTile(T.Grass3, bend)] = grassFlowers(bend);
    t[swayTile(T.Bush, bend)] = onGrass(bush(), 111, bushBent(bend));
  }
  t[T.Pool] = pool();
  for (let f = 1; f < RIPPLE_FRAMES; f++) {
    t[rippleTile(T.Water, f)] = ripple(spr('Water', WATER), f, 2);
    t[rippleTile(T.Pool, f)] = ripple(pool(), f);
  }
  return t;
}
