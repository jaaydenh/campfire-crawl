// The Sunken Bell: a hidden place, the drowned harbour town the Mire's temple once served. Four sections, three
// campfires, one mini-boss.
// What is new here: the sound (Sea), which a hero crosses in a skiff. A skiff is boarded and landed only at a
// jetty's planks, so every stretch of water is a choice of where to come ashore, and nothing on foot can follow
// a hero onto it. Eels hunt the sound and cannot leave it; gulls cross anything. The open sea (Swell) is the
// edge of the world, rooftops and reefs are what a skiff steers round, and the shallows (Shoal) are waded.
// As on the numbered maps, b.spawn places a monster on every tier and b.extra adds to the packs from a tier up,
// and each tier has its own secrets: the shared layout is built the same way for every tier, and what differs
// is opened at the end.
import { O, T } from '../art/manifest';
import { MapBuilder, type MapDef, type Zone } from '../world/mapdef';

const W = 124;
const H = 94;

/** The bell tower: masonry on its rock. Everything else is sea and what stands in it. */
const TOWER = { x0: 86, y0: 44, x1: 116, y1: 78 };
const zone = (x: number, y: number): Zone => (x >= TOWER.x0 && x <= TOWER.x1 && y >= TOWER.y0 && y <= TOWER.y1 ? 'temple' : 'shore');

/** The belfry, and where the bell hangs in it. */
const ARENA = { x0: 93, y0: 49, x1: 109, y1: 60 };
const BELL = { x: 101, y: 54 };

