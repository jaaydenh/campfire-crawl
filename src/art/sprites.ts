// Characters: heroes, monsters, the Bandit Chief, NPCs, and damage digits.

import { type Img, type Run, blank, blinkOf, line, ol, outline, over, recolour, set, spr, stampRuns, stride } from './draw';
import type { HeroLook } from '../types';
import { SCARVES, heroDyes, preset } from './looks';
import { graveNpcs } from './graves';
import { stormNpcs } from './storm';
import { glassNpcs } from './glass';
import { mireNpcs } from './mire';

// ---------------------------------------------------------------- heroes
// Standing poses through the hem. The hair, face and cloth use heroDyes keys, while leather,
// buckles and sashes use fixed palette keys. Each detail travels with the row it is drawn on.

const HERO_DOWN = `
.....000000.....
....0++####0....
...0+XX+###%0...
...0X+###+#%0...
...0+#SssS#%0...
...0#h0hs0s%0...
...0Sh0hs0sS0...
....0SssssS0....
...0FEtTTtTt0...
..0TEETtTTTtt0..
..0sTtETTTtts0..
...0deBYOeBb0...
....0ETTTTt0....
`;

const HERO_UP = `
.....000000.....
....0++####0....
...0+XX+###%0...
...0X+###+#%0...
...0++#####%0...
...0######%%0...
...0%###%##%0...
....0%%#%%%0....
...0FEttttTt0...
..0TEETTTTTtt0..
..0sTtETTTtts0..
...0deBBBeBb0...
....0ETTTTt0....
`;

const HERO_SIDE = `
.....000000.....
....0++####0....
...0+XX+###%0...
...0X+###+##0...
...0+###SssS0...
...0##%hhs0s0...
...0#%Shss0h0...
....0%SSsss0....
....0TtFEtt0....
....0ETETTt0....
....0TthsTt0....
....0dBeeOb0....
....0ETTTTt0....
`;

const HEROINE_DOWN = `
.....000000.....
....0++####0....
...0+XX+###%0...
...0X+###+#%0...
...0+#SssS#%0...
...0#h0hs0s%0...
..0+#h0hs0s#%0..
..0#%SssssS#%0..
..0#%EtTTtT%%0..
..0TFEETTTTtt0..
..0sTtETTTtts0..
...0PPpYOPpp0...
..0ETTETTTTtt0..
`;

const HEROINE_UP = `
.....000000.....
....0++####0....
...0+XX+###%0...
...0X+###+#%0...
...0++#####%0...
...0#######%0...
..0+#++#####%0..
..0++#####%#%0..
..0#%##%###%%0..
..0E%#%%%##%t0..
..0sT%%#%%%ts0..
...0EtTTTtTt0...
..0ETTETTTTtt0..
`;

const HEROINE_SIDE = `
.....000000.....
....0++####0....
...0+XX+###%0...
...0X+###+##0...
...0+###SssS0...
...0##%hhs0s0...
..0+#%Shss0h0...
..0##%SSsss0....
..0+#%TFEtt0....
..0#%ETETTt0....
...0%TthsTt0....
....0PPpPOp0....
...0ETTETTtt0...
`;

/**
 * What hangs below the hem in each pose: three rows while the body is up, two while it dips a pixel to pass.
 * `left` and `right` say which foot is down.
 */
interface Legs {
  stand: string[];
  left: string[];
  right: string[];
  pass: string[];
}

const FRONT_LEGS: Legs = {
  stand: ['....0eB00eB0....', '....0bB00bB0....', '.....00..00.....'],
  left: ['....0eB00eB0....', '....0bB0.000....', '....000.........'],
  right: ['....0eB00eB0....', '....000.0bB0....', '.........00.....'],
  pass: ['....0bB00bB0....', '.....00..00.....'],
};

const SIDE_LEGS: Legs = {
  stand: ['.....0eBbB0.....', '.....0eBbeB0....', '......00000.....'],
  left: ['....0eB00bB0....', '...0eB0..0bB0...', '...000....000...'],
  right: ['....0Bb00eB0....', '...0Bb0..0eB0...', '...000....000...'],
  pass: ['.....0eBbeB0....', '......00000.....'],
};

