// The Sunken Bell. Row between the drowned roofs, walk the bar on the ebb and ride the flood to the tower.
// Keep the checkpoint locations and the order of loot and monster ids for parties already on the water.
import { O, T } from '../art/manifest';
import { MapBuilder, type Coast, type MapDef, type Zone } from '../world/mapdef';

const W = 124;
const H = 94;

/** The bell tower: masonry on its rock. Everything else is sea and what stands in it. */
const oval = (x: number, y: number, rx: number, ry: number) => (x / rx) ** 2 + (y / ry) ** 2 <= 1;
const zone = (x: number, y: number): Zone =>
  oval(x - 101, y - 55, 13, 11) || oval(x - 101, y - 69, 12, 9.5) ? 'temple' : 'shore';

/** The belfry, and where the bell hangs in it. */
const ARENA = { x0: 93, y0: 49, x1: 109, y1: 60 };
const BELL = { x: 101, y: 54 };

export function buildBell(tier = 1): MapDef {
  const b = new MapBuilder(W, H, zone, 20261220);
  const coast: Coast = {
    bar: [], steps: [], pools: [], roofs: [],
    race: { x: 68, halfWidth: 4, ys: [81, 81, 80, 79, 78, 78, 78, 79, 80, 81, 82, 83, 83, 83, 82, 81, 81] },
  };
  const planks = (x0: number, y0: number, x1: number, y1: number) => b.rect(x0, y0, x1, y1, T.Planks);
  const reef = (...at: [number, number][]) => at.forEach(([x, y]) => b.set(x, y, T.Reef));
  const island = (cx: number, cy: number, rx: number, ry: number, t?: T) => {
    for (let y = Math.ceil(cy - ry); y <= cy + ry; y++)
      for (let x = Math.ceil(cx - rx); x <= cx + rx; x++)
        if (oval(x - cx, y - cy, rx, ry)) b.set(x, y, t);
  };
  // Individual gables with alleys and drowned courtyards between them.
  const roof = (x: number, y: number, r: number) => {
    coast.roofs.unshift({ x, y, r });
    for (let j = -2; j <= 2; j++) {
      const width = r - (Math.abs(j) === 2 ? 1 : 0);
      // At the loft and chapel only the eaves around the landing remain.
      for (let i = -width; i <= width; i++) {
        if (b.get(x + i, y + j) === T.Planks) continue;
        b.set(x + i, y + j, i === r - 1 && j === -1 ? T.Roof2 : T.Roof);
      }
    }
  };
  const vault = (x: number, y: number) => island(x, y, 4.1, 3.2, T.TempleWall);

  // A sheltered bay, then two separate stretches of water. The old harbour narrows into a tidal race.
  island(38, 14, 18.5, 11.4, T.Sea);
  island(29, 14, 9, 7, T.Sea);
  island(51, 14, 6, 6, T.Sea);
  island(51, 81, 25.5, 10.8, T.Sea);
  island(42, 80, 13, 7.6, T.Sea);
  island(98, 85, 22, 6.8, T.Sea);
  island(89, 82, 9, 6, T.Sea);
  coast.race.ys.forEach((y, i) => island(coast.race.x + i, y, 2, coast.race.halfWidth, T.Sea));

  // ---------- Section 1: the Strand ----------
  b.section(0);
  island(13, 13, 9, 6.4);
  island(17, 14, 4.9, 3.6);
  island(12, 19, 5.6, 2.3, T.Shoal);
  planks(21, 13, 27, 13);
  b.checkpoints[0] = { x: 11, y: 13 };
  b.obj('sign', 9, 10, { text: 'THE SUNKEN BELL • Row east from the jetty. Turquoise water carries a skiff. Dark water turns it back. Land on wood.' });
  b.obj('npc', 14, 10, {
    name: 'Old Ferryman',
    sprite: 2,
    lines: [
      'So you found the way down. This was the harbour, when there was a harbour. The temple upriver sent its dead here to be rung out to sea.',
      'Step off the planks to row east. Look for a second jetty on the far bank. Sand will never take a keel.',
      'See a silver spiral? Lift your oars and keep still in its eye. The old wells run all the way under the town.',
      'The bell rang the night the water came, and nobody was ringing it. It answers still, if you are fool enough to strike it. Count your blows.',
    ],
  });
  b.decor(O.Boat, 8, 15, true);
  b.decor(O.Bollard, 20, 12, true);
  b.decor(O.CrabPot, 17, 16);
  b.obj('chest', 18, 10, { loot: 'weapon' });
  b.obj('pot', 16, 16);
  b.obj('pot', 7, 12);
  b.extra(2, 12, 19, 'crab');
  b.extra(3, 15, 19, 'hookhand');
  // the roads: open water, an eel, and a rock the gulls keep
  reef([30, 17], [31, 17], [27, 22], [43, 23], [48, 19], [49, 19]);
  b.decor(O.Buoy, 33, 11, true);
  b.decor(O.Buoy, 44, 16, true);
  b.spawn(35, 9, 'eel');
  b.extra(2, 45, 21, 'eel');
  b.extra(3, 29, 20, 'eel');
  island(38, 20, 3.4, 2.5);
  b.rect(37, 19, 39, 21);
  planks(38, 16, 38, 18);
  b.obj('chest', 39, 20, { loot: 'common' });
  b.obj('pot', 37, 21);
  b.spawn(37, 19, 'gull');
  b.spawn(39, 21, 'gull');
  b.extra(2, 38, 20, 'crab');
  // a beacon rock, and a vault with no door: tier 2's hiding place
  reef([29, 8], [30, 7], [30, 8]);
  vault(45, 8);
  // the bar: the first landing with anything on it
  island(61, 14, 8.3, 6.3);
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
  b.obj('sign', 58, 18, { text: 'FISH STREET • Follow the roofs south to the market. The chapel to the east was the last to sink. Its alms chest may still be dry.' });
  for (let y = 21; y <= 52; y++) {
    const x = 60 + Math.round(2.8 * Math.sin((y - 22) / 4.5));
    island(x, y, 4.5 + 1.4 * Math.cos(y / 3), 2.6, T.Sea);
  }
  for (const [x, y, r] of [[53, 25, 3], [57, 27, 2], [69, 26, 2], [71, 32, 4], [53, 35, 3],
    [51, 41, 3], [64, 42, 2], [69, 44, 2], [50, 48, 3], [67, 50, 3]]) roof(x, y, r);
  island(55, 31, 7, 2.3, T.Sea);
  island(65, 37, 7, 2.4, T.Sea);
  island(60, 50, 5, 2.5, T.Sea);
  planks(60, 20, 60, 23);
  reef([60, 26], [64, 33], [55, 41], [56, 41], [62, 47]);
  b.spawn(61, 28, 'eel');
  b.spawn(58, 45, 'eel');
  b.extra(2, 61, 37, 'eel');
  b.extra(3, 60, 33, 'eel');
  // the cooper's loft: a floor that is still above the water
  planks(46, 28, 49, 33);
  planks(50, 30, 50, 31);
  roof(47, 31, 3);
  b.obj('chest', 47, 30, { loot: 'chance' });
  b.obj('pot', 46, 28);
  b.obj('pot', 46, 33);
  b.decor(O.Barrel, 47, 33, true);
  b.decor(O.Barrel, 48, 28, true);
  b.spawn(48, 30, 'gull');
  b.spawn(48, 32, 'crab');
  b.extra(2, 47, 29, 'gull');
  // the chapel roof
  planks(71, 34, 76, 39);
  roof(74, 36, 4);
  b.obj('chest', 74, 36, { loot: 'good' });
  b.obj('pot', 76, 34);
  b.obj('pot', 76, 39);
  b.decor(O.Crate, 71, 34, true);
  b.spawn(72, 38, 'crab');
  b.spawn(75, 35, 'gull');
  b.extra(2, 75, 38, 'crab');
  b.extra(3, 73, 34, 'gull');
  // A narrow hook of sand shows at low water. The two jetties never share a stretch of sea.
  island(61, 57, 11.7, 5.1);
  island(68, 57, 5.2, 3.5);
  island(54, 58, 5.5, 3.5);
  planks(60, 50, 60, 53);
  island(61, 57, 4.2, 1.5, T.Shoal);
  vault(53, 55);
  b.obj('sign', 59, 60, { text: 'THE FISH QUAY • Wait for the foam to clear. Cross south on the pale sandbar. The tide waits for those already on it.' });
  b.decor(O.Statue, 67, 60, true);
  b.decor(O.Bollard, 62, 54, true);
  b.decor(O.Crate, 70, 54, true);
  b.decor(O.Barrel, 71, 55, true);
  b.obj('pot', 71, 59);
  b.obj('pot', 51, 60);
  b.obj('pot', 57, 53);
  b.spawn(59, 56, 'jelly');
  b.spawn(64, 57, 'hookhand');
  b.spawn(55, 60, 'crab');
  b.spawn(69, 57, 'crab');
  b.spawn(66, 54, 'gull');
  b.extra(2, 62, 57, 'hookhand');
  b.extra(2, 53, 59, 'crab');
  b.extra(3, 68, 61, 'jelly');
  // The fish quay, a crescent round the old harbour.
  island(61, 68, 8.5, 3.2);
  island(56, 67, 3.5, 2.7);
  for (const [y, x] of [[62, 60], [63, 61], [64, 62], [65, 62]]) {
    for (let i = x; i < x + 3; i++) {
      b.set(i, y, T.Shoal);
      coast.bar.push(y * W + i);
    }
  }
  b.obj('pot', 55, 65);
  b.obj('pot', 67, 66);
  b.decor(O.CrabPot, 56, 69);
  b.decor(O.Bollard, 66, 70, true);
  b.campfire(2, 63, 67, true);

  // ---------- Section 3: the Old Harbour ----------
  b.section(2);
  b.obj('sign', 58, 68, { text: 'THE OLD HARBOUR • Salvage lies west. To reach the tower, catch the gold current east. Steer with the bends. The blue streams carry you back.' });
  planks(61, 71, 61, 74);
  reef([56, 78], [57, 78], [57, 79], [66, 84], [75, 74], [81, 87], [68, 88], [90, 86], [50, 74], [54, 86]);
  b.decor(O.Buoy, 64, 79, true);
  b.decor(O.Buoy, 67, 83, true);
  b.decor(O.Buoy, 86, 84, true);
  b.spawn(52, 80, 'eel');
  b.spawn(69, 84, 'eel');
  b.spawn(84, 79, 'eel');
  b.extra(2, 60, 87, 'eel');
  b.extra(2, 95, 88, 'eel');
  b.extra(3, 76, 79, 'eel');
  // the wreck: her deck is still dry, her hold is not
  island(40, 79, 8.7, 3.3, T.Planks);
  island(42, 80, 2.5, 1.4, T.Shoal);
  b.decor(O.Mast, 39, 79, true);
  b.decor(O.Crate, 36, 77, true);
  b.decor(O.Barrel, 37, 81, true);
  b.decor(O.CrabPot, 45, 77);
  b.decor(O.Anchor, 48, 79, true);
  b.obj('chest', 35, 79, { loot: 'rare' });
  b.obj('pot', 34, 77);
  b.obj('pot', 34, 81);
  b.spawn(42, 80, 'hookhand');
  b.spawn(38, 80, 'crab');
  b.spawn(46, 78, 'gull');
  b.spawn(37, 78, 'gull');
  b.extra(2, 43, 79, 'hookhand');
  b.extra(2, 40, 77, 'crab');
  b.extra(3, 45, 81, 'jelly');
  // a vault in the south-west corner of the harbour, and a rock far across it: tier 1's second hiding place
  vault(31, 86);
  reef([107, 87], [109, 87], [108, 88]);
  // the bell rock: a strand under the tower's south wall
  island(100, 81, 13, 3.6);
  island(109, 80, 4, 3);
  island(93, 82, 4.5, 2.5);
  planks(86, 81, 89, 81);
  b.decor(O.Bollard, 90, 80, true);
  b.decor(O.Anchor, 108, 81, true);
  b.decor(O.Bones, 93, 82);
  b.obj('pot', 111, 79);
  b.obj('pot', 112, 82);
  b.obj('sign', 104, 80, { text: 'THE BELL TOWER • Count the notes. Dodge its answer, then strike. A shield cannot stop the rising sea. Stand in the clear band.' });
  b.spawn(110, 80, 'crab');
  b.extra(2, 107, 82, 'gull');
  b.extra(3, 111, 81, 'crab');
  b.campfire(3, 96, 80);

  // ---------- Section 4: the Belfry ----------
  b.section(3);
  b.decor(O.Bones, 100, 77);
  b.path([[100, 79], [101, 76], [101, 74]], 3);
  island(101, 73, 8.7, 4.6);
  island(97, 74, 2.4, 1.5, T.Shoal);
  island(105, 72, 2.6, 1.4, T.Shoal);
  b.obj('sconce', 97, 68, { frame: O.TSconce });
  b.obj('sconce', 105, 68, { frame: O.TSconce });
  b.obj('pot', 95, 70);
  b.obj('pot', 107, 76);
  b.decor(O.Statue, 95, 76, true);
  b.decor(O.Statue, 107, 70, true);
  b.decor(O.Bones, 100, 74);
  b.spawn(96, 74, 'hookhand');
  b.spawn(106, 71, 'hookhand');
  b.spawn(99, 71, 'jelly');
  b.spawn(104, 75, 'gull');
  b.extra(2, 105, 72, 'hookhand');
  b.extra(2, 97, 72, 'gull');
  b.extra(3, 103, 73, 'jelly');
  // the stair, and the sexton's cupboard off it
  b.path([[101, 70], [102, 67], [101, 63], [101, 60]], 2.6);
  b.rect(105, 63, 109, 67);
  b.rect(103, 65, 104, 66);
  b.obj('chest', 108, 64, { loot: 'good' });
  b.obj('pot', 105, 63);
  b.obj('pot', 109, 67);
  b.spawn(107, 65, 'jelly');
  b.spawn(106, 66, 'crab');
  b.extra(2, 108, 66, 'gull');
  b.obj('sign', 104, 66, { text: 'A ringer always leaves room for the sea. Keep moving when the floor turns red. Each crack changes the tune.' });
  b.decor(O.Anchor, 108, 67);
  for (let x = 100; x <= 102; x++) coast.steps.push(61 * W + x);
  // the belfry
  island(101, 54.5, 8.92, 6.49);
  b.obj('sconce', 96, 48, { frame: O.TSconce });
  b.obj('sconce', 106, 48, { frame: O.TSconce });
  b.obj('pot', 97, 49);
  b.obj('pot', 105, 49);
  b.obj('pot', 97, 60);
  b.obj('pot', 105, 60);
  b.decor(O.Bones, 97, 58);

  if (tier === 1) {
    adventurerSecrets(b);
    coast.pools.push([57 * W + 58, 56 * W + 53], [87 * W + 108, 87 * W + 31]);
  } else if (tier === 2) {
    veteranSecrets(b);
    coast.pools.push([8 * W + 31, 9 * W + 45]);
  } else {
    legendSecrets(b);
    coast.pools.push([74 * W + 97, 66 * W + 97]);
  }
  for (const [, inside] of coast.pools) b.set(inside % W, Math.floor(inside / W), T.Shoal);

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
    ambient: 0xe6def4, // a last wash of lilac over the sunlit sand
    water: b.water,
    coast,
  };
}

