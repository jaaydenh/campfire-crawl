// The parchment map of the world that lies on the table at the camp. Like the rest of the art it is made in
// code: the coast, the country round each place, the trees and peaks scattered over it and the fog over
// whatever the party has not reached yet are all worked out from the places it is given. Pure data: no DOM.
//
// One sheet pixel is one game pixel. What the party knows decides how much ink is on the sheet: a place they
// can reach is drawn in full with its country round it, the next one along is a faint sketch, and everything
// past that is bare paper.

export const SHEET_W = 768;
export const SHEET_H = 480;

export type Biome = 'forest' | 'swamp' | 'graves' | 'peaks' | 'desert' | 'snow' | 'fire' | 'city' | 'shore' | 'moor' | 'isle';
export type Landmark = 'camp' | 'cave' | 'temple' | 'crypt' | 'fort' | 'tomb' | 'icecave' | 'volcano' | 'castle' | 'ship' | 'bell' | 'barrow';

/** How much of a place is on the sheet. 0: nothing. 1: a question mark in faint ink. 2: a faint sketch. 3: drawn in full. */
export type Shown = 0 | 1 | 2 | 3;

export interface AtlasSpot {
  x: number;
  y: number;
  biome: Biome;
  landmark: Landmark;
  /** How far its kind of country spreads, and how far knowing the place clears the fog, in sheet pixels. */
  reach: number;
  /** The land it stands on: the two radii of a rough oval. */
  land: readonly [number, number];
  shown: Shown;
}

export interface AtlasRoute {
  from: number; // index into the spots
  to: number;
  /** How far the road swings to one side of the straight line, in sheet pixels. */
  bend: number;
  /** The party has been this way: the road is inked in red. */
  walked: boolean;
}

export interface AtlasArt {
  spots: AtlasSpot[];
  routes: AtlasRoute[];
}

const W = SHEET_W;
const H = SHEET_H;

// ---------------------------------------------------------------- inks and paper

/** A colour as the canvas stores it. */
const ink = (hex: string): number => {
  const n = parseInt(hex.slice(1), 16);
  return (0xff000000 | ((n & 0xff) << 16) | (n & 0xff00) | (n >>> 16)) >>> 0;
};

const PAPER = [ink('#ecd6a4'), ink('#e2c68e'), ink('#d3b27c')]; // bare paper, light to dark
const RIM = ink('#b98f58'); // the worn edge of the sheet
const RIM_DARK = ink('#8f6a3e');
const FIBRE = ink('#f4e8c8'); // torn paper
const LAND = ink('#f0dfb2');
const SEA = ink('#cdd2ac');
const SEA_DEEP = ink('#bfc8a6');
const INK = ink('#3a2317');
const INK2 = ink('#6a4028');
const INK3 = ink('#9a6c40');
const INK4 = ink('#bd9a6a'); // the faintest line that still shows
const RHUMB = ink('#d2b684'); // the compass lines ruled across the sheet
const RED = ink('#a8322b');
const RIVER = ink('#6f93a0');

/** One letter per colour, for the small drawings below. */
const KEY: Record<string, number> = {
  '#': INK,
  '+': INK2,
  '-': INK3,
  k: ink('#241812'), // a doorway, a cave mouth
  L: LAND, // a lit slope
  n: ink('#cfa978'), // a slope in shade
  g: ink('#86ad52'),
  G: ink('#55803e'),
  w: ink('#faf6e6'), // snow, sails
  i: ink('#b9d7dc'), // ice in shade
  s: ink('#b5ad9c'), // stone
  S: ink('#857d72'), // stone in shade
  r: ink('#a8322b'),
  o: ink('#dd7a2c'),
  y: ink('#f0cf62'),
  a: ink('#c0862a'),
  b: ink('#7fa3ae'), // water
  p: ink('#5b3f6c'),
  P: ink('#9079a2'),
};

const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];

// ---------------------------------------------------------------- the small drawings

interface Glyph {
  w: number;
  h: number;
  rows: string[];
}

function glyph(src: string): Glyph {
  const rows = src
    .split('\n')
    .map((r) => r.trim())
    .filter((r) => r.length > 0);
  return { w: rows[0].length, h: rows.length, rows };
}

const TREE = glyph(`
  .###.
  #ggG#
  #gGG#
  .###.
  ..+..`);
const PINE = glyph(`
  ..#..
  .#g#.
  .#G#.
  #gGG#
  .###.
  ..+..`);
const SNOWPINE = glyph(`
  ..#..
  .#w#.
  .#G#.
  #wwG#
  .###.
  ..+..`);
const SNAG = glyph(`
  +...+
  .+.+.
  ..+..
  .++..
  ..+..`);
const REED = glyph(`
  +.+.+
  .+++.`);
