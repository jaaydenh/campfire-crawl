// Map 5: The Scoured Waste, a desert burned to glass, and the mausoleum of black stone and mirrors at the end of
// its road. Eight sections, seven campfires and the Silvered Regent.
// What is new here: glass throws back whatever is shot at it, the party's shots and the monsters' alike. Sunbeams
// run from old lenses, burn what stands in them, and open the road when a mirror is turned to rest one on its seal.
// Looking-glasses let a hero's reflection out: it takes every step they take, mirrored, no blow touches it, and it
// goes wherever it is walked, off an edge or onto the plate that only its weight presses. Nothing here is dead:
// what walks the waste is glass, and breaks like it. And nothing here is met on another map or fights as anything
// on another map does: no bats, and no swing, lunge, swoop or arrow. See glassfolk.ts.
// As on the other maps, b.spawn places a monster on every tier and b.extra adds to the packs from a tier up; the
// scarab burrow and the kiln are generators, so on tier 1 one of what they turn out stands in their place. Each
// tier has its own secrets: the shared layout is built the same way for every tier, and what differs is added or
// sealed at the end.
import { O, T } from '../art/manifest';
import { MapBuilder, SOLID_TILES, type MapDef, type Zone } from '../world/mapdef';

const W = 200;
const H = 120;

/** Everything east of the mausoleum's front is under its roof. */
const zone = (x: number): Zone => (x >= 110 ? 'mausoleum' : 'waste');

/** The Regent's hall: a square of mirrors, and the four pillars that stand the same whichever way it is mirrored. */
const ARENA = { x0: 166, y0: 8, x1: 189, y1: 29 };
const PILLARS: [number, number][] = [[171, 12], [183, 12], [171, 24], [183, 24]];

/** Sand run to smooth glass in the hollows of the waste: centre and reach, in tiles. It only ever lies on bare grit. */
const GLAZE: [number, number, number, number][] = [
  [11, 18.5, 2.2, 1.3],
  [27, 19, 2.4, 1.4],
  [38, 18, 3, 1.6],
  [33, 13.5, 2, 1.2],
  [55, 20, 2, 1.3],
  [60, 34, 3, 1.6],
  [53, 38, 2.2, 1.3],
  [39, 42, 2, 1.3],
  [58, 53, 2.6, 1.5],
  [80, 55, 2, 1.2],
  [55, 70, 3, 1.6],
  [68, 76, 2.6, 1.5],
  [58, 80, 2.4, 1.3],
  [22, 78, 2, 1.3],
  [31, 93, 2.2, 1.3],
  [47, 112, 2.2, 1.2],
  [66, 100, 2.4, 1.3],
  [95, 101, 2.6, 1.4],
];

