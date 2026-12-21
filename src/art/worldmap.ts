// The painted chart at the camp. Draw the relief once per discovery, then move only the water,
// lights and weather. All the drawing is pure pixel data, including the still, reduced-motion frame.
import { fbm, hash, ink, mix, SHEET_H, SHEET_W, vnoise } from './map-ink';
import { cloudSea, movingAtlas, Water, type AtlasPainting } from './map-weather';

export { SHEET_H, SHEET_W, type AtlasPainting };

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

const PAPER = [ink('#ecd6a4'), ink('#e2c68e'), ink('#d3b27c')]; // bare paper, light to dark
const RIM = ink('#b98f58'); // the worn edge of the sheet
const RIM_DARK = ink('#8f6a3e');
const FIBRE = ink('#f4e8c8'); // torn paper
const LAND = ink('#a5b961');
const SEA = ['#d9fff4', '#66dccc', '#37bcb7', '#288f9e', '#216f8d', '#1e5379', '#1c4167', '#1d355a'].map(ink);
const CLIFF = ['#302741', '#62405a', '#84515a', '#b86e51', '#e29e5c', '#ffdb80'].map(ink);
const STREAM = ['#325558', '#248c9e', '#32b9c4', '#78e5dd'].map(ink);
const INK = ink('#3a2317');
const INK2 = ink('#6a4028');
const INK3 = ink('#9a6c40');
const RHUMB = ink('#cfaf88');
const RED = ink('#cf412b');
const LIGHT = ink('#ffe496');
const SHADE = ink('#203656');

