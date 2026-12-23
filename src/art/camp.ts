// The camp scene's own art: the party sat round the fire, drawn at about twice the detail of the 16x16 sprites they
// are in the world, and what stands round them. Pure data, like the rest of the art.
//
// A hero is put together from layers: a body for the way they sit, a head for the way they are turned, and a face
// painted onto the head. The face is its own layer so an expression can be swapped without redrawing anybody.

import { type Img, artWarnings, blank, get, line, outline, over, rng, runs, set } from './draw';
import type { HeroLook } from '../types';
import { CLOTH, GOLD, SCARVES, heroDyes, preset } from './looks';
import { PALETTE } from './palette';

// ---------------------------------------------------------------- parts

/** Keys a drawing leaves open, and what a hero's look fills them with. */
type Look = Record<string, string>;

/**
 * A drawing from a template: one row per line. Keys of `look` are swapped for its palette keys first, so one
 * drawing serves every hero. Rows may be of any one width.
 */
function part(name: string, src: string, look: Look = {}): Img {
  const rows = src
    .split('\n')
    .map((r) => r.trim())
    .filter((r) => r.length > 0);
  const w = rows[0].length;
  const img = blank(w, rows.length);
  rows.forEach((row, y) => {
    if (row.length !== w) artWarnings.push(`${name}: row ${y} has ${row.length} chars, expected ${w}: "${row}"`);
    for (let x = 0; x < w; x++) {
      const c = look[row[x]] ?? row[x] ?? '.';
      if (!(c in PALETTE)) artWarnings.push(`${name}: unknown palette key "${c}" at ${x},${y}`);
      else img.px[y * w + x] = c;
    }
  });
  return img;
}

function ellipse(img: Img, cx: number, cy: number, rx: number, ry: number, c: string): void {
  for (let y = Math.floor(cy - ry); y <= Math.ceil(cy + ry); y++) {
    for (let x = Math.floor(cx - rx); x <= Math.ceil(cx + rx); x++) {
      const dx = (x - cx) / rx;
      const dy = (y - cy) / ry;
      if (dx * dx + dy * dy <= 1) set(img, x, y, c);
    }
  }
}

// ---------------------------------------------------------------- heroes
// The belt and lap use their own keys so the long style can have a sash and a matching skirt.

function colours(a: HeroLook): Look {
  const dyes = heroDyes(a);
  return {
    ...dyes,
    '[': a.style ? '%' : 'd', '=': a.style ? 'P' : 'B', ']': a.style ? 'p' : 'b',
    '^': a.style ? dyes.E : 'e', '&': a.style ? dyes.T : 'B', '*': a.style ? dyes.t : 'b',
  };
}

export type CampView = 'front' | 'quarter';
/** What a face is showing. Only one for now: each new one is a new entry in FACES, and nothing else changes. */
export type Face = 'neutral';

const HEAD_FRONT = `
....+++#####....
..++++#######%..
.#+XXX++##+###%.
.+XX++##++++##%.
+X++###+######%%
++###%%####%##%%
+##%SS##SSS#%##%
##%SssSSsssSS%#%
#%hhsshhsssssS#%
#%hhssshhssssS%%
.ShsssshssssssS.
.ShhssssssssSSS.
..SsssssssssSS..
...SSsssssSSS...
`;

/** Turned to the right, and a little toward us: the far eye is narrower and the hair covers the back of the head. */
const HEAD_QUARTER = `
....+++#####....
..++++#######%..
.#+XXX++##+###%.
.+XX++##++++##%.
+X++###+######%%
++########%####%
###%%SSS##SSS%#%
+##%SsssSSsssSsS
#+%ShhssshhssssS
##%Shhssshhssssh
.#%Shsssshssssh.
.%%ShhssssssSS..
..%%SSsssssss...
....SSSssssS....
`;

/** Sat facing us, hands on the knees. */
const BODY_FRONT = `
....EEttttttttTt....
...FFETttTTttTTtt...
..FEEtTTETTTTTtTtt..
..EETtTEETTTTttTTt..
..ETTt[==YO==]tTTt..
..TTtETTETTTtTttTt..
..hs&&&&&**&&&&&sS..
...^&&&&*..*^&&&&...
...*&&**....*&&&*...
...edBBb....edBBb...
...bBBbb....bBBbb...
`;

