// Monsters that stand talking while they think nobody is listening (design document, section 10, "Overheard").
// Two or three of one kind that start near each other may gather into a huddle. They begin a conversation when a hero
// first has them in sight, in bubbles over their heads, and go on until one of them notices somebody.
//
// Only two things here touch a rule. A huddle is busy, so it hears less far than its monsters would alone: near
// enough that it can be seen, and overheard, first. And what one of them notices, all of them notice at once.
// The host runs it. Guests get bubbles through speak and moving props through sprite snapshots.
import { F } from '../art/manifest';
import { CHAT_MAPS, CHEST, LOSS, NAMES, QUARRELS, VOICE_OF, castOf, chatsFor, wordsOf, type Chat } from '../data/chatter';
import { run } from '../core';
import { TILE } from '../types';
import type { Huddle, Mon } from './ents';
import type { GameScene } from './scene';

/** A debug aid: `?chat` in the address makes every group that could talk do so. */
const FORCED = typeof location !== 'undefined' && new URLSearchParams(location.search).has('chat');
/** The share of the groups that could talk which do, in a run. */
export const CHAT_SHARE = 0.8;
/** A group with a sleeper in it talks half as often: the rest of the time the sleeper sleeps on, to be found asleep. */
const SLEEPER_SHARE = 0.5;
/** How far a huddle hears, in tiles, when that is nearer than its monsters hear alone. */
export const CHAT_HEARING = 3.5;
/** Monsters that start within this many tiles of each other may gather. */
export const CHAT_REACH = 5;
/** How fast they walk to each other, as a share of their speed. */
const GATHER = 0.45;
/** How far apart two of them stand, in pixels. */
const GAP = 9;
/** How long a line stays up: this, and so much more for each letter. A picture counts as a few. */
const LINE_MS = 1150;
const LETTER_MS = 62;
const PIC_LETTERS = 4;
/** The silence between one line and the next, ms. */
const BEAT_MS = 320;
/** How long they have been watched before they start, and before they find something else to say, ms. */
const FIRST_MS = [500, 900];
const NEXT_MS = [5000, 9000];
/** How long those left take to look up when one of them is felled out of nowhere, ms. */
const SHOCK_MS = 1100;
/** The bob a speaker gives as a line starts, ms. */
export const TALK_BOB = 240;
/** How high over a monster's feet its bubble's tail ends, by voice, in pixels. */
const HEAD = { outlaw: 15, slime: 10, marsh: 15, bones: 16, watch: 16, veiled: 16 };

const tile = (px: number): number => Math.floor(px / TILE);
const between = ([lo, hi]: number[]): number => lo + Math.random() * (hi - lo);
const any = <V>(list: V[]): V => list[Math.floor(Math.random() * list.length)];

/**
 * What this session remembers, across turns and attempts: the conversations already overheard, so the next one is
 * new until they have all been said, and the monsters beaten in an attempt that failed, who have come back since.
 */
const overheard = new Set<string>();
const fellOnce = new Set<string>();
const fellKey = (m: Mon): string => `${run().mapId}:${run().seed}:${m.spawnId}`;
let nextId = 1;

/** A monster placed by the map has been beaten. If the attempt fails it will be back, and may say so. */
export function chatFelled(m: Mon): void {
  if (m.spawnId) fellOnce.add(fellKey(m));
}

/** True when a small body can walk the straight line between two points. */
function clearWalk(s: GameScene, x0: number, y0: number, x1: number, y1: number): boolean {
  const n = Math.max(1, Math.ceil(Math.hypot(x1 - x0, y1 - y0) / 6));
  for (let i = 0; i <= n; i++) if (s.hits(x0 + ((x1 - x0) * i) / n, y0 + ((y1 - y0) * i) / n, 4, false)) return false;
  return true;
}

/**
 * Where a group would stand: side by side, since a monster only ever faces left or right, with a third behind and
 * between. The one that starts furthest left takes the left. Null if there is nowhere each of them can walk straight to.
 */
