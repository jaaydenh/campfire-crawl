// Map 3: Hollow Graves, a graveyard into the crypt under it. Seven sections, six campfires, one mini-boss.
// What is new here: skeletons that lie in a heap and get up again unless the heap is struck, ghouls that wait in
// fresh graves, wraiths that come through the walls, and shades that nothing hurts outside soul light. Soul lamps
// give that light for a few seconds once lit; a puzzle's lamps must all burn at once. Open graves are pits.
// As on the first two maps, b.spawn places a monster on every tier and b.extra adds to the packs from a tier up; the
// restless grave and the spirit urn are generators, so on tier 1 one of what they hatch stands in their place. Each
// tier has its own secrets: the shared layout is built the same way for every tier, and what differs is added or
// sealed at the end.
import { O, T } from '../art/manifest';
import { MapBuilder, type MapDef, type Zone } from '../world/mapdef';

const W = 180;
const H = 120;

const zone = (x: number, y: number): Zone => ((y >= 60 && x >= 40) || (x >= 126 && y >= 46) ? 'crypt' : 'graveyard');

/** The Sexton's hall, and the four soul lamps that stand in it. */
const ARENA = { x0: 128, y0: 87, x1: 151, y1: 108 };
const HALL_LAMPS: [number, number][] = [[133, 91], [146, 91], [133, 104], [146, 104]];

/**
 * Where water stands: centre and reach, in tiles. Puddles on the sod first, then the pools of the crypt, some of
 * them at the foot of a soul lamp to show its flame.
 */
const STANDING_WATER: [number, number, number, number][] = [
  [10.5, 103.5, 1.8, 1.3],
  [17.5, 104, 1.5, 1.2],
  [16, 81, 2, 1.2],
  [29.5, 72.5, 2.2, 1.3],
  [23, 45.5, 1.5, 1.1],
  [41, 24, 2, 1.4],
  [52, 28.5, 2.5, 1.3],
  [47, 32, 2.2, 1.2],
  [40, 31.5, 2, 1],
  [70, 26.2, 2, 1],
  [101.5, 23, 2.5, 1.4],
  [139, 11.5, 2.2, 1.3],
  [146, 12, 1.5, 1],
  [136, 43.5, 1.3, 1.1],
  // the crypt
  [132.5, 55.5, 1.6, 1.2],
  [62, 67.6, 1.6, 1],
  [67.5, 71.5, 2.5, 1.4],
  [51, 73.5, 1.5, 1.2],
  [83, 70, 1.5, 1.2],
  [94.5, 74.5, 1.5, 1.2],
  [60, 108.2, 3, 1.1],
  [86, 100.5, 2.2, 1.2],
  [103.5, 100, 1.8, 1.3],
  [117, 98.4, 1.6, 1],
  [119.5, 102, 1.6, 1.1],
  [135, 72.5, 2.4, 1.3],
  [146, 75.3, 1.5, 0.9],
  [158, 66, 2, 1.3],
];

