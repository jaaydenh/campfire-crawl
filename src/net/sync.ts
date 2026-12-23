// Co-op across browsers: what the host tells each guest about the world, and how a guest shows it.
//
// The host runs the whole game. About twenty times a second it sends each guest a snapshot: where every hero is, every
// sprite near that guest's hero that has changed since the last one sent to them, and whatever happened in between (sounds,
// toasts, tiles that changed). The guest runs no monsters and decides no hits. It draws the host's sprites,
// keeps its own fog and camera, and moves its own hero at once from its own controls, then corrects to the
// host's answer: it takes the host's position and plays again the frames the host had not yet played.
import Phaser from 'phaser';
import { F } from '../art/manifest';
import { audio } from '../audio/audio';
import { G, profileOf, run } from '../core';
import { hitPause, shedTrail } from '../game/arms';
import { rebound } from '../game/glass';
import type { Hero, Mon } from '../game/ents';
import { DEPTH, comeBack, scene, windsUp, type OwnShot, type WorldEvent } from '../game/scene';
import type { HeroCmd } from '../input';
import { MAX_VIEW_H, MAX_VIEW_W, TILE, controlsOf, type ControlMode } from '../types';

type Img = Phaser.GameObjects.Image;
type Arc = Phaser.GameObjects.Arc;
type Gfx = Phaser.GameObjects.Graphics;
type Val = number | string;
/** What one sprite looks like, by short field name. A snapshot carries only the fields that changed. */
type Rec = Record<string, Val>;

const SNAP_MS = 50; // the host sends a snapshot this often
const INPUT_MS = 33; // the guest sends its frames of controls this often
const RANGE_X = MAX_VIEW_W / 2 + 96; // how far from the guest's hero a sprite is still sent: the guest's view may be the widest
const RANGE_Y = MAX_VIEW_H / 2 + 96;
const TELE_ID = 0; // the warning shapes travel as sprite 0
const SEQ_WINDOW = 600; // how far ahead of the last frame's number a guest's next frame may be

interface HeroSnap {
  x: number;
  y: number;
  kx: number;
  ky: number;
  dash: Hero['dash'];
  aim: number;
  face: number;
  dead: boolean;
  safe: number; // ms of safety left
  block: boolean;
  slow: number;
  turn: number; // ms left dazzled: left is right
  stone: number;
  poison: number;
  cd: number[];
  cdMax: number[];
  combo?: Hero['combo'];
  prompt: string;
  calm: boolean; // no monster is after them: they may change their gear
  q: number; // the last frame of this hero's controls the host has played
  spr: [number, boolean, number, number, number]; // frame, flipped, alpha, angle, tint
  shield: [boolean, number, number, number]; // shown, offset from the hero, rotation
  lean: [number, number]; // how far their sprite leans into a blow
  wind: [number, number] | null; // the blow they are winding up: its slot, and how long the button has been down (ms)
}

export type SyncMsg =
  | {
      t: 'snap';
      clock: number;
      h: HeroSnap[];
      d: Rec[];
      gone: number[];
      o: [number, number, number, number, string | null][];
      ev: WorldEvent[];
      lock: boolean;
      timers: Record<string, number>;
      boss: [string, number, number, number] | null;
      /** The sections with none of their monsters left (see GameScene.settled). */
      calm: number[];
    }
  | { t: 'begin'; tiles: string; heroes: { x: number; y: number }[] }
  | { t: 'run'; j: string }
  | { t: 'in'; m: ControlMode; c: HeroCmd[] };

let send: (m: SyncMsg) => void = () => {};
/** Called on the guest when the host's copy of the run has replaced its own, so open screens can redraw. */
let onRun: () => void = () => {};

const r1 = (v: number) => Math.round(v * 10) / 10;
const r3 = (v: number) => Math.round(v * 1000) / 1000;
const entDepth = (y: number) => DEPTH.ent + y / 100;

// ---------------------------------------------------------------- host

/** Host: one guest's browser, how to reach it, and what it has been told so far. */
interface Guest {
  /** The hero of the run this guest plays. */
  seat: number;
  send: (m: SyncMsg) => void;
  /** What this guest has been told of each sprite. */
  sent: Map<number, Rec>;
  objSent: string[];
  runSent: string;
  /** What has happened in the world since this guest's last snapshot, of what their screen has to hear or see. */
  events: WorldEvent[];
}

/** Every sprite's number, the same for every guest. Only what each guest has been told of it differs. */
const ids = new WeakMap<object, number>();
let nextId = 1;
/** The guests in the world, by seat. */
const guests = new Map<number, Guest>();
let snapT = 0;

function bytes64(a: Uint8Array): string {
  let s = '';
  for (let i = 0; i < a.length; i++) s += String.fromCharCode(a[i]);
  return btoa(s);
}

function from64(s: string): Uint8Array {
  const b = atob(s);
  const a = new Uint8Array(b.length);
  for (let i = 0; i < b.length; i++) a[i] = b.charCodeAt(i);
  return a;
}

/** Host: a guest's link is open, and they play the hero in this seat. From here on the world is reported to them. */
export function hostGuest(seat: number, sendMsg: (m: SyncMsg) => void): void {
  guests.set(seat, { seat, send: sendMsg, sent: new Map(), objSent: [], runSent: '', events: [] });
  scene.net = {
    remote: (idx) => guests.has(idx),
    // Each guest is sent what every screen gets, and what is for their own hero's screen alone.
    event: (e) => {
      for (const g of guests.values()) if (!('seat' in e) || e.seat === undefined || e.seat === g.seat) g.events.push(e);
    },
    guestFrame: () => {},
    bodies: () => [],
    frame: hostFrame,
  };
  // a browser that has just joined numbers its frames from the start again
  const h = scene.heroes.find((x) => x.idx === seat);
  if (h) {
    h.cmds = [];
    h.seq = 0;
  }
  scene.seatHeroes();
}

