import { O, T } from '../art/manifest';
import type { RunState } from '../types';
import { weatherOf, type MapObject } from '../world/mapdef';
import type { World } from './world';

export const ferry = [16, 15, 14, 13];

// An optional spur off the west bank. No tile in a puzzle or on the route to
// the next checkpoint changes, even when a storm opens the eastern passage.
export function discoveries(w: World, r: RunState): void {
  if (r.flags.includes('practice')) return;
  const weather = weatherOf(w.def, r.seed);
  const add = (id: string, x: number, y: number, frame: O, section = 0, chest = false, solid = false) => {
    const d: MapObject = { id, x, y, section, type: chest ? 'chest' : 'decor', frame, loot: 'common', ...(solid ? { solid } : {}) };
    w.objs.push({ def: d, x, y, open: r.flags.includes('o:' + id), lit: false, on: false, pressed: false, exists: true, up: false, timer: 0 });
  };
  if (r.mapId === 'map1') {
    add('hollow-stump', 26, 61, O.Stump);
    if (weather === 'shower') {
      for (const x of [25, 26, 27]) add('rain-cap-' + x, x, 60 + (x === 25 ? 1 : 0), O.Mushroom);
    }
    // The grove already has a guardian and a chest. Keep its spawn ID for old saves.
    if (weather !== 'clear') w.spawns = w.spawns.map(sp => sp.x === 27 && sp.y === 59 ? { ...sp, options: ['bear'] } : sp);
  } else if (r.mapId === 'map2') {
    const launched = r.flags.includes('o:ferry');
    add('ferry', 72, launched ? 14 : 17, O.Boat, 1);
    add('drowned-bell', 70, 16, O.LampOff, 1);
    const set = (x: number, y: number, tile: T) => { w.tiles[w.idx(x, y)] = tile; };
    for (let x = 71; x <= 73; x++) for (let y = 10; y <= 12; y++) set(x, y, T.Mud);
    if (launched) for (const y of ferry) set(72, y, T.Raft);
    add('ferry-cache', 72, 11, O.ChestClosed, 1, true);
    if (weather === 'storm') {
      for (let x = 74; x <= 78; x++) set(x, 12, T.Raft);
      for (let y = 13; y <= 17; y++) set(78, y, T.Raft);
      // The warning sign at (78,18) is solid. Bend east to land beside it.
      set(79, 17, T.Raft);
      set(79, 18, T.Raft);
      add('storm-cache', 77, 12, O.Stump, 1);
    }
  } else if (r.mapId === 'map3') {
    add('namesake', 14, 106, O.Headstone);
    add('watcher', 19, 78, O.Statue);
    if (weather === 'fog') add('fog-offering', 18, 83, O.Mushroom);
  } else if (r.mapId === 'map4') {
    add('waymark', 16, 110, O.Cairn);
    // a storm brings down a pine in the high pasture, and what a shepherd once hid in it
    if (weather === 'storm') add('split-pine', 29, 88, O.Stump);
  } else if (r.mapId === 'map5') {
    add('likeness', 14, 20, O.GlassFigure, 0, false, true); // it stands in the open sand south of the road, in nobody's way
  }
}