export function buildMap5(tier = 1): MapDef {
  const b = new MapBuilder(W, H, zone, 20261221);
  const t1 = tier === 1;
  /** Makes sure there is ground to stand something on, at the ragged edge of a clearing. */
  const on = (x: number, y: number) => {
    if (SOLID_TILES.has(b.get(x, y))) b.set(x, y);
  };
  const obelisk = (x: number, y: number) => {
    on(x, y);
    b.decor(O.Obelisk, x, y, true);
  };
  const lamp = (x: number, y: number) => b.obj('sconce', x, y, { frame: O.MSconce });
  /** A looking-glass. `dir` is the side its reflection steps out on: 0 south, 1 west, 2 north, 3 east. */
  const glass = (x: number, y: number, dir: number, flip: 'x' | 'y' | 'both') => b.obj('glass', x, y, { dir, flip });

  // ---------- Section 1: the glass road ----------
  b.section(0);
  b.blob(14, 16, 6, 5);
  b.checkpoints[0] = { x: 12, y: 17 };
  on(10, 14);
  b.obj('sign', 10, 14, { text: 'THE SCOURED WASTE. The old road runs east to the mausoleum. Everything here is glass, and glass throws back whatever is shot at it. Nothing that lives here fights the way anything else does: watch a thing before you strike it.' });
  on(17, 13);
  b.obj('npc', 17, 13, {
    name: 'Glass-seller',
    sprite: 8,
    lines: [
      'Buying? No. Nobody buys glass out here. I only pick it up, and the waste makes more.',
      'Mind where you shoot. A dune, a spire, the walls of the tomb: all of it sends a shot back off itself. A miss is not over until it has stopped. The beetles know it: they roll themselves up and come at you off the walls.',
      'The little heaps that walk never come at you. They walk round you, and shed, and what they shed cuts your feet. Break one before it has you ringed.',
      'Some carry a pane. Shoot the pane and you have shot yourself. And when it glints, look away: it flashes, and whoever was looking has their left for their right a while. One blow breaks it.',
      'The ones with a glass on a pipe gather the light and walk it after you, a spot on the ground. Do not stand to argue: keep moving, or get a dune between you. And keep out of the light. The old lenses still gather the sun, and what they gather burns. Turn the mirror, and the light goes somewhere else: that is how the old doors open.',
      'Past the flat stand the looking-glasses. Do not ask me what steps out of them. It looked like me.',
    ],
  });
  obelisk(18, 19);
  b.set(9, 18, T.Spire);
  b.set(19, 13, T.Spire);
  on(19, 14);
  b.path([[14, 16], [24, 21], [33, 16]], 3);
  b.spawn(22, 20, 'scarab');
  b.spawn(23, 22, 'scarab');
  b.spawn(27, 19, 'scarab', 'shardling');
  b.extra(2, 25, 21, 'scarab');
  // a lay-by south of the road, where a traveller may be waiting
  b.blob(28, 25, 3, 2.5);
  // the first glass field: spires to send a shot round
  b.blob(37, 16, 8, 5);
  b.set(35, 15, T.Spire);
  b.set(40, 18, T.Spire);
  b.set(41, 14, T.Spire);
  b.obj('chest', 31, 14, { loot: 'weapon' });
  on(43, 13);
  b.obj('pot', 43, 13);
  b.obj('pot', 33, 19);
  b.spawn(36, 18, 'shardling');
  b.spawn(39, 15, 'shardling', 'scarab');
  b.spawn(42, 17, 'scarab');
  b.spawn(43, 18, 'scarab');
  b.spawn(38, 13, 'scarab', 'shardling');
  b.extra(2, 34, 17, 'shardling');
  b.extra(3, 40, 16, 'glazier');
  // secret (tier 1): a hollow dune north of the field, behind a cracked face
  b.rect(37, 9, 37, 11);
  b.set(37, 8, T.GlassCracked);
  b.rect(34, 3, 40, 7);
  if (t1) {
    b.obj('pedestal', 37, 4, { item: 'smokedlens', secret: 'a1' });
    b.obj('chest', 39, 5, { loot: 'good' });
    b.obj('pot', 34, 3);
    b.obj('pot', 40, 3);
    b.obj('secret', 34, 3, { secret: 'a1', w: 7, h: 5 });
  }
  b.path([[37, 16], [45, 20], [53, 18]], 3);
  b.spawn(46, 20, 'scarab', 'shardling');
  b.blob(53, 18, 5, 4);
  b.campfire(1, 53, 18);

  // ---------- Section 2: the singing dunes ----------
  b.section(1);
  b.path([[53, 18], [60, 27], [57, 36]], 3);
  b.spawn(58, 24, 'glazier');
  b.spawn(59, 30, 'scarab');
  b.spawn(58, 32, 'scarab');
  b.extra(2, 59, 26, 'shardling');
  b.blob(65, 25, 3.4, 2.5);
  b.blob(57, 36, 9, 5);
  on(50, 35);
  b.obj('sign', 50, 35, { text: "THE SINGING DUNES. A glazier walks a burning spot after you: keep moving, or put a dune between you and it. A pane-bearer's glass sends your shot back at you, and its flash turns you about: look away when it glints, and break the pane with a blow." });
  b.set(55, 34, T.Spire);
  b.set(60, 38, T.Spire);
  b.set(63, 35, T.Spire);
  b.obj('pot', 52, 38);
  b.obj('pot', 64, 37);
  b.spawn(59, 35, 'bearer');
  b.spawn(54, 37, 'glazier');
  b.spawn(62, 33, 'glazier', 'bearer');
  b.spawn(57, 39, 'shardling');
  b.spawn(53, 34, 'scarab', 'shardling');
  b.extra(2, 61, 37, 'bearer');
  b.extra(3, 56, 33, 'glazier');
  // a hollow west of the dunes, where the scarabs breed
  b.path([[50, 37], [43, 40]], 3);
  b.blob(40, 41, 5, 4);
  b.obj('chest', 37, 40, { loot: 'common' });
  b.spawn(41, 42, 'burrow');
  b.spawn(39, 39, 'scarab');
  b.spawn(42, 40, 'scarab');
  b.spawn(38, 43, 'scarab');
  b.extra(2, 43, 43, 'scarab');
  b.extra(3, 40, 44, 'shardling');
  obelisk(44, 38);
  // the sun court: the first lens, the first mirror and the first seal
  b.path([[57, 36], [62, 44], [61, 49]], 3);
  b.spawn(62, 45, 'shardling', 'scarab');
  b.rect(54, 50, 68, 58);
  b.obj('sign', 57, 50, { text: 'THE SUN COURT. The old lens still gathers the sun. Turn the mirror on its pivot, so the light rests on the seal, and the east gate opens for good. The light burns: do not stand in it.' });
  b.obj('lens', 55, 58, { dir: 3 });
  b.obj('mirror', 66, 58, { turned: true });
  b.obj('seal', 66, 55, { puzzle: 'dawn' });
  b.obj('pot', 54, 50);
  b.obj('pot', 68, 50);
  b.spawn(60, 53, 'bearer');
  b.spawn(64, 52, 'glazier');
  b.spawn(57, 55, 'shardling');
  b.spawn(62, 56, 'scarab', 'shardling');
  b.extra(2, 59, 56, 'glazier');
  b.extra(3, 63, 54, 'bearer');
  b.rect(69, 52, 74, 53);
  b.obj('gate', 70, 52, { puzzle: 'dawn' });
  b.obj('gate', 70, 53, { puzzle: 'dawn' });
  b.blob(78, 53, 5, 4);
  b.campfire(2, 78, 53, true);

  // ---------- Section 3: the shattered flat ----------
  b.section(2);
  b.path([[78, 53], [77, 61], [72, 67]], 3);
  b.spawn(75, 64, 'shardling');
  b.blob(82, 62, 3.4, 2.5);
  b.blob(62, 74, 14, 9);
  on(73, 67);
  b.obj('sign', 73, 67, { text: 'THE SHATTERED FLAT. The looking-glasses here still hold whoever looks in. Your reflection takes every step you take, mirrored, and its touch cuts. No blade bites it. Walk it over a sinkhole, or put a spire in its road.' });
  // sinkholes
  b.blob(53, 73, 2.6, 1.8, T.Pit);
  b.blob(65, 79, 3, 1.8, T.Pit);
  b.blob(61, 69, 2, 1.4, T.Pit);
  b.blob(71, 74, 2, 1.6, T.Pit);
  b.set(57, 77, T.Spire);
  b.set(67, 71, T.Spire);
  b.set(60, 75, T.Spire);
  on(57, 67);
  on(57, 68);
  glass(57, 67, 0, 'x');
  on(68, 82);
  on(68, 81);
  glass(68, 82, 2, 'y');
  on(50, 79);
  on(51, 79);
  glass(50, 79, 3, 'x');
  on(75, 78);
  b.obj('chest', 75, 78, { loot: 'good' });
  b.obj('pot', 63, 66);
  b.obj('pot', 55, 81);
  b.spawn(64, 73, 'shardling');
  b.spawn(58, 72, 'glazier');
  b.spawn(69, 77, 'bearer');
  b.spawn(55, 76, 'shardling', 'scarab');
  b.spawn(62, 80, 'glazier', 'bearer');
  b.spawn(66, 68, 'scarab');
  b.spawn(67, 69, 'scarab');
  b.spawn(72, 79, 'burrow');
  b.extra(2, 59, 78, 'bearer');
  b.extra(2, 70, 71, 'scarab');
  b.extra(3, 63, 76, 'glazier');
  b.extra(3, 54, 70, 'shardling');
  // the twin court: a plate that only a reflection presses
  b.rect(43, 73, 51, 74);
  b.rect(34, 70, 42, 78);
  b.obj('sign', 42, 71, { text: 'THE TWIN PLATE. Only the weight of your reflection will press it. It steps left when you step right. A wall stops it; a wall does not stop you. Walk on, and it falls out of step.' });
  glass(38, 70, 0, 'x');
  b.obj('plate', 35, 77, { puzzle: 'selves', twin: true });
  b.obj('pot', 34, 70);
  b.obj('pot', 42, 78);
  b.rect(28, 74, 33, 75);
  b.obj('gate', 31, 74, { puzzle: 'selves' });
  b.obj('gate', 31, 75, { puzzle: 'selves' });
  b.blob(23, 76, 5, 4);
  b.campfire(3, 23, 76);

  // ---------- Section 4: the sun gate ----------
  b.section(3);
  b.path([[23, 76], [26, 88], [36, 98], [52, 102], [68, 98], [84, 101], [97, 99]], 3);
  on(21, 79);
  b.obj('sign', 21, 79, { text: 'THE SUN GATE. The road ends at the door of the mausoleum, and the door is locked. Its key lies in the canyon south of the road, where the glaziers work.' });
  b.spawn(25, 85, 'shardling');
  b.spawn(28, 90, 'scarab');
  b.spawn(29, 91, 'scarab');
  b.spawn(34, 96, 'bearer');
  b.extra(2, 31, 94, 'glazier');
  b.blob(44, 100, 5, 3.5);
  b.set(43, 99, T.Spire);
  b.set(46, 102, T.Spire);
  b.spawn(42, 101, 'glazier');
  b.spawn(46, 99, 'bearer', 'shardling');
  b.spawn(45, 101, 'shardling');
  b.extra(3, 41, 99, 'bearer');
  // the canyon, and the key
  b.path([[52, 102], [50, 109]], 3);
  b.spawn(51, 106, 'scarab', 'shardling');
  b.blob(48, 111, 5, 3);
  on(45, 111);
  b.obj('chest', 45, 111, { loot: 'key:red' });
  b.set(50, 112, T.Spire);
  b.spawn(47, 110, 'glazier');
  b.spawn(49, 112, 'glazier', 'bearer');
  b.spawn(46, 113, 'shardling');
  b.extra(2, 48, 109, 'bearer');
  b.extra(3, 51, 111, 'glazier');
  obelisk(53, 110);
  b.blob(58, 95, 3, 2.5);
  b.blob(66, 99, 5, 3.5);
  b.obj('pot', 63, 97);
  b.spawn(65, 98, 'bearer');
  b.spawn(68, 100, 'glazier');
  b.spawn(64, 100, 'shardling', 'scarab');
  b.spawn(70, 97, 'burrow');
  b.extra(2, 67, 97, 'shardling');
  b.extra(3, 69, 101, 'bearer');
  b.spawn(79, 100, 'scarab');
  b.spawn(80, 101, 'scarab');
  b.spawn(86, 101, 'shardling', 'bearer');
  b.extra(2, 83, 100, 'glazier');
  // the forecourt, and the front of the mausoleum across the end of the road
  b.blob(98, 99, 7, 5);
  on(93, 96);
  b.obj('sign', 93, 96, { text: 'THE MAUSOLEUM OF THE REGENT. Here lies one who would not be looked at, and had every wall made a mirror, so that whoever came would see only themselves.' });
  obelisk(95, 103);
  obelisk(101, 95);
  b.spawn(97, 97, 'bearer');
  b.spawn(100, 102, 'bearer');
  b.spawn(102, 98, 'glazier');
  b.spawn(96, 101, 'shardling');
  b.extra(2, 99, 96, 'glazier');
  b.extra(3, 103, 101, 'bearer');
  b.rect(106, 91, 109, 107, T.MirrorWall);
  b.path([[97, 99], [105, 99]], 3);
  b.rect(106, 99, 111, 99);
  b.obj('door', 108, 99, { key: 'red' });
  b.rect(112, 95, 120, 103);
  lamp(114, 94);
  lamp(118, 94);
  b.obj('npc', 119, 96, {
    name: 'Polisher',
    sprite: 9,
    lines: [
      'Mind the floor. I have just done the floor.',
      'I polish. Somebody must: a mirror that is not kept goes blind, and he cannot bear a blind mirror.',
      'The doors here answer to the sun. A beam on every seal of a door, all at one time, and it opens and stays open. One mirror wrong and nothing happens at all.',
      'The glasses in the gallery turn you upside down: you step up, the one in the glass steps down. It will come to meet you. Step where it cannot follow, and you are out of step with it, and may pass.',
      'The Regent? He does not strike. I have never seen him strike first. He stands where you would stand, if the hall were a mirror, and he gives back what he is given, a breath late.',
      'What breaks him is his own. He throws his discs, and they come back off the walls, and he never thinks to step out of their road.',
    ],
  });
  b.obj('pot', 112, 103);
  b.obj('pot', 120, 103);
  b.campfire(4, 116, 98, true);

  // ---------- Section 5: the hall of faces ----------
  b.section(4);
  b.obj('sign', 113, 96, { text: 'THE HALL OF FACES. The east door is shut by two suns. The chapel north of the hall still has its lenses, and of its three mirrors one already stands as it should.' });
  b.rect(121, 98, 125, 100);
  b.rect(126, 90, 146, 108);
  lamp(130, 89);
  lamp(133, 89);
  lamp(139, 89);
  lamp(142, 89);
  b.decor(O.GlassFigure, 128, 92, true);
  b.decor(O.GlassFigure, 144, 92, true);
  b.decor(O.GlassFigure, 128, 106, true);
  b.decor(O.GlassFigure, 144, 106, true);
  b.decor(O.Veil, 126, 94, true);
  b.decor(O.Veil, 126, 104, true);
  b.decor(O.Veil, 146, 94, true);
  b.decor(O.Veil, 146, 104, true);
  b.obj('chest', 145, 91, { loot: 'good' });
  b.obj('pot', 126, 108);
  b.obj('pot', 146, 108);
  b.spawn(130, 95, 'kiln');
  b.spawn(142, 104, 'kiln');
  b.spawn(134, 96, 'bearer');
  b.spawn(138, 102, 'bearer');
  b.spawn(141, 93, 'glazier');
  b.spawn(131, 105, 'glazier');
  b.spawn(136, 99, 'shardling');
  b.spawn(133, 101, 'shardling', 'scarab');
  b.extra(2, 140, 98, 'bearer');
  b.extra(2, 129, 100, 'glazier');
  b.extra(3, 136, 105, 'shardling');
  b.extra(3, 143, 97, 'glazier');
  // the chapel of light: two lenses, three mirrors and the two seals of the east door
  b.rect(135, 87, 137, 89);
  b.rect(128, 74, 144, 86);
  b.obj('lens', 128, 76, { dir: 3 });
  b.obj('lens', 144, 82, { dir: 1 });
  b.obj('mirror', 138, 76);
  b.obj('mirror', 138, 82, { turned: true });
  b.obj('mirror', 134, 82, { turned: true });
  b.obj('seal', 134, 78, { puzzle: 'faces' });
  b.obj('seal', 138, 85, { puzzle: 'faces' });
  lamp(131, 73);
  lamp(141, 73);
  b.obj('pot', 128, 86);
  b.obj('pot', 144, 86);
  b.spawn(131, 80, 'shardling');
  b.spawn(141, 79, 'glazier');
  b.extra(2, 131, 84, 'bearer');
  b.extra(3, 142, 85, 'shardling');
  // secret (tier 1): a seal no beam seems meant for, and a room west of the chapel behind it
  b.rect(122, 82, 126, 86);
  if (t1) {
    b.obj('seal', 134, 86, { puzzle: 'sidelight' });
    b.obj('hidden', 127, 84, { puzzle: 'sidelight' });
    b.obj('pedestal', 124, 84, { item: 'apron', secret: 'a3' });
    b.obj('chest', 122, 86, { loot: 'good' });
    b.obj('pot', 126, 82);
    b.obj('secret', 122, 82, { secret: 'a3', w: 5, h: 5 });
  }
  b.rect(147, 98, 151, 100);
  for (const y of [98, 99, 100]) b.obj('gate', 148, y, { puzzle: 'faces' });
  b.rect(152, 94, 160, 104);
  b.obj('pot', 152, 104);
  b.obj('pot', 160, 104);
  b.campfire(5, 156, 98);

  // ---------- Section 6: the gallery of selves ----------
  b.section(5);
  b.obj('sign', 153, 95, { text: 'THE GALLERY OF SELVES. In these glasses up is down: your reflection comes to meet you. Step aside where it has no room to step, and it is out of step with you.' });
  // the narrow glass: a passage, a looking-glass at the end of it, and one alcove
  b.rect(155, 85, 157, 93);
  b.rect(153, 89, 154, 90);
  glass(156, 85, 0, 'y');
  b.rect(158, 86, 163, 87);
  // the long room: glasses, spikes, and a beam to walk a reflection into
  b.rect(164, 80, 180, 92);
  lamp(167, 79);
  lamp(173, 79);
  b.obj('lens', 164, 83, { dir: 3 });
  b.obj('mirror', 172, 83);
  glass(176, 80, 0, tier === 3 ? 'both' : 'x');
  glass(168, 92, 2, tier === 3 ? 'both' : 'y');
  b.obj('spikes', 170, 86, { period: 2200, phase: 0 });
  b.obj('spikes', 171, 87, { period: 2200, phase: 0.25 });
  b.obj('spikes', 174, 89, { period: 2200, phase: 0.5 });
  b.obj('spikes', 175, 85, { period: 2200, phase: 0.75 });
  b.decor(O.Veil, 180, 80, true);
  b.decor(O.GlassFigure, 164, 92, true);
  b.obj('chest', 180, 92, { loot: 'common' });
  b.obj('pot', 164, 80);
  b.spawn(169, 89, 'kiln');
  b.spawn(174, 82, 'glazier');
  b.spawn(178, 88, 'bearer');
  b.spawn(172, 90, 'bearer', 'shardling');
  b.spawn(166, 85, 'shardling');
  b.spawn(179, 84, 'glazier', 'bearer');
  b.extra(2, 176, 91, 'glazier');
  b.extra(2, 167, 81, 'shardling');
  b.extra(3, 177, 85, 'bearer');
  b.extra(3, 171, 81, 'glazier');
  // the second twin plate: an up-and-down glass, and a drop beside the plate
  b.rect(177, 74, 178, 79);
  b.rect(170, 63, 184, 73);
  lamp(173, 62);
  lamp(181, 62);
  glass(184, 68, 1, 'y');
  b.rect(180, 65, 181, 66, T.Pit);
  b.obj('plate', 179, 64, { puzzle: 'gallery', twin: true });
  b.obj('pot', 170, 63);
  b.obj('pot', 170, 73);
  b.spawn(172, 66, 'shardling');
  b.spawn(173, 71, 'shardling', 'scarab');
  b.extra(3, 171, 69, 'glazier');
  b.rect(163, 67, 169, 68);
  b.obj('gate', 166, 67, { puzzle: 'gallery' });
  b.obj('gate', 166, 68, { puzzle: 'gallery' });
  b.rect(154, 62, 162, 72);
  b.obj('pot', 154, 72);
  b.obj('pot', 162, 72);
  b.campfire(6, 158, 66, true);

  // ---------- Section 7: the light well ----------
  b.section(6);
  b.obj('sign', 155, 63, { text: "THE LIGHT WELL. Three lenses in the north wall, three mirrors on the piers, three seals on the Regent's door. A beam turned off its seal lies across a pier instead. Mind which you turn first." });
  b.rect(157, 55, 159, 61);
  b.rect(118, 52, 160, 54);
  b.rect(118, 30, 152, 51, T.Pit);
  // three piers out over the drop, each with a mirror on an ear of stone at its side
  b.rect(124, 38, 126, 51);
  b.rect(127, 40, 127, 41);
  b.rect(134, 38, 136, 51);
  b.rect(137, 44, 137, 45);
  b.rect(144, 30, 146, 51);
  b.rect(143, 36, 143, 37);
  for (const x of [127, 137, 143]) {
    b.set(x, 29);
    b.obj('lens', x, 29, { dir: 0 });
  }
  b.obj('mirror', 127, 40, { turned: true });
  b.obj('seal', 126, 40, { puzzle: 'well' });
  b.obj('mirror', 137, 44, { turned: true });
  b.obj('seal', 136, 44, { puzzle: 'well' });
  b.obj('mirror', 143, 36);
  b.obj('seal', 144, 36, { puzzle: 'well' });
  glass(135, 38, 0, tier === 3 ? 'both' : 'x');
  b.obj('chest', 134, 38, { loot: 'good' });
  b.obj('pot', 118, 52);
  b.obj('pot', 118, 54);
  b.decor(O.GlassFigure, 152, 52, true);
  b.spawn(150, 53, 'glazier');
  b.spawn(140, 53, 'bearer');
  b.spawn(130, 53, 'glazier', 'bearer');
  b.spawn(121, 53, 'shardling');
  b.spawn(125, 46, 'scarab');
  b.spawn(125, 43, 'glazier');
  b.spawn(135, 47, 'scarab');
  b.spawn(135, 41, 'shardling', 'scarab');
  b.spawn(145, 46, 'bearer');
  b.spawn(145, 42, 'scarab');
  b.spawn(145, 33, 'glazier');
  b.extra(2, 135, 50, 'glazier');
  b.extra(2, 145, 49, 'scarab');
  b.extra(3, 125, 50, 'bearer');
  b.extra(3, 146, 43, 'glazier');
  b.rect(144, 24, 146, 29);
  for (const x of [144, 145, 146]) b.obj('gate', x, 27, { puzzle: 'well' });
  b.rect(140, 14, 150, 23);
  lamp(143, 13);
  lamp(147, 13);
  b.obj('pot', 140, 14);
  b.obj('pot', 150, 14);
  b.campfire(7, 145, 18);

  // ---------- Section 8: the Regent's chamber ----------
  b.section(7);
  b.obj('sign', 142, 16, { text: 'THE CHAMBER OF THE REGENT. He stands where you would stand if the hall were a mirror, and gives back every blow a breath late. He will not be struck down by you. Let his own discs find him.' });
  b.rect(151, 17, 153, 19);
  b.rect(154, 10, 162, 26);
  lamp(156, 9);
  b.obj('sconce', 160, 9, t1 ? { frame: O.MSconceOdd, puzzle: 'tilt' } : { frame: O.MSconce });
  b.decor(O.Veil, 154, 10, true);
  b.decor(O.Veil, 162, 10, true);
  b.decor(O.GlassFigure, 154, 26, true);
  b.decor(O.GlassFigure, 162, 26, true);
  b.obj('pot', 158, 10);
  b.obj('pot', 158, 26);
  b.spawn(157, 13, 'bearer');
  b.spawn(159, 22, 'bearer');
  b.spawn(160, 15, 'glazier');
  b.spawn(156, 23, 'glazier');
  b.spawn(158, 18, 'shardling');
  b.spawn(161, 20, 'shardling', 'bearer');
  b.spawn(155, 12, 'kiln');
  b.extra(2, 160, 12, 'bearer');
  b.extra(2, 156, 20, 'glazier');
  b.extra(3, 159, 16, 'bearer');
  b.extra(3, 161, 24, 'shardling');
  // secret (tier 1): the tilted lamp on the north wall opens a slab in the south one
  b.rect(154, 28, 158, 31);
  if (t1) {
    b.obj('hidden', 156, 27, { puzzle: 'tilt' });
    b.obj('pedestal', 156, 30, { item: 'skipstone', secret: 'a2' });
    b.obj('pot', 154, 31);
    b.obj('pot', 158, 31);
    b.obj('secret', 154, 28, { secret: 'a2', w: 5, h: 4 });
  }
  b.rect(163, 18, 165, 19);
  b.obj('gate', 164, 18, { puzzle: 'boss' });
  b.obj('gate', 164, 19, { puzzle: 'boss' });
  b.rect(ARENA.x0, ARENA.y0, ARENA.x1, ARENA.y1);
  for (const [x, y] of PILLARS) b.rect(x, y, x + 1, y + 1, T.MirrorWall);
  for (const x of [169, 175, 180, 186]) lamp(x, 7);
  b.obj('pot', ARENA.x0, ARENA.y0);
  b.obj('pot', ARENA.x1, ARENA.y0);
  b.obj('pot', ARENA.x0, ARENA.y1);
  b.obj('pot', ARENA.x1, ARENA.y1);

  // tier 1's hiding places are solid glass or black stone on the higher tiers
  if (!t1) {
    b.rect(34, 3, 40, 7, T.GlassWall);
    b.set(37, 8, T.GlassWall);
    b.seal(37, 9, 37, 11);
    b.seal(122, 82, 126, 86);
    b.seal(154, 28, 158, 31);
  }
  if (tier === 2) veteranSecrets(b);
  if (tier === 3) legendSecrets(b);

  // Glaze in the hollows, to look at. Laid when all else is placed: it takes only bare grit.
  for (const [cx, cy, rx, ry] of GLAZE)
    for (let y = Math.floor(cy - ry); y <= Math.ceil(cy + ry); y++)
      for (let x = Math.floor(cx - rx); x <= Math.ceil(cx + rx); x++) {
        const t = b.get(x, y);
        if (((x - cx) / rx) ** 2 + ((y - cy) / ry) ** 2 <= 1 && (t === T.Grit || t === T.Grit2 || t === T.Grit3)) b.set(x, y, T.Glaze);
      }

  b.finalize();
  return {
    id: 'map5',
    tier,
    number: 5,
    name: 'The Scoured Waste',
    w: W,
    h: H,
    tiles: b.tiles,
    objects: b.objects,
    spawns: b.spawns,
    checkpoints: b.checkpoints,
    sectionNames: ['The Glass Road', 'The Singing Dunes', 'The Shattered Flat', 'The Sun Gate', 'The Hall of Faces', 'The Gallery of Selves', 'The Light Well', "The Regent's Chamber"],
    boss: { type: 'regent', x: 186, y: 19, arena: { ...ARENA }, gate: 'boss', lit: true },
    secrets: SECRETS[tier - 1],
    clearUnlocks: CLEAR_UNLOCKS[tier - 1],
    indoor: b.indoorMask(),
    scale: { hp: 2.25, dmg: 2.78 },
    music: { outdoor: 'waste', indoor: 'mausoleum' },
    // the sun is the point of the place: it is never hidden for long
    weather: [{ kind: 'clear', weight: 7 }, { kind: 'breeze', weight: 3 }],
    water: b.water,
  };
}

