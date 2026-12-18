import { seeded } from '../rng';
import type { MapObject } from '../world/mapdef';

// One visitor per run, in either of the first two sections. These clearings have room
// for the party on every tier. The visitor is appended after authored objects so their IDs stay put.
const SITES: Record<string, [number, number][]> = {
  map1: [[35, 45], [71, 26]],
  map2: [[40, 19], [105, 19]],
  map3: [[27, 69], [39, 26]],
};

const VISITORS = [
  { name: 'Stranded Trader', sprite: 1, encounter: 'rescue', lines: ['I thought I was stuck here all night. Here, eight gold for the road.'] },
  { name: 'Travelling Herbalist', sprite: 3, encounter: 'herbs', lines: ["Bitter, isn't it? Hold still while I tie the bandage."] },
  { name: 'Lost Fletcher', sprite: 0, encounter: 'arrows', lines: ['I took a wrong turn looking for straight branches. These shafts are yours.'] },
] as const;

export function visitor(map: string, seed: number): MapObject | undefined {
  const sites = SITES[map];
  if (!sites) return;
  const roll = seeded(seed, 'visitor:' + map);
  const section = roll.int(0, sites.length - 1);
  const [x, y] = sites[section];
  const v = roll.pick(VISITORS);
  return { ...v, lines: [...v.lines], id: 'roadVisitor', type: 'npc', x, y, section };
}
