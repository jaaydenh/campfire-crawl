import { seeded } from '../rng';
import type { Errand, MapObject, MonsterSpawn } from '../world/mapdef';

// Keep the first traveller on its own seed stream so older saves still meet the same person.
const SITES: Record<string, [number, number][]> = {
  map1: [[35, 45], [71, 26]],
  map2: [[40, 19], [105, 19]],
  map3: [[27, 69], [39, 26]],
  map4: [[27, 82], [44, 26]],
  map5: [[28, 25], [65, 25]],
};

// Each optional errand ends at the next fire.
export const ERRANDS: Record<string, Record<Errand, [request: string, memory: string]>> = {
  map1: {
    rescue: ['The wolves scattered my pack. Take this kettle to the next fire. Eight gold for the trouble.', 'The trader’s kettle whistles. Something in the trees whistles back.'],
    herbs: ['Hold still. Pine resin seals a cut. Warm the rest at your next fire for me.', 'The pot of pine resin smells like the first mile of the woods.'],
    arrows: ['I pulled these out of a bandit target. Dry the spare feathers by your fire, will you?', 'The fletcher’s feathers curl in the heat. The cat notices.'],
  },
  map2: {
    rescue: ['Eight gold for getting me out. Hang this ferry lantern up when you stop.', 'The ferry lantern sways. There is no wind here.'],
    herbs: ['This will sting. Take the leechwort with you and dry it over the embers.', 'The leechwort crackles. Everyone checks their ankles again.'],
    arrows: ['Good reed shafts. Take a bundle and listen for the hollow ones at the fire.', 'One of the reed shafts sings the ferryman’s tune.'],
  },
  map3: {
    rescue: ['I owe you eight gold. Leave these flowers on a grave by the next fire.', 'The trader’s flowers are on a grave. Someone has added one.'],
    herbs: ['Yew salve for the wound. Burn the old dressing before the dead catch the scent.', 'The last scrap of bandage burns. The scratching stops.'],
    arrows: ['These were buried with an archer. Take them. Say a kind word for her at the fire.', 'Someone toasts the archer. A bowstring hums in the dark.'],
  },
  map4: {
    rescue: ['The wind took my mule and most of my nerve. Take this storm lantern to the next fire. Eight gold for the trouble.', 'The trader’s storm lantern burns steady. The wind goes round it.'],
    herbs: ['Hold still. Edelweiss for the cut. Steep what is left at your next fire.', 'The edelweiss tea goes round. For a moment nobody is cold.'],
    arrows: ['Fletched with harpy feathers, these. Singe the spares at your fire so they fly true.', 'The harpy feathers singe. Something high up shrieks, once.'],
  },
  map5: {
    rescue: ['The glass took my boots and the sun took the rest. Take this smoked glass to the next fire. Eight gold for the trouble.', 'The trader’s smoked glass shows the fire small and far away, and somehow kinder.'],
    herbs: ['Hold still. Aloe for the burn. Lay what is left by your next fire, out of the sun.', 'The aloe sweats by the fire. For a moment nobody squints.'],
    arrows: ['Glass-tipped, these. They ring when they fly. Warm the spares at your fire, or the tips crack in the cold.', 'One of the glass tips sings by the fire. Nobody admits to humming along.'],
  },
};

const VISITORS = [
  { name: 'Stranded Trader', sprite: 1, encounter: 'rescue' },
  { name: 'Travelling Herbalist', sprite: 3, encounter: 'herbs' },
  { name: 'Lost Fletcher', sprite: 0, encounter: 'arrows' },
] as const;

export function visitor(map: string, seed: number): (MapObject & { encounter: Errand }) | undefined {
  const sites = SITES[map];
  if (!sites) return;
  const roll = seeded(seed, 'visitor:' + map);
  const section = roll.int(0, sites.length - 1);
  const [x, y] = sites[section];
  const v = roll.pick(VISITORS);
  return { ...v, lines: [ERRANDS[map][v.encounter][0]], id: 'roadVisitor', type: 'npc', x, y, section };
}