/** Host: the guest in this seat has gone. Their hero goes to this keyboard's second set of keys if nobody has them. */
export function dropGuest(seat: number): void {
  if (!guests.delete(seat)) return;
  if (!guests.size) scene.net = null;
  scene.seatHeroes();
}

/** Host: every guest has gone. */
export function stopHost(): void {
  guests.clear();
  scene.net = null;
  scene.seatHeroes();
}

/**
 * Host: an attempt has begun, or one guest, named by `seat`, has just arrived in the middle of one. Sends the world
 * as it stands, to that guest or to all of them.
 */
export function sendBegin(seat?: number): void {
  if (!scene.loaded || !scene.heroes.length) return;
  const begin: SyncMsg = { t: 'begin', tiles: bytes64(scene.world.tiles), heroes: scene.heroes.map((h) => ({ x: h.x, y: h.y })) };
  const j = runJson();
  for (const g of guests.values()) {
    if (seat !== undefined && g.seat !== seat) continue;
    g.sent = new Map();
    g.objSent = [];
    // whatever is being said as they arrive is said to them too, from where it has got to
    g.events = scene.bubbleEvents();
    g.runSent = '';
    scene.guestBegan(g.seat);
    syncRun(g, j);
    g.send(begin);
  }
}

/** The run (health, gold, packs, lives, flags) as it is sent. Each guest keeps its own explored map. */
const runJson = (): string => (G.save?.run ? JSON.stringify({ ...run(), explored: '' }) : '');

/** Host: sends a guest the run whenever it has changed. */
function syncRun(g: Guest, j: string): void {
  if (!j || j === g.runSent) return;
  g.runSent = j;
  g.send({ t: 'run', j });
}

function hostFrame(delta: number): void {
  snapT += delta;
  // on its beat, or at once when a guest's hero has just used an ability: they are waiting to see what it did
  if (snapT < SNAP_MS && !scene.netUrgent) return;
  scene.netUrgent = false;
  snapT = 0;
  if (!guests.size) return;
  const j = runJson();
  const heroes = scene.loaded && scene.heroes.length ? scene.heroes.map(heroSnap) : null;
  for (const g of guests.values()) {
    syncRun(g, j);
    if (heroes) g.send(snapshot(g, heroes));
  }
}

function heroSnap(h: Hero): HeroSnap {
  const s = h.spr;
  return {
    x: h.x, y: h.y, kx: h.kx, ky: h.ky, dash: h.dash, aim: r3(h.aim), face: r3(h.face), dead: h.dead, safe: Math.round(h.iframes), block: h.blocking,
    slow: h.slowT, turn: Math.max(0, Math.round(h.turnT)), stone: h.stoneT, poison: Math.round(h.poisonT), cd: h.cd.map(Math.round), cdMax: h.cdMax, combo: h.combo, prompt: h.prompt, calm: scene.isSafe(h), q: h.seq,
    spr: [Number(s.frame.name), s.flipX, r3(s.alpha), Math.round(s.angle), s.isTinted ? s.tintTopLeft : 0xffffff],
    shield: [h.shield.visible, r1(h.shield.x - h.x), r1(h.shield.y - h.y), r3(h.shield.rotation)],
    lean: [r1(h.lx), r1(h.ly)],
    wind: h.wind ? [h.wind.slot, Math.round(h.wind.t)] : null,
  };
}