const TUFT = glyph(`
  -.-
  .-.`);
const POOL = glyph(`
  .-----.
  -bbbbb-
  .-----.`);
const TOMB = glyph(`
  .#.
  #s#
  #s#`);
const CROSS = glyph(`
  .+.
  +++
  .+.
  .+.`);
const STONE = glyph(`
  .#.
  #s#
  #S#
  #S#`);
const MOUNTAIN = glyph(`
  .....#.....
  ....#L#....
  ...#LLn#...
  ..#LLLnn#..
  .#LLLLnnn#.
  #LLLLLnnnn#`);
const SNOWCAP = glyph(`
  .....#.....
  ....#w#....
  ...#wwi#...
  ..#wLLnn#..
  .#LLLLnnn#.
  #LLLLLnnnn#`);
const ICEPEAK = glyph(`
  ....#....
  ...#w#...
  ..#wwi#..
  .#wwwii#.
  #wwwwiii#`);
const CRAG = glyph(`
  .....#.....
  ....#s#....
  ...#ssS#...
  ..#sssSS#..
  .#ssssSSS#.
  #sssssSSSS#`);
const HILL = glyph(`
  ..+++..
  .+LLn+.
  +LLLnn+`);
const DRIFT = glyph(`
  ..---..
  .-www-.
  -wwwii-`);
const DUNE = glyph(`
  .---...
  -...--.`);
const ROCK = glyph(`
  .+.
  +s+`);
const MESA = glyph(`
  .+++.
  +yya+
  +yaa+`);
const EMBER = glyph(`
  .o.
  +S+`);
const RUIN = glyph(`
  #.#.
  #P##
  #Pp#
  #Pp#`);
const HOUSE = glyph(`
  ..+..
  .+r+.
  +sSs+
  +sks+`);
const TOWER = glyph(`
  .p.
  ppp
  #P#
  #P#
  #k#`);
const CLOUD = glyph(`
  ....---......
  ..--...--....
  .-.......---.
  -...........-
  .--.......--.
  ...-------...`);
const QUERY = glyph(`
  .+++.
  +...+
  ...+.
  ..+..
  ..+..
  .....
  ..+..`);
const LETTER_N = glyph(`
  #...#
  ##..#
  #.#.#
  #..##
  #...#`);
const SERPENT = glyph(`
  ..###.....................
  .#gGg#.....###.....###....
  #g#gGg#...#gGg#...#gGg#...
  .##.#g#..#gG#Gg#.#gG#Gg#..
  ....#g#..#g#.#g#.#g#.#g#.#
  .---#g#--#g#-#g#-#g#-#g###
  ..--.#.-..#.-.#.-.#.--.#..`);
const SAIL = glyph(`
  ....#....
  ....##...
  ....#w#..
  ....#ww#.
  .#..#....
  ..######.
  ...#nn#..`);