function standing(s: GameScene, mons: Mon[]): { order: Mon[]; spots: { x: number; y: number }[] } | null {
  const order = [...mons].sort((a, b) => a.homeX - b.homeX);
  if (order.length === 3) order.push(order.splice(1, 1)[0]); // left, right, then the one in the middle
  const offs = order.length === 2 ? [[-GAP, 0], [GAP, 0]] : [[-GAP - 2, 2], [GAP + 2, 2], [0, -8]];
  const mid = { x: mons.reduce((sum, m) => sum + m.homeX, 0) / mons.length, y: mons.reduce((sum, m) => sum + m.homeY, 0) / mons.length };
  for (const c of [mid, ...mons.map((m) => ({ x: m.homeX, y: m.homeY }))]) {
    const spots = offs.map(([ox, oy]) => ({ x: Math.round(c.x + ox), y: Math.round(c.y + oy) }));
    if (spots.every((p, i) => clearWalk(s, order[i].homeX, order[i].homeY, p.x, p.y))) return { order, spots };
  }
  return null;
}

/** A name for each of a group that has names: its own for the whole run, and no two in a group alike. */
function nameThem(mons: Mon[]): Map<Mon, string> {
  const names = new Map<Mon, string>();
  for (const m of mons) {
    if (VOICE_OF[m.def.id].voice !== 'outlaw') continue;
    let n = 0;
    for (const ch of fellKey(m)) n = (n * 31 + ch.charCodeAt(0)) % 9973;
    while ([...names.values()].includes(NAMES[n % NAMES.length])) n++;
    names.set(m, NAMES[n % NAMES.length]);
  }
  return names;
}

function gather(s: GameScene, mons: Mon[], spots: Huddle['spots'], opening?: Chat): void {
  const hd: Huddle = {
    mons, spots, names: nameThem(mons), opening, chat: null, cast: [], line: 0, t: 0,
    rest: opening ? 100 : between(FIRST_MS), shock: 0, id: nextId++,
  };
  for (const m of mons) {
    m.chat = hd;
    m.doze = false;
  }
  s.huddles.push(hd);
}

/**
 * Gathers the monsters of an attempt into huddles, once they have been placed, on a map they talk on. Only ones the map placed, of a kind
 * that talks, that start near another of their voice. One that would have slept is awake if it is talking. What lies
 * in wait keeps waiting.
 */
export function formHuddles(s: GameScene): void {
  s.huddles = [];
  if (!CHAT_MAPS.includes(run().mapId)) return;
  const voiceOf = (m: Mon) => VOICE_OF[m.def.id]?.voice;
  const guards = s.mons.filter(m => m.role === 'quarrel');
  if (guards.length === 2) {
    const spots = guards.map(m => ({ x: m.homeX, y: m.homeY }));
    gather(s, guards, spots, QUARRELS[run().mapId]);
  }
  const free = s.mons.filter((m) => m.spawnId && !m.role && !m.boss && !m.def.lurks && voiceOf(m));
  const taken = new Set<Mon>();
  const apart = (a: Mon, b: Mon): number => Math.hypot(a.homeX - b.homeX, a.homeY - b.homeY);
  for (const m of free) {
    if (taken.has(m)) continue;
    const near = free
      .filter((o) => o !== m && !taken.has(o) && voiceOf(o) === voiceOf(m) && apart(m, o) <= CHAT_REACH * TILE)
      .sort((a, b) => apart(m, a) - apart(m, b))
      .slice(0, 2);
    const share = CHAT_SHARE * ([m, ...near].some((o) => o.doze) ? SLEEPER_SHARE : 1);
    if (!near.length || (!FORCED && Math.random() >= share)) continue;
    // all three if they can stand together, or else the nearest two
    const stand = standing(s, [m, ...near]) ?? (near.length > 1 ? standing(s, [m, near[0]]) : null);
    if (!stand) continue;
    gather(s, stand.order, stand.spots);
    for (const o of stand.order) taken.add(o);
  }
}

/** Where a monster in a huddle stands. */
export function chatSpot(m: Mon): { x: number; y: number } {
  const hd = m.chat!;
  return hd.spots[hd.mons.indexOf(m)];
}

/** How far a monster hears, in pixels: less in a huddle than alone. */
export const chatHearing = (m: Mon): number => Math.min(m.def.aggro, m.role === 'quarrel' ? 2 : CHAT_HEARING) * TILE;

/** How fast a monster walks to its place in a huddle. */
export const gatherSpeed = (m: Mon): number => m.def.speed * GATHER;

/** Ends a huddle: nobody in it is talking to anybody any more. Whatever was being said is cut off. */
function scatter(s: GameScene, hd: Huddle): void {
  for (const o of hd.mons) o.chat = null;
  hd.mons = [];
  hd.chat = null;
  s.hush(hd.id);
}

/**
 * One of a huddle has noticed somebody, so the talk stops in the middle of a word. Returns the others, who have now
 * noticed too.
 */