/** The second stop is always beyond the first two fires. The host and guests build
 * the same object list, including spent encounters, to keep snapshot indexes stable. */
const STOPS: Record<string, [section: number, x: number, y: number][]> = {
  map1: [[2, 100, 20], [3, 122, 64]],
  map2: [[2, 138, 23], [3, 140, 68]],
  map3: [[2, 124, 26], [3, 138, 65]],
  map4: [[2, 84, 22], [3, 73, 62]],
  map5: [[2, 82, 62], [3, 58, 95]],
};

const OFFERS = {
  wounded: {
    name: 'Wounded Traveller', hp: 5, gold: 12,
    prompt: 'Give 5 HP for 12 gold', result: 'The traveller can walk again. +12 gold.',
    request: 'One heart would get me home. Give me 5 HP and my last 12 gold are yours.',
    memory: 'A second set of tracks follows the party all the way to the fire.',
  },
  smith: {
    name: 'Travelling Smith', hp: 0, gold: -15,
    prompt: 'Pay 15 gold for +10% damage', result: 'Might charm fitted. +10% damage this run.',
    request: 'I can hammer a might charm into your gear. Fifteen gold for 10% more damage for the rest of this run.',
    memory: 'The smith’s mark is still warm. Tap it and the whole blade sings.',
  },
  bargain: {
    name: 'Blood Shrine', hp: 8, gold: 0,
    prompt: 'Offer 8 HP for one party life', result: 'The shrine grants +1 party life.',
    request: 'Eight drops of blood for an ember. Offer 8 HP and the party gains one life.',
    memory: 'A red coal beats like a tiny heart under the logs.',
  },
};

export function offerOf(d: MapObject) {
  const k = d.encounter;
  return k === 'wounded' || k === 'smith' || k === 'bargain' ? OFFERS[k] : undefined;
}

const GUARDS: Record<string, [arguing: string, sleeper: string]> = {
  map1: ['bandit', 'wolf'], map2: ['lizard', 'leech'], map3: ['skeleton', 'wraith'],
  map4: ['watchman', 'ram'],
  map5: ['glazier', 'shardling'],
};

export function roadEvents(map: string, seed: number) {
  const objects: MapObject[] = [], spawns: MonsterSpawn[] = [];
  const first = visitor(map, seed);
  if (!first) return { objects, spawns };
  objects.push(first);
  if (first.encounter === 'rescue') {
    // Saved runs record this spawn as roadWolf in r.dead, even when the map uses a different guard.
    spawns.push({ id: 'roadWolf', section: first.section, x: first.x + 1, y: first.y, options: [GUARDS[map][1]], role: 'rescue' });
  }
  const roll = seeded(seed, 'wayside:' + map);
  if (!roll.chance(0.75)) return { objects, spawns };
  const [section, x, y] = roll.pick(STOPS[map]);
  const encounter = roll.pick(['quarrel', 'hoard', 'wounded', 'smith', 'bargain'] as const);
  const stop = { id: 'wayside', section, x, y, encounter };
  if (encounter === 'quarrel' || encounter === 'hoard') {
    objects.push({ ...stop, type: 'chest', loot: 'good' });
    const [arguing, sleeper] = GUARDS[map];
    if (encounter === 'quarrel') {
      for (const dx of [-1, 1]) spawns.push({ id: 'roadGuard' + dx, section, x: x + dx, y, options: [arguing], role: 'quarrel' });
    } else {
      spawns.push({ id: 'roadSleeper', section, x: x + 1, y, options: [sleeper], role: 'sleep' });
    }
  } else if (encounter === 'bargain') {
    objects.push({ ...stop, type: 'shrine', name: OFFERS.bargain.name });
  } else {
    objects.push({ ...stop, type: 'npc', name: OFFERS[encounter].name, sprite: encounter === 'smith' ? 4 : 2 });
  }
  return { objects, spawns };
}