const LANDMARKS: Record<Landmark, Glyph> = {
  camp: glyph(`
    ....#........
    ...#L#.......
    ..#LLn#......
    .#LLknn#..o..
    .#LLknn#.oyo.
    #LLLknnn#+r+.`),
  cave: glyph(`
    ......#####......
    ....##sssss##....
    ...#sssssssSS#...
    .###sskkkkkSS###.
    #gg#sskkkkkSS#gG#
    #gG#skkkkkkkS#GG#
    .##.skkkkkkkS.##.
    .+..#########..+.`),
  temple: glyph(`
    ......###......
    ....##sss##....
    ..##sssssss##..
    .#############.
    ..#s#.#s#.#s#..
    ..#s#.#s#.#s#..
    ..#S#.#S#.#S#..
    bb#S#b#S#b#S#bb
    .bbbbbbbbbbbbb.
    ...bb.bbb.bb...`),
  crypt: glyph(`
    .......#.......
    ......###......
    .......#.......
    .....#####.....
    ....#sssss#....
    ...#########...
    ...#ss#k#sS#...
    .+.#ss#k#sS#.+.
    +++#ss#k#sS#+++
    .+.#########.+.`),
  fort: glyph(`
    ....#.........#....
    ...#w#...r...#w#...
    ..#wwn#..#..#wwn#..
    .#wLLnn#.#.#wLLnn#.
    #LLLLnn#####LLLnnn#
    #LLLLn#s#s#s#LLnnn#
    #LLLLn#sssss#Lnnnn#
    #LLLLn#ssksS#nnnnn#
    ......#ssksS#......`),
  tomb: glyph(`
    .......#.......
    ......#y#......
    .....#yya#.....
    ....#yyyaa#....
    ...#yyyyaaa#...
    ..#yyyyyaaaa#..
    .#yyyykkyaaaa#.
    #yyyyykkyaaaaa#
    ###############`),
  icecave: glyph(`
    ........#........
    .......#w#.......
    ......#wwi#......
    .....#wwwii#.....
    ....#wwwwiii#....
    ...#wwwwwiiii#...
    ..#wwwwkkkiiii#..
    .#wwwwkkkkkiiii#.
    #wwwwwkkkkkiiiii#
    #################`),
  volcano: glyph(`
    .......--.-......
    ......-..-.......
    .......-.--......
    .......#o#.......
    ......#oyo#......
    .....#SoyrS#.....
    ....#sSroSSS#....
    ...#ssSSrSSSS#...
    ..#sssSSoSSSSS#..
    .#ssssSSSrSSSSS#.
    #sssssSSSSSSSSSS#`),
  castle: glyph(`
    ........#........
    .......#p#.......
    ..#....#p#....#..
    .#p#..#pPp#..#p#.
    .#p#..#sss#..#p#.
    #pPp#.#sks#.#pPp#
    #sss###sss###sss#
    #sks#sssssss#sks#
    #sss#ssskkss#sss#
    #sss#sskkkks#sss#
    #################`),
  ship: glyph(`
    .....#.......
    .....##......
    .....#w#.....
    .....#ww#....
    .....#www#...
    .#...#.....#.
    ..#########..
    ...#nnnnn#...
    .bb.#####.bb.`),
  bell: glyph(`
    ..#######..
    .#sssssss#.
    .#s#####S#.
    .#s#.y.#S#.
    .#s#yya#S#.
    .#s#yya#S#.
    .#s#yyy#S#.
    .#s#.a.#S#.
    ###########`),
  barrow: glyph(`
    ......#####......
    ....##ggggg##....
    ...#ggggGGGGG#...
    .#.#ggg###GGG#.#.
    #s##gg#kkk#GG##s#
    #S#ggg#kkk#GGG#S#
    #################`),
};

/** What each kind of country is washed with, how thickly things stand on it, and what they are. */
const COUNTRY: Record<Biome | 'plain', { wash: number; thick: number; things: [Glyph, number][] }> = {
  forest: { wash: ink('#c6d08a'), thick: 0.6, things: [[TREE, 5], [PINE, 3], [HILL, 0.4]] },
  swamp: { wash: ink('#b9b980'), thick: 0.42, things: [[REED, 4], [POOL, 3], [SNAG, 2], [TREE, 1]] },
  graves: { wash: ink('#cfc8b0'), thick: 0.4, things: [[TOMB, 3], [CROSS, 2.5], [SNAG, 2.5], [HILL, 1], [TUFT, 1]] },
  peaks: { wash: ink('#dcc7a2'), thick: 0.34, things: [[MOUNTAIN, 5], [HILL, 2], [PINE, 2], [SNOWCAP, 1.5]] },
  desert: { wash: ink('#f3dc8e'), thick: 0.34, things: [[DUNE, 6], [ROCK, 2], [MESA, 1]] },
  snow: { wash: ink('#f7f2e2'), thick: 0.42, things: [[SNOWPINE, 4], [ICEPEAK, 2], [DRIFT, 3]] },
  fire: { wash: ink('#dfb088'), thick: 0.4, things: [[CRAG, 4], [SNAG, 2], [EMBER, 2], [HILL, 1]] },
  city: { wash: ink('#cbb6c2'), thick: 0.38, things: [[RUIN, 3], [HOUSE, 3], [SNAG, 2], [TOWER, 1.5], [TOMB, 1]] },
  shore: { wash: ink('#dcd898'), thick: 0.26, things: [[TREE, 3], [HILL, 2], [TUFT, 2]] },
  moor: { wash: ink('#c9c090'), thick: 0.3, things: [[HILL, 3], [STONE, 2], [TUFT, 3], [SNAG, 1]] },
  isle: { wash: ink('#dcd898'), thick: 0.2, things: [[ROCK, 1], [TUFT, 1]] },
  plain: { wash: LAND, thick: 0.16, things: [[HILL, 3], [TREE, 2], [TUFT, 3]] },
};
const BIOME_LIST = Object.keys(COUNTRY) as (Biome | 'plain')[];
const PLAIN = BIOME_LIST.indexOf('plain');

// ---------------------------------------------------------------- noise

function hash(x: number, y: number, s: number): number {
  let h = (Math.imul(x, 0x27d4eb2d) ^ Math.imul(y, 0x165667b1) ^ Math.imul(s, 0x9e3779b1)) >>> 0;
  h = Math.imul(h ^ (h >>> 15), 0x85ebca6b) >>> 0;
  h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35) >>> 0;
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