// the heroine's skirt is wider than a tunic, so its outline closes further out
const SKIRT_FRONT_LEGS: Legs = {
  stand: ['...00eB00eB00...', '....0bB00bB0....', '.....00..00.....'],
  left: ['...00eB00eB00...', '....0bB0.000....', '....000.........'],
  right: ['...00eB00eB00...', '....000.0bB0....', '.........00.....'],
  pass: ['...00bB00bB00...', '.....00..00.....'],
};

const SKIRT_SIDE_LEGS: Legs = {
  stand: ['....00eBbB00....', '.....0eBbeB0....', '......00000.....'],
  left: ['...00eB00bB00...', '...0eB0..0bB0...', '...000....000...'],
  right: ['...00Bb00eB00...', '...0Bb0..0eB0...', '...000....000...'],
  pass: ['....00eBbeB00...', '......00000.....'],
};

// Alternate sleeve and hand positions for the two side steps.
const TUNIC_ARM_FORWARD = { 9: '....0ETTFEt0....', 10: '....0TtTths0....' };
const TUNIC_ARM_BACK = { 8: '....0TFETTt0....', 9: '....0EETTTt0....', 10: '....0hsTTTt0....' };
const SKIRT_ARM_FORWARD = { 9: '..0#%ETTFEt0....', 10: '...0%TtTths0....' };
const SKIRT_ARM_BACK = { 8: '..0+#%FETTt0....', 9: '..0#%EETTTt0....', 10: '...0%hsTTTt0....' };

const EMPTY_ROW = '................';
const rowsOf = (src: string): string[] =>
  src
    .split('\n')
    .map((r) => r.trim())
    .filter((r) => r.length > 0);

/**
 * Stand, breathe, then two steps with a one-pixel dip between them. The upper body moves as a unit
 * except for the swinging arm. Breathing drops the chest row so the feet stay put.
 */
function heroDir(stand: string, legs: Legs, forward: Record<number, string> = {}, back: Record<number, string> = {}): string[] {
  const chest = 9;
  const top = rowsOf(stand);
  const fwd = top.map((r, i) => forward[i] ?? r);
  const swung = top.map((r, i) => back[i] ?? r);
  const still = [...top, ...legs.stand];
  const pass = [EMPTY_ROW, ...top, ...legs.pass];
  const frames = [still, [EMPTY_ROW, ...still.slice(0, chest), ...still.slice(chest + 1)], [...fwd, ...legs.left], pass, [...swung, ...legs.right], pass];
  return frames.map((rows) => rows.join('\n'));
}

/**
 * A hero at rest. `sit` is what takes the place of everything below the belt on one sat on the ground: the lap and
 * the feet, seen from the front (and the back) and from the side. `warm` is the rows of the standing upper body
 * redrawn with the hands held out, by row, for each way of facing.
 */
interface Rest {
  sit: { front: string[]; side: string[] };
  warm: { down: Record<number, string>; up: Record<number, string>; side: Record<number, string> };
}

const TUNIC_REST: Rest = {
  sit: { front: ['...0bdETTtBb0...', '....00000000....'], side: ['....0ETTtdBbB0..', '.....000000000..'] },
  warm: {
    down: { 8: '..00FEtTTtTt00..', 9: '.0TEETTtTTTTtt0.', 10: '.0s0TtETTTtt0s0.', 11: '.000deBYOeBb000.' },
    up: { 8: '..00FEttttTt00..', 9: '.0TEETTTTTTTtt0.', 10: '.0s0TtETTTtt0s0.', 11: '.000deBBBeBb000.' },
    side: { 8: '....0TtFEtt000..', 9: '....0ETETTEEs0..', 10: '....0TtTTTt000..' },
  },
};

const SKIRT_REST: Rest = {
  sit: { front: ['..0ETTETTTTtt0..', '...0000000000...'], side: ['...0ETTETTtBb0..', '....0000000000..'] },
  warm: {
    down: { 9: '.0TTFEETTTTTtt0.', 10: '.0s0TtETTTtt0s0.', 11: '.000PPpYOPpp000.' },
    up: { 9: '.0Et%#%%%##%tt0.', 10: '.0s0T%%#%%%t0s0.', 11: '.000EtTTTtTt000.' },
    side: { 8: '..0+#%TFEtt000..', 9: '..0#%ETETTEEs0..', 10: '...0%TtTTTt000..' },
  },
};