export const SECRETS = [
  [
    { id: 'u1', name: 'The custom house strongroom' },
    { id: 'u2', name: 'The lee of the far rock' },
  ],
  [{ id: 'v1', name: 'The beacon well' }],
  [{ id: 'w1', name: "The ringers' cupboard" }],
];

/** Tier 1, Adventurer. */
function adventurerSecrets(b: MapBuilder): void {
  // The custom house well drains into a pool on the market.
  b.section(1);
  b.rect(51, 54, 55, 56, T.TempleFloor);
  b.obj('pedestal', 53, 54, { prize: true, secret: 'u1' });
  b.obj('chest', 51, 55, { loot: 'good' });
  b.obj('pot', 55, 54);
  b.obj('pot', 55, 56);
  b.obj('secret', 51, 54, { secret: 'u1', w: 5, h: 3 });
  // The eastern reef connects to a cellar on the far side of the harbour.
  b.section(2);
  b.rect(29, 85, 33, 87, T.TempleFloor);
  b.decor(O.Bones, 30, 85);
  b.decor(O.CrabPot, 32, 86);
  b.obj('pedestal', 31, 85, { prize: true, secret: 'u2' });
  b.obj('chest', 29, 87, { loot: 'rare' });
  b.obj('pot', 33, 85);
  b.obj('pot', 33, 87);
  b.obj('secret', 29, 85, { secret: 'u2', w: 5, h: 3 });
}

/** Tier 2. Rest in the lee of the first reef. */
function veteranSecrets(b: MapBuilder): void {
  b.section(0);
  b.rect(43, 7, 47, 9, T.TempleFloor);
  b.decor(O.Anchor, 44, 7);
  b.decor(O.Bones, 46, 8);
  b.obj('pedestal', 45, 7, { prize: true, secret: 'v1' });
  b.obj('chest', 43, 8, { loot: 'rare' });
  b.obj('pot', 47, 7);
  b.obj('pot', 47, 9);
  b.obj('secret', 43, 7, { secret: 'v1', w: 5, h: 3 });
}

/** Tier 3. The tidal pool in the hall feeds a cistern under the stair. */
function legendSecrets(b: MapBuilder): void {
  b.section(3);
  b.rect(95, 63, 99, 67);
  b.rect(100, 63, 100, 67, T.TempleWall);
  b.obj('pedestal', 97, 64, { prize: true, secret: 'w1' });
  b.obj('chest', 95, 66, { loot: 'rare' });
  b.obj('shrine', 99, 63);
  b.obj('pot', 95, 63);
  b.obj('pot', 99, 67);
  b.obj('secret', 95, 63, { secret: 'w1', w: 5, h: 5 });
}