function vnoise(x: number, y: number, s: number): number {
  const xi = Math.floor(x);
  const yi = Math.floor(y);
  const fx = x - xi;
  const fy = y - yi;
  const u = fx * fx * (3 - 2 * fx);
  const v = fy * fy * (3 - 2 * fy);
  const a = hash(xi, yi, s);
  const b = hash(xi + 1, yi, s);
  const c = hash(xi, yi + 1, s);
  const d = hash(xi + 1, yi + 1, s);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}

/** Layered noise, 0 to 1. */
function fbm(x: number, y: number, s: number, octaves = 3): number {
  let v = 0;
  let amp = 0.5;
  let total = 0;
  for (let o = 0; o < octaves; o++) {
    v += vnoise(x, y, s + o * 17) * amp;
    total += amp;
    x *= 2;
    y *= 2;
    amp *= 0.5;
  }
  return v / total;
}

// ---------------------------------------------------------------- the sheet under the ink: worked out once

/** Where the torn-off corner starts along the top edge and down the right one. */
const TEAR_X = 112;
const TEAR_Y = 80;
/** Where the compass rose stands, out at sea. */
const ROSE = { x: 678, y: 410, r: 23 };

interface Base {
  /** 0: off the sheet. 1: paper. 2: the worn rim. 3: the dark line at the very edge. 4: fibre along the tear. */
  sheet: Uint8Array;
  tone: Float32Array; // which paper colour, 0 to 2
  cloud: Float32Array; // the ragged edge of the fog
  land: Uint8Array;
  toSea: Uint16Array; // on land: steps to the sea, 1 at the shore
  toLand: Uint16Array; // at sea: steps to the land
  biome: Uint8Array;
  wash: Float32Array; // how strongly the country's colour lies here, 0 to 1
  river: Uint8Array;
  rhumb: Uint8Array;
  scatter: { x: number; y: number; g: Glyph }[];
  roads: { x: number; y: number; at: number }[][]; // one list of points per route, `at` counting pixels along it
}

let cached: { key: string; base: Base } | null = null;

function steps(mask: Uint8Array, want: number): Uint16Array {
  const d = new Uint16Array(W * H).fill(9999);
  for (let i = 0; i < W * H; i++) if (mask[i] === want) d[i] = 0;
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      const i = y * W + x;
      if (x > 0 && d[i - 1] + 1 < d[i]) d[i] = d[i - 1] + 1;
      if (y > 0 && d[i - W] + 1 < d[i]) d[i] = d[i - W] + 1;
    }
  }
  for (let y = H - 1; y >= 0; y--) {
    for (let x = W - 1; x >= 0; x--) {
      const i = y * W + x;
      if (x < W - 1 && d[i + 1] + 1 < d[i]) d[i] = d[i + 1] + 1;
      if (y < H - 1 && d[i + W] + 1 < d[i]) d[i] = d[i + W] + 1;
    }
  }
  return d;
}

/** A line that wanders a little between its points, as pixels. */
function wander(points: readonly (readonly [number, number])[], sway: number, seed: number): [number, number][] {
  const fine: [number, number][] = [];
  for (let p = 0; p < points.length - 1; p++) {
    const [ax, ay] = points[p];
    const [bx, by] = points[p + 1];
    const len = Math.hypot(bx - ax, by - ay);
    const n = Math.max(1, Math.round(len / 8));
    for (let k = 0; k < n; k++) {
      const t = k / n;
      const off = k === 0 ? 0 : (vnoise(p * 9.1 + k * 0.7, seed, seed) - 0.5) * 2 * sway;
      fine.push([ax + (bx - ax) * t + (-(by - ay) / len) * off, ay + (by - ay) * t + ((bx - ax) / len) * off]);
    }
  }
  fine.push([...points[points.length - 1]] as [number, number]);
  const out: [number, number][] = [];
  for (let p = 0; p < fine.length - 1; p++) {
    const [ax, ay] = fine[p];
    const [bx, by] = fine[p + 1];
    const n = Math.max(1, Math.ceil(Math.max(Math.abs(bx - ax), Math.abs(by - ay))));
    for (let k = 0; k < n; k++) out.push([Math.round(ax + ((bx - ax) * k) / n), Math.round(ay + ((by - ay) * k) / n)]);
  }
  return out;
}

/** The rivers: they are part of the land, whatever the party knows of it. */
const RIVERS: (readonly [number, number])[][] = [
  [[282, 236], [300, 286], [322, 336], [334, 388], [352, 450]],
  [[548, 168], [590, 198], [644, 192], [740, 178]],
  [[196, 168], [150, 206], [120, 232], [40, 246]],
];