/**
 * The six frames of a hero at rest, from the three standing drawings: sat down facing down, up and to the side, then
 * warming their hands the same three ways. One sat down is two pixels lower, with their feet where they were.
 */
function heroRest(down: string, up: string, side: string, front: Legs, flank: Legs, rest: Rest): string[] {
  const sit = (stand: string, lap: string[]): string[] => [EMPTY_ROW, EMPTY_ROW, ...rowsOf(stand).slice(0, 12), ...lap];
  const warm = (stand: string, legs: Legs, arms: Record<number, string>): string[] => [...rowsOf(stand).slice(0, 13).map((r, i) => arms[i] ?? r), ...legs.stand];
  const frames = [sit(down, rest.sit.front), sit(up, rest.sit.front), sit(side, rest.sit.side), warm(down, front, rest.warm.down), warm(up, front, rest.warm.up), warm(side, flank, rest.warm.side)];
  return frames.map((rows) => rows.join('\n'));
}

/** In picker order, the four tunics and the long-haired heroine. */
export function buildHero(index: number): Img[] {
  return dressedHero(preset(index));
}

/** Pad the finished pose by one pixel and keep only its outside edge. */
export function heroRimFrame(hero: Img): Img {
  const body = over(blank(18, 18), hero, 1, 1);
  const rim = outline(body, 'w');
  body.px.forEach((c, i) => { if (c !== '.') rim.px[i] = '.'; });
  return rim;
}

/** Dye the drawings before parsing so a buckle, a sash and a lock of hair can never recolour each other. */
export function dressedHero(a: HeroLook): Img[] {
  const [down, up, side] = a.style ? [HEROINE_DOWN, HEROINE_UP, HEROINE_SIDE] : [HERO_DOWN, HERO_UP, HERO_SIDE];
  const front = a.style ? SKIRT_FRONT_LEGS : FRONT_LEGS;
  const flank = a.style ? SKIRT_SIDE_LEGS : SIDE_LEGS;
  const frames = [
    ...heroDir(down, front),
    ...heroDir(up, front),
    ...heroDir(side, flank, a.style ? SKIRT_ARM_FORWARD : TUNIC_ARM_FORWARD, a.style ? SKIRT_ARM_BACK : TUNIC_ARM_BACK),
    ...heroRest(down, up, side, front, flank, a.style ? SKIRT_REST : TUNIC_REST),
  ];
  const dyes = heroDyes(a);
  return frames.map((src, i) => {
    const img = spr(`Hero ${a.style} frame ${i}`, src.replace(/./g, c => dyes[c] ?? c));
    const dir = i < 18 ? Math.floor(i / 6) : (i - 18) % 3;
    const top = Math.floor(img.px.findIndex(c => c !== '.') / img.w);
    const neck = top + 8;
    if (a.scarf) {
      const [main, shade, light, glint] = SCARVES[a.scarf];
      // The beard covers the centre two pixels. Keep a patch of the chosen dye beside it.
      const fold = [light, glint, main, main, main, shade];
      fold.forEach((c, x) => set(img, 5 + x, neck, c));
      set(img, 6, neck + 1, shade);
    }
    if (a.style === 2) for (let j = 0; j < 6; j++) set(img, 4 + j % 2, neck - 2 + j, j % 2 ? dyes['#'] : dyes['+']);
    if (a.style === 3) for (let x = 6; x <= 9; x++) {
      set(img, x, top + 1, dyes['%']);
      set(img, x, top + 2, 'O');
    }
    if (a.head) for (let x = 4; x <= 11; x++) {
      set(img, x, top + 3, a.head === 1 ? '3' : 'G');
      set(img, x, top + 2, a.head === 1 ? (x === 8 ? 'Y' : '5') : 'H');
      if (a.head === 1 || x % 3 === 1) set(img, x, top + 1, a.head === 1 ? '4' : 'Y');
    }
    if (a.cape) {
      const [base, shade, light] = a.cape === 1 ? 'HGy' : 'Uu5';
      for (let x = 3; x <= 12; x++) for (let j = 1; j <= 4; j++) {
        if (dir !== 1 && x > 4 && (dir === 2 || x < 11)) continue;
        set(img, x, neck + j, j === 4 ? light : x % 2 ? shade : base);
      }
    }
    if (a.pin && dir !== 1) {
      set(img, 6, neck + 2, a.pin === 1 ? 'R' : 'Y');
      set(img, 7, neck + 2, a.pin === 1 ? 'r' : 'O');
    }
    if (a.beard && dir !== 1) {
      const x = dir === 2 ? 7 : 5;
      const beard = dir === 2 ? '%#+#' : '%+###%';
      for (let j = 0; j < beard.length; j++) set(img, x + j, neck - 1, dyes[beard[j]]);
      set(img, x + 2, neck, dyes['%']);
      set(img, x + 3, neck, dyes['%']);
    }
    return img;
  });
}