function snapshot(g: Guest, heroes: HeroSnap[]): SyncMsg {
  const w = scene.world;
  const eye = scene.netEyes.get(g.seat) ?? scene.heroes.find((h) => h.idx === g.seat) ?? scene.heroes[0];
  const { sent } = g;
  const sees = (x: number, y: number) => !!eye.visible[w.idx(Math.floor(x / TILE), Math.floor(y / TILE))];

  // A monster shows on this screen while this screen's hero can see its tile, and so does a shot in flight.
  // For the guest it is the guest's hero who has to see it: the host hides these sprites by its own hero's sight.
  const shown = new Map<object, boolean>();
  const bodies = new Map<object, number>(); // a monster's sprite, and how wide the monster is
  const ghosts = new Set<object>(); // the bodies no shot touches: a reflection is there to be seen, and that is all
  for (const m of scene.mons) {
    const v = !m.dead && sees(m.x, m.y);
    shown.set(m.spr, v);
    if (m.mark) shown.set(m.mark, v);
    // what burns is seen burning by whoever can see it
    if (m.flame) shown.set(m.flame, v);
    if (m.glow) shown.set(m.glow, v);
    if (!m.dead) bodies.set(m.spr, m.r);
    if (!m.dead && m.def.ai === 'reflection') ghosts.add(m.spr);
  }
  for (const p of scene.projs) shown.set(p.spr, sees(p.x, p.y));
  const shadows = new Map<object, { owner: Img; at: { x: number; y: number }; dy: number }>();
  for (const sh of scene.scenery.shadowList()) shadows.set(sh.img, sh);

  const live = new Set<number>([TELE_ID]);
  const d: Rec[] = [];
  const put = (id: number, rec: Rec) => {
    live.add(id);
    const last = sent.get(id);
    if (!last) {
      sent.set(id, rec);
      d.push({ i: id, ...rec });
      return;
    }
    let diff: Rec | null = null;
    for (const k in rec) {
      if (rec[k] === last[k]) continue;
      (diff ??= { i: id })[k] = last[k] = rec[k];
    }
    if (diff) d.push(diff);
  };
  const near = (x: number, y: number) => Math.abs(x - eye.x) <= RANGE_X && Math.abs(y - eye.y) <= RANGE_Y;
  const buffer = (gfx: Gfx) => gfx.commandBuffer.map((v) => (typeof v === 'boolean' ? Number(v) : r3(v as number))).join(',');

  const tele = scene.teleNets.get(g.seat);
  put(TELE_ID, { g: 1, cb: tele ? buffer(tele) : '' });
  for (const o of scene.children.list) {
    if (scene.localOnly.has(o) || scene.ownFx.get(o) === g.seat) continue;
    let id = ids.get(o);
    if (!id) ids.set(o, (id = nextId++));
    if (o.type === 'Image') {
      const im = o as Img;
      let { x, y } = im;
      let v = shown.get(im) ?? im.visible;
      const sh = shadows.get(im);
      if (sh) {
        const ow = sh.owner;
        v = (shown.get(ow) ?? ow.visible) && ow.depth >= DEPTH.ent && ow.texture.key !== 'fx' && ow.scaleY > 0.5;
        x = Math.round(sh.at.x);
        y = Math.round(sh.at.y) + sh.dy;
      }
      if (!v || !near(x, y)) continue;
      // What floats over the ground, an effect or a damage number, is sent only where the guest's hero can see.
      // The numbers are drawn above the fog, and would give away a fight the guest cannot see. A life token is
      // meant to show from afar, and monsters, shots and shadows have been judged above.
      const home = scene.fxHome.get(im) ?? { x, y }; // an effect that belongs to something is judged by where that thing is
      if (!sh && !shown.has(im) && im.depth >= DEPTH.fx && im.texture.key !== 'icons' && !sees(home.x, home.y)) continue;
      put(id, {
        k: im.texture.key, f: im.frame.name, x: r1(x), y: r1(y), sx: r3(im.scaleX), sy: r3(im.scaleY), r: r3(im.rotation), a: r3(im.alpha),
        t: im.isTinted ? im.tintTopLeft : 0xffffff, tf: Number(im.tintFill), fl: Number(im.flipX), d: r3(im.depth), ox: im.originX, oy: im.originY, b: Number(im.blendMode),
        mr: bodies.get(im) ?? 0, // not 0: this is a monster's body, this wide
        gh: Number(ghosts.has(im)), // 1: a shot flies through it, as the host's does
      });
    } else if (o.type === 'Arc') {
      const c = o as Arc;
      if (!(shown.get(c) ?? c.visible) || !near(c.x, c.y) || !sees(c.x, c.y)) continue; // a ring of effect, like the rest: only in the guest's sight
      put(id, {
        c: 1, x: r1(c.x), y: r1(c.y), rad: c.radius, fc: c.fillColor, fa: r3(c.fillAlpha), fi: Number(c.isFilled), sc: c.strokeColor, sa: r3(c.strokeAlpha),
        lw: c.lineWidth, st: Number(c.isStroked), sx: r3(c.scaleX), sy: r3(c.scaleY), a: r3(c.alpha), d: r3(c.depth),
      });
    } else if (o.type === 'Graphics') {
      const gfx = o as Gfx;
      // A drawn line has no place of its own, so a bolt carries its two ends. Like any effect it is sent only
      // where the guest's hero can see: under the thin fog of explored ground it would give away what made it.
      const ends = gfx.data?.get('ends') as number[] | undefined;
      if (!gfx.visible || (ends && !sees(ends[0], ends[1]) && !sees(ends[2], ends[3]))) continue;
      put(id, { g: 1, cb: buffer(gfx), a: r3(gfx.alpha), d: r3(gfx.depth) });
    }
  }
  const gone: number[] = [];
  for (const id of sent.keys()) {
    if (live.has(id)) continue;
    gone.push(id);
    sent.delete(id);
  }

  const o: [number, number, number, number, string | null][] = [];
  w.objs.forEach((ob, i) => {
    const bits = Number(ob.open) | (Number(ob.lit) << 1) | (Number(ob.on) << 2) | (Number(ob.pressed) << 3) | (Number(ob.up) << 4) | (Number(ob.exists) << 5);
    const sig = `${ob.x},${ob.y},${bits},${ob.item ?? ''}`;
    if (g.objSent[i] === sig) return;
    g.objSent[i] = sig;
    o.push([i, ob.x, ob.y, bits, ob.item ?? null]);
  });

  const b = scene.boss;
  const ev = g.events;
  g.events = [];
  return {
    t: 'snap', clock: Math.round(scene.clock), h: heroes, d, gone, o, ev, lock: w.bossLocked, timers: w.timers,
    boss: b && !b.dead ? [b.def.name, b.hp, b.maxHp, b.boss?.phase ?? 0] : null,
    calm: [...scene.settled],
  };
}

/**
 * A frame of controls as it came off the wire, made safe to play, or null if it is not one. Nothing a guest sends
 * is trusted to have the right shape: a frame the world cannot play would stop the host's game for every player.
 */