/** Sat turned to the right, hands held out to the fire. */
const BODY_QUARTER = `
....EEtttttttTt.....
...FEETTttttTTtt....
..FETTtTTTETTTTt....
..EETTtETTTEEFETsh..
..ETTt[==O=ttttThs..
..TTtETTTETTtt......
...&^^&&&*&&^^&&*...
...*&&&****&&&&&*...
....***b...*&&&**...
.......eBb.edBBbb...
.......bbbbbbbbbbb..
`;

/** Long hair, falling in front of the shoulders. Drawn over the head and body. */
const LONG_FRONT = `
.+................%.
.+................%.
.#................%.
.#................#.
.#................#.
.+#..............#%.
.+#..............#%.
.#++............#+#.
.#+#............##%.
.##%............##%.
.#%..............#%.
.#%..............%%.
..%..............%..
`;
const LONG_QUARTER = `
.#..................
.+#.................
.+%.................
.++##...............
.#+#%...............
.###%...............
.#%%................
.%#%................
..%%................
..%.................
`;

/** Where the head sits on the body's grid, and the first row the long hair is drawn on. */
const HEAD_X = 2;
const HEAD_H = 14;
const LONG_Y = { front: 5, quarter: 9 };

type Mark = readonly [x: number, y: number, rows: readonly string[]];
/** A face: what is painted onto each head, in the head's own pixels. `shut` is the same eyes in a blink. */
interface FaceDef {
  front: { eyes: Mark[]; shut: Mark[]; rest: Mark[] };
  quarter: { eyes: Mark[]; shut: Mark[]; rest: Mark[] };
}
const FACES: Record<Face, FaceDef> = {
  neutral: {
    front: {
      eyes: [
        [4, 8, ['w0', '00', '00']],
        [10, 8, ['w0', '00', '00']],
      ],
      shut: [
        [4, 10, ['00']],
        [10, 10, ['00']],
      ],
      rest: [[7, 12, ['SS']]],
    },
    quarter: {
      eyes: [
        [6, 8, ['w0', '00', '00']],
        [12, 8, ['0', '0', '0']],
      ],
      shut: [
        [6, 10, ['00']],
        [12, 10, ['0']],
      ],
      rest: [[9, 12, ['SS']]],
    },
  },
};

function stamp(img: Img, marks: readonly Mark[], dx: number, dy: number): void {
  for (const [x, y, rows] of marks) rows.forEach((row, j) => [...row].forEach((c, i) => c !== '.' && set(img, dx + x + i, dy + y + j, c)));
}