// ---------------------------------------------------------------- slime
// Seen from the front: two big eyes with a glint, pink cheeks and a small mouth.

const SLIME0 = `
................
................
................
................
......++**......
....+*yy***~....
...+*yYy****~...
...*yy***+**=...
..***0w***0w~=..
..~**00***00~=..
..~k***gg**~k=..
..~~******~==-..
..=~~****==--=..
...-========-...
................
................
`;

const SLIME1 = `
................
................
................
................
................
................
.....+++***.....
...+*yy****~~...
..+*yYy****+*=..
.****0w****0w~=.
.~***00****00=-.
.~~k****gg~~k=-.
.-=~~*****===--.
..-==========-..
................
................
`;

// Asleep: sunk flat, eyes shut.
const SLIME_SLEEP = `
................
................
................
................
................
................
................
.....+++***.....
...+*yy****~~...
..+*yy*****+~=..
.~**********~~=.
.~**gg*****gg=-.
.-=~k*****~~k=-.
..-==========-..
................
................
`;

// ---------------------------------------------------------------- wolf

const WOLF0 = `
................
................
................
.........!.D....
.Y......./<D/...
.EE....../<0//1.
..EE3E3EEE//D5..
..3<///4/</5....
...3<44/<<55....
...3<<<44/55....
...3335555/<....
...3<2...2<4....
...3<2...2<4....
...D/2...2D/....
................
................
`;

const WOLF1 = `
................
................
.........!.D....
........./<D/...
........./<0//1.
.YEE3E3EEE//D5..
..3<///4/</5....
...3<44/<<55....
...3<<<44/55....
...3335555/<....
..3<.2...2.<4...
.3<.........<4..
.D...........D/.
................
................
................
`;

// Asleep: lying down with its nose on the ground.
const WOLF_SLEEP = `
................
................
................
................
................
................
................
................
................
.........!.D....
...EE3EE3/<D/...
..3<///4//<2//..
.Y3<4<44/455/1..
..335555555/<...
................
................
`;

// ---------------------------------------------------------------- bandits

const BANDIT = `
................
......d#^^......
.....#/##^@..!D.
....#^#^^@@@.De.
....<^#@Ssss.!e.
....^@^@Ss0s.DB.
....@^@@R:Rr.dB.
.....@@rRRr..e..
.....DdeBBb..d..
.....edBBeddse..
.....BBebb1.....
.....@^@@O1.....
.....edBBe1.....
.....Bb..Bb.....
.....db..eb.....
................
`;

const ARCHER = `
................
......DHHh......
.....HhgHhG.....
....hHjhhGgg....
....jhhgSsss.D..
....GhjgSs0s.5e.
....GjgGSsss.5B.
.....ggGSsS..5B.
.....!DddBe..5d.
.....dDeBedBs5d.
.....edeDBe..5B.
.....BbBbOb..e..
.....dDeBed.....
.....Bb..Bb.....
.....db..eb.....
................
`;

// ---------------------------------------------------------------- bat

const BAT0 = `
................
................
.T............T.
.%&...%..%...&%.
.%&&..%&&%..&&%.
.p&%&ww%%ww&%&p.
.p.&%w0&&0w%&.p.
....p&&ww&&p....
......p&&p......
.......pp.......
................
................
................
................
................
................
`;