export function chatBreak(s: GameScene, m: Mon): Mon[] {
  const hd = m.chat;
  if (!hd) return [];
  const others = hd.mons.filter((o) => o !== m && !o.dead);
  scatter(s, hd);
  return others;
}

/**
 * One of a huddle has been felled before any of them had noticed anyone. Those left are a moment working out what
 * happened: one of them says the fallen one's name, and then they look up.
 */
export function chatLoss(s: GameScene, m: Mon): void {
  const hd = m.chat;
  if (!hd) return;
  m.chat = null;
  const at = hd.mons.indexOf(m);
  hd.mons.splice(at, 1);
  hd.spots.splice(at, 1);
  hd.chat = null;
  if (!hd.mons.length) {
    s.hush(hd.id);
    return;
  }
  if (hd.shock > 0) return; // a second one, while they were still looking at the first
  hd.shock = SHOCK_MS;
  const voice = VOICE_OF[m.def.id].voice;
  const who = hd.mons.reduce((a, b) => (Math.hypot(a.x - m.x, a.y - m.y) <= Math.hypot(b.x - m.x, b.y - m.y) ? a : b));
  for (const o of hd.mons) if (Math.abs(o.x - m.x) > 2) o.face = m.x < o.x ? -1 : 1;
  say(s, hd, who, wordsOf(LOSS[voice], [hd.names.get(m) ?? '']), SHOCK_MS);
}

/** Puts a line over a speaker's head. Returns how long it stays. */
function say(s: GameScene, hd: Huddle, m: Mon, said: { text?: string; pic?: number }, ms?: number): number {
  const v = VOICE_OF[m.def.id];
  const letters = (said.text?.length ?? 0) + (said.pic !== undefined ? PIC_LETTERS : 0);
  const stay = ms ?? LINE_MS + letters * LETTER_MS;
  m.talkT = TALK_BOB;
  // each has a voice a little its own
  s.speak(hd.id, m.x, m.y, HEAD[v.voice] * (m.def.scale ?? 1), said.text ?? '', said.pic ?? -1, stay, v.pitch * (0.95 + (m.seed % 10) / 100));
  return stay;
}

