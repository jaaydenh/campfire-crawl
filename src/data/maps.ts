import type { MapDef } from '../world/mapdef';
import { buildMap1 } from './map1';
import { buildMap2 } from './map2';
import { buildMap3 } from './map3';
import { buildMap4 } from './map4';
import { buildMap5 } from './map5';
import { buildBell } from './bell';
import { tierDef } from './tiers';

export interface MapInfo {
  id: string;
  /** Its place on the road, from 1. A hidden place is on no road: its number is 0, and `place` says which it is. */
  number: number;
  /** A hidden place of the world map (see atlas.ts): open once the party has found it, whatever else is unlocked. */
  place?: string;
  name: string;
  blurb: string;
  build?: (tier: number) => MapDef; // undefined until the map is made
}

export const MAPS: MapInfo[] = [
  { id: 'map1', number: 1, name: 'Whispering Woods', blurb: 'Forest into the bandit cave', build: buildMap1 },
  { id: 'map2', number: 2, name: 'The Drowned Mire', blurb: 'Swamp into the sunken temple', build: buildMap2 },
  { id: 'map3', number: 3, name: 'Hollow Graves', blurb: 'Graveyard into the crypt', build: buildMap3 },
  { id: 'map4', number: 4, name: 'Stormwatch Pass', blurb: 'Mountain pass into the fortress', build: buildMap4 },
  { id: 'map5', number: 5, name: 'The Scoured Waste', blurb: 'Glass desert into the mausoleum of mirrors', build: buildMap5 },
  { id: 'map6', number: 6, name: 'Frostfall', blurb: 'Snowfield into the ice cavern' },
  { id: 'map7', number: 7, name: 'Cinderpeak', blurb: 'Volcano into the forge' },
  { id: 'map8', number: 8, name: 'The Cursed City', blurb: "City into the dark lord's castle" },
  { id: 'bell', number: 0, place: 'bell', name: 'The Sunken Bell', blurb: 'By skiff through the drowned harbour to the bell tower', build: buildBell },
];

const cache = new Map<string, MapDef>();
/**
 * A map as it is on a difficulty tier. The layout, puzzles and shared monsters are the same on every tier;
 * the secrets, their prizes and the items a first clear unlocks belong to the tier.
 */
export function getMap(id: string, tier: number | undefined = 1): MapDef {
  const t = tierDef(tier).tier;
  let m = cache.get(`${id}:${t}`);
  if (!m) {
    const info = MAPS.find((x) => x.id === id);
    if (!info?.build) throw new Error(`Map ${id} is not available`);
    m = info.build(t);
    cache.set(`${id}:${t}`, m);
  }
  return m;
}