const BAT1 = `
................
................
................
................
......%..%......
.....%&&&&%.....
...T%ww%%ww%T...
..%&&w0&&0w&&%..
.%&&p.%ww%.p&&%.
.%&p...pp...p&%.
.&p..........p&.
.p............p.
................
................
................
................
`;

// At roost: wings wrapped round itself, eyes shut.
const BAT_ROOST = `
................
................
................
................
......%..%......
.....%&&&&%.....
....T%%&&%%T....
....%00&&00%....
....p%&&&&%p....
....p&p%%p&p....
.....p&%%&p.....
......pppp......
................
................
................
................
`;

// ---------------------------------------------------------------- spider

const SPIDER_BODY = `
................
................
................
................
...D:e..........
..d!d:B.........
.dD:;:e;.d:;....
.:e;oR;Bb:;BO...
.;;BRr;@b;@BR...
.>;;BB@@.;@@....
..@>>@b.........
...@b@..........
................
................
................
................
`;

type Leg = [number, number, number, number, number, number];
const LEGS_P: Leg[] = [
  [11, 6, 13, 4, 14, 2],
  [10, 6, 11, 3, 11, 1],
  [9, 6, 8, 3, 7, 1],
  [8, 6, 6, 4, 4, 2],
];
const LEGS_Q: Leg[] = [
  [11, 6, 13, 4, 14, 4],
  [10, 6, 11, 3, 12, 2],
  [9, 6, 8, 3, 8, 1],
  [8, 6, 6, 3, 4, 1],
];

function spider(top: Leg[], bottom: Leg[]): Img {
  const legs = blank();
  for (const [x0, y0, x1, y1, x2, y2] of top) {
    line(legs, x0, y0, x1, y1, ':');
    line(legs, x1, y1, x2, y2, 'd');
    set(legs, x1, y1, '!');
    set(legs, x2, y2, '1');
  }
  for (const [x0, y0, x1, y1, x2, y2] of bottom) {
    line(legs, x0, 15 - y0, x1, 15 - y1, ';');
    line(legs, x1, 15 - y1, x2, 15 - y2, ':');
    set(legs, x1, 15 - y1, 'D');
    set(legs, x2, 15 - y2, '1');
  }
  return over(legs, ol('SpiderBody', SPIDER_BODY));
}

// One set of drawings for all maps. Collapse the extra shades back to the
// original colours in the mire and graveyard, including their tier variants.
const GREEN = { '+': 'H', '*': 'H', '~': 'H', '=': 'G', '-': 'G' };
const GREY = { '!': '4', D: '4', '/': '4', '<': '4', E: '3', Y: '5' };
const PURPLE = { T: 'P', '%': 'P', '&': 'P' };
const BROOD = { H: 'P', y: 'k', Y: 'q', G: 'p', g: 'p', k: 'q' };
const DIRE = { '4': '2', '3': '1', '5': '3', '2': '1', '0': 'R' };

// Skylight on the dome, a second reflection in the jelly, and a dark foot.
const WOODS_SLIME = { y: '+', g: '0' };
const WOODS_BROOD = { '+': 'T', '*': '%', '~': 'P', '=': '&', '-': 'p', y: 'q', Y: '5', g: '0', k: 'q' };
const WOODS_DIRE = { '!': 'D', D: '<', '/': '>', '<': '@', '4': '2', '3': '1', E: '<', Y: '/', '5': '3', '2': '1', '0': 'R' };
const MARKSMAN = { H: 'S', h: 'R', j: ';', G: 'r', g: 'Ç' }; // red hood
const BRUTE = { '#': '>', '^': '2', '@': '1', B: '3', b: '2', d: '/', e: '<', D: '5', r: 'a', R: 'O', ':': 'Y' }; // steel plate, gold scarf
const variant = (name: string, src: string, map: Record<string, string>): Img => outline(recolour(spr(name, src), map));