function buildBase(art: AtlasArt): Base {
  const N = W * H;
  const sheet = new Uint8Array(N);
  const tone = new Float32Array(N);
  const cloud = new Float32Array(N);
  const land = new Uint8Array(N);
  const biome = new Uint8Array(N).fill(PLAIN);
  const wash = new Float32Array(N);
  const river = new Uint8Array(N);
  const rhumb = new Uint8Array(N);

  // the sheet itself: a ragged edge all round, and one corner torn away
  const stains = [
    [610, 356, 21],
    [236, 82, 30],
  ];
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      const i = y * W + x;
      const ex = Math.min(x, W - 1 - x);
      const ey = Math.min(y, H - 1 - y);
      const e = Math.min(ex, ey);
      const along = ex < ey ? y : x;
      const cut = 1.5 + 4 * vnoise(along / 7, ex < ey ? 3.5 : 9.5, 11) + 2 * vnoise(along / 31, 1.5, 12);
      const tear = (x - (W - TEAR_X)) / TEAR_X + (TEAR_Y - y) / TEAR_Y - 1 - (vnoise(x / 5, y / 5, 21) - 0.5) * 0.2 - (vnoise(x / 23, y / 23, 22) - 0.5) * 0.3;
      if (e < cut || tear > 0) continue;
      sheet[i] = tear > -0.035 ? 4 : e < cut + 1 ? 3 : e < cut + 3.5 || tear > -0.09 ? 2 : 1;
      let t = 0.15 + 1.5 * fbm(x / 120, y / 120, 31) + 0.7 * (fbm(x / 10, y / 10, 32, 2) - 0.5);
      for (const [sx, sy, sr] of stains) {
        const d = Math.hypot(x - sx, y - sy) + (vnoise(x / 6, y / 6, 33) - 0.5) * 5;
        if (Math.abs(d - sr) < 1.2) t += 0.7; // the ring a cup left
        else if (d < sr) t += 0.2;
      }
      if (x === 256 || x === 512 || y === 240) t += 0.7; // where the sheet was folded
      if (x === 257 || x === 513 || y === 241) t -= 0.5;
      tone[i] = Math.min(2, Math.max(0, t));
      cloud[i] = fbm(x / 42, y / 42, 41);
    }
  }

  // the land: an oval round every place, run together and roughened
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      let v = -1;
      for (const s of art.spots) {
        const dx = (x - s.x) / s.land[0];
        const dy = (y - s.y) / s.land[1];
        const here = 1 - Math.sqrt(dx * dx + dy * dy);
        if (here > v) v = here;
      }
      v += (fbm(x / 46, y / 46, 51) - 0.5) * 0.62;
      const e = Math.min(x, y, W - 1 - x, H - 1 - y);
      if (e < 18) v -= (18 - e) * 0.07;
      if (v > 0) land[y * W + x] = 1;
    }
  }
  const toSea = steps(land, 0);
  const toLand = steps(land, 1);

  // each stretch of land takes after the nearest place
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      const i = y * W + x;
      if (!land[i]) continue;
      let best = 9;
      let next = 9;
      let which = -1;
      const wobble = (fbm(x / 20, y / 20, 61, 2) - 0.5) * 0.7;
      for (let k = 0; k < art.spots.length; k++) {
        const s = art.spots[k];
        const d = Math.hypot(x - s.x, y - s.y) / s.reach + wobble * (k % 2 ? 1 : -1);
        if (d < best) {
          next = best;
          best = d;
          which = k;
        } else if (d < next) next = d;
      }
      if (which < 0 || best > 1.1) continue;
      biome[i] = BIOME_LIST.indexOf(art.spots[which].biome);
      // the colour thins out toward the edge of its country, toward the next country along, and round the place itself
      const near = Math.hypot(x - art.spots[which].x, (y - art.spots[which].y) * 1.3);
      wash[i] = Math.min(1, (1.1 - best) / 0.45, (next - best) / 0.22 + 0.25, (near - 9) / 9);
    }
  }

  for (let r = 0; r < RIVERS.length; r++) {
    const run = wander(RIVERS[r], 5, 70 + r);
    for (const [x, y] of run) {
      if (x < 0 || y < 0 || x >= W - 1 || y >= H) continue;
      river[y * W + x] = 1;
      river[y * W + x + 1] = 1;
    }
  }

  // sixteen lines ruled out from the compass rose, as on a sea chart
  for (let k = 0; k < 16; k++) {
    const a = (k / 16) * Math.PI * 2;
    for (let t = ROSE.r + 6; t < 900; t++) {
      const x = Math.round(ROSE.x + Math.sin(a) * t);
      const y = Math.round(ROSE.y - Math.cos(a) * t);
      if (x < 0 || y < 0 || x >= W || y >= H) break;
      if (t % 7 < 5) rhumb[y * W + x] = 1;
    }
  }

  // the roads between places, bowed to one side
  const roads = art.routes.map((r) => {
    const a = art.spots[r.from];
    const b = art.spots[r.to];
    const len = Math.hypot(b.x - a.x, b.y - a.y) || 1;
    const cx = (a.x + b.x) / 2 + (-(b.y - a.y) / len) * r.bend;
    const cy = (a.y + b.y) / 2 + ((b.x - a.x) / len) * r.bend;
    const out: { x: number; y: number; at: number }[] = [];
    let at = 0;
    let px = a.x;
    let py = a.y;
    const n = Math.ceil(len * 1.5);
    for (let k = 1; k <= n; k++) {
      const t = k / n;
      const x = (1 - t) * (1 - t) * a.x + 2 * (1 - t) * t * cx + t * t * b.x + (vnoise(t * 9, r.from * 3.3 + r.to, 81) - 0.5) * 5 * Math.sin(t * Math.PI);
      const y = (1 - t) * (1 - t) * a.y + 2 * (1 - t) * t * cy + t * t * b.y + (vnoise(t * 9, r.from * 5.7 + r.to, 82) - 0.5) * 5 * Math.sin(t * Math.PI);
      at += Math.hypot(x - px, y - py);
      px = x;
      py = y;
      // the road stops short of the drawing at each end
      if (Math.hypot(x - a.x, y - a.y) < 13 || Math.hypot(x - b.x, y - b.y) < 13) continue;
      out.push({ x: Math.round(x), y: Math.round(y), at });
    }
    return out;
  });
  const busy = new Uint8Array(N); // where nothing should be scattered: on a road or a river
  const keepOff = (x: number, y: number, r: number): void => {
    for (let dy = -r; dy <= r; dy++) {
      for (let dx = -r; dx <= r; dx++) {
        const xx = x + dx;
        const yy = y + dy;
        if (xx >= 0 && yy >= 0 && xx < W && yy < H) busy[yy * W + xx] = 1;
      }
    }
  };
  for (const road of roads) for (const p of road) keepOff(p.x, p.y, 3);
  for (let i = 0; i < N; i++) if (river[i]) keepOff(i % W, Math.floor(i / W), 2);

  // trees, peaks, stones: whatever stands on each kind of country, one try per small square of the sheet
  const scatter: Base['scatter'] = [];
  const CELL = 7;
  for (let gy = 0; gy < H / CELL; gy++) {
    for (let gx = 0; gx < W / CELL; gx++) {
      const x = Math.floor(gx * CELL + hash(gx, gy, 91) * CELL);
      const y = Math.floor(gy * CELL + hash(gx, gy, 92) * CELL);
      if (x < 4 || y < 8 || x >= W - 4 || y >= H) continue;
      const i = y * W + x;
      if (!land[i] || toSea[i] < 4 || busy[i]) continue;
      if (art.spots.some((s) => Math.abs(x - s.x) < 15 && Math.abs(y - 3 - s.y) < 12)) continue;
      const here = wash[i] > 0.2 + hash(gx, gy, 93) * 0.3 ? COUNTRY[BIOME_LIST[biome[i]]] : COUNTRY.plain;
      if (hash(gx, gy, 94) > here.thick) continue;
      let pick = hash(gx, gy, 95) * here.things.reduce((n, t) => n + t[1], 0);
      let g = here.things[0][0];
      for (const [thing, weight] of here.things) {
        g = thing;
        if ((pick -= weight) <= 0) break;
      }
      // nothing wide stands with a foot in the sea
      if (g.w > 6 && (toSea[i - 4] < 2 || toSea[i + 4] < 2)) continue;
      scatter.push({ x, y, g });
    }
  }
  scatter.sort((a, b) => a.y - b.y);

  return { sheet, tone, cloud, land, toSea, toLand, biome, wash, river, rhumb, scatter, roads };
}

