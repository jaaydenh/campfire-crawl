// What the camp has to say for itself: one remark at each campfire, drawn from how the party got there, and how near
// the cat has come. Mood only: nothing here changes a number, and a camp with no remark is a camp like any other.
//
// The remarks are in the voice of the rest of the game: plain, short, and they explain nothing. Nobody is "he" or
// "she" in them: a hero is their name.

/** How the party came to this fire, since the one before it. Every list is in the party's order. */
export interface CampFacts {
  names: string[];
  /** How many times each hero fell. */
  falls: number[];
  /** How much of their health each walked in with, 0 to 1, before the rest. */
  hp: number[];
  /** Gold each picked up and kept. */
  gold: number[];
  kills: number;
  secrets: number;
  /** Lives the party holds now. */
  lives: number;
  /** Which campfire of the map this is, from 1, and how many the map has. */
  index: number;
  fires: number;
  /** It was raining on them as they came in. */
  wet: boolean;
  /** Conversations they stood and overheard. */
  heard: number;
  /** How near the cat is: see CAT. */
  cat: number;
}

/**
 * One thing the camp may say. `who` picks the hero it is about (their place in the party), or says true if it is
 * about nobody in particular, or null or false if it does not apply. In `text`, {A} is that hero, {B} is somebody
 * else of the party, and {n} is the number `n` gives. The heavier a remark, the likelier it is to be the one said.
 */
export interface Remark {
  id: string;
  weight: number;
  who(f: CampFacts): number | boolean | null;
  n?(f: CampFacts): number;
  text: string;
}

const most = (xs: number[]): number => xs.indexOf(Math.max(...xs));
const least = (xs: number[]): number => xs.indexOf(Math.min(...xs));
const anyone = (f: CampFacts): number => Math.floor(Math.random() * f.names.length);
const party = (f: CampFacts): boolean => f.names.length > 1;

export const REMARKS: Remark[] = [
  // --- falling ---
  { id: 'twice', weight: 9, who: (f) => (Math.max(...f.falls) === 2 ? most(f.falls) : null), text: '{A} fell twice. {A} is not talking about it.' },
  { id: 'often', weight: 9, who: (f) => (Math.max(...f.falls) > 2 ? most(f.falls) : null), n: (f) => Math.max(...f.falls), text: '{A} fell {n} times. Nobody is counting. {A} is.' },
  { id: 'once', weight: 6, who: (f) => (Math.max(...f.falls) === 1 ? most(f.falls) : null), text: '{A} went down back there. Nobody brings it up.' },
  { id: 'all', weight: 9, who: (f) => party(f) && f.falls.every((n) => n > 0), text: 'Everybody fell at least once. Nobody is keeping score.' },
  // --- how they are ---
  { id: 'fine', weight: 7, who: (f) => (Math.min(...f.hp) < 0.25 ? least(f.hp) : null), text: '{A} sits closest to the fire and says it is fine.' },
  { id: 'scratch', weight: 4, who: (f) => (f.kills >= 3 && f.hp.some((v, i) => v >= 1 && !f.falls[i]) ? f.hp.findIndex((v, i) => v >= 1 && !f.falls[i]) : null), text: "Not a scratch on {A}. It won't last." },
  { id: 'lastlife', weight: 8, who: (f) => f.lives === 1, text: 'One life left. Nobody says the number out loud.' },
  { id: 'nolives', weight: 8, who: (f) => f.lives <= 0, text: 'No lives left over. The stew still tastes good.' },
  // --- what they did ---
  { id: 'many', weight: 4, who: (f) => f.kills >= 10, n: (f) => f.kills, text: '{n} of them, on the way here. The fire does not ask.' },
  { id: 'none', weight: 6, who: (f) => f.kills === 0, text: 'Nobody had to fight to get here. It feels like luck.' },
  { id: 'gold', weight: 4, who: (f) => (Math.max(...f.gold) >= 15 ? most(f.gold) : null), text: '{A} counts the gold twice. It is the same both times.' },
  { id: 'secret', weight: 6, who: (f) => f.secrets > 0, text: 'They found a place that was hidden. Everyone is still pleased about it.' },
  { id: 'heard', weight: 7, who: (f) => (f.heard > 0 ? anyone(f) : null), text: 'They were only talking, back there. {A} keeps thinking about it.' },
  // --- where they are ---
  { id: 'wet', weight: 6, who: (f) => f.wet, text: 'Everyone is damp. The fire helps.' },
  { id: 'lastfire', weight: 5, who: (f) => f.index >= f.fires, text: 'The last fire before whatever is ahead. Nobody hurries the stew.' },
  // --- the cat (see CAT) ---
  { id: 'cat1', weight: 6, who: (f) => f.cat === 1, text: 'Something small is watching from the dark. It has not made up its mind.' },
  { id: 'cat2', weight: 6, who: (f) => f.cat === 2, text: "There is a cat at the edge of the light. It is nobody's cat." },
  { id: 'cat3', weight: 6, who: (f) => f.cat === 3, text: 'The cat is closer tonight. Nobody looks straight at it.' },
  { id: 'cat4', weight: 8, who: (f) => f.cat === 4, text: 'The cat has decided. It is asleep by the fire.' },
  // --- nothing much: there is always one of these to say ---
  { id: 'boots', weight: 2, who: (f) => (party(f) ? anyone(f) : null), text: '{A} has taken their boots off. {B} has moved upwind.' },
  { id: 'goat', weight: 2, who: (f) => (party(f) ? anyone(f) : null), text: '{A} tells the one about the goat again.' },
  { id: 'listener', weight: 2, who: (f) => (party(f) ? null : 0), text: '{A} talks to the fire. The fire is a good listener.' },
  { id: 'quiet', weight: 1, who: () => true, text: 'Nobody says much. It is that kind of quiet.' },
];