export function buildMonsters() {
  const slimes = [SLIME0, SLIME1, blinkOf(SLIME0, '0w', '*'), blinkOf(SLIME1, '0w', '*'), SLIME_SLEEP]
    .map((src, i) => spr('Slime' + i, src));
  const wolves = [WOLF0, WOLF1, blinkOf(WOLF0, '0', '4', '2'), blinkOf(WOLF1, '0', '4', '2'), WOLF_SLEEP]
    .map((src, i) => spr('Wolf' + i, src));
  const bats = [BAT0, BAT1, BAT_ROOST].map((src, i) => spr('Bat' + i, src));
  // Outline last so the dire wolf's red eye can't recolour its border.
  const paint = (poses: Img[], ...maps: Record<string, string>[]) =>
    poses.map(pose => outline(maps.reduce(recolour, pose)));
  return {
    slime: paint(slimes, GREEN),
    brood: paint(slimes, GREEN, BROOD),
    wolf: paint(wolves, GREY),
    dire: paint(wolves, GREY, DIRE),
    bat: paint(bats, PURPLE),
    woodsSlime: paint(slimes, WOODS_SLIME),
    woodsBrood: paint(slimes, WOODS_BROOD),
    woodsWolf: paint(wolves),
    woodsDire: paint(wolves, WOODS_DIRE),
    woodsBat: paint(bats),
    marksman: [variant('Marksman0', ARCHER, MARKSMAN), outline(recolour(stride('Marksman1', ARCHER), MARKSMAN))],
    brute: [variant('Brute0', BANDIT, BRUTE), outline(recolour(stride('Brute1', BANDIT), BRUTE))],
    bandit: [ol('Bandit0', BANDIT), outline(stride('Bandit1', BANDIT))],
    archer: [ol('Archer0', ARCHER), outline(stride('Archer1', ARCHER))],
    spider: [spider(LEGS_P, LEGS_Q), spider(LEGS_Q, LEGS_P)],
  };
}

// ---------------------------------------------------------------- the Bandit Chief (32x32)

type Rows = Run[][];

/** Helm, horns, face, beard, pauldrons, torso. Rows 0..25. */
const CHIEF_CORE: Rows = [
  /* 0 */ [],
  /* 1 */ [[4, 'Y'], [23, '5']],
  /* 2 */ [[4, '!5'], [22, '/4']],
  /* 3 */ [[4, '!5/'], [11, '!55//<'], [21, '5/<']],
  /* 4 */ [[5, '5D/'], [9, '!/55//4<3>'], [20, '5/<']],
  /* 5 */ [[5, 'D/<'], [8, 'D55///44<<3>'], [20, '/<3']],
  /* 6 */ [[6, '/<'], [8, '/5///4<4<<3>'], [20, '<3']],
  /* 7 */ [[7, '>'], [8, '</44<<3<<3>>'], [20, '>']],
  /* 8 */ [[8, '>Y3>O<>O>>2@']],
  /* 9 */ [[8, '/>'], [10, 'SSSSSSSS'], [18, '>2']],
  /* 10 */ [[8, '<>'], [10, 'ssbbsbbs'], [18, '>2']],
  /* 11 */ [[8, '<>'], [10, 'ssw0sw0s'], [18, '>2']],
  /* 12 */ [[9, '>'], [10, 'sssssSSs'], [18, '@']],
  /* 13 */ [[4, '!55/'], [20, '5//<'], [9, 'eBd:B;eBe;']],
  /* 14 */ [[3, 'D5//<>'], [9, '!DDDDDDDDe'], [19, '/4<<<3'], [10, 'eBdBBdB;']],
  /* 15 */ [[3, '/<<3>>'], [9, 'R:Rrrr;r;;'], [19, '<3>>>@'], [10, 'BedB:dB;']],
  /* 16 */ [[4, '<>>2'], [8, 'R:RRrrrrr;r;'], [20, '>>@2'], [11, 'Bedde;']],
  /* 17 */ [[7, 'R:Rrrr;Rr;rr;'], [12, 'eBB;']],
  /* 18 */ [[6, 'R:RRRrrRRrrr;r'], [13, 'bb']],
  /* 19 */ [[6, ':RRRrr!errRrrr']],
  /* 20 */ [[6, 'RRRRrrDerrRrr;']],
  /* 21 */ [[6, 'RRRrr;DerrRrr;']],
  /* 22 */ [[6, 'Rrrr;;Derrrr;;']],
  /* 23 */ [[6, 'eBBBbbYObbBBbb']],
  /* 24 */ [[6, 'BBbbbBOabbbb@@']],
  /* 25 */ [[7, ':RRRr;DD;rr;']],
];