function cleanCmd(c: unknown): HeroCmd | null {
  const o = c as Partial<HeroCmd> | null;
  const i = (o && typeof o === 'object' ? o.i : null) as Partial<HeroCmd['i']> | null;
  const num = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);
  if (!o || !i || typeof i !== 'object' || !Number.isInteger(o.q) || !num(o.dt) || !num(i.cx) || !num(i.cy) || !Array.isArray(i.slots)) return null;
  const axis = (v: unknown) => (v === 1 || v === -1 ? v : 0);
  return {
    q: o.q as number,
    dt: Math.min(Math.max(o.dt, 0), 34),
    i: { mx: axis(i.mx), my: axis(i.my), cx: i.cx, cy: i.cy, slots: [i.slots[0] === true, i.slots[1] === true, i.slots[2] === true], interact: i.interact === true },
    ...(Number.isInteger(o.p) ? { p: (o.p as number) & 7 } : {}),
  };
}

/** Host: frames of controls from the guest in this seat. Each is played once, in order, by the world's own loop. */
function takeInput(seat: number, msg: { m: ControlMode; c: HeroCmd[] }): void {
  const h = scene.heroes.find((x) => x.remote && x.idx === seat);
  if (!h || !msg || !Array.isArray(msg.c) || !msg.c.length || msg.c.length > 240) return;
  if (msg.m !== 'mouse' && msg.m !== 'facing') return;
  // One frame that cannot be played and the whole batch is refused. So is one whose number does not follow on:
  // each must be above the last and close to it. The first of an attempt sets the numbering, since a guest counts
  // on from its last attempt; after that a wild number cannot push the count out of reach of the frames that follow.
  let last = h.cmds.length ? h.cmds[h.cmds.length - 1].q : h.seq;
  const cmds: HeroCmd[] = [];
  for (const c of msg.c) {
    const ok = cleanCmd(c);
    if (!ok || ok.q <= last || (last > 0 && ok.q > last + SEQ_WINDOW)) return;
    last = ok.q;
    cmds.push(ok);
  }
  const m = { m: msg.m, c: cmds };
  h.ctl = m.m;
  // A control style the guest changes from the pause menu is theirs to keep: it goes into the host's save with the hero.
  const p = profileOf(scene.rh(h));
  if (controlsOf(p) !== m.m) p.controls = m.m;
  if (scene.paused) {
    // Frames that arrive while the world is stopped are not played, but they are still counted, so the guest lets
    // go of them. Anything still waiting from just before the pause goes with them: played after the resume it
    // would act on controls the guest let go of long ago, and out of order.
    h.cmds = [];
    h.seq = Math.max(h.seq, m.c[m.c.length - 1].q);
  } else h.cmds.push(...m.c);
}

// ---------------------------------------------------------------- guest

interface Mirror {
  o: Img | Arc | Gfx;
  /** Above 0 for a monster's body: how wide the monster is. */
  mr: number;
  /** A body this screen's own shots fly through, as the host's do: a reflection. */
  gh: boolean;
  fx: number;
  fy: number;
  tx: number;
  ty: number;
  t0: number;
}
/** The host's sprites as this screen draws them. */
let mirrors = new Map<number, Mirror>();
/** Where each other hero was and is going, between two snapshots. */
let glide = new Map<Hero, { fx: number; fy: number; tx: number; ty: number; t0: number }>();
let shields = new Map<Hero, HeroSnap['shield']>();
/** Frames of this screen's controls the host has not yet said it played. */
// Predicted releases are replayed after movement, without replaying damage, sounds or animation.
type Pending = HeroCmd & { release?: { combo?: Hero['combo']; stepAim?: number } };
let pending: Pending[] = [];
let outbox: HeroCmd[] = [];
let seq = 0;
let sendT = 0;
let eyeTile = -1;
/** The slots held last frame, to tell a fresh press from a hold. */
let heldBefore = [false, false, false];
/**
 * Shots this screen fired for itself the moment its player clicked, by the frame and slot of the click. Each flies
 * here for the eye only. The host's real one decides what is hit, and says when it has ended.
 */
let shots = new Map<string, OwnShot>();
/** By slot: the frame in which this screen showed a swing of its own. Until the host has played that frame, its word on the slot's cooldown is out of date. */
let swung = [0, 0, 0];
/**
 * The blow this screen's hero is winding up. 'mine': this screen began it when its player pressed, and will let it
 * go itself. 'host': the host is winding it up and this screen only holds the weapon back until the host says it has
 * been let go: the button was held through a cooldown, where the host is always first to know the slot is ready, or
 * the hero uses facing controls, where the host aims the blow. `windQ` is the frame it began in, and `looseQ` the
 * frame this screen last let one go: the host's word from before either frame is out of date.
 */
let windFrom: 'mine' | 'host' | null = null;
let windQ = 0;
let looseQ = 0;
/**
 * The frames, of those the host has yet to play, in which this screen's hero moved with a blow being wound up: at the
 * slower pace. A frame played again after the host's answer is played at the pace it was first played at, whatever
 * is in the hero's hands by then.
 */
const woundQ = new Set<number>();
/** Every slot held: the controls a blow the host is winding up is drawn with here, so this screen never lets it go. */
const ALL_HELD = { mx: 0, my: 0, cx: 0, cy: 0, slots: [true, true, true] as [boolean, boolean, boolean], interact: false };