// A small prop passes between the two speakers. It is never a pickup or a projectile.
function toss(s: GameScene, hd: Huddle, from: Mon, to: Mon, frame: F): void {
  if (typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const prop = s.add.image(from.x, from.y - 5, 'fx', frame).setDepth(60).setScale(0.65);
  s.tweens.addCounter({
    from: 0, to: 1, duration: 570,
    onUpdate: (tw) => {
      if (!prop.active) return;
      if (!s.loaded || !from.spr.active || from.chat !== hd || to.chat !== hd || hd.shock > 0) {
        prop.destroy();
        return;
      }
      const k = tw.getValue() ?? 1;
      prop.setPosition(from.x + (to.x - from.x) * k, from.y - 5 + (to.y - from.y) * k - 24 * k * (1 - k));
      if (frame === F.FrogHop) prop.setFlipX(to.x < from.x);
      else prop.setRotation(k * 2 * Math.PI);
    },
    onComplete: () => { if (prop.active) prop.destroy(); },
  });
}

/** The nearest group in earshot comments on a chest. It stays distracted until the party gets close. */
export function heardChest(s: GameScene, x: number, y: number): void {
  let nearest: Mon | undefined;
  let reach = 7 * TILE;
  for (const hd of s.huddles) {
    if (hd.shock > 0 || !gathered(hd)) continue;
    for (const m of hd.mons) {
      const d = Math.hypot(m.x - x, m.y - y);
      if (m.dead || d > reach || !s.world.los(tile(m.x), tile(m.y), tile(x), tile(y))) continue;
      nearest = m;
      reach = d;
    }
  }
  if (!nearest?.chat) return;
  const hd = nearest.chat;
  nearest.face = x < nearest.x ? -1 : 1;
  const stay = say(s, hd, nearest, CHEST[VOICE_OF[nearest.def.id].voice]) + BEAT_MS;
  if (hd.chat) hd.t = stay;
  else hd.rest = stay;
}

/** The next line of the conversation a huddle is in: its speaker says it, and the others turn to listen. */
function nextLine(s: GameScene, hd: Huddle): void {
  const [who, what] = hd.chat!.lines[hd.line];
  const m = hd.cast[who];
  for (const o of hd.mons) {
    const to = o === m ? hd.mons.find((x) => x !== m)! : m;
    if (Math.abs(to.x - o.x) > 2) o.face = to.x < o.x ? -1 : 1;
  }
  const id = hd.chat!.id;
  if (hd.line === 0 && (id === 'coin' || id === 'split' || id === 'elbow' || id === 'catch')) {
    toss(s, hd, m, hd.cast[1], id === 'coin' || id === 'split' ? F.Coin0 : id === 'elbow' ? F.Bone : F.FrogHop);
  }
  hd.t = say(s, hd, m, wordsOf(what, hd.cast.map((c) => hd.names.get(c) ?? ''))) + BEAT_MS;
}

/**
 * Picks what a huddle talks about next: something this session has not overheard yet, until everything has been.
 * One of them having come back is talked about first. After that, on a higher tier, that tier's own layer is heard
 * more often than not.
 */
function pickChat(s: GameScene, hd: Huddle): { chat: Chat; cast: Mon[] } | null {
  if (hd.opening) {
    const chat = hd.opening;
    hd.opening = undefined;
    return { chat, cast: [...hd.mons] };
  }
  const voice = VOICE_OF[hd.mons[0].def.id].voice;
  const back = hd.mons.filter((m) => fellOnce.has(fellKey(m)));
  const all = chatsFor(voice, hd.mons.length, s.tier.tier, back.length > 0)
    .filter(c => c.id !== 'dogkey' || hd.mons.some(m => Math.hypot(tile(m.homeX) - 114, tile(m.homeY) - 24) < 7));
  if (!all.length) return null;
  let fresh = all.filter((c) => !overheard.has(c.id));
  if (!fresh.length) {
    for (const c of all) overheard.delete(c.id);
    fresh = all;
  }
  const returned = fresh.filter((c) => c.back !== undefined);
  const deepest = Math.max(...fresh.map((c) => c.layer ?? 1));
  const deep = fresh.filter((c) => (c.layer ?? 1) === deepest);
  const chat = returned.length ? any(returned) : Math.random() < 0.6 ? any(deep) : any(fresh);
  // who says which part: anyone, but the one who has come back says the part of the one who has
  const cast = [...hd.mons].sort(() => Math.random() - 0.5);
  if (chat.back !== undefined) {
    const from = cast.indexOf(any(back));
    [cast[chat.back], cast[from]] = [cast[from], cast[chat.back]];
  }
  return { chat, cast: cast.slice(0, Math.max(castOf(chat), 1)) };
}

/** True while every one of a huddle stands in its place. */
const gathered = (hd: Huddle): boolean => hd.mons.every((m, i) => Math.hypot(m.x - hd.spots[i].x, m.y - hd.spots[i].y) < 3);

/** True while some hero still standing can see one of a huddle. */
function watched(s: GameScene, hd: Huddle): boolean {
  const w = s.world;
  return s.heroes.some((h) => !h.dead && hd.mons.some((m) => h.visible[w.idx(tile(m.x), tile(m.y))]));
}

/** One frame of every huddle's talk. `wake` makes a monster notice the party. */
export function updateChatter(s: GameScene, dt: number, wake: (m: Mon) => void): void {
  for (const hd of s.huddles) {
    if (!hd.mons.length) continue;
    // one of them is gone by some road that was not a blow: the water rose, a floor gave way
    const gone = hd.mons.find((m) => m.dead);
    if (gone) {
      chatLoss(s, gone);
      continue;
    }
    if (hd.shock > 0) {
      hd.shock -= dt;
      if (hd.shock <= 0) wake(hd.mons[0]); // and so they all look up
      continue;
    }
    if (hd.mons.length < 2) {
      scatter(s, hd);
      continue;
    }
    if (hd.chat) {
      hd.t -= dt;
      if (hd.t > 0) continue;
      if (++hd.line < hd.chat.lines.length) nextLine(s, hd);
      else {
        hd.chat = null;
        hd.rest = between(NEXT_MS);
      }
      continue;
    }
    // nothing is said to an empty wood: they start when somebody has them in sight, so it is heard from its first line
    if (!gathered(hd) || !watched(s, hd)) continue;
    hd.rest -= dt;
    if (hd.rest > 0) continue;
    const next = pickChat(s, hd);
    if (!next) {
      hd.rest = Infinity;
      continue;
    }
    overheard.add(next.chat.id);
    s.overhear();
    hd.chat = next.chat;
    hd.cast = next.cast;
    hd.line = 0;
    nextLine(s, hd);
  }
}