const pad = (n: number): Rows => Array.from({ length: n }, () => []);

const CHIEF_BACK_ARM_DOWN: Rows = [
  ...pad(17),
  [[3, 'sssS']],
  [[2, 'ssSS']],
  [[2, 'sSSS']],
  [[2, 'SS;S']],
  [[2, '!//<']],
  [[2, '<3>>']],
  [[2, 'ssSS']],
  [[3, 'sSS']],
];

const CHIEF_FRONT_ARM_DOWN: Rows = [
  ...pad(17),
  [[20, 'sssS']],
  [[20, 'ssSS']],
  [[20, 'ssSsS']],
  [[21, 'sSS'], [24, 'ssSs']],
  [[22, 'SS'], [24, 'sSSs']],
  [[24, 'SS;S']],
];

/** Axe held upright: handle rows 3..28, blade facing right. */
const CHIEF_AXE: Rows = [
  ...pad(3),
  /* 3 */ [[25, '!B']],
  /* 4 */ [[25, 'dB'], [27, '!5']],
  /* 5 */ [[25, 'dB'], [27, 'D/5']],
  /* 6 */ [[25, '<>'], [27, '//45']],
  /* 7 */ [[25, '>>'], [27, '</55']],
  /* 8 */ [[23, '!/'], [25, '3>'], [27, '<5/5']],
  /* 9 */ [[23, '<>'], [25, 'D>'], [27, '//<5']],
  /* 10 */ [[25, '>>'], [27, '/<35']],
  /* 11 */ [[25, '>>'], [27, '<<>5']],
  /* 12 */ [[25, '<>'], [27, '3>>/']],
  /* 13 */ [[25, 'dB'], [27, '>>/']],
  /* 14 */ [[25, '!B'], [27, '>5']],
  ...Array.from({ length: 14 }, (): Run[] => [[25, 'dB']]),
];

const CHIEF_LEGS_A: Rows = [
  ...pad(26),
  [[7, '^2221'], [14, '22211']],
  [[7, '22@11'], [14, '@2111']],
  [[6, '!DDdde'], [14, 'Ddddee']],
  [[6, 'deBBbb'], [14, 'eBBBb;b']],
  [[6, 'BBbbbbb'], [14, 'BBbbbbb']],
];

const CHIEF_LEGS_B: Rows = [
  ...pad(27),
  [[6, '^2221'], [15, '22211']],
  [[5, '!DDdde'], [15, 'Ddddee']],
  [[5, 'deBBBbb'], [15, 'eBBBbb']],
  [[15, 'BBbbbbb']],
];

const CHIEF_LEGS_WIDE: Rows = [
  ...pad(27),
  [[5, '^2221'], [16, '22211']],
  [[4, '!DDdde'], [16, 'Ddddee']],
  [[4, 'deBBbb'], [16, 'eBBBbbb']],
  [[4, 'BBbbbbb'], [16, 'BBbbbbb']],
];

const CHIEF_BACK_ARM_UP: Rows = [
  ...pad(8),
  [[1, 'ssS']],
  [[1, 'sssS']],
  [[1, 'sSSS']],
  [[1, '!//<']],
  [[2, '<3>>']],
  [[2, 'ssSS']],
];

const CHIEF_FRONT_ARM_UP: Rows = [
  ...pad(13),
  [[24, 'ssSs']],
  [[24, 'sSSs']],
  [[24, 'SS;']],
];

