// The world as the camp's map shows it: where each map lies on the sheet, the hidden places that only a save
// which has earned them gets to see, and how much of it all a save knows.
import type { AtlasArt, Biome, Landmark, Shown } from './art/worldmap';
import { MAPS, getMap } from './data/maps';
import { TIERS } from './data/tiers';
import { tierClears } from './run';
import type { SaveFile } from './types';

export interface Place {
  /** A map's id, 'camp', or a hidden place's own id. */
  id: string;
  /** Where it stands on the sheet, in sheet pixels. */
  x: number;
  y: number;
  biome: Biome;
  landmark: Landmark;
  /** How far its kind of country spreads round it, and how far knowing it clears the fog. */
  reach: number;
  /** The land it stands on: the two radii of a rough oval. */
  land: readonly [number, number];
  /** Set on a place that is not one of the numbered maps. It is off the sheet until the save has heard of it. */
  hidden?: {
    name: string;
    blurb: string;
    /** What the party has heard, shown while the place is only a question mark. It says how the place is found. */
    rumour: string;
    heard: (s: SaveFile) => boolean;
    found: (s: SaveFile) => boolean;
  };
}

export const CAMP = 'camp';

const cleared = (s: SaveFile, mapId: string): boolean => (s.knowledge[mapId]?.clears ?? 0) > 0;

/** True once the save has found every secret a map holds on any one of its tiers. */
function everySecret(s: SaveFile, mapId: string): boolean {
  const found = s.knowledge[mapId]?.secrets ?? [];
  return TIERS.some((t) => {
    const secrets = getMap(mapId, t.tier).secrets;
    return secrets.length > 0 && secrets.every((x) => found.includes(x.id));
  });
}

/**
 * Twelve places: the camp, the eight maps in the order the road runs through them, and three that are hidden.
 * The sheet has room for more: the north-west sea, the far east and whatever lay on the torn-off corner.
 */
export const PLACES: Place[] = [
  { id: CAMP, x: 112, y: 404, biome: 'shore', landmark: 'camp', reach: 62, land: [62, 34] },
  { id: 'map1', x: 172, y: 356, biome: 'forest', landmark: 'cave', reach: 100, land: [105, 66] },
  { id: 'map2', x: 310, y: 392, biome: 'swamp', landmark: 'temple', reach: 88, land: [85, 50] },
  { id: 'map3', x: 385, y: 310, biome: 'graves', landmark: 'crypt', reach: 90, land: [100, 75] },
  { id: 'map4', x: 262, y: 216, biome: 'peaks', landmark: 'fort', reach: 104, land: [115, 90] },
  { id: 'map5', x: 515, y: 276, biome: 'desert', landmark: 'tomb', reach: 100, land: [105, 80] },
  { id: 'map6', x: 368, y: 118, biome: 'snow', landmark: 'icecave', reach: 104, land: [115, 72] },
  { id: 'map7', x: 560, y: 136, biome: 'fire', landmark: 'volcano', reach: 92, land: [90, 75] },
  { id: 'map8', x: 656, y: 258, biome: 'city', landmark: 'castle', reach: 80, land: [62, 85] },
  {
    id: 'cove',
    x: 84,
    y: 268,
    biome: 'shore',
    landmark: 'ship',
    reach: 56,
    land: [56, 48],
    hidden: {
      name: "Smugglers' Cove",
      blurb: "A landing under the cliffs. The Chief's men never kept their loot in the cave for long: this is where it went out to sea.",
      rumour: 'The bandits carried their loot down to the sea somewhere on this coast. The path is known only to a party that has found every secret of the Whispering Woods on one tier.',
      heard: (s) => cleared(s, 'map1'),
      found: (s) => cleared(s, 'map1') && everySecret(s, 'map1'),
    },
  },
  {
    id: 'bell',
    x: 452,
    y: 434,
    biome: 'isle',
    landmark: 'bell',
    reach: 44,
    land: [24, 15],
    hidden: {
      name: 'The Sunken Bell',
      blurb: 'A bell tower on a rock in the southern sea: all that still stands above water of whatever the temple once served.',
      rumour: 'On still nights a bell is heard from out at sea, south of the Mire. The ferryman will row out only for a party that has cleared the Drowned Mire on Veteran.',
      heard: (s) => cleared(s, 'map2'),
      found: (s) => tierClears(s, 'map2', 2) > 0,
    },
  },
  {
    id: 'barrow',
    x: 170,
    y: 140,
    biome: 'moor',
    landmark: 'barrow',
    reach: 66,
    land: [85, 62],
    hidden: {
      name: 'The Nameless Barrow',
      blurb: 'A mound on the high moor with a ring of stones round it. One name was cut from every stone in Hollow Graves, and whoever bore it lies here.',
      rumour: 'One name has been cut from every stone in Hollow Graves. Whoever bore it was buried far away, and the way there is shown only to a party that has cleared Hollow Graves on Legend.',
      heard: (s) => cleared(s, 'map3'),
      found: (s) => tierClears(s, 'map3', 3) > 0,
    },
  },
];