const SECRETS = [
  [
    { id: 'a1', name: 'The hollow dune' },
    { id: 'a2', name: 'Behind the tilted lamp' },
    { id: 'a3', name: 'The seal nobody lit' },
  ],
  [
    { id: 'b1', name: 'Round the corner' },
    { id: 'b2', name: 'The blind mirror' },
  ],
  [
    { id: 'c1', name: 'Where only the other stands' },
    { id: 'c2', name: 'The islet in the well' },
  ],
];

/** What the Regent's first defeat on each tier adds to the item pool. */
const CLEAR_UNLOCKS = [['shardfan', 'glasscutter'], ['mirrormail'], ['sundisc']];

/** Tier 2, Veteran: two hiding places that tier 1 does not have. */
function veteranSecrets(b: MapBuilder): void {
  // b1: a ledge across a sinkhole north of the road, and a bridge to it. The winch stands at the top of a chimney
  // in the glass, round a corner from anywhere a hero can stand: no straight shot finds it, and a rebound does.
  b.section(3);
  b.rect(76, 93, 77, 97);
  b.rect(74, 86, 80, 92);
  b.rect(81, 86, 85, 92, T.Pit);
  b.rect(83, 83, 83, 85, T.Pit);
  b.set(83, 82);
  b.obj('lever', 83, 82, { puzzle: 'corner' });
  for (let x = 81; x <= 85; x++) b.obj('bridge', x, 89, { puzzle: 'corner' });
  b.rect(86, 87, 89, 91);
  b.obj('pedestal', 88, 89, { item: 'sunlens', secret: 'b1' });
  b.obj('chest', 89, 87, { loot: 'good' });
  b.obj('pot', 89, 91);
  b.obj('pot', 74, 86);
  b.obj('secret', 86, 87, { secret: 'b1', w: 4, h: 5 });
  // b2: a mirror gone blind in the south wall of the long room, and the cell behind it
  b.section(5);
  b.set(172, 93, T.MirrorCracked);
  b.rect(169, 94, 175, 97);
  b.obj('pedestal', 172, 96, { prize: true, secret: 'b2' });
  b.obj('chest', 174, 96, { loot: 'rare' });
  b.obj('pot', 169, 97);
  b.obj('secret', 169, 94, { secret: 'b2', w: 7, h: 4 });
}