/** The figure before its outline, on the body's 20-wide grid. */
function figure(index: number | HeroLook, view: CampView, face: Face, blink: boolean, scarf: boolean): Img {
  const a = typeof index === 'number' ? preset(CLOTH[index] ? index : 0, scarf) : scarf ? { ...index, scarf: GOLD } : index;
  const look = colours(a);
  const head = part(`CampHead ${view}`, view === 'front' ? HEAD_FRONT : HEAD_QUARTER, look);
  const body = part(`CampBody ${view}`, view === 'front' ? BODY_FRONT : BODY_QUARTER, look);
  let img = blank(body.w, HEAD_H + body.h);
  img = over(img, body, 0, HEAD_H);
  img = over(img, head, HEAD_X, 0);
  if (a.style) img = over(img, part(`CampHair ${view}`, view === 'front' ? LONG_FRONT : LONG_QUARTER, look), 0, LONG_Y[view]);
  if (a.scarf) {
    const [main, shade, light, glint] = SCARVES[a.scarf];
    const dyes: Look = { F: glint, E: light, T: main, t: shade };
    const rows = ['EETttttTET', 'TFEETTTTTt', '.tTTTtttt', '.ETt', 'tET', 'tTt'];
    stamp(img, [[view === 'front' ? 5 : 6, HEAD_H - 1, rows.map(r => r.replace(/[FETt]/g, k => dyes[k]))]], 0, 0);
  }
  const f = FACES[face][view];
  stamp(img, blink ? f.shut : f.eyes, HEAD_X, 0);
  if (a.beard) {
    const rows = ['#........%', '#++%##%##%', '.+#%%###%.', '..%###%%..', '....%%....'];
    stamp(img, [[view === 'front' ? 5 : 7, 10, rows.map(r => r.replace(/[#+%]/g, k => look[k]))]], 0, 0);
  } else stamp(img, f.rest, HEAD_X, 0);
  if (a.style === 2) for (let y = 8; y < 20; y += 3) stamp(img, [[2, y, ['.##', '#%#', '.%#'].map(r => r.replace(/[#%]/g, k => look[k]))]], 0, 0);
  if (a.style === 3) stamp(img, [[7, 0, ['.####.', '##%%##', '.OOOO.'].map(r => r.replace(/[#%]/g, k => look[k]))]], 0, 0);
  if (a.head === 1) stamp(img, [[3, 0, ['....445555....', '..4455555544..', '.345555Y55443.', '3445555O554443', '33333333333333', '4.....O......4']]], 0, 0);
  if (a.head === 2) stamp(img, [[3, 0, ['H.....Y.....H.', 'GH.Y..H..Y.HG.', '.GHHHHHHHHHG..', '..GGGGGGGGG...']]], 0, 0);
  if (a.cape) {
    const [base, shade, light] = a.cape === 1 ? 'HGy' : 'Uu5';
    for (let y = 14; y < 23; y++) for (const x of [1, 2, 3, 16, 17, 18]) set(img, x, y, y === 22 ? light : x % 2 ? shade : base);
  }
  if (a.pin) stamp(img, [[5, 16, a.pin === 1 ? ['R.R', 'RRR', '.r.'] : ['.Y.', 'YOY', '.a.']]], 0, 0);
  if (a.pose === 1) stamp(img, [[7, 17, ['ss..ss', 'Ss..sS', '.SSSS.'].map(r => r.replace(/[sS]/g, k => look[k]))]], 0, 0);
  if (a.pose === 2) stamp(img, [[6, 19, ['TTTTtttt', 'ttttTTTT'].map(r => r.replace(/[Tt]/g, k => look[k]))]], 0, 0);
  return img;
}

/**
 * A hero sat at the fire, outlined. 'front' faces us; 'quarter' is turned to the right, toward a fire on that side
 * (mirror it for the other side of the fire). `blink` shuts the eyes.
 */
export function campHero(index: number | HeroLook, view: CampView, face: Face = 'neutral', blink = false, scarf = false): Img {
  const fig = figure(index, view, face, blink, scarf);
  return outline(over(blank(fig.w + 2, fig.h + 2), fig, 1, 1));
}

/** A hero's head and shoulders from the front, outlined: the picture on their nameplate. */
export function campPortrait(index: number | HeroLook, face: Face = 'neutral', scarf = false): Img {
  const fig = figure(index, 'front', face, false, scarf);
  const h = HEAD_H + 4;
  const img = blank(fig.w + 2, h + 1);
  for (let y = 0; y < h; y++) for (let x = 0; x < fig.w; x++) set(img, x + 1, y + 1, get(fig, x, y));
  const out = outline(img);
  // the picture is cut off at the chest: no outline along the cut
  return out;
}

/** A forked branch beside the packs, with the quiver slung from a leather loop. */
export function dryingRack(bow: boolean, wet: boolean): Img {
  let rack = blank(57, 36);
  for (const x of [5, 51]) {
    line(rack, x, 5, x - 2, 34, 'B');
    line(rack, x + 1, 4, x - 1, 33, 'e');
    line(rack, x, 9, x - 4, 4, 'e');
  }
  line(rack, 1, 6, 55, 3, 'B');
  line(rack, 2, 5, 55, 2, 'd');
  if (bow) {
    for (const x of [11, 25]) line(rack, x, 4, x, 10, 'D');
    const quiver = part('Quiver', `
      .R..R..R
      .DD.D.DD
      ..D.D.D.
      .sDDDDD.
      .DBBBBB.
      .eBeeeB.
      .eBbeeB.
      .eBbeeB.
      .eBbeeB.
      .eBbeeB.
      .eBbeeB.
      ..DDDD..
    `);
    rack = over(rack, quiver, 21, 10);
  }
  if (wet) {
    const shirt = part('Wet shirt', `
      ...DD.....DD...
      ..UUUnnnnuuU...
      .UccUuuuuUuuu..
      UUcUUUUUUUuuuu.
      UUUuUccUUUuuuu.
      uuu.uUccUUu.uu.
      ....uUccUUu....
      ....uUcUUuu....
      ....uUUUuuu....
      ....uUUUuuu....
      ....uUUUuuu....
      ....uuuuuuu....
    `);
    rack = over(rack, shirt, 32, 3);
  }
  return outline(rack);
}

export function supperBowl(empty: boolean): Img {
  return part('Supper bowl', `
    ..0000000..
    .0DDoYOOD0.
    0sDDDDDDDs0
    .0deeeebB0.
    ..0eebbB0..
    ...00000...
  `, empty ? { o: 'B', O: 'B', Y: 'e' } : {});
}

export const dressing = (): Img => part('Dressing', `
  ...55555..
  .55444555.
  5545554455
  .45555444.
  ..455544..
`);

// ---------------------------------------------------------------- seats

export type Trophy = 'helm' | 'bell' | 'lamp' | 'shield' | 'mirror';

/** Souvenirs earned by the whole save, drawn both in the hub and beside the packs. */
export function trophyArt(kind: Trophy): Img {
  if (kind === 'helm') return outline(runs('DentedHelm', 16, 16, [
    [[1, '5'], [14, '5']], [[1, '54'], [13, '45']], [[1, '554'], [6, '4444'], [12, '454']],
    [[2, '54'], [5, '454233'], [12, '44']], [[3, '4454423334']], [[4, '45443332']],
    [[4, '44444332']], [[3, '3O33OO33O2']], [[3, '32'], [7, '43'], [11, '22']],
    [[3, '32'], [7, '32'], [11, '22']], [[3, '2'], [12, '2']],
  ], 3));
  if (kind === 'bell') return outline(runs('SunkenBell', 16, 16, [
    [[7, 'OO']], [[6, 'O..a']], [[6, 'aOOa']], [[5, 'OYOOaa']], [[4, 'aOYOaaae']],
    [[4, 'aOYOaaae']], [[4, 'aaOlJlae']], [[4, 'aOYOOaae']], [[3, 'aOYOOaaaae']],
    [[2, 'aOYYOOOOaaae']], [[2, 'eaaaaaaaaaee']], [[7, 'Oa']], [[7, 'ae']],
  ], 1));
  if (kind === 'shield') return outline(runs('RivenShield', 16, 16, [
    [[3, '4555555554']], [[3, '5433w33345']], [[3, '543w333345']], [[3, '5433w33345']], [[3, '54OOcOOO45']],
    [[3, '5433c33345']], [[4, '543w3345']], [[4, '5433w345']], [[5, '54c345']], [[5, '543c45']], [[6, '5445']], [[7, '55']],
  ], 2));
  if (kind === 'mirror') return outline(runs('CrackedMirror', 16, 16, [
    [[5, 'aOOOOa']], [[4, 'Oôô0óóóO']], [[3, 'Oôwô0óóóóa']], [[3, 'Oôôó0óó0óa']], [[3, 'Oôóóó00óòa']],
    [[3, 'Oóó00ó0òòa']], [[3, 'a0óóóó0òòa']], [[4, 'aóóóò0òa']], [[5, 'aaaaaa']], [[7, 'Oa']], [[7, 'Oa']], [[7, 'Oa']], [[7, 'aa']],
  ], 1));
  return outline(runs('SoulLamp', 16, 16, [
    [[7, 'EE']], [[6, '9..9']], [[6, '8..8']], [[5, '9E9987']], [[4, '89988877']],
    [[5, '7JlcJ7']], [[5, '7JccJ7']], [[5, '7lcwcl7']], [[5, '7lcwcl7']],
    [[5, '7JccJ7']], [[4, '89999887']], [[5, '877777']], [[4, '99888877']],
  ], 1));
}

/** A log lying across, to sit on: sawn at the left end, bark along it, its top catching the light. */
export function seatLog(w = 30): Img {
  const img = blank(w, 9);
  const bark = ['D', 'd', 'd', 'B', 'B', 'b', 'b'];
  for (let x = 1; x < w - 1; x++) {
    const end = x === 1 || x === w - 2;
    for (let y = end ? 2 : 1; y <= (end ? 6 : 7); y++) set(img, x, y, bark[y - 1]);
    if (x % 7 === 4) {
      set(img, x, 3, 'e');
      set(img, x + 1, 4, 'b');
    }
    if (x % 11 === 8) set(img, x, 2, 'D');
  }
  // the sawn end: pale wood with a ring in it
  for (let y = 2; y <= 6; y++) {
    set(img, 1, y, 'd');
    set(img, 2, y, 'D');
    set(img, 3, y, y === 2 || y === 6 ? 'd' : 'D');
    set(img, 4, y, 'e');
  }
  set(img, 2, 4, 'd');
  return outline(img);
}

const STUMP = `
..DDDDDDDD..
.DDddddddDD.
DDdDDDDDDdDD
DDdDDddDDdDD
eDDddddddDDb
BeDDDDDDDDbb
BBeBBBBbBbbb
BBeBBeBbBbbb
.BeBBBBbBbb.
`;
/** A sawn round of trunk, to sit on. */
export const seatStump = (): Img => outline(part('Stump', STUMP));

// ---------------------------------------------------------------- the hearth

/** How big the camp's hearth is against the small fire of the menus. */
export const HEARTH = 1.35;
const LOG_LEN = Math.round(20 * HEARTH);
/** The crossed logs' picture: its size, and how far above its bottom row the logs cross. */
export const LOGS = { w: LOG_LEN + 12, h: Math.floor(LOG_LEN / 3) + 8, cross: Math.floor(LOG_LEN / 6) + 4 };

/** Two logs crossed in a low X, charred where the fire sits on them. LOGS.w wide and LOGS.h high, standing on its bottom row. */
export function hearthLogs(): Img {
  const one = (rising: boolean): Img => {
    const img = blank(LOGS.w, LOGS.h);
    for (let i = 0; i < LOG_LEN; i++) {
      const x = rising ? 6 + i : LOGS.w - 7 - i;
      const y = LOGS.h - 7 - Math.floor(i / 3);
      const burnt = Math.abs(i - (LOG_LEN - 1) / 2) < LOG_LEN * 0.16;
      const sawn = i === LOG_LEN - 1;
      set(img, x, y, sawn ? 'D' : burnt ? 'B' : 'd');
      set(img, x, y + 1, sawn ? 'D' : burnt ? 'b' : 'e');
      set(img, x, y + 2, sawn ? 'd' : burnt ? 'b' : 'B');
      set(img, x, y + 3, burnt ? '1' : 'b');
    }
    return outline(img);
  };
  return over(one(false), one(true));
}

const STONES = [
  ['.443.', '44332', '43322'],
  ['.44.', '4432', '3322'],
  ['.443.', '44432', '.3322'],
  ['44.', '432', '322'],
];

/** How far the ring of stones reaches from the middle of the fire, across and toward us. */
export const RING = { rx: 25, ry: 8, w: 62, h: 26 };

/**
 * The ring of stones round the fire, seen from above and in front, in two pictures of RING.w by RING.h: the stones
 * behind the fire, with the bed of ash inside the ring, and the stones in front of it. The middle of the ring is
 * the middle of each picture.
 */
export function hearthRing(): { back: Img; front: Img } {
  const cx = RING.w / 2;
  const cy = RING.h / 2;
  let back = blank(RING.w, RING.h);
  const rand = rng(77);
  // the bed: ash and char, flecked
  for (let y = 0; y < RING.h; y++) {
    for (let x = 0; x < RING.w; x++) {
      const dx = (x - cx + 0.5) / (RING.rx - 2);
      const dy = (y - cy + 0.5) / (RING.ry - 1);
      if (dx * dx + dy * dy < 1) set(back, x, y, rand() < 0.14 ? '2' : rand() < 0.2 ? 'b' : '1');
    }
  }
  let front = blank(RING.w, RING.h);
  const n = 15;
  const stones: { x: number; y: number; img: Img }[] = [];
  for (let i = 0; i < n; i++) {
    const a = ((i + 0.5) / n) * Math.PI * 2;
    const rows = STONES[i % STONES.length];
    const img = outline(over(blank(rows[0].length + 2, rows.length + 2), part('Stone', rows.join('\n')), 1, 1));
    stones.push({ x: Math.round(cx + Math.cos(a) * RING.rx - img.w / 2), y: Math.round(cy + Math.sin(a) * RING.ry - img.h / 2), img });
  }
  // from the back of the ring to the front, so each stone overlaps the one behind it
  stones.sort((p, q) => p.y - q.y);
  for (const s of stones) {
    if (s.y + s.img.h / 2 < cy + 1) back = over(back, s.img, s.x, s.y);
    else front = over(front, s.img, s.x, s.y);
  }
  return { back, front };
}

const POT = `
....11111111....
...1........1...
..1..........1..
.33333333333333.
3dOeddOddeOdded3
.43333333333332.
.32222222222221.
.32222222222221.
.32222222222221.
..322222222211..
...2222222211...
`;
/** A cook pot on its bail, full of stew. */
export const cookPot = (): Img => outline(over(blank(18, 13), part('CookPot', POT), 1, 1));

// ---------------------------------------------------------------- the party's packs

const PACK = `
...nnuUUUUUUun....
..nuUUuuuuuuUun...
..nuuuuuuuuuuun...
...nnnnnnnnnnn....
..dDDDDDDDDDDDd...
.dDddddddddddDDd..
.dddddddddddddddB.
.ddddd4OO4dddddBB.
.dBdddd44dddddBBB.
.dBddddddddddBBBB.
.dBBddddddddBBBBB.
.dBBBddddddBBBBBb.
.BBBBBBBBBBBBBBbb.
.BBBBBBBBBBBBBbbb.
..bbbbbbbbbbbbbb..
`;
/** The party's packs in a heap: a pack with a bedroll on it, a shield and a sword leant against it, a sack. */
export function packPile(): Img {
  let img = blank(44, 26);
  // the sword, behind everything: point up, leaning
  const sword = blank(12, 22);
  line(sword, 8, 1, 4, 15, '5');
  line(sword, 9, 2, 5, 15, '4');
  line(sword, 1, 14, 8, 17, 'O');
  line(sword, 3, 17, 2, 20, 'B');
  img = over(img, outline(sword), 29, 0);
  const shield = blank(16, 16);
  ellipse(shield, 7.5, 7.5, 6.5, 6.5, '3');
  ellipse(shield, 7.5, 7.5, 5, 5, 'd');
  ellipse(shield, 6.5, 6.5, 3.2, 3.2, 'D');
  line(shield, 3, 8, 12, 8, 'R');
  line(shield, 3, 7, 12, 7, 'R');
  ellipse(shield, 7.5, 7.5, 1.6, 1.6, '4');
  img = over(img, outline(shield), 26, 9);
  img = over(img, outline(over(blank(20, 17), part('Pack', PACK), 1, 1)), 9, 8);
  const sack = blank(14, 12);
  ellipse(sack, 6.5, 7, 5.5, 4, 'D');
  ellipse(sack, 7.5, 8, 4.5, 3, 'd');
  ellipse(sack, 5.5, 6, 3, 2, 'D');
  set(sack, 6, 2, 'D');
  set(sack, 7, 2, 'd');
  set(sack, 6, 3, 'e');
  set(sack, 7, 3, 'e');
  img = over(img, outline(sack), 0, 14);
  return img;
}

const LANTERN = `
..1..
.111.
1YYY1
1YwY1
1OYO1
.111.
`;
/** The merchant's lantern, lit. */
export const campLantern = (): Img => outline(over(blank(7, 8), part('CampLantern', LANTERN), 1, 1));

// ---------------------------------------------------------------- the cat

// A calico: white, with patches of amber and of dark. White shows against every kind of ground the camp has.
const CAT_SIT = `
.........!...B..
.........!D.B2..
.........Dd5e2..
........!a5w5e2.
........wG55G5/.
........555wk5/.
.........55w5/..
........D5w5/...
.......!Da55/...
......DaaD55w/..
.....5Da25w55/..
.....w5222w55//.
....55/22w555//.
.2..ww55//54/4/.
.^2.5//5/4/4/4/.
..2^22////......
`;

const CAT_CURL = `
..............!..B..
.............!D.B2..
.....w55555/.Dd5e22.
...w5!DaD55/da5w5e22
..w5!Daaa225/545545/
.w55Daaa2225/55wk55/
.55/55//2/55/55555/.
.///55555555/55///..
.2^25555/5555/4//...
..22^22255///5//....
`;

/**
 * The camp's cat, facing right: sat up and watching, or tucked up asleep with its tail round it. With `shut`, its eyes are closed: a blink,
 * or the look of a cat being stroked. Asleep, they are always shut.
 */
export function campCat(pose: 'sit' | 'curl', shut = false): Img {
  const src = pose === 'sit' ? CAT_SIT : CAT_CURL;
  const img = part(pose === 'sit' ? 'CatSit' : 'CatCurl', shut ? src.replaceAll('G', '4') : src);
  return outline(over(blank(img.w + 2, img.h + 2), img, 1, 1));
}

/** A small heart, for over the head of somebody who has been made happy. */
export const campHeart = (): Img => part('CampHeart', `
.R.R.
RkRRR
RRRRR
.RRR.
..R..
`);

// ---------------------------------------------------------------- the merchant and his camel

const MERCHANT = `
.....%%PPP&&p.....
...%%k%PPPPP&&p...
..%kk%PP&&PP&&pp..
..kk%PP&YOPPP&pp..
.%%P&&&OYRaPP&&pp.
.P&&%PPaOOaP&&ppp.
.!YYOOaOYYOOOOaaa.
..SSsssssssSSSSS..
..SsÀw0ssssw0ssS..
..SsÀ00sÀss00ssS..
..SÀÀsssSSssssSS..
...seBBbbBBBBbS...
...SBbBbrrBBbbS...
....BeBbBBbbBb....
...%%deBBbbBbp&...
..k%PP&BBbbP&&pp..
.k%%P&POYYO&PP&&p.
.%%&pPPYOaOPP&p&p.
.%P&p&PPOaP&&&p&p.
.ÀspP&PPOaP&&&psS.
..&%%P&PYO&&&P&p..
..%%PP&POa&P&&pp..
..%PP&&POa&P&&pp..
..%P&&P&YO&P&&pp..
.%%P&&P&YO&P&&&pp.
.%PP&&P&YO&P&&&pp.
.PP&&&P&Oa&P&&ppp.
.&ppp&p;aa;&ppp@p.
...eBb......BBb...
`;
/** The merchant, stood facing us: turban, beard and a long robe with a gold stripe. */
export const campMerchant = (): Img => outline(over(blank(20, 31), part('CampMerchant', MERCHANT), 1, 1));

/** The merchant's camel, lying down and facing left, with a blanket over its hump and his goods tied on. */
export function campCamel(): Img {
  const img = blank(50, 34);
  const hide = (x: number, y: number): boolean => 'dDe'.includes(get(img, x, y));
  // tail, behind the body
  line(img, 44, 17, 46, 24, 'e');
  set(img, 46, 25, 'b');
  set(img, 47, 25, 'b');
  // body, hump, neck and head
  ellipse(img, 29, 21, 15, 7, 'd');
  ellipse(img, 30, 13, 8, 6, 'd');
  for (let i = 0; i <= 10; i++) {
    const t = i / 10;
    ellipse(img, 15 - 6 * t + 2.5 * Math.sin(t * Math.PI), 20 - 12 * t, 3.2 - t, 3, 'd');
  }
  ellipse(img, 8, 6, 4, 3, 'd');
  ellipse(img, 4.5, 7.5, 3, 2.2, 'd');
  // folded legs
  ellipse(img, 19, 28, 5, 2.4, 'd');
  ellipse(img, 39, 28, 6, 2.4, 'd');
  // light from above, shade underneath
  const src = { ...img, px: img.px.slice() };
  for (let y = 0; y < img.h; y++) {
    for (let x = 0; x < img.w; x++) {
      if (get(src, x, y) !== 'd') continue;
      if (get(src, x - 1, y - 1) === '.' && get(src, x, y - 1) === '.') set(img, x, y, '!');
      else if (get(src, x, y - 1) === '.' || get(src, x, y - 2) === '.') set(img, x, y, 'D');
      else if (get(src, x, y + 1) === '.') set(img, x, y, 'B');
      else if (get(src, x, y + 2) === '.' || y > 24) set(img, x, y, 'e');
    }
  }
  // the line of the folded legs against the belly
  line(img, 15, 26, 23, 26, 'B');
  line(img, 34, 26, 44, 26, 'B');
  // face: ear, eye, nostril, mouth
  set(img, 11, 3, 'e');
  set(img, 12, 3, 'e');
  set(img, 11, 4, 'd');
  set(img, 7, 5, '0');
  set(img, 7, 6, '0');
  set(img, 2, 7, 'b');
  line(img, 2, 9, 5, 9, 'e');
  // the blanket over the hump
  for (let y = 5; y <= 20; y++) {
    for (let x = 23; x <= 37; x++) {
      if (!hide(x, y)) continue;
      const trim = y >= 19 || x === 26 || x === 34;
      const fold = y === 20 || x >= 34 || x === 23;
      const gold = fold ? 'a' : x === 26 || x < 25 ? 'Y' : 'O';
      const red = fold ? 'r' : (x + y) % 6 === 0 ? 'o' : 'R';
      set(img, x, y, trim ? gold : red);
    }
  }
  for (let x = 24; x <= 36; x += 2) if (hide(x, 21)) set(img, x, 21, 'O');
  // goods tied on top: a rolled carpet and a bundle
  for (let x = 25; x <= 35; x++) {
    set(img, x, 5, x % 4 === 1 ? 'q' : '%');
    set(img, x, 6, x % 4 === 1 ? 'm' : '&');
  }
  set(img, 24, 5, 'k');
  set(img, 24, 6, 'P');
  ellipse(img, 38, 12, 3, 3, 'B');
  line(img, 37, 10, 39, 10, 'd');
  line(img, 36, 11, 37, 11, 'D');
  line(img, 36, 14, 40, 14, 'b');
  return outline(img);
}

// ---------------------------------------------------------------- what stands round the clearing

/** The colours of a trunk from its lit edge to its dark one, and of what hangs on it. */
export interface Bark {
  ramp: [string, string, string, string];
  moss?: string;
}
export const BARK: Record<'forest' | 'swamp' | 'graveyard', Bark> = {
  forest: { ramp: ['e', 'B', 'b', '0'] },
  swamp: { ramp: ['L', 'M', 'N', '0'], moss: 'X' },
  graveyard: { ramp: ['3', '2', '1', '0'] },
};

/**
 * A big trunk, cut off by the top of the picture: `w` wide and `h` high, flaring into roots at the foot. Close to,
 * a tree is mostly trunk; its leaves are out of sight overhead.
 */
export function bigTrunk(w: number, h: number, bark: Bark, seed: number): Img {
  const img = blank(w + 8, h);
  const rand = rng(seed);
  const [lit, mid, dark] = bark.ramp;
  for (let y = 0; y < h; y++) {
    // the roots: the foot of the trunk widens over its last few rows
    const flare = Math.max(0, 5 - (h - 1 - y));
    const grow = Math.round((flare * flare) / 7);
    const x0 = 4 - grow;
    const x1 = 4 + w - 1 + grow;
    for (let x = x0; x <= x1; x++) {
      const t = (x - x0) / Math.max(1, x1 - x0);
      set(img, x, y, t < 0.22 ? dark : t > 0.8 ? dark : t > 0.55 ? mid : t < 0.36 ? mid : lit);
    }
  }
  // furrows in the bark
  for (let i = 0; i < (w * h) / 26; i++) {
    const x = 5 + Math.floor(rand() * (w - 2));
    const y = Math.floor(rand() * (h - 8));
    const len = 3 + Math.floor(rand() * 6);
    for (let k = 0; k < len; k++) if (get(img, x, y + k) !== '.') set(img, x, y + k, dark);
  }
  if (bark.moss) {
    for (let i = 0; i < w; i++) {
      const x = 4 + Math.floor(rand() * w);
      const y = Math.floor(rand() * (h * 0.6));
      const len = 2 + Math.floor(rand() * 5);
      for (let k = 0; k < len; k++) if (get(img, x, y + k) !== '.') set(img, x, y + k, bark.moss);
    }
  }
  return img;
}

/** Iron railings with spear points, `w` wide: a graveyard's edge. */
export function railings(w: number): Img {
  const img = blank(w, 26);
  for (let x = 0; x < w; x++) {
    set(img, x, 9, '2');
    set(img, x, 10, '1');
    set(img, x, 21, '2');
    set(img, x, 22, '1');
    if (x % 6 === 3) {
      for (let y = 3; y < 26; y++) set(img, x, y, '2');
      for (let y = 3; y < 26; y++) set(img, x + 1, y, '1');
      set(img, x, 2, '3');
      set(img, x, 1, '3');
      set(img, x - 1, 3, '2');
      set(img, x + 2, 3, '1');
    }
  }
  return img;
}