export function buildMap3(tier = 1): MapDef {
  const b = new MapBuilder(W, H, zone, 20261206);
  const t1 = tier === 1;
  /** A grave marker, or anything else of stone, on ground of its own. */
  const stone = (x: number, y: number, frame: O = O.Headstone) => {
    b.set(x, y);
    b.decor(frame, x, y, true);
  };

  // ---------- Section 1: the lych gate ----------
  b.section(0);
  b.blob(14, 104, 6, 5);
  b.rect(10, 96, 18, 99);
  b.rect(10, 97, 12, 97, T.Fence);
  b.rect(16, 97, 18, 97, T.Fence);
  b.checkpoints[0] = { x: 12, y: 105 };
  b.obj('sign', 10, 102, { text: 'HOLLOW GRAVES. The dead here do not lie easy. Bones that fall get up again, unless the heap is struck while it lies there.' });
  b.obj('npc', 17, 102, {
    name: 'Gravedigger',
    sprite: 4,
    lines: [
      'Evening. Mind where you step. Half of these I dug, and none of them stayed dug.',
      'Knock a skeleton down and it only lies there thinking it over. Break the heap before it gets up, or you will be doing it all again.',
      'A grave with the earth heaped fresh is not empty, and not asleep. Walk wide of it, or be ready.',
      'Down in the crypt there are things with no body to hit. Light one of the old soul lamps and fight them in its glow. The light does not last, mind.',
      'The Sexton has the key to the crypt door, up at his lodge in the north-east. He will not miss it. He is downstairs these days.',
    ],
  });
  stone(17, 106, O.Headstone2);
  stone(10, 107, O.Cross);
  b.path([[14, 104], [14, 90], [18, 80]], 3);
  b.spawn(14, 92, 'skeleton');
  // the old plot
  b.blob(19, 80, 8, 6);
  for (const [x, y, f] of [[14, 78, O.Headstone], [17, 78, O.Headstone2], [20, 78, O.Cross], [23, 78, O.Headstone], [14, 83, O.Headstone2], [17, 83, O.Cross], [23, 83, O.Tomb]] as [number, number, O][]) stone(x, y, f);
  b.obj('pot', 13, 81);
  b.obj('pot', 25, 79);
  b.spawn(17, 80, 'skeleton');
  b.spawn(21, 81, 'skeleton');
  b.spawn(20, 76, 'wraith');
  b.spawn(24, 81, 'skeleton', 'ghoul');
  b.extra(2, 19, 84, 'skeleton');
  b.extra(3, 22, 76, 'caller');
  // the ghouls' field, and the first grave that is not asleep
  b.path([[19, 80], [24, 74], [26, 71]], 3);
  b.blob(26, 71, 8, 5);
  b.obj('chest', 21, 70, { loot: 'weapon' });
  b.spawn(24, 71, 'ghoul');
  b.spawn(28, 73, 'skeleton');
  b.spawn(30, 70, 'ghoul', 'skeleton');
  b.spawn(22, 73, 'ghoul');
  b.extra(2, 27, 74, 'caller');
  b.extra(3, 31, 72, 'ghoul');
  // secret (tier 1): a mausoleum north of the field, with a cracked wall
  b.rect(27, 57, 35, 63, T.CryptWall);
  b.rect(28, 58, 34, 62, T.CryptFloor);
  b.set(31, 63, T.CryptCracked);
  b.rect(31, 64, 31, 68);
  if (t1) {
    b.obj('pedestal', 31, 59, { item: 'candle', secret: 'p1' });
    b.obj('chest', 29, 59, { loot: 'good' });
    b.obj('pot', 33, 59);
    b.obj('pot', 33, 61);
    b.obj('secret', 28, 58, { secret: 'p1', w: 7, h: 5 });
  }
  b.path([[26, 71], [22, 60], [20, 50], [20, 46]], 3);
  b.spawn(22, 61, 'skeleton', 'wraith');
  b.spawn(21, 54, 'ghoul');
  b.extra(2, 23, 57, 'skeleton');
  b.blob(20, 44, 5, 4);
  b.campfire(1, 20, 44);

  // ---------- Section 2: the paupers' field ----------
  b.section(1);
  b.path([[20, 44], [26, 36], [34, 28], [40, 25]], 3);
  b.spawn(27, 35, 'skeleton');
  b.spawn(33, 29, 'wraith', 'ghoul');
  b.blob(49, 24, 13, 10);
  b.rect(38, 17, 60, 31);
  b.obj('sign', 41, 22, { text: "THE PAUPERS' FIELD. The lever by the south hedge lifts the east gate, but not for long. Mind the open graves, and what sleeps in the closed ones." });
  // open graves, each with its marker at the head
  for (const [x, y, f] of [[44, 20, O.Headstone], [48, 26, O.Headstone2], [52, 19, O.Cross], [55, 25, O.Headstone], [58, 21, O.Headstone2]] as [number, number, O][]) {
    b.rect(x, y, x, y + 1, T.Pit);
    stone(x, y - 1, f);
  }
  b.rect(46, 30, 47, 30, T.Pit);
  b.obj('lever', 39, 30, { puzzle: 'paupers', timed: 9 });
  b.obj('chest', 59, 30, { loot: 'common' });
  b.obj('pot', 38, 17);
  b.obj('pot', 60, 17);
  b.spawn(46, 23, 'ghoul');
  b.spawn(51, 23, 'ghoul');
  b.spawn(56, 28, 'ghoul');
  b.spawn(42, 27, 'ghoul', 'skeleton');
  b.spawn(49, 21, 'skeleton');
  b.spawn(54, 22, 'skeleton');
  b.spawn(60, 25, 'skeleton', 'ghoul');
  b.spawn(57, 18, 'grave');
  b.extra(2, 47, 28, 'ghoul');
  b.extra(2, 53, 27, 'skeleton');
  b.extra(3, 59, 27, 'caller');
  b.extra(3, 45, 18, 'ghoul');
  // the plague pit, south of the field: a wide grave with a stump of ground in the middle (a tier 2 secret stands on it)
  b.rect(44, 33, 52, 42);
  b.rect(45, 36, 51, 41, T.Pit);
  b.set(48, 38);
  b.spawn(50, 34, 'skeleton', 'ghoul');
  // a mausoleum north of the field (that secret lies in it)
  b.rect(36, 5, 44, 11, T.CryptWall);
  // the hedge, and the gate in it
  b.rect(62, 15, 63, 33);
  b.rect(64, 10, 64, 38, T.Fence);
  b.rect(63, 24, 66, 25);
  b.obj('gate', 64, 24, { puzzle: 'paupers' });
  b.obj('gate', 64, 25, { puzzle: 'paupers' });
  b.blob(70, 24, 5, 4);
  b.campfire(2, 70, 24, true);

  // ---------- Section 3: the yew walk ----------
  b.section(2);
  b.path([[70, 24], [80, 22], [90, 26], [100, 23], [112, 26], [122, 24]], 3);
  stone(84, 20, O.Angel);
  stone(94, 28, O.Angel);
  b.spawn(79, 22, 'skeleton');
  b.spawn(86, 25, 'skeleton');
  b.spawn(89, 25, 'skeleton', 'ghoul');
  b.spawn(88, 27, 'caller');
  b.spawn(96, 24, 'ghoul');
  b.extra(2, 82, 23, 'ghoul');
  b.extra(3, 92, 25, 'caller');
  // the ruined chapel yard
  b.blob(104, 24, 7, 5);
  stone(102, 21, O.Tomb);
  stone(107, 21, O.Tomb);
  stone(99, 26, O.Cross);
  b.spawn(103, 23, 'skeleton');
  b.spawn(105, 27, 'skeleton');
  b.spawn(108, 23, 'caller');
  b.spawn(100, 24, 'ghoul');
  b.extra(2, 109, 26, 'skeleton');
  b.extra(2, 101, 22, 'ghoul');
  b.extra(3, 104, 28, 'ghoul');
  // secret (tier 1): a sepulchre north of the yard, opened by a stone left on a plate
  b.rect(100, 8, 108, 14, T.CryptWall);
  if (t1) {
    b.rect(101, 9, 107, 13, T.CryptFloor);
    b.rect(104, 15, 104, 19);
    b.obj('hidden', 104, 14, { puzzle: 'sepulchre' });
    b.obj('plate', 101, 27, { puzzle: 'sepulchre' });
    b.obj('block', 106, 25, { puzzle: 'sepulchre' });
    b.obj('pedestal', 104, 10, { item: 'ward', secret: 'p2' });
    b.obj('chest', 102, 10, { loot: 'good' });
    b.obj('pot', 106, 10);
    b.obj('pot', 106, 12);
    b.obj('secret', 101, 9, { secret: 'p2', w: 7, h: 5 });
  }
  // Leave a pause at the fork for the procession, even with a wraith.
  b.spawn(113, 26, 'ghoul', 'wraith');
  b.blob(122, 24, 4, 3);
  // north-east, the Sexton's lodge and the key
  b.path([[122, 24], [132, 17], [144, 13]], 2);
  b.spawn(133, 16, 'wraith');
  b.spawn(137, 15, 'ghoul');
  b.blob(150, 12, 7, 4);
  stone(152, 9, O.Angel);
  stone(155, 14, O.Cross);
  stone(147, 10, O.Headstone2);
  b.set(155, 10);
  b.obj('chest', 155, 10, { loot: 'key:red' });
  b.spawn(151, 12, 'caller');
  b.spawn(148, 12, 'skeleton');
  b.spawn(149, 14, 'skeleton');
  b.spawn(153, 13, 'ghoul');
  b.spawn(154, 11, 'grave');
  b.extra(2, 152, 14, 'caller');
  b.extra(3, 146, 13, 'skeleton');
  b.extra(3, 150, 10, 'ghoul');
  // south, the crypt door
  b.path([[122, 24], [128, 32], [136, 38], [136, 42]], 3);
  b.spawn(128, 31, 'skeleton');
  b.spawn(133, 36, 'skeleton', 'caller');
  b.rect(134, 41, 138, 45);
  b.rect(136, 46, 136, 49);
  b.obj('door', 136, 47, { key: 'red' });
  b.obj('sign', 134, 41, { text: 'Here the Sexton keeps what the ground gives up. (He keeps the key at his lodge, north-east.)' });
  b.decor(O.Angel, 138, 41, true);
  b.spawn(137, 44, 'ghoul');
  b.rect(130, 50, 142, 57);
  b.campfire(3, 136, 53);
  b.decor(O.Angel, 131, 51, true);
  b.decor(O.Angel, 141, 51, true);

  // ---------- Section 4: the undercroft ----------
  b.section(3);
  b.rect(136, 58, 137, 63);
  b.rect(126, 64, 148, 76);
  b.rect(132, 69, 133, 70, T.CryptWall);
  b.rect(141, 69, 142, 70, T.CryptWall);
  b.obj('sign', 134, 65, { text: "SOUL LAMPS. Their light does not last. What walks down here as a shadow can only be struck in it. The west gate opens when both of this hall's lamps burn at once." });
  b.obj('lamp', 128, 66, { puzzle: 'vigil', burn: 10 });
  b.obj('lamp', 146, 74, { puzzle: 'vigil', burn: 10 });
  b.spawn(130, 72, 'shade');
  b.spawn(144, 67, 'shade');
  b.spawn(138, 72, 'skeleton');
  b.spawn(133, 67, 'skeleton', 'wraith');
  b.spawn(140, 71, 'wraith');
  b.extra(2, 143, 73, 'shade');
  b.extra(3, 136, 74, 'skeleton');
  b.extra(3, 129, 69, 'wraith');
  b.decor(O.Skulls, 147, 65);
  b.decor(O.Bones, 127, 75);
  // east, the hall of shades: two lamps anyone may light, and a ledge across a wide drop
  b.rect(149, 68, 151, 69);
  b.rect(152, 62, 170, 76);
  b.rect(164, 62, 167, 76, T.Pit);
  b.obj('lamp', 155, 65);
  b.obj('lamp', 160, 73);
  b.obj('chest', 162, 63, { loot: 'good' });
  b.obj('pot', 152, 62);
  b.obj('pot', 152, 76);
  b.decor(O.Skulls, 158, 70);
  b.spawn(157, 68, 'shade');
  b.spawn(161, 70, 'shade');
  b.spawn(154, 73, 'shade', 'wraith');
  b.spawn(159, 64, 'wraith');
  b.extra(2, 162, 66, 'shade');
  b.extra(3, 156, 71, 'wraith');
  // west through the gate, a chamber where the walls are no protection
  b.rect(120, 69, 125, 70);
  b.obj('gate', 125, 69, { puzzle: 'vigil' });
  b.obj('gate', 125, 70, { puzzle: 'vigil' });
  b.rect(113, 65, 119, 74);
  b.obj('spikes', 116, 69, { period: 2200, phase: 0, chance: 0.6 });
  b.obj('spikes', 116, 70, { period: 2200, phase: 0.5, chance: 0.6 });
  b.spawn(115, 67, 'wraith');
  b.spawn(117, 72, 'wraith');
  b.spawn(114, 72, 'skeleton');
  b.spawn(118, 66, 'urn');
  b.extra(2, 116, 73, 'wraith');
  b.extra(3, 114, 66, 'skeleton');
  b.decor(O.Bones, 119, 74);
  // camp
  b.rect(111, 69, 112, 70);
  b.rect(102, 66, 110, 74);
  b.campfire(4, 106, 69, true);
  b.decor(O.Skulls, 103, 73);
  // shortcut back to the crypt door, opened from this side and kept open in later runs
  b.rect(131, 58, 131, 60);
  b.rect(108, 60, 131, 60);
  b.rect(108, 61, 108, 65);
  b.obj('gate', 131, 58, { puzzle: 'stair', meta: true });
  b.set(109, 62);
  b.obj('lever', 109, 62, { puzzle: 'stair', meta: true });

  // ---------- Section 5: the bone galleries ----------
  b.section(4);
  b.rect(98, 69, 101, 70);
  // the first gallery: three lanes between two drops, darts from the north wall
  b.rect(80, 62, 97, 78);
  b.rect(86, 66, 91, 68, T.Pit);
  b.rect(86, 72, 91, 74, T.Pit);
  b.obj('sign', 96, 67, { text: 'THE BONE GALLERIES. Darts from the north wall, spikes in the floor, and a long way down. The Sexton does not care for visitors.' });
  b.obj('arrowtrap', 84, 61, { dir: 0, period: 1900, phase: 0, chance: 0.7 });
  b.obj('arrowtrap', 89, 61, { dir: 0, period: 1900, phase: 0.33, chance: 0.7 });
  b.obj('arrowtrap', 94, 61, { dir: 0, period: 1900, phase: 0.66, chance: 0.7 });
  b.obj('spikes', 87, 70, { period: 2100, phase: 0, chance: 0.7 });
  b.obj('spikes', 90, 70, { period: 2100, phase: 0.5, chance: 0.7 });
  b.obj('spikes', 88, 76, { period: 2100, phase: 0.25, chance: 0.5 });
  b.obj('chest', 96, 78, { loot: 'common' });
  b.obj('pot', 80, 62);
  b.obj('pot', 97, 62);
  b.spawn(83, 64, 'skeleton');
  b.spawn(93, 64, 'skeleton');
  b.spawn(82, 70, 'caller');
  b.spawn(94, 76, 'skeleton');
  b.spawn(89, 77, 'wraith');
  b.spawn(95, 72, 'caller', 'wraith');
  b.extra(2, 85, 70, 'skeleton');
  b.extra(2, 92, 77, 'caller');
  b.extra(3, 83, 77, 'skeleton');
  b.extra(3, 96, 63, 'wraith');
  b.decor(O.Bones, 81, 78);
  // secret (tier 1): across a gap south of the gallery, for a dash
  b.set(84, 79, T.Pit);
  b.set(84, 80, T.Pit);
  b.rect(81, 81, 87, 84);
  if (t1) {
    b.obj('shrine', 82, 82);
    b.obj('pedestal', 86, 82, { item: 'locket', secret: 'p3' });
    b.obj('secret', 81, 81, { secret: 'p3', w: 7, h: 4 });
  }
  // the second gallery: four lamps round a block of tombs, and shades between them
  b.rect(78, 70, 79, 71);
  b.rect(58, 63, 77, 79);
  b.rect(66, 69, 69, 73, T.CryptWall);
  b.obj('sign', 76, 69, { text: 'Four lamps, one gate. They must all burn at once, and none of them burns for long.' });
  b.obj('lamp', 61, 66, { puzzle: 'fourlamps', burn: 13 });
  b.obj('lamp', 74, 66, { puzzle: 'fourlamps', burn: 13 });
  b.obj('lamp', 61, 76, { puzzle: 'fourlamps', burn: 13 });
  b.obj('lamp', 74, 76, { puzzle: 'fourlamps', burn: 13 });
  b.spawn(64, 71, 'shade');
  b.spawn(71, 71, 'shade');
  b.spawn(67, 66, 'skeleton');
  b.spawn(68, 76, 'skeleton');
  b.spawn(60, 71, 'caller');
  b.spawn(75, 72, 'wraith', 'skeleton');
  b.extra(2, 67, 77, 'shade');
  b.extra(2, 63, 64, 'skeleton');
  b.extra(3, 72, 64, 'caller');
  b.extra(3, 70, 78, 'wraith');
  b.decor(O.Skulls, 65, 74);
  b.decor(O.Bones, 72, 68);
  b.obj('pot', 58, 63);
  b.obj('pot', 58, 79);
  b.rect(54, 70, 57, 71);
  b.obj('gate', 56, 70, { puzzle: 'fourlamps' });
  b.obj('gate', 56, 71, { puzzle: 'fourlamps' });
  // camp
  b.rect(44, 66, 53, 75);
  b.campfire(5, 48, 70);
  b.decor(O.Angel, 45, 67, true);

  // ---------- Section 6: the charnel vault ----------
  b.section(5);
  b.rect(48, 76, 49, 85);
  b.obj('spikes', 48, 80, { period: 2000, phase: 0, chance: 0.6 });
  b.obj('spikes', 49, 82, { period: 2000, phase: 0.5, chance: 0.6 });
  b.obj('arrowtrap', 47, 78, { dir: 3, period: 2000, phase: 0.25, chance: 0.5 });
  // the catacomb: blocks of burial niches with narrow ways between, and no wall a wraith respects
  b.rect(44, 86, 71, 110);
  for (const px of [47, 52, 57, 62, 67]) for (const py of [89, 94, 99, 104]) b.rect(px, py, px + 2, py + 2, T.CryptWall);
  b.obj('sconce', 52, 85, { frame: O.CSconce });
  b.obj('sconce', 58, 85, tier === 3 ? { frame: O.CSconceOdd, puzzle: 'candle' } : { frame: O.CSconce });
  b.obj('sconce', 64, 85, { frame: O.CSconce });
  b.obj('lamp', 51, 98);
  b.obj('lamp', 61, 107);
  b.spawn(50, 92, 'wraith');
  b.spawn(60, 97, 'wraith');
  b.spawn(65, 103, 'wraith');
  b.spawn(55, 108, 'wraith', 'skeleton');
  b.spawn(45, 98, 'skeleton');
  b.spawn(61, 88, 'skeleton');
  b.spawn(70, 93, 'caller');
  b.spawn(54, 97, 'shade');
  b.spawn(64, 108, 'shade');
  b.spawn(56, 102, 'urn');
  b.extra(2, 46, 104, 'wraith');
  b.extra(2, 66, 88, 'skeleton');
  b.extra(3, 56, 93, 'shade');
  b.extra(3, 70, 108, 'caller');
  b.extra(3, 45, 88, 'urn');
  b.decor(O.Skulls, 46, 93);
  b.decor(O.Skulls, 60, 103);
  b.decor(O.Bones, 66, 98);
  b.obj('pot', 44, 86);
  b.obj('pot', 44, 110);
  b.obj('pot', 71, 110);
  // the hall of the three brothers: one lever opens the vault, the other two wake the dead
  b.rect(72, 97, 74, 98);
  b.rect(75, 90, 96, 106);
  b.obj('npc', 77, 95, {
    name: 'The Mourner',
    sprite: 5,
    lines: [
      'Three brothers lie in this hall. In death as in life, only one of them ever says a true thing.',
      'One lever opens the vault. The other two wake what sleeps under the floor. Read what each brother says before you put your hand to anything.',
      'The Sexton beyond wears the dark like a coat, and nothing bites on him while he has it on. He puts the lamps out himself. Light one again, and make him walk into it.',
      'And mind his scythe when he is close. He does not swing it at you. He swings it at everything.',
    ],
  });
  const liar = 'A liar\'s lever. The floor heaves, and the dead come up to answer it.';
  for (const x of [82, 86, 90]) b.decor(O.Tomb, x, 91, true);
  b.obj('sign', 81, 92, { text: 'HERE LIES CORWIN. "The way is not through my brother Aldous\'s lever."' });
  b.obj('lever', 82, 92, { puzzle: 'riddle', ambush: ['wraith', 'wraith', 'skeleton'], text: liar });
  b.obj('sign', 85, 92, { text: 'HERE LIES BRAN. "The way is not through my lever."' });
  b.obj('lever', 86, 92, { puzzle: 'riddle', ambush: ['skeleton', 'skeleton', 'ghoul'], text: liar });
  b.obj('sign', 89, 92, { text: 'HERE LIES ALDOUS. "The way is through my brother Bran\'s lever."' });
  b.obj('lever', 90, 92, { puzzle: 'riddle' });
  b.obj('lamp', 86, 99, { epilogue: true });
  b.spawn(92, 102, 'skeleton');
  b.spawn(79, 103, 'skeleton', 'wraith');
  b.spawn(94, 95, 'caller');
  b.extra(2, 86, 103, 'skeleton');
  b.extra(3, 90, 100, 'shade');
  b.decor(O.Angel, 75, 90, true);
  b.decor(O.Angel, 96, 90, true);
  b.decor(O.Skulls, 80, 105);
  b.obj('pot', 75, 106);
  b.obj('pot', 96, 106);
  b.rect(97, 97, 98, 98);
  b.obj('gate', 97, 97, { puzzle: 'riddle' });
  b.obj('gate', 97, 98, { puzzle: 'riddle' });
  b.rect(99, 93, 108, 102);
  b.campfire(6, 103, 97);

  // ---------- Section 7: the Sexton's hall ----------
  b.section(6);
  b.rect(109, 97, 111, 98);
  b.rect(112, 91, 123, 104);
  b.obj('lamp', 117, 97);
  b.spawn(115, 94, 'shade');
  b.spawn(120, 101, 'shade');
  b.spawn(114, 101, 'skeleton');
  b.spawn(121, 94, 'skeleton');
  b.spawn(119, 99, 'caller');
  b.extra(2, 116, 102, 'skeleton');
  b.extra(3, 119, 93, 'wraith');
  b.decor(O.Angel, 112, 104, true);
  b.decor(O.Angel, 123, 91, true);
  b.obj('pot', 112, 91);
  b.obj('pot', 123, 104);
  b.rect(124, 97, 127, 98);
  b.obj('gate', 126, 97, { puzzle: 'boss' });
  b.obj('gate', 126, 98, { puzzle: 'boss' });
  b.rect(ARENA.x0, ARENA.y0, ARENA.x1, ARENA.y1);
  for (const [x, y] of HALL_LAMPS) b.obj('lamp', x, y);
  b.obj('pot', 128, 87);
  b.obj('pot', 151, 87);
  b.obj('pot', 128, 108);
  b.obj('pot', 151, 108);
  b.decor(O.Skulls, 135, 100);
  b.decor(O.Skulls, 145, 94);
  b.decor(O.Bones, 139, 106);

  // tier 1's hiding places are solid on the higher tiers
  if (!t1) {
    b.rect(28, 58, 34, 62, T.CryptWall);
    b.set(31, 63, T.CryptWall);
    b.seal(31, 64, 31, 66);
    b.seal(81, 79, 87, 84);
  }
  if (tier === 2) veteranSecrets(b);
  if (tier === 3) legendSecrets(b);

  // Rain standing among the graves and seeps on the floor of the crypt, to look at. Laid when all else is placed:
  // they take only bare ground.
  for (const [x, y, rx, ry] of STANDING_WATER) b.pool(x, y, rx, ry);

  b.finalize();
  return {
    id: 'map3',
    tier,
    number: 3,
    name: 'Hollow Graves',
    w: W,
    h: H,
    tiles: b.tiles,
    objects: b.objects,
    spawns: b.spawns,
    checkpoints: b.checkpoints,
    sectionNames: ['The Lych Gate', "The Paupers' Field", 'The Yew Walk', 'The Undercroft', 'The Bone Galleries', 'The Charnel Vault', "The Sexton's Hall"],
    boss: { type: 'sexton', x: 141, y: 97, arena: { ...ARENA, x0: ARENA.x0 + 1 }, gate: 'boss', lit: true },
    secrets: SECRETS[tier - 1],
    clearUnlocks: CLEAR_UNLOCKS[tier - 1],
    indoor: b.indoorMask(),
    scale: { hp: 1.5, dmg: 1.67 },
    music: { outdoor: 'graveyard', indoor: 'crypt' },
    weather: [{ kind: 'fog', weight: 5 }, { kind: 'storm', weight: 3 }, { kind: 'clear', weight: 2 }],
    grade: 'night',
    ambient: 0xa3bde7, // cool moonlight over the already blue-green turf
    water: b.water,
  };
}

