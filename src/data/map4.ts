// Map 4: Stormwatch Pass, a mountain pass into the fortress that shuts it. Eight sections, seven campfires and
// the first full Boss.
// What is new here: wind that comes over the ledges in gusts and walks whoever stands in it off the edge, watchmen
// whose shields turn every blow from in front, storm-callers who bring lightning down where a hero stood, gargoyles
// that wait as statues, and a drawbridge that a winch lowers for good. Drops are pits: the chasm under the ledges, the
// moat, and the fall on either side of the wall-walk.
// As on the first three maps, b.spawn places a monster on every tier and b.extra adds to the packs from a tier up; the
// harpy roost and the arms rack are generators, so on tier 1 one of what they turn out stands in their place. Each
// tier has its own secrets: the shared layout is built the same way for every tier, and what differs is added or
// sealed at the end.
import { O, T } from '../art/manifest';
import { MapBuilder, SOLID_TILES, type MapDef, type Zone } from '../world/mapdef';

const W = 200;
const H = 120;

/** The wall-walk: the top of the curtain wall, open to the sky, with the drop on either hand. */
const WALK = { x0: 132, y0: 34, x1: 172, y1: 72 };

const zone = (x: number, y: number): Zone => {
  if (x >= WALK.x0 && x <= WALK.x1 && y >= WALK.y0 && y <= WALK.y1) return 'pass';
  return x >= 110 || (y >= 104 && x >= 84) ? 'fortress' : 'pass';
};

/** The Warden's hall, the drops down its two long sides, and the pillars that stand in it: shelter from his gale. */
const ARENA = { x0: 165, y0: 89, x1: 194, y1: 114 };
const PILLARS: [number, number][] = [[171, 94], [187, 94], [171, 108], [187, 108]];

/** Old snow lying in the hollows of the pass: centre and reach, in tiles. It only ever lies on bare scree. */
const SNOW: [number, number, number, number][] = [
  [11, 109, 2.2, 1.4],
  [29, 81.5, 3, 1.6],
  [21, 88, 2, 1.3],
  [34, 56, 2, 1.2],
  [29, 43, 2.4, 1.4],
  [41, 18, 2.4, 1.5],
  [51, 25, 2.2, 1.4],
  [64, 24.5, 2, 1.2],
  [84, 19.5, 2.2, 1.3],
  [81, 39, 1.8, 1.2],
  [103, 56.5, 2.2, 1.2],
  [71, 61, 3, 2],
  [81, 67, 2.6, 1.5],
  [78, 56.5, 2.4, 1.2],
  [60, 43, 2.2, 1.3],
  [73, 85.5, 2.2, 1.3],
  [91, 93.5, 2.4, 1.3],
  [103, 91, 1.8, 1.2],
];