// The first break splits the helm. The second knocks it clean off, exposing a shock of hair.
function chiefBody(img: Img, dy: number, phase: number): void {
  if (phase < 2) {
    stampRuns('ChiefCore', img, CHIEF_CORE, dy);
    if (phase === 1) stampRuns('CrackedHelm', img, [
      [[15, '1']], [[14, '12']], [[13, '1']], [[14, '1']], [[13, '12']], [[12, '1']],
    ], dy + 3);
    return;
  }
  stampRuns('BareHead', img, [
    [[11, 'B'], [15, 'BB']], [[10, 'BdBBdBB']], [[9, 'BdBBdBdBB']], [[9, 'BBSSSSSSB']],
    [[9, 'BSSSSSSSB']], [[9, 'BSSSSSSSSB']], [[9, 'BssbbsbbsB']], [[9, 'Bssw0sw0sB']], [[9, 'BsssssSSsB']],
  ], dy + 4);
  stampRuns('ChiefCoat', img, CHIEF_CORE.slice(13), dy + 13);
}

function chiefWalk(step: 0 | 1, phase: number): Img {
  const img = blank(32, 32);
  const dy = step;
  chiefBody(img, dy, phase);
  stampRuns('ChiefBackArm', img, CHIEF_BACK_ARM_DOWN, dy);
  stampRuns('ChiefAxe', img, CHIEF_AXE, dy);
  stampRuns('ChiefFrontArm', img, CHIEF_FRONT_ARM_DOWN, dy);
  stampRuns('ChiefLegs', img, step === 0 ? CHIEF_LEGS_A : CHIEF_LEGS_B);
  return outline(img);
}

function chiefWindup(phase: number): Img {
  const img = blank(32, 32);
  chiefBody(img, 1, phase);
  stampRuns('ChiefBackArmUp', img, CHIEF_BACK_ARM_UP);
  // axe hoisted: only the upper part of it, lifted 2px, gripped just under the blade
  stampRuns('ChiefAxeUp', img, CHIEF_AXE.slice(0, 21), -2);
  stampRuns('ChiefFrontArmUp', img, CHIEF_FRONT_ARM_UP);
  stampRuns('ChiefLegs', img, CHIEF_LEGS_WIDE);
  return outline(img);
}

const ENRAGED = { s: 'o', S: 'R', w: 'Y' };

export function buildChief(): Img[] {
  return [0, 1, 2].flatMap((phase) => {
    const poses = [chiefWalk(0, phase), chiefWalk(1, phase), chiefWindup(phase)];
    return phase === 2 ? poses.map((f) => recolour(f, ENRAGED)) : poses;
  });
}

// ---------------------------------------------------------------- NPCs

const HERMIT = `
................
......5//4..!D..
.....w5//4<..e..
....5/SssS4<.D..
..../À0ss0s<.d..
....4ssSSsS<.e..
..../w55w5/<.d..
.....55/5/<..e..
....Dd/54<eb.D..
...DdeB/4eBBsD..
...deBedeBbb.e..
...eBdaOOaeB.d..
...d:eBB;eBb.e..
...edeBbBeBb.B..
...B;BbbBbb@.e..
................
`;

const MERCHANT = `
................
.....%%PP&p.....
....%kPYR&Pp....
....k%&aOa&p....
....SsÀsssSS....
....sÀ0ss0ss....
.D!.sB;SSBbS....
.!Dd.SssssS.....
.Deb%PYOaOPp....
.DBbk%POa&&pp...
.des%P&YO&Pps...
...&%P&YO%&Pp...
....%P&YO&Pp....
....P&&OaP&p....
....p&pa;p@p....
................
`;

export function buildNpcs(): Img[] {
  return [ol('Hermit', HERMIT), ol('Merchant', MERCHANT), ...mireNpcs(), ...graveNpcs(), ...stormNpcs(), ...glassNpcs()];
}

// ---------------------------------------------------------------- digits (5x7 cell, 3x5 glyph)

const GLYPHS = [
  '111101101101111',
  '010110010010111',
  '111001111100111',
  '111001111001111',
  '101101111001001',
  '111100111001111',
  '111100111101111',
  '111001010010010',
  '111101111101111',
  '111101111001111',
];

export function buildDigits(): Img[] {
  return GLYPHS.map((g) => {
    const img = blank(5, 7);
    for (let i = 0; i < 15; i++) {
      if (g[i] === '1') set(img, 1 + (i % 3), 1 + Math.floor(i / 3), 'w');
    }
    return outline(img, '0', true);
  });
}