/** Guest: the link to the host is open. */
export function startGuest(sendMsg: (m: SyncMsg) => void, runChanged: () => void): void {
  send = sendMsg;
  onRun = runChanged;
  pending = [];
  outbox = [];
  swung = [0, 0, 0];
  windFrom = null;
  woundQ.clear();
  scene.net = { remote: () => false, event: () => {}, guestFrame, bodies, frame: () => {} };
}

export function stopGuest(): void {
  clearMirrors();
  scene.net = null;
  send = () => {};
}

const PICKUP_FRAMES = new Set([F.Heart, F.ArrowPile, F.Coin0, F.Coin1]);

// Unlike monsters, floor sprites can arrive under fog. Only open the
// scenery for a pickup in this guest's sight, at its displayed position.
function visiblePickup(o: Mirror['o']): boolean {
  if (o.type !== 'Image' || o.depth !== DEPTH.floor + 2) return false;
  const img = o as Img;
  if (img.texture.key !== 'fx' || !PICKUP_FRAMES.has(Number(img.frame.name))) return false;
  const w = scene.world;
  return !!w.visible[w.idx(Math.floor(img.x / TILE), Math.floor(img.y / TILE))];
}

function bodies(includePickups = false): { x: number; y: number }[] {
  const at: { x: number; y: number }[] = [];
  for (const { o, mr } of mirrors.values()) {
    if (o.visible && (mr > 0 || (includePickups && visiblePickup(o)))) at.push({ x: o.x, y: o.y });
  }
  return at;
}

function clearMirrors(): void {
  for (const sh of shots.values()) sh.spr.destroy();
  shots = new Map();
  for (const m of mirrors.values()) m.o.destroy();
  mirrors = new Map();
  glide = new Map();
  shields = new Map();
  scene.tele?.clear();
}

const numbers = (s: string): number[] => (s ? s.split(',').map(Number) : []);

function applyRec(r: Rec, now: number): void {
  const id = r.i as number;
  if (id === TELE_ID) {
    if (r.cb !== undefined) scene.tele.commandBuffer = numbers(r.cb as string);
    return;
  }
  let m = mirrors.get(id);
  if (!m) {
    const o = r.g ? scene.add.graphics() : r.c ? scene.add.circle(r.x as number, r.y as number, r.rad as number) : scene.add.image(r.x as number, r.y as number, r.k as string, r.f === '__BASE' ? undefined : r.f);
    m = { o, mr: 0, gh: false, fx: 0, fy: 0, tx: 0, ty: 0, t0: -1e9 };
    mirrors.set(id, m);
  }
  const o = m.o;
  if (r.x !== undefined || r.y !== undefined) {
    const x = (r.x as number) ?? m.tx;
    const y = (r.y as number) ?? m.ty;
    const jump = m.t0 < 0 || Math.hypot(x - o.x, y - o.y) > 48;
    m.fx = jump ? x : o.x;
    m.fy = jump ? y : o.y;
    m.tx = x;
    m.ty = y;
    m.t0 = now;
    if (jump) o.setPosition(x, y);
  }
  if (r.mr !== undefined) m.mr = r.mr as number;
  if (r.gh !== undefined) m.gh = !!r.gh;
  if (r.a !== undefined) o.setAlpha(r.a as number);
  if (r.d !== undefined) o.setDepth(r.d as number);
  if (r.sx !== undefined || r.sy !== undefined) o.setScale((r.sx as number) ?? o.scaleX, (r.sy as number) ?? o.scaleY);
  if (o.type === 'Graphics') {
    if (r.cb !== undefined) (o as Gfx).commandBuffer = numbers(r.cb as string);
  } else if (o.type === 'Arc') {
    const c = o as Arc;
    if (r.rad !== undefined) c.setRadius(r.rad as number);
    if (r.fc !== undefined || r.fa !== undefined || r.fi !== undefined) {
      const on = ((r.fi as number) ?? Number(c.isFilled)) === 1;
      c.setFillStyle(on ? ((r.fc as number) ?? c.fillColor) : undefined, (r.fa as number) ?? c.fillAlpha);
    }
    if (r.sc !== undefined || r.sa !== undefined || r.lw !== undefined || r.st !== undefined) {
      if (((r.st as number) ?? Number(c.isStroked)) === 1) c.setStrokeStyle((r.lw as number) ?? c.lineWidth, (r.sc as number) ?? c.strokeColor, (r.sa as number) ?? c.strokeAlpha);
      else c.setStrokeStyle();
    }
  } else {
    const im = o as Img;
    if (r.k !== undefined || r.f !== undefined) {
      const key = (r.k as string) ?? im.texture.key;
      const f = r.f ?? im.frame.name;
      im.setTexture(key, f === '__BASE' ? undefined : f);
    }
    if (r.ox !== undefined || r.oy !== undefined) im.setOrigin((r.ox as number) ?? im.originX, (r.oy as number) ?? im.originY);
    if (r.r !== undefined) im.setRotation(r.r as number);
    if (r.t !== undefined || r.tf !== undefined) {
      // a solid tint paints the whole shape one colour: the white flash of a monster that has just been struck
      const tint = (r.t as number) ?? im.tintTopLeft;
      if ((r.tf ?? Number(im.tintFill)) === 1) im.setTintFill(tint);
      else im.setTint(tint);
    }
    if (r.fl !== undefined) im.setFlipX(r.fl === 1);
    if (r.b !== undefined) im.setBlendMode(r.b as number);
  }
}