export function buildMap4(tier = 1): MapDef {
  const b = new MapBuilder(W, H, zone, 20261219);
  const t1 = tier === 1;
  /** Flagstones laid where the builder would lay scree: the watchtower floor and the top of the wall. */
  const flags = (x0: number, y0: number, x1: number, y1: number) => {
    for (let y = y0; y <= y1; y++)
      for (let x = x0; x <= x1; x++) {
        const r = ((Math.imul(x, 73856093) ^ Math.imul(y, 19349663)) >>> 0) % 100;
        b.set(x, y, r < 82 ? T.FortFloor : r < 91 ? T.FortFloor2 : T.FortFloor3);
      }
  };
  /** Makes sure there is ground to stand something on, at the ragged edge of a clearing. */
  const on = (x: number, y: number) => {
    if (SOLID_TILES.has(b.get(x, y))) b.set(x, y);
  };
  const cairn = (x: number, y: number) => {
    on(x, y);
    b.decor(O.Cairn, x, y, true);
  };
  /** Wind over a ledge. It blows the way `dir` says: 0 south, 1 west, 2 north, 3 east. */
  const gust = (x: number, y: number, w: number, h: number, dir: number, phase: number) => b.obj('gust', x, y, { w, h, dir, phase });

  // ---------- Section 1: the foothills ----------
  b.section(0);
  b.blob(14, 107, 6, 5);
  b.checkpoints[0] = { x: 12, y: 108 };
  b.obj('sign', 10, 105, { text: 'STORMWATCH PASS. The road climbs to the fortress that shuts it. On the ledges the wind comes in gusts: watch the air, and do not stand idle beside a drop.' });
  b.obj('npc', 17, 105, {
    name: 'Shepherd',
    sprite: 6,
    lines: [
      'Going up? Then tie your hat on. The wind on the ledges comes in gusts, and you can see each one gathering: thin streaks in the air, running the way it means to blow.',
      'Stand idle in a gust and it walks you off the edge. Lean into it, or wait and cross between breaths.',
      'My rams went wild up there. One will put its head down and send you sprawling, and a ram never cares what is behind you.',
      "The fort's watchmen carry shields as tall as doors. Nothing I ever saw got past one from the front. Wait for the man to swing, and answer while his arm is out. Or hit him with something heavy.",
      'And when the ground hums and a ring shows on the rock, be somewhere else. The storm-callers bring the sky down on where you were standing.',
    ],
  });
  cairn(18, 109);
  b.set(9, 109, T.CragPine);
  b.set(19, 104, T.CragPine);
  on(19, 105);
  b.path([[14, 107], [15, 96], [22, 88]], 3);
  b.spawn(15, 97, 'ram');
  b.spawn(18, 92, 'harpy', 'ram');
  // the high pasture
  b.blob(27, 85, 9, 6);
  b.set(27, 83, T.Tor);
  b.set(22, 84, T.Tor);
  b.set(34, 87, T.CragPine);
  b.obj('chest', 20, 86, { loot: 'weapon' });
  b.obj('pot', 32, 88);
  b.obj('pot', 23, 89);
  b.spawn(24, 84, 'ram');
  b.spawn(30, 86, 'ram');
  b.spawn(31, 82, 'ram', 'harpy');
  b.spawn(23, 81, 'harpy');
  b.extra(2, 27, 88, 'ram');
  b.extra(3, 33, 84, 'harpy');
  b.path([[27, 85], [34, 77], [38, 69], [36, 60]], 3);
  b.spawn(35, 75, 'ram', 'harpy');
  b.spawn(37, 66, 'harpy');
  b.extra(2, 36, 71, 'ram');
  // secret (tier 1): the shepherds' cache, in the rock east of the track, behind a cracked wall
  b.rect(38, 72, 40, 72);
  b.set(41, 72, T.CragCracked);
  b.rect(42, 70, 48, 74);
  if (t1) {
    b.obj('pedestal', 45, 71, { item: 'crampons', secret: 'g1' });
    b.obj('chest', 43, 71, { loot: 'good' });
    b.obj('pot', 47, 71);
    b.obj('pot', 47, 73);
    b.obj('secret', 42, 70, { secret: 'g1', w: 7, h: 5 });
  }
  b.blob(36, 58, 5, 4);
  b.campfire(1, 36, 58);

  // ---------- Section 2: the goat track ----------
  b.section(1);
  b.path([[36, 58], [44, 50], [40, 42], [47, 34], [45, 27]], 3);
  b.spawn(42, 52, 'ram');
  b.spawn(42, 46, 'harpy');
  b.spawn(44, 38, 'ram', 'harpy');
  b.spawn(46, 30, 'ram');
  b.extra(2, 45, 36, 'harpy');
  // a shelf west of the track, where the harpies roost
  b.path([[41, 43], [33, 41]], 3);
  b.blob(31, 41, 5, 4);
  b.obj('chest', 28, 40, { loot: 'common' });
  b.spawn(32, 42, 'roost');
  b.spawn(30, 39, 'harpy');
  b.spawn(34, 43, 'harpy');
  b.extra(2, 29, 43, 'harpy');
  b.extra(3, 27, 41, 'harpy');
  // the outer picket: the first of the Warden's men, and a gate that wants a weight left on its plate
  b.blob(46, 22, 8, 6);
  b.set(45, 17, T.Tor);
  b.set(40, 20, T.CragPine);
  b.obj('sign', 41, 24, { text: 'THE OUTER PICKET. A watchman keeps his shield toward you, and it turns whatever comes at it. Strike while he swings, or when he reels. The gate east wants a weight left on its plate.' });
  b.obj('plate', 42, 19, { puzzle: 'picket' });
  b.obj('block', 48, 25, { puzzle: 'picket' });
  b.spawn(50, 21, 'watchman');
  b.spawn(51, 24, 'watchman');
  b.spawn(47, 19, 'ram', 'harpy');
  b.extra(2, 49, 18, 'stormcaller');
  b.extra(3, 44, 22, 'watchman');
  b.rect(53, 21, 63, 22);
  b.obj('gate', 57, 21, { puzzle: 'picket' });
  b.obj('gate', 57, 22, { puzzle: 'picket' });
  b.blob(66, 22, 4.5, 4);
  b.campfire(2, 66, 22, true);

  // ---------- Section 3: the windy ledges ----------
  b.section(2);
  b.obj('sign', 68, 20, { text: 'THE LEDGES. The wind crosses each one in its turn, and shows itself a breath before it blows. Wait it out, or walk into it. It takes the idle over the edge.' });
  b.rect(72, 12, 104, 45, T.Pit);
  b.rect(70, 21, 79, 23);
  gust(73, 21, 6, 3, 0, 0);
  b.rect(80, 18, 86, 25);
  b.spawn(83, 20, 'harpy');
  b.spawn(85, 24, 'harpy', 'ram');
  b.extra(2, 81, 23, 'harpy');
  // secret (tier 1): a ledge north of the first landing, across a gap for a dash
  b.rect(81, 13, 85, 15);
  if (t1) {
    b.obj('pedestal', 83, 14, { item: 'cloak', secret: 'g3' });
    b.obj('pot', 81, 13);
    b.obj('pot', 85, 13);
    b.obj('secret', 81, 13, { secret: 'g3', w: 5, h: 3 });
  }
  b.rect(82, 26, 84, 33);
  gust(82, 27, 3, 6, 3, 0.45);
  b.rect(79, 34, 88, 40);
  b.obj('pot', 79, 34);
  b.obj('pot', 79, 40);
  b.obj('chest', 88, 34, { loot: 'common' });
  b.spawn(81, 36, 'ram');
  b.spawn(86, 38, 'ram', 'harpy');
  b.spawn(83, 37, 'harpy');
  b.extra(3, 84, 39, 'ram');
  b.rect(89, 36, 99, 38);
  gust(90, 36, 4, 3, 2, 0.1);
  gust(95, 36, 4, 3, 0, 0.6);
  b.rect(100, 33, 104, 41);
  b.spawn(102, 35, 'harpy');
  b.spawn(103, 39, 'ram', 'harpy');
  b.spawn(100, 40, 'harpy', 'ram');
  b.extra(2, 101, 37, 'stormcaller');
  b.extra(3, 102, 40, 'harpy');
  b.rect(101, 42, 103, 50);
  gust(101, 42, 3, 4, 1, 0.3);
  b.blob(101, 54, 4.5, 3.5);
  b.campfire(3, 101, 54);

  // ---------- Section 4: the eyrie ----------
  b.section(3);
  b.path([[101, 54], [93, 59], [86, 60]], 3);
  b.spawn(94, 58, 'harpy');
  b.blob(77, 62, 11, 8);
  on(87, 62);
  b.obj('sign', 87, 62, { text: 'THE EYRIE. Break the roosts or the harpies never end. The postern south is locked: its key is kept on the spur to the north-west, by one who calls the storm.' });
  b.set(76, 63, T.Tor);
  b.set(80, 61, T.Tor);
  b.set(68, 58, T.CragPine);
  b.set(85, 66, T.CragPine);
  b.spawn(72, 58, 'roost');
  b.spawn(82, 66, 'roost');
  b.spawn(75, 60, 'harpy');
  b.spawn(79, 64, 'harpy');
  b.spawn(70, 64, 'harpy', 'ram');
  b.spawn(78, 57, 'stormcaller');
  b.spawn(84, 62, 'ram');
  b.extra(2, 74, 66, 'harpy');
  b.extra(2, 81, 59, 'stormcaller');
  b.extra(3, 77, 67, 'harpy');
  b.extra(3, 69, 60, 'stormcaller');
  b.obj('pot', 73, 68);
  b.obj('pot', 83, 57);
  // the spur, and the key
  b.path([[70, 58], [64, 52], [60, 46]], 3);
  b.spawn(65, 53, 'ram');
  b.blob(60, 44, 4, 3);
  b.obj('chest', 58, 43, { loot: 'key:red' });
  b.spawn(61, 44, 'stormcaller');
  b.spawn(61, 46, 'harpy');
  b.extra(2, 59, 45, 'harpy');
  cairn(62, 42);
  // the outwork: a wall of the fortress thrown across the pass, and the postern in it
  b.rect(73, 72, 83, 74, T.FortWall);
  b.rect(78, 69, 78, 74);
  b.rect(75, 75, 81, 77);
  b.obj('door', 78, 73, { key: 'red' });
  b.path([[78, 77], [76, 83]], 3);
  b.blob(76, 83, 5, 4);
  b.obj('npc', 79, 82, {
    name: 'Deserter',
    sprite: 7,
    lines: [
      'Do not look at me like that. I held that gate for eleven years. I only stopped when the Warden stopped being a man.',
      'The bridge is up. The winch for it is in the watchtower, north of the gate yard, and nobody left the tower empty.',
      'Mind the statues inside. Some of them are statues.',
      'The Warden? He calls the wind into his own hall, and the hall has no walls on its long sides. Get behind a pillar when it blows. Better: get behind him. He sets his shield to the wind and cannot turn until it drops.',
      'Break the shield and it gets worse before it gets better. What is under the armour has not been a soldier for a long time. It is mostly weather now.',
    ],
  });
  b.campfire(4, 76, 83, true);

  // ---------- Section 5: the gatehouse ----------
  b.section(4);
  b.path([[76, 83], [84, 88], [91, 92], [97, 92]], 3);
  b.spawn(85, 88, 'ram', 'watchman');
  b.blob(97, 92, 8, 4);
  b.rect(92, 95, 100, 97);
  b.obj('sign', 93, 96, { text: 'THE GATEHOUSE. The bridge is up. Its winch is in the watchtower behind you, and once down the bridge stays down. Cross between the gusts.' });
  b.spawn(93, 91, 'watchman');
  b.spawn(101, 93, 'watchman');
  b.spawn(103, 92, 'stormcaller');
  b.spawn(96, 90, 'harpy');
  b.spawn(98, 96, 'ram');
  b.extra(2, 90, 93, 'ram');
  b.extra(3, 99, 94, 'watchman');
  // the watchtower
  b.rect(94, 78, 104, 87, T.FortWall);
  flags(95, 80, 103, 85);
  flags(99, 86, 99, 87);
  b.rect(98, 88, 100, 88);
  b.obj('sconce', 97, 79, { frame: O.FSconce });
  b.obj('sconce', 101, 79, { frame: O.FSconce });
  b.obj('lever', 96, 81, { puzzle: 'winch' });
  b.decor(O.Suit, 95, 80, true);
  b.decor(O.Suit, 103, 80, true);
  b.obj('pot', 95, 85);
  b.obj('pot', 103, 85);
  b.spawn(101, 81, 'rack');
  b.spawn(98, 83, 'watchman');
  b.spawn(102, 84, 'watchman', 'stormcaller');
  b.extra(2, 96, 84, 'watchman');
  b.extra(3, 100, 82, 'stormcaller');
  // the moat, and the bridge over it
  b.rect(86, 98, 108, 103, T.Pit);
  for (let y = 98; y <= 103; y++) for (const x of [95, 96]) b.obj('bridge', x, y, { puzzle: 'winch' });
  gust(95, 98, 2, 6, 3, 0.2);
  b.rect(95, 104, 96, 105);
  b.rect(88, 106, 104, 113);
  b.obj('sconce', 92, 105, { frame: O.FSconce });
  b.obj('sconce', 99, 105, { frame: O.FSconce });
  b.decor(O.Suit, 88, 106, true);
  b.decor(O.Suit, 104, 106, true);
  b.decor(O.Banner, 90, 106, true);
  b.decor(O.Banner, 102, 106, true);
  b.obj('pot', 88, 113);
  b.obj('pot', 104, 113);
  b.spawn(91, 108, 'gargoyle');
  b.spawn(100, 108, 'gargoyle');
  b.spawn(96, 111, 'watchman');
  b.spawn(90, 112, 'watchman', 'stormcaller');
  b.spawn(99, 112, 'watchman', 'gargoyle');
  b.extra(2, 102, 112, 'watchman');
  b.extra(3, 93, 110, 'stormcaller');
  b.rect(105, 109, 113, 110);
  b.rect(114, 105, 124, 115);
  b.obj('pot', 114, 105);
  b.obj('pot', 124, 105);
  b.campfire(5, 119, 109);

  // ---------- Section 6: the barracks ----------
  b.section(5);
  b.obj('sign', 116, 107, { text: 'THE BARRACKS. The muster lever in the armoury lifts the north gate, and the counterweight is tired. Pull it and run.' });
  b.rect(118, 98, 120, 104);
  b.rect(112, 84, 128, 97);
  b.obj('sconce', 115, 83, { frame: O.FSconce });
  b.obj('sconce', 118, 83, { frame: O.FSconce });
  b.obj('sconce', 123, 83, { frame: O.FSconce });
  b.obj('sconce', 126, 83, t1 ? { frame: O.FSconceOdd, puzzle: 'crook' } : { frame: O.FSconce });
  b.decor(O.Suit, 112, 84, true);
  b.decor(O.Suit, 128, 84, true);
  b.decor(O.Banner, 116, 84, true);
  b.decor(O.Banner, 124, 84, true);
  b.obj('pot', 112, 97);
  b.obj('pot', 128, 97);
  b.spawn(114, 86, 'rack');
  b.spawn(126, 87, 'rack');
  b.spawn(117, 90, 'watchman');
  b.spawn(123, 92, 'watchman');
  b.spawn(120, 88, 'watchman', 'stormcaller');
  b.spawn(113, 95, 'gargoyle');
  b.extra(2, 125, 95, 'watchman');
  b.extra(3, 115, 93, 'stormcaller');
  b.extra(3, 121, 95, 'watchman');
  // secret (tier 1): the strongroom east of the hall, behind the crooked torch
  b.rect(130, 84, 137, 87);
  if (t1) {
    b.obj('hidden', 129, 86, { puzzle: 'crook' });
    b.obj('pedestal', 135, 85, { item: 'ground', secret: 'g2' });
    b.obj('chest', 132, 85, { loot: 'good' });
    b.obj('pot', 137, 84);
    b.obj('pot', 137, 87);
    b.obj('secret', 130, 84, { secret: 'g2', w: 8, h: 4 });
  }
  // the armoury, and the muster lever
  b.rect(129, 92, 138, 93);
  b.rect(139, 86, 150, 97);
  b.obj('lever', 149, 87, { puzzle: 'muster', timed: 12 });
  b.obj('chest', 140, 87, { loot: 'good' });
  b.decor(O.Suit, 143, 86, true);
  b.decor(O.Suit, 146, 86, true);
  b.obj('pot', 150, 97);
  b.spawn(143, 90, 'watchman');
  b.spawn(146, 94, 'watchman');
  b.spawn(148, 91, 'stormcaller');
  b.spawn(140, 96, 'gargoyle');
  b.spawn(149, 95, 'rack');
  b.extra(2, 144, 96, 'watchman');
  b.extra(3, 141, 89, 'stormcaller');
  // the murder passage
  b.rect(120, 70, 121, 83);
  b.obj('gate', 120, 82, { puzzle: 'muster' });
  b.obj('gate', 121, 82, { puzzle: 'muster' });
  b.obj('arrowtrap', 119, 72, { dir: 3, period: 1900, phase: 0, chance: 0.7 });
  b.obj('arrowtrap', 119, 75, { dir: 3, period: 1900, phase: 0.33, chance: 0.7 });
  b.obj('arrowtrap', 119, 78, { dir: 3, period: 1900, phase: 0.66, chance: 0.7 });
  b.obj('spikes', 120, 73, { period: 2100, phase: 0, chance: 0.7 });
  b.obj('spikes', 121, 76, { period: 2100, phase: 0.5, chance: 0.7 });
  b.obj('spikes', 120, 79, { period: 2100, phase: 0.25, chance: 0.7 });
  b.rect(115, 60, 127, 69);
  b.obj('pot', 115, 60);
  b.obj('pot', 115, 69);
  b.campfire(6, 121, 64, true);

  // ---------- Section 7: the wall-walk ----------
  b.section(6);
  b.obj('sign', 126, 62, { text: 'THE WALL-WALK. No roof and no rail, and the wind has the whole of it. What flies does not care. What stands up there throws lightning.' });
  b.rect(128, 63, 131, 65);
  b.rect(WALK.x0, WALK.y0, WALK.x1, WALK.y1, T.Pit);
  flags(132, 63, 141, 65);
  gust(134, 63, 6, 3, 0, 0);
  flags(142, 60, 149, 68);
  b.spawn(146, 64, 'watchman');
  b.spawn(147, 61, 'stormcaller');
  b.spawn(143, 67, 'harpy');
  b.spawn(148, 66, 'harpy');
  b.extra(2, 144, 62, 'watchman');
  b.obj('pot', 149, 68);
  flags(145, 49, 147, 59);
  gust(145, 50, 3, 4, 3, 0.3);
  gust(145, 55, 3, 4, 1, 0.8);
  flags(141, 42, 151, 48);
  b.spawn(142, 43, 'gargoyle');
  b.spawn(150, 43, 'gargoyle');
  b.spawn(146, 44, 'stormcaller');
  b.spawn(148, 47, 'harpy');
  b.extra(3, 143, 47, 'stormcaller');
  flags(152, 44, 161, 46);
  gust(153, 44, 4, 3, 2, 0.15);
  gust(157, 44, 4, 3, 0, 0.65);
  flags(162, 40, 170, 50);
  b.obj('chest', 170, 40, { loot: 'good' });
  b.obj('pot', 162, 40);
  b.spawn(165, 43, 'watchman');
  b.spawn(167, 47, 'watchman');
  b.spawn(169, 42, 'stormcaller');
  b.spawn(163, 49, 'roost');
  b.extra(2, 164, 47, 'harpy');
  b.extra(3, 168, 44, 'watchman');
  flags(165, 51, 167, 60);
  gust(165, 52, 3, 4, 1, 0.4);
  gust(165, 56, 3, 4, 3, 0.9);
  flags(162, 61, 170, 68);
  b.spawn(163, 62, 'gargoyle');
  b.spawn(166, 64, 'watchman');
  b.spawn(168, 66, 'harpy');
  b.spawn(165, 67, 'harpy', 'stormcaller');
  b.extra(2, 169, 62, 'gargoyle');
  flags(171, 63, 172, 65);
  b.rect(173, 63, 173, 65);
  b.rect(174, 58, 186, 70);
  b.obj('pot', 174, 58);
  b.obj('pot', 186, 58);
  b.campfire(7, 180, 63);

  // ---------- Section 8: the Warden's keep ----------
  b.section(7);
  b.obj('sign', 176, 60, { text: "THE KEEP. The Warden holds the hall below, as he has held the pass. His shield turns every blow from in front, and he is slow to bring it round. When the gale comes, the hall's pillars do not move." });
  b.rect(179, 71, 181, 75);
  b.rect(169, 76, 191, 84);
  b.obj('sconce', 171, 75, { frame: O.FSconce });
  b.obj('sconce', 175, 75, { frame: O.FSconce });
  b.obj('sconce', 185, 75, { frame: O.FSconce });
  b.obj('sconce', 189, 75, tier === 3 ? { frame: O.FSconceOdd, puzzle: 'bent' } : { frame: O.FSconce });
  b.decor(O.Banner, 173, 76, true);
  b.decor(O.Banner, 177, 76, true);
  b.decor(O.Banner, 183, 76, true);
  b.decor(O.Banner, 187, 76, true);
  b.decor(O.Suit, 169, 84, true);
  b.decor(O.Suit, 191, 84, true);
  b.obj('pot', 169, 76);
  b.obj('pot', 191, 76);
  b.spawn(174, 79, 'watchman');
  b.spawn(186, 81, 'watchman');
  b.spawn(180, 82, 'watchman', 'stormcaller');
  b.spawn(172, 83, 'stormcaller');
  b.spawn(171, 78, 'gargoyle');
  b.spawn(189, 78, 'gargoyle');
  b.spawn(190, 83, 'rack');
  b.extra(2, 177, 79, 'watchman');
  b.extra(2, 184, 78, 'stormcaller');
  b.extra(3, 182, 80, 'watchman');
  b.extra(3, 175, 82, 'gargoyle');
  b.rect(179, 85, 180, 88);
  b.obj('gate', 179, 86, { puzzle: 'boss' });
  b.obj('gate', 180, 86, { puzzle: 'boss' });
  b.rect(ARENA.x0, ARENA.y0, ARENA.x1, ARENA.y1);
  for (const [x, y] of PILLARS) b.rect(x, y, x + 1, y + 1, T.FortWall);
  // the hall's long sides stand open over the drop: the gale has somewhere to take the party
  b.rect(ARENA.x0, ARENA.y0 + 2, ARENA.x0 + 1, ARENA.y1 - 2, T.Pit);
  b.rect(ARENA.x1 - 1, ARENA.y0 + 2, ARENA.x1, ARENA.y1 - 2, T.Pit);
  for (const x of [168, 174, 185, 191]) b.obj('sconce', x, 88, { frame: O.FSconce });
  b.obj('pot', ARENA.x0, ARENA.y0);
  b.obj('pot', ARENA.x1, ARENA.y0);
  b.obj('pot', ARENA.x0, ARENA.y1);
  b.obj('pot', ARENA.x1, ARENA.y1);

  // tier 1's hiding places are solid rock, masonry or empty air on the higher tiers
  if (!t1) {
    b.rect(42, 70, 48, 74, T.CragWall);
    b.set(41, 72, T.CragWall);
    b.seal(39, 72, 40, 72);
    b.rect(81, 13, 85, 15, T.Pit);
    b.seal(130, 84, 137, 87);
  }
  if (tier === 2) veteranSecrets(b, flags);
  if (tier === 3) legendSecrets(b);

  // Old snow in the hollows, to look at. Laid when all else is placed: it takes only bare scree.
  for (const [cx, cy, rx, ry] of SNOW)
    for (let y = Math.floor(cy - ry); y <= Math.ceil(cy + ry); y++)
      for (let x = Math.floor(cx - rx); x <= Math.ceil(cx + rx); x++) {
        const t = b.get(x, y);
        if (((x - cx) / rx) ** 2 + ((y - cy) / ry) ** 2 <= 1 && (t === T.Scree || t === T.Scree2 || t === T.Scree3)) b.set(x, y, T.Snow);
      }

  b.finalize();
  return {
    id: 'map4',
    tier,
    number: 4,
    name: 'Stormwatch Pass',
    w: W,
    h: H,
    tiles: b.tiles,
    objects: b.objects,
    spawns: b.spawns,
    checkpoints: b.checkpoints,
    sectionNames: ['The Foothills', 'The Goat Track', 'The Windy Ledges', 'The Eyrie', 'The Gatehouse', 'The Barracks', 'The Wall-Walk', "The Warden's Keep"],
    boss: { type: 'warden', x: 180, y: 102, arena: { ...ARENA, y0: ARENA.y0 + 1 }, gate: 'boss', lit: true },
    secrets: SECRETS[tier - 1],
    clearUnlocks: CLEAR_UNLOCKS[tier - 1],
    indoor: b.indoorMask(),
    scale: { hp: 1.83, dmg: 2.15 },
    music: { outdoor: 'pass', indoor: 'fortress' },
    weather: [{ kind: 'storm', weight: 5 }, { kind: 'breeze', weight: 3 }, { kind: 'clear', weight: 2 }],
    grade: 'dusk',
    ambient: 0xcadbf9, // cool skylight over the painted shadows of the pass
    water: b.water,
  };
}