// ---------------------------------------------------------------- the ink: drawn again whenever the party learns more

/** Paints the sheet as the party knows it. The result is `SHEET_W` by `SHEET_H`, four bytes a pixel. */
export function paintAtlas(art: AtlasArt): { width: number; height: number; data: Uint8ClampedArray } {
  const key = JSON.stringify([art.spots.map((s) => [s.x, s.y, s.biome, s.reach, s.land]), art.routes.map((r) => [r.from, r.to, r.bend])]);
  if (cached?.key !== key) cached = { key, base: buildBase(art) };
  const base = cached.base;
  const data = new Uint8ClampedArray(W * H * 4);
  const px = new Uint32Array(data.buffer);

  // How well each pixel is known. Over 0 it is drawn; `faint` over 0 it is sketched.
  const known = new Float32Array(W * H);
  const faint = new Float32Array(W * H);
  const full = art.spots.filter((s) => s.shown === 3);
  const dim = art.spots.filter((s) => s.shown === 1 || s.shown === 2);
  const links = art.routes.filter((r) => art.spots[r.from].shown === 3 && art.spots[r.to].shown === 3).map((r) => [art.spots[r.from], art.spots[r.to]] as const);
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      const i = y * W + x;
      if (!base.sheet[i]) continue;
      let k = -9;
      for (const s of full) k = Math.max(k, 1 - Math.hypot(x - s.x, y - s.y) / (s.reach * 1.2));
      for (const [a, b] of links) {
        const vx = b.x - a.x;
        const vy = b.y - a.y;
        const t = Math.min(1, Math.max(0, ((x - a.x) * vx + (y - a.y) * vy) / (vx * vx + vy * vy)));
        k = Math.max(k, 1 - Math.hypot(x - a.x - vx * t, y - a.y - vy * t) / 58);
      }
      let f = -9;
      for (const s of dim) f = Math.max(f, 1 - Math.hypot(x - s.x, y - s.y) / (s.shown === 2 ? 62 : 26));
      const ragged = (base.cloud[i] - 0.5) * 0.6;
      known[i] = k + ragged;
      faint[i] = f + ragged * 0.6;
    }
  }
  const th = (x: number, y: number): number => (BAYER[(y & 3) * 4 + (x & 3)] + 0.5) / 16;
  const drawn = (x: number, y: number): boolean => x >= 0 && y >= 0 && x < W && y < H && known[y * W + x] > th(x, y) * 0.1;
  const sketched = (x: number, y: number): boolean => x >= 0 && y >= 0 && x < W && y < H && faint[y * W + x] > th(x, y) * 0.1;
  const put = (x: number, y: number, c: number): void => {
    if (x >= 0 && y >= 0 && x < W && y < H && base.sheet[y * W + x]) px[y * W + x] = c;
  };
  /** A small drawing with its foot at x, y. `ghost`: in the faintest ink, as a sketch. */
  const stamp = (g: Glyph, x: number, y: number, ghost = false): void => {
    const x0 = x - Math.floor(g.w / 2);
    const y0 = y - g.h + 1;
    for (let r = 0; r < g.h; r++) {
      for (let c = 0; c < g.w; c++) {
        const ch = g.rows[r][c];
        if (ch === '.') continue;
        put(x0 + c, y0 + r, ghost ? ('#+-k'.includes(ch) ? INK4 : PAPER[0]) : KEY[ch]);
      }
    }
  };

  // paper, sea and land
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      const i = y * W + x;
      const edge = base.sheet[i];
      if (!edge) continue;
      const t = th(x, y);
      const tone = base.tone[i];
      let c = PAPER[Math.min(2, Math.floor(tone) + (tone - Math.floor(tone) > t ? 1 : 0))];
      if (drawn(x, y)) {
        if (base.land[i]) {
          c = base.wash[i] > t ? COUNTRY[BIOME_LIST[base.biome[i]]].wash : LAND;
          if (base.river[i]) c = RIVER;
          if (base.toSea[i] === 1) c = INK;
        } else {
          const d = base.toLand[i];
          c = (d - 7) / 12 > t ? SEA_DEEP : SEA;
          if (base.rhumb[i] && d > 4) c = RHUMB;
          // the shore drawn again and again out to sea, fainter each time, then a few waves
          if (d === 3) c = INK3;
          else if (d === 6 && hash(x >> 2, y >> 2, 101) > 0.3) c = INK4;
          else if (d > 10) {
            const wx = x % 11;
            const wy = y % 8;
            if (hash(Math.floor(x / 11), Math.floor(y / 8), 102) < 0.07 && wx < 4 && wy === 3 + ((wx >> 1) & 1)) c = INK4;
          }
        }
      } else {
        if (base.rhumb[i]) c = RHUMB;
        if (sketched(x, y) && base.land[i] && base.toSea[i] === 1) c = INK4;
      }
      if (edge === 2 && tone + t > 0.7) c = RIM;
      else if (edge === 3) c = RIM_DARK;
      else if (edge === 4) c = FIBRE;
      px[i] = c;
    }
  }

  // clouds of faint ink over what nobody has seen
  for (let gy = 0; gy < 6; gy++) {
    for (let gx = 0; gx < 9; gx++) {
      const x = Math.floor(40 + gx * 84 + hash(gx, gy, 111) * 50);
      const y = Math.floor(44 + gy * 76 + hash(gx, gy, 112) * 40);
      const clear = (dx: number, dy: number): boolean => !drawn(x + dx, y + dy) && !sketched(x + dx, y + dy);
      if (hash(gx, gy, 113) < 0.7 && clear(0, 0) && clear(-22, 0) && clear(22, 0) && clear(0, -16) && clear(0, 12) && Math.hypot(x - ROSE.x, y - ROSE.y) > 50) stamp(CLOUD, x, y);
    }
  }

  // the roads: dots where nobody has walked, red dashes where the party has been
  art.routes.forEach((r, n) => {
    for (const p of base.roads[n]) {
      const see = drawn(p.x, p.y);
      if (!see && !sketched(p.x, p.y)) continue;
      const on = r.walked && see ? p.at % 7 < 4.5 : p.at % 6 < 2;
      if (!on) continue;
      const c = !see ? INK4 : r.walked ? RED : INK2;
      put(p.x, p.y, c);
      put(p.x + 1, p.y, c);
      put(p.x, p.y + 1, c);
      put(p.x + 1, p.y + 1, c);
    }
  });

  for (const s of base.scatter) if (known[s.y * W + s.x] > 0.06) stamp(s.g, s.x, s.y);

  // sea monsters keep to water nobody has charted; a ship sails whatever sea there is
  const water = (x: number, y: number, w: number): boolean => [-w, 0, w].every((dx) => !base.land[y * W + x + dx]);
  if (water(574, 436, 14) && !drawn(574, 432)) stamp(SERPENT, 574, 436);
  if (water(52, 190, 6)) stamp(SAIL, 52, 190);

  // the compass rose: a ring, four long points and four short ones, each half in shade
  const point = (len: number, half: number, turn: number): void => {
    const cs = Math.cos(turn);
    const sn = Math.sin(turn);
    for (let dy = -len - 1; dy <= len + 1; dy++) {
      for (let dx = -len - 1; dx <= len + 1; dx++) {
        const u = dx * sn - dy * cs; // how far out along the point
        const v = dx * cs + dy * sn; // how far to its side
        if (u < 0 || u > len) continue;
        const wide = u < half ? u : (half * (len - u)) / (len - half);
        if (Math.abs(v) > wide + 0.25) continue;
        const rim = Math.abs(v) > wide - 0.8 || u > len - 1.2;
        put(ROSE.x + dx, ROSE.y + dy, v < 0 || rim ? INK : PAPER[0]);
      }
    }
  };
  for (let dy = -ROSE.r; dy <= ROSE.r; dy++) {
    for (let dx = -ROSE.r; dx <= ROSE.r; dx++) {
      const d = Math.hypot(dx, dy);
      if (Math.abs(d - 15) < 0.55) put(ROSE.x + dx, ROSE.y + dy, INK2);
      else if (Math.abs(d - 18) < 0.5 && (Math.atan2(dy, dx) * 20 + 100) % 2 < 1.2) put(ROSE.x + dx, ROSE.y + dy, INK3);
    }
  }
  for (let k = 0; k < 4; k++) point(13, 3, Math.PI / 4 + (k * Math.PI) / 2);
  for (let k = 0; k < 4; k++) point(ROSE.r, 4, (k * Math.PI) / 2);
  stamp(LETTER_N, ROSE.x, ROSE.y - ROSE.r - 3);

  // the places themselves
  for (const s of art.spots) {
    const g = LANDMARKS[s.landmark];
    const foot = s.y + Math.floor(g.h / 2);
    if (s.shown === 3) stamp(g, s.x, foot);
    else if (s.shown === 2) stamp(g, s.x, foot, true);
    else if (s.shown === 1) stamp(QUERY, s.x, s.y + 3);
  }

  // the border: two ruled lines with a chequered band between them
  const frame = (x: number, y: number, c: number): void => {
    if (base.sheet[y * W + x] === 1) px[y * W + x] = c;
  };
  for (let x = 10; x < W - 10; x++) {
    for (const [y, c] of [[10, INK2], [14, INK3], [H - 11, INK2], [H - 15, INK3]] as const) if (x >= (y === 14 || y === H - 15 ? 14 : 10) && x < W - (y === 14 || y === H - 15 ? 14 : 10)) frame(x, y, c);
    if (x > 10 && x < W - 11 && Math.floor(x / 12) % 2 === 0) for (const y of [11, 12, 13, H - 12, H - 13, H - 14]) frame(x, y, INK3);
  }
  for (let y = 10; y < H - 10; y++) {
    for (const [x, c] of [[10, INK2], [14, INK3], [W - 11, INK2], [W - 15, INK3]] as const) if (y >= (x === 14 || x === W - 15 ? 14 : 10) && y < H - (x === 14 || x === W - 15 ? 14 : 10)) frame(x, y, c);
    if (y > 13 && y < H - 14 && Math.floor(y / 12) % 2 === 0) for (const x of [11, 12, 13, W - 12, W - 13, W - 14]) frame(x, y, INK3);
  }

  return { width: W, height: H, data };
}