function playEvent(e: WorldEvent): void {
  const mine = !('seat' in e) || e.seat === undefined || e.seat === G.seat;
  if (e.k === 'tiles') scene.putTiles(e.c);
  else if (e.k === 'shotEnd') {
    // the host's shot has hit something or run out: this screen's own copy of it goes too
    const key = `${e.q}:${e.slot}`;
    if (e.seat === G.seat) shots.get(key)?.spr.destroy();
    if (e.seat === G.seat) shots.delete(key);
  } else if (!mine) return;
  else if (e.k === 'sfx') {
    if (e.not !== G.seat) audio.sfx(e.name, typeof e.v === 'number' ? { vol: e.v } : undefined); // this screen made that sound itself, when its hero swung
  }
  else if (e.k === 'toast') G.hooks.toast(e.msg, e.kind);
  else if (e.k === 'shake') scene.cameras.main.shake(e.ms, e.n);
  else if (e.k === 'rescue') scene.lifeFlights.push({ x: e.x, y: e.y });
  else if (e.k === 'stop') scene.me && hitPause(scene, scene.me, e.ms);
  else if (e.k === 'flash') scene.cameras.main.flash(e.ms, e.r, e.g, e.b);
  else if (e.k === 'dialog') G.hooks.dialog(e.name, e.lines);
  else if (e.k === 'mood') audio.mood(e.mood);
  // what a monster says is drawn by this screen, where its own hero can see the speaker (see the HUD's bubbles)
  // each carries the host's clock, which this screen keeps, so a line that arrives late is not up late
  else if (e.k === 'bubble') scene.showBubble(e.id, e.x, e.y, e.up, String(e.text), e.pic, e.ms, e.pitch, e.at);
  else if (e.k === 'hush') scene.cutBubble(e.id, e.at);
}

function applySnap(m: Extract<SyncMsg, { t: 'snap' }>): void {
  if (!scene.loaded || !scene.me) return;
  const now = performance.now();
  const w = scene.world;
  scene.clock = m.clock;
  if (Array.isArray(m.calm)) scene.setSettled(m.calm);
  for (const e of m.ev) playEvent(e);

  if (m.o.length) {
    for (const [i, x, y, bits, item] of m.o) {
      const ob = w.objs[i];
      if (!ob) continue;
      ob.x = x;
      ob.y = y;
      ob.open = !!(bits & 1);
      ob.lit = !!(bits & 2);
      ob.on = !!(bits & 4);
      ob.pressed = !!(bits & 8);
      ob.up = !!(bits & 16);
      ob.exists = !!(bits & 32);
      if (item) ob.item = item;
    }
    w.refreshBlocked();
    scene.updateVision(true);
  }
  if (w.bossLocked !== m.lock) {
    w.bossLocked = m.lock;
    scene.updateVision(true);
    eyeTile = -1; // the music changes with the fight
  }
  w.timers = m.timers;
  scene.boss = m.boss ? ({ def: { name: m.boss[0] }, hp: m.boss[1], maxHp: m.boss[2], boss: { phase: m.boss[3] }, dead: false } as unknown as Mon) : null;

  for (const id of m.gone) {
    mirrors.get(id)?.o.destroy();
    mirrors.delete(id);
  }
  for (const r of m.d) applyRec(r, now);

  let fell = false;
  m.h.forEach((hs, i) => {
    const h = scene.heroes[i];
    if (!h) return;
    if (h.dead !== hs.dead) fell = true;
    h.dead = hs.dead;
    // With mouse controls this screen turns its own hero at once (see `guestFrame`); the host's answer would only turn them back.
    const own = h === scene.me && !h.dead && !scene.facingOf(h);
    if (!own) {
      h.aim = hs.aim;
      h.face = hs.face;
      // and leans into its own swings as it makes them
      h.lx = hs.lean[0];
      h.ly = hs.lean[1];
    }
    h.iframes = hs.safe;
    h.poisonT = hs.poison;
    // A slot this screen has just swung keeps its own cooldown until the host has played that frame too.
    for (let i = 0; i < 3; i++) {
      if (h === scene.me && swung[i] > hs.q) continue;
      if (h === scene.me) swung[i] = 0;
      h.cd[i] = hs.cd[i];
      h.cdMax[i] = hs.cdMax[i];
    }
    h.prompt = hs.prompt;
    // this screen's own hero walks in step with its own controls; everyone else is posed as the host drew them
    if (h !== scene.me || h.dead) h.spr.setFrame(scene.shownFrame(hs.spr[0])).setFlipX(hs.spr[1]);
    h.spr.setAlpha(hs.spr[2]).setAngle(hs.spr[3]).setTint(hs.spr[4]);
    shields.set(h, hs.shield);
    if (h === scene.me) {
      scene.calm = hs.calm;
      // the host's answer for this screen's own hero: start from it, and play again what the host has not played yet
      h.x = hs.x;
      h.y = hs.y;
      h.kx = hs.kx;
      h.ky = hs.ky;
      h.dash = hs.dash ? { ...hs.dash } : null;
      h.slowT = hs.slow;
      h.turnT = hs.turn;
      h.stoneT = hs.stone;
      h.combo = hs.combo && { ...hs.combo };
      pending = pending.filter((c) => c.q > hs.q);
      for (const q of woundQ) if (q <= hs.q) woundQ.delete(q);
      matchWind(h, hs, pending.reduce((ms, c) => ms + c.dt, 0));
      if (!h.dead) {
        for (const c of pending) {
          scene.stepHero(h, c.i, c.dt, woundQ.has(c.q));
          if (c.release) {
            h.combo = c.release.combo && { ...c.release.combo };
            if (c.release.stepAim !== undefined) scene.swordStep(h, c.release.stepAim);
          }
        }
        if (h.wind) h.blocking = false; // the last of those frames may be the one the weapon went back in
      }
    } else {
      h.blocking = hs.block;
      const far = Math.hypot(hs.x - h.x, hs.y - h.y) > 48;
      glide.set(h, { fx: far ? hs.x : h.x, fy: far ? hs.y : h.y, tx: hs.x, ty: hs.y, t0: now });
    }
  });
  if (fell) {
    scene.watch();
    scene.fogVersion++;
  }
}