const SECRETS = [
  [
    { id: 'g1', name: "The shepherds' cache" },
    { id: 'g2', name: 'Behind the crooked torch' },
    { id: 'g3', name: 'Across the gap' },
  ],
  [
    { id: 'h1', name: 'The far turret' },
    { id: 'h2', name: 'The bricked-up cell' },
  ],
  [
    { id: 'k1', name: 'Behind the bent torch' },
    { id: 'k2', name: "The goat's leap" },
  ],
];

/** What the Warden's first defeat on each tier adds to the item pool. */
const CLEAR_UNLOCKS = [['halberd', 'maul'], ['mantle'], ['stormbreaker']];

/** Tier 2, Veteran: two hiding places that tier 1 does not have. */
function veteranSecrets(b: MapBuilder, flags: (x0: number, y0: number, x1: number, y1: number) => void): void {
  // h1: a turret north of the wall-walk's second tower, with its own little drawbridge. The winch stands on a
  // stump of wall out in the drop: only something thrown or shot reaches it.
  b.section(6);
  flags(143, 36, 149, 38);
  for (let y = 39; y <= 41; y++) for (const x of [146, 147]) b.obj('bridge', x, y, { puzzle: 'turret' });
  flags(154, 40, 154, 40);
  b.obj('lever', 154, 40, { puzzle: 'turret' });
  b.obj('pedestal', 146, 37, { item: 'stormrod', secret: 'h1' });
  b.obj('chest', 144, 37, { loot: 'good' });
  b.obj('pot', 149, 36);
  b.obj('secret', 143, 36, { secret: 'h1', w: 7, h: 3 });
  // h2: a cell bricked up in the south wall of the gatehouse
  b.section(4);
  b.set(96, 114, T.FortCracked);
  b.rect(93, 115, 99, 117);
  b.obj('pedestal', 96, 116, { prize: true, secret: 'h2' });
  b.obj('chest', 94, 116, { loot: 'rare' });
  b.obj('pot', 98, 115);
  b.obj('secret', 93, 115, { secret: 'h2', w: 7, h: 3 });
}

/** Tier 3, Legend: two more, in places of their own. */
function legendSecrets(b: MapBuilder): void {
  // k1: the bent torch on the north wall of the hall of banners opens a slab in its east wall
  b.section(7);
  b.rect(193, 78, 196, 82);
  b.obj('hidden', 192, 80, { puzzle: 'bent' });
  b.obj('pedestal', 195, 80, { item: 'stormeye', secret: 'k1' });
  b.obj('pot', 194, 78);
  b.obj('pot', 194, 82);
  b.obj('secret', 193, 78, { secret: 'k1', w: 4, h: 5 });
  // k2: a ledge south of the rams' landing, across a gap for a dash
  b.section(2);
  b.rect(81, 43, 86, 44);
  b.obj('pedestal', 85, 43, { prize: true, secret: 'k2' });
  b.obj('shrine', 82, 43);
  b.obj('chest', 86, 44, { loot: 'rare' });
  b.obj('secret', 81, 43, { secret: 'k2', w: 6, h: 2 });
}