export function buildBell(tier = 1): MapDef {
  const b = new MapBuilder(W, H, zone, 20261220);
  const sea = (x0: number, y0: number, x1: number, y1: number) => b.rect(x0, y0, x1, y1, T.Sea);
  const planks = (x0: number, y0: number, x1: number, y1: number) => b.rect(x0, y0, x1, y1, T.Planks);
  const shoal = (x0: number, y0: number, x1: number, y1: number) => b.rect(x0, y0, x1, y1, T.Shoal);
  const reef = (...at: [number, number][]) => at.forEach(([x, y]) => b.set(x, y, T.Reef));
  /** The roofs of a drowned row of houses, a chimney here and there. */
  const roofs = (x0: number, y0: number, x1: number, y1: number) => {
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) b.set(x, y, (x * 7 + y * 13) % 11 === 0 ? T.Roof2 : T.Roof);
  };
  /** A walled vault standing in the water: solid masonry until a tier opens it. */
  const vault = (x0: number, y0: number, x1: number, y1: number) => b.rect(x0, y0, x1, y1, T.TempleWall);

  // ---------- the water, before anything stands in it ----------
  sea(22, 5, 54, 25); // the roads, between the strand and the bar
  sea(57, 21, 63, 52); // Fish Street
  sea(50, 30, 56, 31); // the cooper's alley
  sea(64, 36, 70, 37); // the chapel alley
  sea(26, 71, 85, 90); // the old harbour
  sea(86, 79, 118, 90); // and its east arm, under the tower

  // ---------- Section 1: the Strand ----------
  b.section(0);
  b.blob(13, 13, 8, 6);
  b.rect(8, 11, 20, 15);
  shoal(9, 18, 17, 20);
  planks(21, 13, 27, 13);
  b.checkpoints[0] = { x: 11, y: 13 };
  b.obj('sign', 9, 10, { text: 'THE SUNKEN BELL. The pale water is the sound: take a skiff from any jetty and row. You get in and out at a jetty and nowhere else. The dark water beyond is open sea, and nothing comes back from it.' });
  b.obj('npc', 14, 10, {
    name: 'Old Ferryman',
    sprite: 2,
    lines: [
      'So you found the way down. This was the harbour, when there was a harbour. The temple upriver sent its dead here to be rung out to sea.',
      'The skiffs are sound. Step off the planks and you are in one; step onto planks and you are out. Sand will not take a keel.',
      'Nothing on legs can follow you onto the water. The eels do not need to. Land, and they have to let you go.',
      'The bell rang the night the water came, and nobody was ringing it. It answers still, if you are fool enough to strike it. Count your blows.',
    ],
  });
  b.decor(O.Boat, 8, 15, true);
  b.decor(O.Bollard, 20, 12, true);
  b.decor(O.CrabPot, 17, 16);
  b.obj('chest', 18, 10, { loot: 'weapon' });
  b.obj('pot', 16, 16);
  b.obj('pot', 7, 12);
  b.extra(2, 12, 19, 'drowned');
  b.extra(3, 15, 19, 'drowned');
  // the roads: open water, an eel, and a rock the gulls keep
  reef([30, 17], [31, 17], [27, 22], [43, 23], [48, 19], [49, 19]);
  b.decor(O.Buoy, 33, 11, true);
  b.decor(O.Buoy, 44, 16, true);
  b.spawn(35, 9, 'eel');
  b.extra(2, 45, 21, 'eel');
  b.extra(3, 29, 20, 'eel');
  b.blob(38, 20, 3, 2);
  b.rect(37, 19, 39, 21);
  planks(38, 16, 38, 18);
  b.obj('chest', 39, 20, { loot: 'common' });
  b.obj('pot', 37, 21);
  b.spawn(37, 19, 'gull');
  b.spawn(39, 21, 'gull');
  b.extra(2, 38, 20, 'crab');
  // a beacon rock, and a vault with no door: tier 2's hiding place
  reef([29, 8], [30, 7], [30, 8]);
  vault(42, 6, 48, 10);
  planks(45, 11, 45, 12);
  // the bar: the first landing with anything on it
  b.blob(61, 14, 8, 6);
  b.rect(54, 13, 62, 15);
  b.rect(59, 15, 61, 19);
  planks(50, 14, 53, 14);
  b.spawn(57, 11, 'crab');
  b.spawn(58, 17, 'crab');
  b.spawn(64, 10, 'gull');
  b.extra(2, 63, 17, 'crab');
  b.extra(3, 60, 10, 'gull');
  b.decor(O.Anchor, 56, 10, true);
  b.decor(O.CrabPot, 65, 17);
  b.obj('pot', 61, 10);
  b.obj('pot', 67, 15);
  b.campfire(1, 66, 13);

  // ---------- Section 2: the Drowned Street ----------
  b.section(1);
  b.obj('sign', 58, 18, { text: 'FISH STREET, as was. The boom is down across the market gate. (The wheel that works it is on the chapel roof: east, by the alley.)' });
  planks(60, 20, 60, 23);
  roofs(45, 23, 56, 51);
  roofs(64, 23, 77, 51);
  sea(50, 30, 56, 31);
  sea(64, 36, 70, 37);
  reef([57, 26], [63, 33], [57, 41], [58, 41], [63, 47]);
  b.spawn(60, 28, 'eel');
  b.spawn(59, 45, 'eel');
  b.extra(2, 61, 37, 'eel');
  b.extra(3, 60, 33, 'eel');
  // the cooper's loft: a floor that is still above the water
  planks(46, 28, 49, 33);
  b.obj('chest', 47, 30, { loot: 'chance' });
  b.obj('pot', 46, 28);
  b.obj('pot', 46, 33);
  b.decor(O.Barrel, 47, 33, true);
  b.decor(O.Barrel, 48, 28, true);
  b.spawn(48, 30, 'gull');
  b.spawn(48, 32, 'crab');
  b.extra(2, 47, 29, 'gull');
  // the chapel roof, and the wheel-house
  planks(71, 34, 76, 39);
  b.obj('lever', 74, 36, { puzzle: 'boom' });
  b.obj('pot', 76, 34);
  b.obj('pot', 76, 39);
  b.decor(O.Crate, 71, 34, true);
  b.spawn(72, 38, 'crab');
  b.spawn(75, 35, 'gull');
  b.extra(2, 75, 38, 'crab');
  b.extra(3, 73, 34, 'gull');
  // the market: an island of the old quay, its custom house, and the harbour wall with one gate in it
  b.rect(50, 53, 72, 62);
  planks(60, 50, 60, 52);
  shoal(58, 56, 65, 58);
  vault(50, 53, 56, 57);
  b.rect(50, 63, 72, 64, T.TempleWall);
  b.rect(61, 63, 61, 64);
  b.obj('gate', 61, 63, { puzzle: 'boom' });
  b.decor(O.Statue, 67, 60, true);
  b.decor(O.Bollard, 62, 54, true);
  b.decor(O.Crate, 71, 54, true);
  b.decor(O.Barrel, 71, 55, true);
  b.obj('pot', 72, 62);
  b.obj('pot', 50, 62);
  b.obj('pot', 57, 53);
  b.spawn(59, 57, 'drowned');
  b.spawn(64, 57, 'drowned');
  b.spawn(55, 60, 'crab');
  b.spawn(69, 57, 'crab');
  b.spawn(66, 54, 'gull');
  b.extra(2, 62, 57, 'drowned');
  b.extra(2, 53, 59, 'crab');
  b.extra(3, 68, 61, 'coffin');
  // the fish quay, under the wall
  b.rect(54, 65, 68, 70);
  b.obj('pot', 55, 65);
  b.obj('pot', 67, 65);
  b.decor(O.CrabPot, 56, 69);
  b.decor(O.Bollard, 66, 70, true);
  b.campfire(2, 63, 67, true);

  // ---------- Section 3: the Old Harbour ----------
  b.section(2);
  b.obj('sign', 58, 68, { text: 'THE OLD HARBOUR. The tower on the rock is locked, and the harbourmaster kept its key. (He went down with his ship. She lies west of here, what is left of her.)' });
  planks(61, 71, 61, 74);
  reef([56, 78], [57, 78], [57, 79], [66, 83], [75, 75], [76, 75], [80, 86], [81, 86], [81, 87], [68, 88], [90, 86], [50, 74]);
  b.decor(O.Buoy, 64, 79, true);
  b.decor(O.Buoy, 72, 82, true);
  b.decor(O.Buoy, 86, 84, true);
  b.spawn(52, 80, 'eel');
  b.spawn(70, 85, 'eel');
  b.spawn(83, 77, 'eel');
  b.extra(2, 60, 87, 'eel');
  b.extra(2, 95, 88, 'eel');
  b.extra(3, 76, 79, 'eel');
  // the wreck: her deck is still dry, her hold is not
  planks(34, 77, 46, 81);
  planks(47, 78, 48, 80);
  shoal(41, 79, 44, 80);
  b.decor(O.Mast, 39, 79, true);
  b.decor(O.Crate, 36, 77, true);
  b.decor(O.Barrel, 37, 81, true);
  b.decor(O.CrabPot, 45, 77);
  b.decor(O.Anchor, 48, 79, true);
  b.obj('chest', 35, 79, { loot: 'key:red' });
  b.obj('pot', 34, 77);
  b.obj('pot', 34, 81);
  b.spawn(42, 80, 'drowned');
  b.spawn(38, 80, 'crab');
  b.spawn(46, 78, 'gull');
  b.spawn(37, 78, 'gull');
  b.extra(2, 43, 79, 'drowned');
  b.extra(2, 40, 77, 'crab');
  b.extra(3, 45, 81, 'coffin');
  // a vault in the south-west corner of the harbour, and a rock far across it: tier 1's second hiding place
  vault(28, 84, 34, 88);
  planks(35, 86, 36, 86);
  reef([107, 87], [108, 87], [109, 87], [108, 88]);
  // the bell rock: a strand under the tower's south wall
  b.rect(90, 79, 112, 82);
  planks(86, 81, 89, 81);
  b.decor(O.Bollard, 90, 80, true);
  b.decor(O.Anchor, 108, 81, true);
  b.decor(O.Bones, 93, 82);
  b.obj('pot', 111, 79);
  b.obj('pot', 112, 82);
  b.obj('sign', 104, 80, { text: 'THE BELL TOWER. Rung for every ship that came home and every soul that did not. No hand has touched the rope since the water came.' });
  b.spawn(110, 80, 'crab');
  b.extra(2, 107, 82, 'gull');
  b.extra(3, 111, 81, 'crab');
  b.campfire(3, 96, 80);

  // ---------- Section 4: the Belfry ----------
  b.section(3);
  b.rect(101, 77, 101, 78);
  b.obj('door', 101, 78, { key: 'red' });
  // the ringers' hall, where the tide comes in under the door
  b.rect(94, 70, 108, 76);
  shoal(95, 74, 98, 75);
  shoal(104, 71, 107, 72);
  b.obj('sconce', 97, 69, { frame: O.TSconce });
  b.obj('sconce', 105, 69, { frame: O.TSconce });
  b.obj('pot', 94, 70);
  b.obj('pot', 108, 76);
  b.decor(O.Statue, 94, 76, true);
  b.decor(O.Statue, 108, 70, true);
  b.decor(O.Bones, 100, 74);
  b.spawn(96, 74, 'drowned');
  b.spawn(106, 71, 'drowned');
  b.spawn(99, 71, 'wisp');
  b.spawn(104, 75, 'bat');
  b.extra(2, 105, 72, 'drowned');
  b.extra(2, 97, 72, 'bat');
  b.extra(3, 103, 73, 'wisp');
  // the stair, and the sexton's cupboard off it
  b.rect(101, 61, 102, 69);
  b.rect(105, 63, 109, 67);
  b.rect(103, 65, 104, 65);
  b.obj('chest', 108, 64, { loot: 'good' });
  b.obj('pot', 105, 63);
  b.obj('pot', 109, 67);
  b.spawn(107, 65, 'wisp');
  b.spawn(106, 66, 'bat');
  b.extra(2, 108, 66, 'bat');
  b.obj('gate', 101, 61, { puzzle: 'boss' });
  b.obj('gate', 102, 61, { puzzle: 'boss' });
  // the belfry
  b.rect(ARENA.x0, ARENA.y0, ARENA.x1, ARENA.y1);
  b.obj('sconce', 96, 48, { frame: O.TSconce });
  b.obj('sconce', 106, 48, { frame: O.TSconce });
  b.obj('pot', 93, 49);
  b.obj('pot', 109, 49);
  b.obj('pot', 93, 60);
  b.obj('pot', 109, 60);
  b.decor(O.Bones, 97, 58);

  if (tier === 1) adventurerSecrets(b);
  if (tier === 2) veteranSecrets(b);
  if (tier === 3) legendSecrets(b);

  b.finalize();
  return {
    id: 'bell',
    tier,
    number: 0,
    name: 'The Sunken Bell',
    w: W,
    h: H,
    tiles: b.tiles,
    objects: b.objects,
    spawns: b.spawns,
    checkpoints: b.checkpoints,
    sectionNames: ['The Strand', 'The Drowned Street', 'The Old Harbour', 'The Belfry'],
    boss: { type: 'bell', x: BELL.x, y: BELL.y, arena: ARENA, gate: 'boss', lit: true },
    secrets: SECRETS[tier - 1],
    clearUnlocks: [],
    indoor: b.indoorMask(),
    // A hidden place is found by a party that has cleared the Mire on Veteran: it is pitched between the Mire and the Graves.
    scale: { hp: 1.3, dmg: 1.36 },
    music: { outdoor: 'harbour', indoor: 'belfry' },
    weather: [{ kind: 'mist', weight: 3 }, { kind: 'breeze', weight: 3 }, { kind: 'drizzle', weight: 2 }, { kind: 'storm', weight: 1 }, { kind: 'clear', weight: 3 }],
    grade: 'dusk',
    ambient: 0x7a90a8, // the grey-blue of the sea going dark
    water: b.water,
  };
}