const SECRETS = [
  [
    { id: 'p1', name: 'The cracked mausoleum' },
    { id: 'p2', name: 'The sealed sepulchre' },
    { id: 'p3', name: 'Across the long drop' },
  ],
  [
    { id: 'q1', name: 'Two flames at once' },
    { id: 'q2', name: 'The plague pit' },
  ],
  [
    { id: 'r1', name: 'The lamp on the ledge' },
    { id: 'r2', name: 'Behind the crooked candle' },
  ],
];

/** What the Sexton's first defeat on each tier adds to the item pool. */
const CLEAR_UNLOCKS = [['spade', 'javelin'], ['sickle'], ['scythe']];

/** Tier 2, Veteran: two hiding places that tier 1 does not have. */
function veteranSecrets(b: MapBuilder): void {
  // q1: a lamp at each end of the first gallery, and neither burns long enough to stroll between them
  b.section(4);
  b.obj('lamp', 81, 63, { puzzle: 'patient', burn: 8 });
  b.obj('lamp', 96, 76, { puzzle: 'patient', burn: 8 });
  b.rect(90, 81, 96, 84);
  b.set(93, 80);
  b.obj('hidden', 93, 79, { puzzle: 'patient' });
  b.obj('pedestal', 93, 83, { item: 'bell', secret: 'q1' });
  b.obj('chest', 91, 82, { loot: 'good' });
  b.obj('pot', 96, 81);
  b.obj('pot', 96, 84);
  b.obj('secret', 90, 81, { secret: 'q1', w: 7, h: 4 });
  // q2: a lever on the stump in the plague pit. Only something thrown or shot reaches it; it opens the mausoleum north of the field.
  b.section(1);
  b.obj('lever', 48, 38, { puzzle: 'plague' });
  b.rect(37, 6, 43, 10, T.CryptFloor);
  b.rect(40, 12, 40, 16);
  b.obj('hidden', 40, 11, { puzzle: 'plague' });
  b.obj('pedestal', 40, 7, { prize: true, secret: 'q2' });
  b.obj('chest', 38, 7, { loot: 'rare' });
  b.obj('pot', 42, 7);
  b.obj('pot', 42, 9);
  b.obj('secret', 37, 6, { secret: 'q2', w: 7, h: 5 });
}