/**
 * Guest: squares the blow this screen's hero is winding up with the host's word of it. `ahead` is how many ms of
 * this screen's controls the host has yet to play.
 */
function matchWind(me: Hero, hs: HeroSnap, ahead: number): void {
  const w = me.wind;
  if (me.dead || !w) windFrom = null;
  if (me.dead) {
    if (w) scene.dropWind(me);
    return;
  }
  if (w) {
    // The host has played past the frame it began in and is winding nothing up. One of this screen's own never began
    // there; one of the host's has been let go, and its swing is in this same message.
    if (!hs.wind && hs.q > windQ + (windFrom === 'host' ? 2 : 3)) {
      scene.dropWind(me);
      windFrom = null;
      woundQ.clear(); // the host is winding nothing up, so it plays the frames it has yet to play at full pace
    } else if (hs.wind && windFrom === 'host') w.t = hs.wind[1] + ahead;
    return;
  }
  // Nothing in hand here, and the host is winding one up that this screen did not begin
  if (!hs.wind || hs.q <= looseQ + 3) return;
  const id = scene.rh(me).slots[hs.wind[0]]?.id ?? 'fists';
  if (!windsUp(id)) return;
  me.wind = { slot: hs.wind[0], id, t: hs.wind[1] + ahead, held: true, full: false };
  windFrom = 'host';
  windQ = hs.q;
  for (const c of pending) woundQ.add(c.q); // the host is winding it up through every frame it has yet to play
}