export const placeOf = (id: string): Place | undefined => PLACES.find((p) => p.id === id);

/** The roads on the sheet. `bend` bows each to one side so that no two run along each other. */
export const ROADS: { from: string; to: string; bend: number }[] = [
  { from: CAMP, to: 'map1', bend: -8 },
  { from: 'map1', to: 'map2', bend: 14 },
  { from: 'map2', to: 'map3', bend: 12 },
  { from: 'map3', to: 'map4', bend: -18 },
  { from: 'map4', to: 'map5', bend: -34 },
  { from: 'map5', to: 'map6', bend: 26 },
  { from: 'map6', to: 'map7', bend: -16 },
  { from: 'map7', to: 'map8', bend: -14 },
  { from: 'map1', to: 'cove', bend: 12 },
  { from: 'map2', to: 'bell', bend: -14 },
  { from: 'map4', to: 'barrow', bend: 10 },
];

/**
 * What a save knows of a place.
 * camp: the camp itself. play: a map that is open and built. unbuilt: open, but its map has not been made yet.
 * next: the map after the last open one, seen only as a sketch. rumour: a hidden place the party has heard of.
 * found: a hidden place the party has found, whose map has not been made yet (one that has is `play`). hidden: not on
 * the sheet at all.
 */
export type PlaceState = 'camp' | 'play' | 'unbuilt' | 'next' | 'rumour' | 'found' | 'hidden';

export function placeState(save: SaveFile, id: string): PlaceState {
  if (id === CAMP) return 'camp';
  const p = placeOf(id);
  if (!p) return 'hidden';
  const info = MAPS.find((m) => m.id === id);
  if (p.hidden) return !p.hidden.found(save) ? (p.hidden.heard(save) ? 'rumour' : 'hidden') : info?.build ? 'play' : 'found';
  if (!info) return 'hidden';
  if (info.number <= save.mapsUnlocked) return info.build ? 'play' : 'unbuilt';
  return info.number === save.mapsUnlocked + 1 ? 'next' : 'hidden';
}

/** True for a map the save may set out for: one on the road that is open, or a hidden place it has found. */
export const mapOpen = (save: SaveFile, id: string): boolean => placeState(save, id) === 'play';

const SHOWN: Record<PlaceState, Shown> = { camp: 3, play: 3, unbuilt: 3, found: 3, next: 2, rumour: 1, hidden: 0 };

/** What to paint for this save, and a key that changes whenever the painting would. */
export function atlasOf(save: SaveFile): { art: AtlasArt; key: string } {
  const states = PLACES.map((p) => placeState(save, p.id));
  const index = (id: string): number => PLACES.findIndex((p) => p.id === id);
  // a road to a hidden place is not on the sheet until the party has heard of the place, and stays dotted until they find it
  const routes = ROADS.filter((r) => states[index(r.to)] !== 'hidden').map((r) => {
    const map = MAPS.find((m) => m.id === r.from);
    return { from: index(r.from), to: index(r.to), bend: r.bend, walked: r.from === CAMP ? save.runsPlayed > 0 : !!map && states[index(r.to)] !== 'rumour' && cleared(save, r.from) };
  });
  const art: AtlasArt = { spots: PLACES.map((p, i) => ({ x: p.x, y: p.y, biome: p.biome, landmark: p.landmark, reach: p.reach, land: p.land, shown: SHOWN[states[i]] })), routes };
  return { art, key: states.join() + '|' + routes.map((r) => `${r.to}${r.walked ? 'w' : ''}`).join() };
}