/** One letter per colour, for the small drawings below. */
const KEY: Record<string, number> = {
  '#': ink('#211d32'), '+': INK2, '-': INK3,
  k: ink('#100f24'), V: ink('#372b43'), v: ink('#4b4059'), // stone in shadow
  s: ink('#b59b84'), S: ink('#7c6974'), m: ink('#debf8a'),
  L: ink('#ffdf94'), n: ink('#bb7951'), c: ink('#fee8bc'),
  g: ink('#78b34c'), G: ink('#347449'), t: ink('#183f3d'),
  d: ink('#1b5550'), f: ink('#469a52'), l: ink('#bee55d'),
  h: ink('#df8453'), e: ink('#8f4050'),
  w: ink('#faf6e6'), i: ink('#b9d7dc'), // snow, sails
  r: ink('#cf4337'), o: ink('#ff8532'), y: ink('#ffda56'), a: ink('#c0862a'),
  b: ink('#58c9d0'), p: ink('#5b3f6c'), P: ink('#9079a2'),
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
  ....ttttt....
  ..ttllggft...
  .tlglggffGt..
  .tggffgfGGGt.
  tlgfGflggfGdt
  tgfGdgfgfGGdt
  tfGGGfGGGdddt
  .tGddGGddttt.
  ..tttdttt#...
  ....#n+#.....
  .....#+#.....
  ....####.....`);
const PINE = glyph(`
  .....t.....
  ....tgt....
  ....tft....
  ...tgfGt...
  ...gffGt...
  ..tgfGGdt..
  ...tfGdt...
  ..tgffGdt..
  .tgffGGddt.
  ..tGGGddt..
  .tfGffGddt.
  tfGGGGddddt
  .tttdddttt.
  ....#+#....
  ....###....`);
const FIR = glyph(`
  ...t...
  ..tft..
  ..fGd..
  .tfGdt.
  .fGddt.
  ..Gdt..
  .fGGdt.
  tGddddt
  .ttttt.
  ...#...`);
const SNOWPINE = glyph(`
  ..#..
  .#w#.
  .#G#.
  #wwG#
  .###.
  ..+..`);
const SNAG = glyph(`
  ....V....V.
  .V..V...V..
  .V.V+V..V.V
  .VV.VV.VVV.
  ...VVV.V...
  ....V+V....
  ....+VV....
  ....+VV....
  ...+VVVV...
  ..VV...VV..`);
const REED = glyph(`
  ..h...L
  m.G...G
  d.G.d.d
  .dtGtd.
  ..ttt..`);
const TUFT = glyph(`
  g.g
  .G.`);
const POOL = glyph(`
  ....ddddd.....
  ..dddbdddddd..
  .ddbbbbbbbddd.
  tdddddddblgddd
  .ttttbdddgttt.
  ...ttttttt....`);
const WILLOW = glyph(`
  ....ttttttt....
  ..ttfggGddGtt..
  .tfGdffGdffGdt.
  tfdfGdGGddfdGdt
  tddGdGdddtdGtdt
  tdtGtdtttGtdtGt
  .dtdt.V+Vtd.t.t
  .t..t.V+V.t...t
  .....V+VV..t...
  .....V+V.......
  ....V+sVV......
  ...VVV.VVVV....`);
const TOMB = glyph(`
  .VVV.
  VmssV
  Vs+SV
  VsSSV
  VSSvV
  vvvVv`);
const CROSS = glyph(`
  ..V..
  .VsV.
  VmssV
  VVsVV
  .VsV.
  .VSV.
  .vvv.`);
const STONE = glyph(`
  .#.
  #s#
  #S#
  #S#`);
const MOUNTAIN = glyph(`
  ......m......
  .....cmv.....
  .....mmSv....
  ....cmnSv....
  ...cmnSSvv...
  ..cmsnvSvVv..
  ..msnvSvVSV..
  .nnsvvvVVVSv.
  .sSSvVVVVSvv.`);
const SNOWCAP = glyph(`
  .......w.......
  ......wwi......
  .....wwwii.....
  ....wwwwiiS....
  ....wmmiSiS....
  ...wmmmSiSSS...
  ...mnmSSvSSv...
  ..msnsSvvVSSv..
  .nssSSvVvVvSvv.
  .sSSvvVVVVVvsv.`);
const ICEPEAK = glyph(`
  .....w.....
  ....wwi....
  ...wwwwi...
  ...wcwiii..
  ..wccwiSii.
  .wwwiwiSSi.
  .wwiiSSSvS.`);
const CRAG = glyph(`
  .....v.....
  ....svV....
  ....svV....
  ...sSvVV...
  ..hSSvVvV..
  .hsSvVVVVV.
  .vSvvVVVVv.`);
const HILL = glyph(`
  ...gfg...
  .ggffGG..
  gfGGGGdd.
  .GGdddddG`);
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
const QUERY = glyph(`
  ..VVVVV..
  .VwwwwwV.
  VwwVVVwwV
  VwV..VwwV
  .V..VwwV.
  ...VwwV..
  ...VwwV..
  ....VV...
  ...VwwV..
  ....VV...`);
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
    ........#....................
    ........#rrrrrr..............
    ........#orrre...............
    ........#eeerrr..............
    .......#########.............
    ......#cLLmmmmmn#............
    ......#cLLmnnnnmn#...........
    .....#cLcLmhhnnnmn#..........
    .....#L#LmLnhhnnnmn#.........
    ....#Lc#cLmLnhhnnnmn#........
    ...#cL#k#LLmLnhhnnnmn#.......
    ...#L#ko#cLmmLnnhhnnn#...o...
    ..#cL#ook#LLmmLnnnhhee#..yo..
    ..#L#oyyk#cLLmmLhhheee#.oyyo.
    .#cL#yyok#cLLmmmLheeeV#.oyco.
    .#L#yyookk#LLmmmL#VVVV#oryyo.
    #cc#++++++#LLLccm#######n++##
    ##################....######.`),
  cave: glyph(`
    ...............ttttt..............
    ..........tttttlggfftt............
    ........ttllgggfGffGddtt..........
    .......tgggflgfGdGdddffGt.........
    ......tfGffGGdtttttddGGdttt.......
    ....ttGGdGtttcmmsSs##ttdgfGtt.....
    ...tlfgdtcm#sLmm#SSssv#tGGGdt.....
    ..tgfGtmLmms#myms#vvvvS#tdGddt....
    ..tGddLmcmsV#sosS##SSvvv#tddt.....
    ..td#cmssV###SvS####vvsS#V#t......
    ...#mmss#VVVV###VVVVVV#vSvV#......
    ...#cmss#VVkkkkkkkkkVV#vvsV#......
    ..#m#ss#VVkkkkkkkkkkkVV#vvv#......
    ..#msSv#VkkkkkkkkkkkkkV#SSV#tt....
    .t#ssS#VVkkkkkkkkkkkkkV#vvv#ffft..
    tgG#ys#VkkkkkkkkkkkkkkV#vyV#fGGdt.
    tfG#oS#Vkkkkkkkkkkkkkkk#voV#GGddt.
    .td#vS#VkkVVVkkkkkkVVVk#SSV#ddtt..
    .tG#ss#VkkkkkkkkkkkkkkV#vSv#Gt....
    tggftsvV#SSssssssssSSvv#vvtgfGt...
    tGddGttVsmmmmmmmmmmmmssvttGGdtt...
    .ttttttmccccccccccccccsmtttttt....`),
  temple: glyph(`
    ...............#...............
    ..............#y#..............
    ............##mms##............
    ..........##msSvSss##..........
    ........##msSVVyVVSss##........
    ......##msSVVVVoVVVVSss##......
    ....##msSVVVVVVVVVVVVVSss##....
    ..##mcccccccccccccccccccmss##..
    .#mssssssssssssssssssssssssSS#.
    ..###########################..
    ...#msS#v#ms#kkkkk#ms#v#sSS#...
    ...#msS#v#ms#kkkkk#ms#v#sSS#...
    ...#msS#v#ms#kkkkk#ms#v#sSS#...
    ...#ssS#V#ss#kkkkk#ss#V#SSv#...
    ...#sSS#V#sS#kkkkk#sS#V#Svv#...
    ..##SSv###SS#######SS###vvv##..
    .#ssssssSSSsssssssssSSSSSSSvv#.
    bb###vvvvv###########vvvvv###bb
    ..bbb...bbbsssssssssbbb...bbb..
    .......bbbbbbbbbbbbbbbbb.......`),
  crypt: glyph(`
    ...............#...............
    ..............#s#..............
    ............##sms##............
    ...........#sssssss#...........
    ............##ssS##............
    ..............#S#..............
    ............##mmm##............
    ..........##cmsVvss##..........
    ........##cmsVwbwVVss##........
    ......##cmsVVVbbbVVVVss##......
    ....##cmssVVVVVvVVVVVVVss##....
    ...#mcccccccccccccccccccmmm#...
    ....#sSSSSSSSSSSSSSSSSSSSv#....
    .....#####################.....
    .....#mss#sSVV###VVSS#ssS#.....
    ..V..#ssS#SV#kkkkk#vV#sSv#..V..
    .VsV.#sbS#V#kkkkkkk#V#SbV#.VsV.
    VsssV#svS#V#kkkkkkk#V#vvV#VsssV
    .VSV.#sSS#V#kkkkkkk#V#SSV#.VSV.
    .VSV#sSSS#V#kkkkkkk#V#sSSV#VSV.
    vvvV#######vsssssssv#######Vvvv
    .........#mmmmmmmmmmm#.........
    ........#sssssssssssss#........`),
  fort: glyph(`
    .................#rrrrrr...........
    .................#oorrre...........
    .................#rrree............
    .................#eeerrr...........
    .................#.................
    ............###.###.###............
    .......#....#m#s#m#s#m#....#.......
    ......#r#...#smssssssS#...#r#......
    .....#ore#..#ssVVVVVsS#..#ore#.....
    ....#orrre#.#mssskssSS#.#orrre#....
    ...#orrreee##ssssksSSS##orrreee#...
    ..###########sSssssSSS###########..
    ...#msSSSSS#V#s###s##VV#msSSSSS#...
    ...#mmssSSS#VVVVVVVVVVV#mmssSSS#...
    ...#msksSSv#mmssmmmmsSs#msksSSv#...
    ...#ssksSSv#ssSVVVVVSSS#ssksSSv#...
    ...#sSSSSSv#sS#kkkkk#Sv#sSSSSSv#...
    ...#sssssSv#ys#kkkkk#oy#sssssSv#...
    ..#mmsssSSV#sS#kkkkk#Sv#mmsssSSV#..
    ..#ssSSSSVV#sv#kkkkk#Vv#ssSSSSVV#..
    .#ssSSSSVVV#vv#kkkkk#VV#ssSSSSVVV#.
    .#############mmmmmmm#############.
    .............mcccccccm.............`),
  tomb: glyph(`
    ...............y...............
    ..............#y#..............
    .............#yLa#.............
    ............#Lyyaa#............
    ...........#ymyyaaa#...........
    ..........#ccLLLLnnn#..........
    .........#myyymyynnaa#.........
    ........#Lyyyyymyaaaaa#........
    .......#ymmyyyyyyaahana#.......
    ......#cccLccLLLLnnnnnnn#......
    .....#LLymyyymyyyaaaahaan#.....
    ....#yymyyyyymyyyaahaaaaaa#....
    ...#yyymyyy#######aaahhaahn#...
    ..#LcccccL#msmmsms#nnnnnnnnn#..
    .#yymmymyy#SSkkkSS#aaaahaaaan#.
    #Lyyyymyyy#sSkkkSS#aahaaanaanh#
    ###########sskkkss#############
    .........#mcccccccm#...........`),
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
  forest: { wash: ink('#80ab4f'), thick: 0.93, things: [[TREE, 4], [PINE, 4], [FIR, 3]] },
  swamp: { wash: ink('#519276'), thick: 0.54, things: [[REED, 3], [POOL, 2], [SNAG, 2], [WILLOW, 3]] },
  graves: { wash: ink('#91889b'), thick: 0.4, things: [[TOMB, 3], [CROSS, 2.5], [SNAG, 2.5], [FIR, 1], [TUFT, 1]] },
  peaks: { wash: ink('#ab8668'), thick: 0.34, things: [[MOUNTAIN, 3], [FIR, 2], [PINE, 3], [SNOWCAP, 1.5]] },
  desert: { wash: ink('#f3dc8e'), thick: 0.34, things: [[DUNE, 6], [ROCK, 2], [MESA, 1]] },
  snow: { wash: ink('#f7f2e2'), thick: 0.42, things: [[SNOWPINE, 4], [ICEPEAK, 2], [DRIFT, 3]] },
  fire: { wash: ink('#b55948'), thick: 0.4, things: [[CRAG, 4], [SNAG, 2], [EMBER, 2], [HILL, 1]] },
  city: { wash: ink('#916386'), thick: 0.38, things: [[RUIN, 3], [HOUSE, 3], [SNAG, 2], [TOWER, 1.5], [TOMB, 1]] },
  shore: { wash: ink('#cfba57'), thick: 0.45, things: [[TREE, 3], [FIR, 2], [TUFT, 2]] },
  moor: { wash: ink('#c9c090'), thick: 0.3, things: [[HILL, 3], [STONE, 2], [TUFT, 3], [SNAG, 1]] },
  isle: { wash: ink('#dcd898'), thick: 0.2, things: [[ROCK, 1], [TUFT, 1]] },
  plain: { wash: LAND, thick: 0.16, things: [[HILL, 3], [TREE, 2], [TUFT, 3]] },
};
const BIOME_LIST = Object.keys(COUNTRY) as (Biome | 'plain')[];
const PLAIN = BIOME_LIST.indexOf('plain');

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
  river: Uint8Array; // distance from the bank, including the bank itself
  currents: [number, number][][]; // in downstream order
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
  [[282, 236], [300, 286], [322, 336], [348, 388], [352, 450]],
  [[548, 168], [590, 198], [644, 192], [740, 178]],
  [[196, 168], [150, 206], [120, 232], [40, 246]],
  [[209, 310], [210, 333], [232, 346], [233, 355], [219, 365], [220, 382], [232, 397], [213, 408], [213, 427]],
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
      tone[i] = 0.15 + 1.65 * fbm(x / 14, y / 12, 32, 2);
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
  // The south-facing edge drops into the sea. Measure surf from the foot of the cliffs.
  const coast = land.slice();
  for (let i = 0; i < N; i++) if (land[i] && !land[i + W]) {
    for (let h = 1; h <= 8; h++) coast[i + h * W] = 1;
  }
  const toLand = steps(coast, 1);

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
      wash[i] = Math.min(1, (1.1 - best) / 0.45, (next - best) / 0.22 + 0.4);
    }
  }

  const currents = RIVERS.map((points, r) => wander(points, 3, 70 + r));
  for (const run of currents) {
    for (const [x, y] of run) {
      const radius = 3 + Math.round(vnoise(x / 18, y / 18, 78) * 2);
      for (let dy = -radius; dy <= radius; dy++) {
        for (let dx = -radius; dx <= radius; dx++) {
          const i = (y + dy) * W + x + dx;
          river[i] = Math.max(river[i], radius + 1 - Math.round(Math.hypot(dx, dy)));
        }
      }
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
      if (Math.hypot(x - a.x, y - a.y) < 17 || Math.hypot(x - b.x, y - b.y) < 16) continue;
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
  const CELL = 6;
  for (let gy = 0; gy < H / CELL; gy++) {
    for (let gx = 0; gx < W / CELL; gx++) {
      const x = Math.floor(gx * CELL + hash(gx, gy, 91) * CELL);
      const y = Math.floor(gy * CELL + hash(gx, gy, 92) * CELL);
      if (x < 4 || y < 8 || x >= W - 4 || y >= H) continue;
      const i = y * W + x;
      if (!land[i] || toSea[i] < 4 || busy[i]) continue;
      if (art.spots.some((s) => Math.abs(x - s.x) < 20 && Math.abs(y - 5 - s.y) < 14)) continue;
      const here = wash[i] > 0.2 + hash(gx, gy, 93) * 0.3 ? COUNTRY[BIOME_LIST[biome[i]]] : COUNTRY.plain;
      const grove = here === COUNTRY.forest || here === COUNTRY.shore;
      // Leave connected meadows between the stands of trees.
      if (grove && fbm(x / 29, y / 20, 96) < 0.41) continue;
      if (hash(gx, gy, 94) > here.thick) continue;
      let pick = hash(gx, gy, 95) * here.things.reduce((n, t) => n + t[1], 0);
      let g = here.things[0][0];
      for (const [thing, weight] of here.things) {
        g = thing;
        if ((pick -= weight) <= 0) break;
      }
      // nothing wide stands with a foot in the sea
      if (g.w > 6 && (toSea[i - 4] < 2 || toSea[i + 4] < 2)) continue;
      if (g.h > 6 && busy[i - W * 6]) continue;
      // The large peaks have their own faces. Leave them clear of the smaller foothills.
      if (RIDGES.some(([cx, cy, w, h]) => y < cy - 4 && Math.abs(x - cx) < w * (1 - (cy - y) / h))) continue;
      scatter.push({ x, y, g });
    }
  }
  scatter.sort((a, b) => a.y - b.y);

  return { sheet, tone, cloud, land, toSea, toLand, biome, wash, river, currents, rhumb, scatter, roads };
}

// ---------------------------------------------------------------- the ink: drawn again whenever the party learns more

// Snow catches the sun on the left face. The broken ridgeline and the flutes
// running down to the foothills give each mountain a different silhouette.
const ROCKS = ['#2b2949', '#453754', '#62516b', '#966978', '#c5816a', '#ebab72', '#ffd48b'].map(ink);
const SNOW = ['#615e8b', '#9391b8', '#c4c8df', '#fff1c7', '#fff8e0'].map(ink);
function peak(px: Uint32Array, x: number, y: number, width: number, height: number): void {
  const lean = hash(x, y, 11) * 0.6 - 0.3;
  for (let dy = 0; dy < height; dy++) {
    const t = dy / height;
    const ridge = lean * dy + (vnoise(dy / 6, x, 12) - 0.5) * 6;
    const span = width * (t * 0.8 + t * t * 0.2) + vnoise(dy / 3, x, 13) * 3;
    for (let dx = Math.ceil(-span); dx <= span; dx++) {
      const i = (y - height + dy) * W + x + dx;
      const seam = dx - ridge;
      const fold = fbm((dx - Math.sign(seam) * dy * 0.55) / 5, dy / 14, x, 2);
      const snow = t < 0.12 + 0.36 * fold - 0.045 * Math.sin(dx * 1.2);
      const light = seam <= 0;
      const tone = Math.floor(fold * 4) + (light ? 3 : 0);
      let c = snow ? SNOW[light ? (fold < 0.4 ? 3 : 4) : (fold < 0.5 ? 1 : 2)] : ROCKS[tone];
      if (Math.abs(dx) > span - 1) c = dx < 0 ? (snow ? SNOW[4] : ROCKS[6]) : ROCKS[0];
      px[i] = mix(c, px[i], (t - 0.84 + fold * 0.1) * 5);
    }
  }
}

// The ridge above the Woods, the pass, and the far north. Back peaks first.
const RIDGES = [
  [114, 312, 25, 31], [144, 309, 38, 43], [174, 307, 29, 36], [203, 318, 32, 52],
  [231, 327, 25, 35], [126, 321, 22, 36], [161, 318, 28, 39], [188, 324, 23, 31],
  [233, 181, 34, 44], [273, 177, 41, 54], [312, 190, 28, 43], [229, 203, 22, 32], [289, 192, 28, 37],
  [342, 90, 28, 35], [373, 81, 36, 41], [403, 98, 24, 35],
];

function terrain(base: Base, x: number, y: number): number {
  const i = y * W + x;
  if (base.land[i]) {
    const r = base.river[i];
    if (r) return STREAM[r === 1 ? 0 : r === 2 ? 3 : r === 3 ? 2 : 1];
    if (base.toSea[i] === 1) return CLIFF[5];
    if (base.toSea[i] === 2) return CLIFF[4];
    const meadow = mix(LAND, COUNTRY[BIOME_LIST[base.biome[i]]].wash, base.wash[i]);
    const slope = fbm(x / 27, y / 16, 93) + (base.tone[i] - 1) * 0.18;
    const light = Math.floor(slope * 8) - 4;
    if (hash(x, y, 94) > 0.973) return mix(meadow, LIGHT, 0.65);
    return light >= 0 ? mix(meadow, LIGHT, light * 0.14) : mix(meadow, SHADE, -light * 0.12);
  }

  const d = base.toLand[i];
  if (!d) {
    let h = 1;
    while (!base.land[i - W * h]) h++;
    if (base.river[i - W * h] > 1) return STREAM[x % 3 === 0 ? 2 : 3];
    const stone = Math.floor(4 * vnoise(x / 3, y / 12, 95) + (8 - h) / 5);
    return CLIFF[h === 8 ? 0 : stone];
  }
  if (d < 2 || (d === 3 && hash(x >> 2, y >> 1, 96) > 0.6)) return SEA[0];
  const depth = d * (0.8 + vnoise(x / 15, y / 8, 97) * 0.45);
  return SEA[depth < 4 ? 1 : depth < 7 ? 2 : depth < 11 ? 3 : depth < 17 ? 4 : depth < 24 ? 5 : depth < 34 ? 6 : 7];
}

/** Paints the sheet as the party knows it. The result is `SHEET_W` by `SHEET_H`, four bytes a pixel. */
export function paintAtlas(art: AtlasArt): AtlasPainting {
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
      const ragged = (base.cloud[i] - 0.5) * 0.5;
      // A wider band of open water below the camp leaves the river mouth and surf in view.
      known[i] = k + ragged + (!base.land[i] && y > 400 ? Math.min(0.18, (y - 400) / 150) : 0);
      faint[i] = f + ragged * 0.6;
    }
  }
  const th = (x: number, y: number): number => (BAYER[(y & 3) * 4 + (x & 3)] + 0.5) / 16;
  const drawn = (x: number, y: number): boolean => x >= 0 && y >= 0 && x < W && y < H && known[y * W + x] > th(x, y) * 0.1;
  const sketched = (x: number, y: number): boolean => x >= 0 && y >= 0 && x < W && y < H && faint[y * W + x] > th(x, y) * 0.1;
  const put = (x: number, y: number, c: number): void => {
    if (x >= 0 && y >= 0 && x < W && y < H && base.sheet[y * W + x]) px[y * W + x] = c;
  };
  const shadow = (x: number, y: number, w: number, h: number): void => {
    for (let dy = -h; dy <= h; dy++) for (let dx = -w; dx <= w; dx++) {
      if ((dx / w) ** 2 + (dy / h) ** 2 > 1) continue;
      const i = (y + dy) * W + x + dx;
      px[i] = mix(px[i], KEY.k, 0.38);
    }
  };
  /** A drawing with its foot at x, y. A place out of reach is just a shape in the mist. */
  const stamp = (g: Glyph, x: number, y: number, ghost = false, scale = 1): void => {
    const x0 = x - Math.floor(g.w * scale / 2);
    const y0 = y - g.h * scale + 1;
    const tree = g === FIR || g === TREE || g === PINE;
    const warm = tree && vnoise(x / 15, y / 20, 132) < 0.34;
    const shade = tree ? hash(x, y, 131) * 0.35 : 0;
    for (let r = 0; r < g.h; r++) {
      for (let c = 0; c < g.w; c++) {
        const ch = g.rows[r][c];
        if (ch === '.') continue;
        let color = KEY[ch];
        if (tree) {
          if (warm && 'lgfG'.includes(ch)) color = mix(color, LIGHT, 0.42);
          color = mix(color, KEY.t, shade);
        }
        if (ghost) color = mix(SHADE, mix(color, KEY.b, 0.28), '#kV'.includes(ch) ? 0.18 : 0.54);
        for (let dy = 0; dy < scale; dy++) for (let dx = 0; dx < scale; dx++) {
          put(x0 + c * scale + dx, y0 + r * scale + dy, color);
        }
      }
    }
  };

  // The paper shows around the edges and through the wash of the sea.
  const sky = cloudSea();
  const water = new Uint8Array(W * H);
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      const i = y * W + x;
      const edge = base.sheet[i];
      if (!edge) continue;
      const t = th(x, y);
      const tone = base.tone[i];
      let c = PAPER[Math.min(2, Math.floor(tone) + (tone - Math.floor(tone) > t ? 1 : 0))];
      if (Math.min(x, y, W - 1 - x, H - 1 - y) > 14 && edge === 1) {
        c = known[i] > 0 ? terrain(base, x, y) : sky[i];
        if (known[i] > 0.2) {
          if (base.river[i] > 1 && base.land[i]) water[i] = Water.River;
          else if (base.toLand[i] > 3) water[i] = Water.Sea;
          else if (!base.land[i] && !base.toLand[i] && STREAM.includes(c)) water[i] = Water.Falls;
        }
      }
      if (edge === 2 && tone + t > 0.7) c = RIM;
      else if (edge === 3) c = RIM_DARK;
      else if (edge === 4) c = FIBRE;
      px[i] = c;
    }
  }
  for (const [x, y, w, h] of RIDGES) if (drawn(x, y)) peak(px, x, y, w, h);
  for (const { x, y, g } of base.scatter) {
    if (known[y * W + x] < 0.05) continue;
    if (g.h >= 4) shadow(x + 1, y, Math.ceil(g.w / 2), 2);
    stamp(g, x, y);
  }

  // The river spills over a notch below the peaks and pools in the forest.
  for (let y = 306; y <= 333; y++) {
    for (let x = 197; x <= 223; x++) {
      const i = y * W + x;
      if (known[i] < 0.1) continue;
      const d = ((x - 210) / 12) ** 2 + ((y - 327) / 6) ** 2;
      if (d < 1 && !base.river[i]) {
        px[i] = STREAM[d < 0.56 ? 1 : d < 0.82 ? 2 : d < 0.92 ? 3 : 0];
        water[i] = d < 0.8 ? Water.Sea : Water.Dry;
      }
      if (y <= 327 && Math.abs(x - 209) <= (y < 310 ? 3 : 4)) {
        px[i] = STREAM[x % 3 === 0 ? 2 : 3];
        water[i] = Water.Falls;
      }
    }
  }

  // A continuous warm trail underneath the dots. It narrows to nothing in the clouds.
  const bridges: { x: number; y: number }[] = [];
  for (const road of base.roads) {
    for (const { x, y } of road) {
      const i = y * W + x;
      if (!base.land[i] || known[i] <= 0) continue;
      if (base.river[i] >= 4 && !bridges.some((b) => Math.hypot(x - b.x, y - b.y) < 15)) bridges.push({ x, y });
      for (let dy = -3; dy <= 3; dy++) for (let dx = -3; dx <= 3; dx++) {
        const j = i + dy * W + dx;
        if (dx * dx + dy * dy > 10 || base.river[j] || !base.land[j]) continue;
        px[j] = mix(px[j], CLIFF[4], 0.33);
      }
    }
  }
  for (const { x, y } of bridges) {
    shadow(x, y + 3, 10, 3);
    for (let dx = -9; dx <= 9; dx++) {
      const rise = Math.abs(dx) < 6 ? 1 : 0;
      for (let dy = -4; dy <= 4; dy++) {
        const post = dx % 7 === 0 && Math.abs(dy) >= 3;
        const c = post ? INK : Math.abs(dy) === 4 ? INK2 : dy === -3 ? LIGHT : dx % 3 ? KEY.n : INK2;
        put(x + dx, y + dy - rise, c);
      }
    }
  }

  // The terrain ends at the fog line. Beyond it even the silhouettes are independent of the hidden places.
  for (let y = 15; y < H - 15; y++) for (let x = 15; x < W - 15; x++) {
    const i = y * W + x;
    if (base.sheet[i] !== 1) continue;
    const fog = 1 - known[i] * 3.7;
    if (fog > 0) px[i] = mix(px[i], sky[i], fog);
    if (base.rhumb[i] && (fog > 0.5 || base.toLand[i] > 12)) px[i] = mix(px[i], RHUMB, 0.25);
  }

  // A dark keyline makes the route legible across both the grass and the evening sea.
  for (const outline of [true, false]) art.routes.forEach((r, n) => {
    for (const p of base.roads[n]) {
      const see = drawn(p.x, p.y);
      if (!see && !sketched(p.x, p.y)) continue;
      // Leave the crossing itself clear, so the dotted line goes up to the timber on each bank.
      if (bridges.some((b) => Math.abs(b.x - p.x) < 10 && Math.abs(b.y - p.y) <= 5)) continue;
      if (r.walked && see ? p.at % 9 > 3.5 : p.at % 8 > 0.94) continue;
      const color = outline ? KEY.V : !see ? KEY.i : r.walked ? RED : LIGHT;
      const radius = outline ? 2 : 1;
      for (let dy = -radius; dy <= radius; dy++) for (let dx = -radius; dx <= radius; dx++) {
        if (Math.abs(dx) + Math.abs(dy) > radius) continue;
        put(p.x + dx, p.y + dy, color);
      }
    }
  });

  // sea monsters keep to water nobody has charted; a ship sails whatever sea there is
  if (!drawn(574, 432)) stamp(SERPENT, 574, 436, false, 2);
  stamp(SAIL, 52, 190, false, 2);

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
    const scale = g.w < 23 ? 2 : 1;
    const foot = s.y + Math.floor(g.h * scale / 2) - 1;
    if (s.shown >= 2) {
      shadow(s.x, foot, Math.floor(g.w * scale / 2) + 1, 3);
      stamp(g, s.x, foot, s.shown === 2, scale);
    } else if (s.shown === 1) stamp(QUERY, s.x, s.y + 6, false, 2);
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

  // Only unobscured water may catch a glint, never the trees, rocks or planks above it.
  for (let i = 0; i < water.length; i++) {
    if (water[i] && !SEA.includes(px[i]) && !STREAM.includes(px[i])) water[i] = Water.Dry;
  }
  return movingAtlas(data, art.spots, base.currents, water);
}