/** Guest: one frame. Reads this screen's controls, moves its own hero ahead of the host, and draws everything else where the host last put it. */
function guestFrame(dt: number): void {
  const me = scene.me;
  if (!me) return;
  const now = performance.now();

  const cmd: HeroCmd = { q: ++seq, dt, i: scene.readInput(me) };
  me.input = cmd.i;
  const local: Pending = { ...cmd };
  pending.push(local);
  if (pending.length > 240) woundQ.delete(pending.shift()!.q); // the host has gone quiet: do not hoard
  if (me.wind && !me.dead) woundQ.add(cmd.q);
  outbox.push(cmd);
  // a fresh press, the interact key, or a button let go goes to the host at once and does not wait for the next batch
  const was = heldBefore;
  const pressed = cmd.i.interact || cmd.i.slots.some((v, i) => v !== was[i]);
  heldBefore = [...cmd.i.slots];
  if (cmd.i.interact) scene.rouse(me); // as on the host: reaching for something gets a resting hero up
  for (let i = 0; i < 3; i++) me.cd[i] = Math.max(0, me.cd[i] - dt);
  if (!me.dead) {
    // The same order as the host plays a frame in: turn to the cursor, move, then use what is held. So the arc or
    // the shot this screen shows goes the way the host's will, from where the host's will start.
    if (!scene.facingOf(me)) me.aim = me.face = Math.atan2(cmd.i.cy - me.y, cmd.i.cx - me.x);
    const dashing = !!me.dash;
    const step = scene.stepHero(me, cmd.i, dt);
    const { x, y } = me;
    // A swing shows and sounds here the moment it is made. The frame tells the host which slots were shown, so the
    // host does not send that arc and that sound back; what the swing hit is still the host's to say.
    // A weapon that has to be wound up goes back in the hand the moment its button is freshly pressed, and is let go
    // here when its time comes, as on the host. A button held through a cooldown is the host's to act on first.
    if (!dashing && !me.wind) {
      for (let i = 0; i < 3 && !me.wind; i++) {
        if (!cmd.i.slots[i]) continue;
        if (!was[i] && scene.predictWind(me, i)) {
          windFrom = 'mine';
          windQ = cmd.q;
          continue;
        }
        const swing = scene.predictSwing(me, i);
        const shot = swing ? null : scene.predictShot(me, i);
        if (!swing && !shot) {
          // Process instant items in slot order, even when a later slot swings this frame.
          // Replay the reset, but leave cmd.p clear so the host still sends the effect.
          if (scene.predictItemRelease(me, i)) {
            swung[i] = cmd.q;
            local.release = {};
          }
          continue;
        }
        if (shot) shots.set(`${cmd.q}:${i}`, shot);
        cmd.p = (cmd.p ?? 0) | (1 << i);
        swung[i] = cmd.q;
      }
    }
    const held = me.wind;
    if (held && windFrom === 'host') {
      // the host's to let go: this screen only holds the weapon back until it hears that it has been
      if (scene.stepWind(me, ALL_HELD, dt)) me.wind = held;
    } else if (held) {
      const done = scene.stepWind(me, cmd.i, dt);
      if (done) {
        looseQ = cmd.q;
        const out = scene.predictLoose(me, done);
        if (out) {
          if (out !== true) shots.set(`${cmd.q}:${done.slot}`, out);
          cmd.p = (cmd.p ?? 0) | (1 << done.slot);
          swung[done.slot] = cmd.q;
          windFrom = null;
        } else {
          // facing controls: the host aims the blow and shows it. The weapon stays back until it does
          me.wind = done;
          windFrom = 'host';
        }
      }
    }
    if (cmd.p) local.release = { combo: me.combo && { ...me.combo }, stepAim: me.x !== x || me.y !== y ? me.aim : undefined };
    if (!me.wind) windFrom = null;
    if (step.mx || step.my || me.dash) me.walkT += dt;
  }
  sendT += dt;
  if (sendT >= INPUT_MS || pressed || cmd.p) {
    sendT = 0;
    send({ t: 'in', m: controlsOf(profileOf(scene.rh(me))), c: outbox });
    outbox = [];
  }

  const k = (t0: number) => Math.min(1, (now - t0) / SNAP_MS);
  for (const [h, g] of glide) {
    const a = k(g.t0);
    h.x = g.fx + (g.tx - g.fx) * a;
    h.y = g.fy + (g.ty - g.fy) * a;
  }
  for (const h of scene.heroes) {
    if (h === me && !h.dead) {
      scene.poseHero(h);
      const c = Math.cos(h.aim);
      const sn = Math.sin(h.aim);
      h.shield.setVisible(h.blocking).setPosition(h.x + c * 8, h.y - 3 + sn * 8).setRotation(h.aim).setDepth(entDepth(h.y + sn * 8));
      continue;
    }
    h.spr.setPosition(Math.round(h.x + h.lx), Math.round(h.y + h.ly)).setDepth(entDepth(h.y));
    const sh = shields.get(h);
    if (sh) h.shield.setVisible(sh[0]).setPosition(h.x + sh[1], h.y + sh[2]).setRotation(sh[3]).setDepth(entDepth(h.y + sh[2] + 3));
  }
  for (const m of mirrors.values()) {
    if (m.o.type === 'Graphics') continue;
    const a = k(m.t0);
    m.o.setPosition(m.fx + (m.tx - m.fx) * a, m.fy + (m.ty - m.fy) * a);
  }

  // This screen's own shots fly on. One stops, for the eye, at a wall, at the end of its reach, or at a monster as
  // this screen sees it; the host's word that the real one has ended removes it wherever it is. A thrown axe goes
  // through monsters, turns back at a wall or the end of its reach, and stops in this screen's hero's hand.
  for (const [key, sh] of shots) {
    const b = sh.back;
    const caught = !!b && comeBack(sh, b, me, dt);
    const px = sh.x;
    const py = sh.y;
    sh.x += (sh.vx * dt) / 1000;
    sh.y += (sh.vy * dt) / 1000;
    sh.life -= dt;
    // glass throws it back here as it does on the host
    if (!b?.turned && scene.world.solid(Math.floor(sh.x / TILE), Math.floor(sh.y / TILE)) && rebound(scene.world, sh, px, py)) {
      if (!sh.spin) sh.spr.setRotation(Math.atan2(sh.vy, sh.vx));
    }
    sh.spr.setPosition(sh.x, sh.y);
    if (sh.spin) sh.spr.rotation += (sh.spin * dt) / 1000;
    if (sh.look.trail) shedTrail(scene, sh, sh.look.trail, dt, true);
    if (sh.fire) sh.spr.setFrame(Math.floor(scene.clock / 90) % 2 ? F.Firebolt1 : F.Firebolt0);
    let gone = sh.life <= 0 || caught;
    if (!gone && !b?.turned && scene.world.solid(Math.floor(sh.x / TILE), Math.floor(sh.y / TILE))) {
      if (b) b.turned = true;
      else gone = true;
    }
    if (!gone && !sh.pierce) for (const m of mirrors.values()) if (m.mr > 0 && !m.gh && m.o.visible && Math.hypot(m.o.x - sh.x, m.o.y - 3 - sh.y) <= 3 + m.mr + 1) gone = true;
    if (!gone) continue;
    sh.spr.destroy();
    shots.delete(key);
  }

  const eye = scene.eye ?? me;
  const tile = scene.world.idx(Math.floor(eye.x / TILE), Math.floor(eye.y / TILE));
  if (tile !== eyeTile) {
    eyeTile = tile;
    scene.ambience();
  }
  scene.updateVision(false);
  scene.scenery.update(dt);
}

// ---------------------------------------------------------------- both

/** Takes a message about the world, on the host from the guest in `seat`. Returns false for one that is not about the world. */
export function receive(m: { t: string }, seat?: number): boolean {
  const msg = m as SyncMsg;
  if (msg.t === 'in') {
    if (G.role === 'host' && seat !== undefined) takeInput(seat, msg);
  } else if (G.role !== 'guest') return msg.t === 'snap' || msg.t === 'begin' || msg.t === 'run';
  else if (msg.t === 'snap') applySnap(msg);
  else if (msg.t === 'begin') {
    clearMirrors();
    pending = [];
    outbox = [];
    windFrom = null;
    woundQ.clear();
    eyeTile = -1;
    scene.beginGuest(from64(msg.tiles), msg.heroes);
  } else if (msg.t === 'run') {
    if (!G.save?.run) return true;
    const mine = run().explored;
    Object.assign(run(), JSON.parse(msg.j), { explored: mine });
    if (scene.loaded && scene.heroes.length) {
      scene.refreshStats();
      scene.fogVersion++; // the minimap marks who is down
    }
    onRun();
  } else return false;
  return true;
}