/** The longest a remark may be once its names are filled in, so it fits on one line of the camp's bar. */
export const REMARK_MAX = 80;

/** A remark with its names and number filled in. */
export function sayRemark(r: Remark, f: CampFacts, who: number | true): string {
  const a = who === true ? 0 : who;
  // somebody else: the next of the party round from them
  const b = (a + 1 + Math.floor(Math.random() * Math.max(1, f.names.length - 1))) % f.names.length;
  return r.text.replaceAll('{A}', f.names[a] ?? '').replaceAll('{B}', f.names[b] ?? '').replaceAll('{n}', String(r.n?.(f) ?? 0));
}

/**
 * What the camp says this time: one of the remarks that fit, the heavier the likelier, and not one of `said`, the
 * ones this run has heard already, unless nothing else fits.
 */
export function pickRemark(f: CampFacts, said: string[] = []): { id: string; text: string } {
  const fits = REMARKS.map((r) => ({ r, who: r.who(f) })).filter((x): x is { r: Remark; who: number | true } => x.who !== null && x.who !== false);
  const fresh = fits.filter((x) => !said.includes(x.r.id));
  const from = fresh.length ? fresh : fits;
  let roll = Math.random() * from.reduce((n, x) => n + x.r.weight, 0);
  const pick = from.find((x) => (roll -= x.r.weight) < 0) ?? from[from.length - 1];
  return { id: pick.r.id, text: sayRemark(pick.r, f, pick.who) };
}

/**
 * The cat. At the first campfire of a run it is two eyes in the dark; at each one after it has come a little nearer,
 * and at the last it is asleep by the fire. 0 is no cat, 1 the eyes, 2 sat at the edge of the light, 3 sat nearer,
 * 4 asleep by the fire. It can be stroked once it is near enough to reach.
 */
export const CAT = { eyes: 1, edge: 2, near: 3, home: 4, reach: 3 } as const;

/** How near the cat is at campfire `index` (from 1) of a map with `fires` of them. */
export function catAt(index: number, fires: number): number {
  if (index < 1) return 0;
  if (index >= fires && fires > 1) return CAT.home;
  return Math.min(CAT.near, index);
}