/** Tier 3, Legend: two more, in places of their own. */
function legendSecrets(b: MapBuilder): void {
  // c1: a side chamber off the long room, with a glass that turns a hero right round and a plate for what steps
  // out of it. The plate opens a slab in the east wall.
  b.section(5);
  b.rect(181, 86, 182, 87);
  b.rect(183, 82, 191, 90);
  b.obj('glass', 187, 82, { dir: 0, flip: 'both' });
  b.rect(187, 86, 188, 86, T.Pit);
  b.obj('plate', 184, 89, { puzzle: 'inverse', twin: true });
  b.obj('pot', 191, 82);
  b.rect(193, 84, 196, 88);
  b.obj('hidden', 192, 86, { puzzle: 'inverse' });
  b.obj('pedestal', 195, 86, { item: 'secondself', secret: 'c1' });
  b.obj('pot', 196, 84);
  b.obj('pot', 196, 88);
  b.obj('secret', 193, 84, { secret: 'c1', w: 4, h: 5 });
  // c2: an islet in the light well, between the west pier and the middle one, across a gap for a dash
  b.section(6);
  b.rect(129, 46, 131, 48);
  b.obj('pedestal', 130, 46, { prize: true, secret: 'c2' });
  b.obj('shrine', 129, 48);
  b.obj('chest', 131, 48, { loot: 'rare' });
  b.obj('secret', 129, 46, { secret: 'c2', w: 3, h: 3 });
}