/** Tier 3, Legend: two more, in places of their own. */
function legendSecrets(b: MapBuilder): void {
  // r1: a cold lamp on the ledge across the hall of shades' drop. The drop is too wide to dash: only fire that
  // flies lights it (a fire bolt, a bomb). It opens the hall's north wall.
  b.section(3);
  b.obj('lamp', 169, 69, { puzzle: 'pyre' });
  b.rect(155, 56, 161, 59);
  b.set(158, 60);
  b.obj('hidden', 158, 61, { puzzle: 'pyre' });
  b.obj('pedestal', 158, 57, { item: 'palelantern', secret: 'r1' });
  b.obj('pot', 155, 56);
  b.obj('pot', 161, 56);
  b.obj('secret', 155, 56, { secret: 'r1', w: 7, h: 4 });
  // r2: the crooked candle on the catacomb's north wall opens a slab in its south wall
  b.section(5);
  b.rect(55, 113, 61, 116);
  b.set(58, 112);
  b.obj('hidden', 58, 111, { puzzle: 'candle' });
  b.obj('pedestal', 58, 115, { prize: true, secret: 'r2' });
  b.obj('shrine', 56, 114);
  b.obj('chest', 60, 114, { loot: 'rare' });
  b.obj('secret', 55, 113, { secret: 'r2', w: 7, h: 4 });
}