export const SECRETS = [
  [
    { id: 'u1', name: 'The custom house strongroom' },
    { id: 'u2', name: 'The lee of the far rock' },
  ],
  [{ id: 'v1', name: 'The cold beacon' }],
  [{ id: 'w1', name: "The ringers' cupboard" }],
];

/** Tier 1, Adventurer. */
function adventurerSecrets(b: MapBuilder): void {
  // u1: the custom house on the market has a cracked wall on its south side. A bomb opens the strongroom.
  b.section(1);
  b.rect(51, 54, 55, 56, T.TempleFloor);
  b.set(53, 57, T.TempleCracked);
  b.obj('pedestal', 53, 54, { prize: true, secret: 'u1' });
  b.obj('chest', 51, 55, { loot: 'good' });
  b.obj('pot', 55, 54);
  b.obj('pot', 55, 56);
  b.obj('secret', 51, 54, { secret: 'u1', w: 5, h: 3 });
  // u2: a lever on a rock at the far end of the harbour, which no jetty serves. It is pulled from the skiff, and
  // opens the vault in the opposite corner.
  b.section(2);
  b.set(108, 87);
  b.obj('lever', 108, 87, { puzzle: 'lee' });
  b.rect(29, 85, 33, 87, T.TempleFloor);
  b.obj('hidden', 34, 86, { puzzle: 'lee' });
  b.obj('pedestal', 31, 85, { prize: true, secret: 'u2' });
  b.obj('chest', 29, 87, { loot: 'rare' });
  b.obj('pot', 33, 85);
  b.obj('pot', 33, 87);
  b.obj('secret', 29, 85, { secret: 'u2', w: 5, h: 3 });
}

/** Tier 2, Veteran: the beacon on its rock in the roads is cold. Lit, it opens the vault that stands north of the crossing. */
function veteranSecrets(b: MapBuilder): void {
  b.section(0);
  b.set(30, 8);
  b.obj('brazier', 30, 8, { puzzle: 'beacon', order: 0 });
  b.rect(43, 7, 47, 9, T.TempleFloor);
  b.obj('hidden', 45, 10, { puzzle: 'beacon' });
  b.obj('pedestal', 45, 7, { prize: true, secret: 'v1' });
  b.obj('chest', 43, 8, { loot: 'rare' });
  b.obj('pot', 47, 7);
  b.obj('pot', 47, 9);
  b.obj('secret', 43, 7, { secret: 'v1', w: 5, h: 3 });
}

/** Tier 3, Legend: a cracked wall on the stair up to the belfry. */
function legendSecrets(b: MapBuilder): void {
  b.section(3);
  b.rect(95, 63, 99, 67);
  b.set(100, 65, T.TempleCracked);
  b.obj('pedestal', 97, 64, { prize: true, secret: 'w1' });
  b.obj('chest', 95, 66, { loot: 'rare' });
  b.obj('shrine', 99, 63);
  b.obj('pot', 95, 63);
  b.obj('pot', 99, 67);
  b.obj('secret', 95, 63, { secret: 'w1', w: 5, h: 5 });
}
