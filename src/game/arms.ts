// Weapons in the hand: what a swing, a thrust, a jab or a shot looks like on screen, the weapon held back while a
// heavy blow is wound up or a charge is held, and the sparks a blow throws.
// Nothing here decides what is hit, or when: the scene does that the moment the blow is let go, and this only
// draws it. So a guest's own screen can show its hero's swing at once, ahead of the host.
import Phaser from 'phaser';
import { F, IC, SHEETS, SW, SWEEP } from '../art/manifest';
import type { Hero } from './ents';
import { COMBO_MS, nextBeat, type Beat } from './sequence';
import { DEPTH, entDepth, type GameScene } from './scene';

type Img = Phaser.GameObjects.Image;
type Arc = Phaser.GameObjects.Arc;
const { Back, Cubic, Quadratic: Quad } = Phaser.Math.Easing;

/** A weapon as it is drawn in the hand: which picture, where the hand grips it, and which way the picture points. */
interface Held {
  sheet: 'icons' | 'fx';
  frame: number;
  ox: number; // the grip, as a fraction of the frame
  oy: number;
  tilt: number; // radians to turn the picture so that it points right: an item icon points up and to the right
  scale: number;
  sided?: boolean; // it has one cutting side, which is turned to lead the swing
}

export interface SwingLook {
  held: Held;
  /** A slash sweeps across the arc; a chop does the same with weight; a thrust goes straight out; a jab is a quick fist. */
  move: 'slash' | 'chop' | 'thrust' | 'jab';
  sparks: number[]; // the colours that fly from what it strikes
  blunt?: boolean; // it lands with a thump, not a cut: a bigger, warmer star where it strikes
  shed?: number[]; // colours it sheds as it swings: an enchanted blade's embers or motes of light
  sweepFrame?: SW; // first of five smear frames, in order from the start of the cut
  glint?: boolean;
  echo?: boolean;
  round?: boolean; // it goes all the way round the hero, and a ring opens out along its path
}

/** What a missile leaves behind it in the air. */
export interface Trail {
  every: number; // ms between flecks
  tints: number[];
  ms: number; // how long each one lasts
  rise?: number; // pixels each drifts up as it fades
  spin?: boolean; // follows a rotating axe head
  twinkle?: boolean; // it sheds sparkles instead
}

export interface ShotLook {
  /**
   * What the hero is seen to loose it from: a bow, a blowpipe. A knife, an axe or a spell has none. The missile is
   * the weapon and is already in the air, so a second one in the hand would be one too many.
   */
  held?: Held;
  kick: number; // pixels the hero rocks: back from a bowshot (negative), forward into a throw
  sparks: number[];
  trail?: Trail;
  puff?: number[]; // colours that burst from the hand as it leaves
}

const DIAG = Math.PI / 4;
const icon = (frame: IC, ox: number, oy: number, scale: number): Held => ({ sheet: 'icons', frame, ox, oy, tilt: DIAG, scale });

const STEEL = [0xffffff, 0xb0e8f6, 0xe4e9ee];
const WOOD = [0xdab274, 0xb0804c, 0xfff3a8];
const KNUCKLE = [0xffffff, 0xfff3a8];
const EMBER = [0xfff3a8, 0xf8cb3a, 0xec7a26, 0xcf3438];
const LIGHT = [0xffffff, 0xfff3a8, 0xf8cb3a];
const VENOM = [0xc6e066, 0x86bf4e];
const SOUL = [0xffffff, 0xbfe8ff, 0x9fd0ff];
const BONE = [0xffffff, 0xe8e0c8, 0xb8ae94];
const STORM = [0xffffff, 0xb0e8f6, 0x5fa9ec];
const GLASS = [0xffffff, 0xd8f4ec, 0x9fe0d0];
const SILVER = [0xffffff, 0xe8f0f4, 0xf8cb3a];

export const SWING_LOOKS = {
  fists: { held: { sheet: 'fx', frame: F.Fist, ox: 0.5, oy: 0.5, tilt: 0, scale: 1 }, move: 'jab', sparks: KNUCKLE, blunt: true },
  club: { held: icon(IC.Club, 0.16, 0.72, 1), move: 'chop', sparks: WOOD, blunt: true },
  sword: { held: icon(IC.Sword, 0.28, 0.66, 1), sweepFrame: SW.Silver0, glint: true, move: 'slash', sparks: STEEL },
  longsword: { held: icon(IC.Longsword, 0.16, 0.78, 1.15), glint: true, move: 'slash', sparks: STEEL },
  cleaver: { held: { sheet: 'icons', frame: IC.Cleaver, ox: 0.62, oy: 0.78, tilt: Math.PI / 2, scale: 1.2, sided: true }, sweepFrame: SW.Heavy0, move: 'chop', sparks: STEEL },
  spear: { held: icon(IC.Spear, 0.22, 0.78, 1.25), move: 'thrust', sparks: STEEL },
  ember: { held: icon(IC.Ember, 0.25, 0.69, 1.1), move: 'slash', sparks: EMBER, shed: EMBER },
  dawn: { held: icon(IC.Dawn, 0.19, 0.72, 1.15), move: 'slash', sparks: LIGHT, shed: LIGHT },
  spade: { held: icon(IC.Spade, 0.22, 0.72, 1.15), move: 'chop', sparks: STEEL, blunt: true },
  sickle: { held: icon(IC.Sickle, 0.38, 0.84, 1), move: 'slash', sparks: SOUL, shed: SOUL },
  scythe: { held: icon(IC.Scythe, 0.28, 0.81, 1.25), move: 'slash', sparks: SOUL, round: true, echo: true },
  halberd: { held: icon(IC.Halberd, 0.2, 0.8, 1.35), glint: true, move: 'slash', sparks: STEEL },
  maul: { held: icon(IC.Maul, 0.16, 0.78, 1.2), move: 'chop', sparks: STEEL, blunt: true },
  stormbreaker: { held: icon(IC.Stormbreaker, 0.14, 0.8, 1.3), move: 'chop', sparks: STORM, shed: STORM, blunt: true },
  glasscutter: { held: icon(IC.Glasscutter, 0.22, 0.72, 1.1), glint: true, move: 'slash', sparks: GLASS },
} satisfies Record<string, SwingLook>;

export const SHOT_LOOKS = {
  bow: { held: { sheet: 'fx', frame: F.BowHeld, ox: 0.62, oy: 0.5, tilt: 0, scale: 1 }, kick: -1.5, sparks: STEEL, trail: { every: 26, tints: [0xffffff, 0xe4e9ee], ms: 150 } },
  warbow: { held: { sheet: 'fx', frame: F.WarBowHeld, ox: 0.66, oy: 0.47, tilt: 0, scale: 1 }, kick: -1.5, sparks: STEEL, trail: { every: 26, tints: [0xffffff, 0xe4e9ee], ms: 150 } },
  /** The War Bow, drawn full: the arrow leaves a bright wake. */
  warshot: { held: { sheet: 'fx', frame: F.WarBowHeld, ox: 0.66, oy: 0.47, tilt: 0, scale: 1 }, kick: -3, sparks: LIGHT, trail: { every: 12, tints: [0xffffff, 0xfff3a8, 0xf8cb3a], ms: 260 } },
  knives: { kick: 1.5, sparks: STEEL, trail: { every: 30, tints: [0xffffff, 0xb0e8f6], ms: 110 } },
  firebolt: { kick: -1, sparks: EMBER, trail: { every: 34, tints: EMBER, ms: 380, rise: 7 }, puff: EMBER },
  blowpipe: { held: icon(IC.Blowpipe, 0.2, 0.8, 1), kick: -1, sparks: VENOM, trail: { every: 46, tints: VENOM, ms: 200 }, puff: [0xe4e9ee, 0xc6e066] },
  javelin: { kick: 2, sparks: BONE, trail: { every: 30, tints: [0xffffff, 0xe8e0c8], ms: 130 } },
  shardfan: { kick: 1.5, sparks: GLASS, trail: { every: 30, tints: GLASS, ms: 120 } },
  /** The Regent's Disc. */
  sundisc: { kick: 2, sparks: SILVER, trail: { spin: true, every: 36, tints: SILVER, ms: 240 } },
  /** Kingsplitter, thrown. */
  axe: { kick: 2, sparks: STEEL, trail: { spin: true, every: 40, tints: [0xfff3a8, 0xec7a26], ms: 210 } },
  /** Dawnbreaker's wave of light. */
  wave: { kick: 0, sparks: LIGHT, trail: { every: 45, tints: LIGHT, ms: 280, twinkle: true } },
} satisfies Record<string, ShotLook>;

/**
 * How long the blade takes to cross its arc (`sweep`), and how long it then carries on and fades (`after`).
 *
 * A blow lands the moment the button is pressed, so its picture starts a little way in (`head` ms): the blade is
 * already near the middle of its arc, where the target is, on the frame the target is struck. What follows is the
 * rest of the swing and its follow-through, and none of it is wind-up.
 */
const PACE = { slash: { sweep: 100, after: 90, lunge: 2, head: 22 }, chop: { sweep: 130, after: 130, lunge: 2.5, head: 30 } };
const THRUST = { out: 70, hold: 50, back: 90, lunge: 3, reach: 8, head: 25 };
const JAB = { out: 45, hold: 30, back: 65, lunge: 1.5, head: 20 };
const SHOT_MS = 210;
/** How far above a hero's feet their hands are: everything they hold or swing is drawn about that point. */
const HAND = -2;

/** A weapon held back, as it is being drawn: the weapon, the arrow on a bow's string, and the ring that closes as a charge fills. */
interface WindPose {
  blade: Img;
  arrow: Img | null;
  ring: Arc | null;
  dir: number; // the side the swing will start from
  full: boolean; // the charge has been seen to fill
  shed: number; // ms until the next mote is drawn in toward it
}
/**
 * Each hero's hand: which way their last swing went and when, how to clear away what it is still showing, the
 * animation of the blow in progress, the weapon they are holding back, and the side their next swing has been
 * wound up to start from.
 */
const hands = new WeakMap<Hero, { dir: number; at: number; stop: (() => void) | null; tween: Phaser.Tweens.Tween | null; wind: WindPose | null; next: number | null }>();
const handOf = (h: Hero) => {
  let st = hands.get(h);
  if (!st) hands.set(h, (st = { dir: -1, at: -1e9, stop: null, tween: null, wind: null, next: null }));
  return st;
};

const pick = (list: number[]): number => list[Math.floor(Math.random() * list.length)];
const spread = (r: number): number => (Math.random() * 2 - 1) * r;
const lerp = (a: number, b: number, k: number): number => a + (b - a) * k;
/** The hero leans into a blow and comes back: 0 at rest, 1 at the furthest, `t` ms after it began. */
const lean = (t: number): number => (t < 40 ? t / 40 : Math.max(0, 1 - (t - 40) / 120));

function holdImage(s: GameScene, h: Hero, held: Held, flip = false): Img {
  return s.add.image(h.x, h.y, held.sheet, held.frame).setOrigin(flip ? 1 - held.ox : held.ox, held.oy).setScale(held.scale).setFlipX(flip);
}

/**
 * Runs `draw` every frame with the time since the blow began, from `head` ms in until `total`, then clears `made`
 * away. Whatever the hero's hand was still showing from the blow before is cleared first. `own`: the seat of a guest whose own
 * screen has drawn this already, so none of it is sent to them.
 */
function play(s: GameScene, h: Hero, total: number, made: Phaser.GameObjects.GameObject[], own: number | undefined, draw: (t: number) => void, head = 0): void {
  const st = handOf(h);
  st.stop?.();
  if (own !== undefined) for (const o of made) s.ownFx.set(o, own);
  const tween = s.tweens.addCounter({ from: head, to: total, duration: total - head, onUpdate: (tw) => draw(tw.getValue() ?? total), onComplete: () => st.stop?.() });
  st.tween = tween;
  st.stop = () => {
    st.stop = null;
    st.tween = null;
    tween.remove();
    for (const o of made) o.destroy();
    h.lx = h.ly = 0;
  };
  draw(head);
}

/**
 * A blow has landed: the weapon in the hero's hand stops where it is for `ms`, then finishes its swing. With the
 * struck monster held still for the same moment, this is what gives a hit its weight.
 */
export function hitPause(s: GameScene, h: Hero, ms: number): void {
  const st = handOf(h);
  const tw = st.tween;
  if (!tw || tw.isPaused()) return;
  tw.pause();
  s.time.delayedCall(ms, () => st.tween === tw && tw.resume());
}

/** Clears a hero's hands of whatever they are showing: a blow in progress, or a weapon held back. */
export function dropHand(h: Hero): void {
  const st = handOf(h);
  st.stop?.();
  st.next = null;
}

/**
 * Draws one frame of a hero holding a weapon back, the way they aim: a blade raised behind the arc it will cross, a
 * spear drawn back, a bow bent with an arrow on the string. `t` is how long the button has been down and `ms` the
 * weapon's wind-up, by the end of which it is fully back. `k` is how far its charge has filled, 0 to 1, or -1 for a
 * weapon that cannot be charged. A charge shows: the weapon trembles, motes are drawn in to it, a ring closes on the
 * hero, and when it fills the weapon flashes and goes on flickering. Returns true on the frame the charge fills.
 * `reach` and `half` are the swing's, for where its far end is. `own`: as for a swing.
 */
export function poseWind(s: GameScene, h: Hero, look: SwingLook | ShotLook, reach: number, half: number, t: number, ms: number, k: number, dt: number, own?: number): boolean {
  const held = look.held;
  if (!held) return false;
  const st = handOf(h);
  const swing = 'move' in look;
  const beat = h.wind ? nextBeat(h.combo, h.wind.id, h.wind.slot, k) : 0;
  let w = st.wind;
  if (!w) {
    st.stop?.();
    const dir = beat ? (beat === 2 ? -1 : 1) : s.time.now - st.at < COMBO_MS ? -st.dir : 1;
    const blade = holdImage(s, h, held, swing && !!held.sided && dir > 0);
    const arrow = swing ? null : s.add.image(h.x, h.y, 'fx', F.Arrow).setOrigin(0.5);
    const ring = k >= 0 ? s.add.circle(h.x, h.y, 15).setStrokeStyle(1, 0xffffff, 0.4).setDepth(DEPTH.fx).setVisible(false) : null;
    const made = [blade, arrow, ring].filter((o) => !!o);
    if (own !== undefined) for (const o of made) s.ownFx.set(o, own);
    const pose = (w = st.wind = { blade, arrow, ring, dir, full: false, shed: 0 });
    st.next = dir;
    st.stop = () => {
      st.stop = null;
      if (st.wind === pose) st.wind = null;
      for (const o of made) o.destroy();
      h.lx = h.ly = 0;
    };
  }
  const aim = h.aim;
  const c = Math.cos(aim);
  const sn = Math.sin(aim);
  const back = Cubic.Out(Math.min(1, t / ms)); // how far it has been drawn back
  const kk = Math.max(0, k);
  const full = k >= 1;
  const charging = k >= 0 && t >= ms;
  const jx = charging ? spread(full ? 0.7 : kk * 0.6) : 0;
  const jy = charging ? spread(full ? 0.7 : kk * 0.6) : 0;
  let tipX: number;
  let tipY: number;
  if (swing && (look.move === 'thrust' || look.move === 'jab')) {
    const d = lerp(2, -5, back) - 2 * kk;
    w.blade.setPosition(h.x + c * d + jx, h.y + HAND + sn * d + jy).setRotation(aim + held.tilt).setDepth(entDepth(h.y + sn * 6));
    tipX = h.x + c * (d + 14);
    tipY = h.y + HAND + sn * (d + 14);
  } else if (look === SWING_LOOKS.club && beat === 3) {
    // Lift the head over the hero, then bring it straight down on release.
    const ang = -Math.PI / 2 - c * 0.32 * back;
    w.blade.setPosition(h.x, h.y + HAND - back * 4).setRotation(ang + held.tilt).setDepth(DEPTH.fx);
    tipX = h.x;
    tipY = h.y - reach;
  } else if (swing) {
    // raised behind the start of its arc, and further back the longer it is held
    const ang = aim - w.dir * (half * 0.92 + 0.35 * back + 0.45 * kk);
    w.blade.setPosition(h.x + Math.cos(ang) * 3 + jx, h.y + HAND + Math.sin(ang) * 3 + jy).setRotation(ang + held.tilt).setDepth(entDepth(h.y + Math.sin(ang) * 6));
    tipX = h.x + Math.cos(ang) * reach * 0.6;
    tipY = h.y + HAND + Math.sin(ang) * reach * 0.6;
  } else {
    // a bow bends as it is drawn, and the arrow comes back with the string
    const d = lerp(4, 3, back);
    w.blade.setPosition(h.x + c * d + jx, h.y + HAND + sn * d + jy).setRotation(aim + held.tilt).setScale(held.scale * lerp(1, 0.8, back) * (1 - 0.12 * kk), held.scale * (1 + 0.06 * kk)).setDepth(entDepth(h.y + sn * 6));
    const pull = d + 2 - 3 * back - 2 * kk;
    w.arrow?.setPosition(h.x + c * pull + jx, h.y + HAND + sn * pull + jy).setRotation(aim).setDepth(entDepth(h.y + sn * 6) + 0.001);
    tipX = h.x + c * (pull + 7);
    tipY = h.y + HAND + sn * (pull + 7);
  }
  // the hero leans back from it
  h.lx = -c * (0.8 + 1.4 * kk) * back;
  h.ly = -sn * (0.8 + 1.4 * kk) * back;
  const glint = full && Math.floor(s.time.now / 70) % 2 === 0;
  for (const o of [w.blade, w.arrow]) {
    if (!o) continue;
    if (glint) o.setTintFill(0xffffff);
    else o.clearTint();
  }
  if (w.ring) {
    const pulse = full ? Math.sin(s.time.now / 60) : 0;
    w.ring
      .setVisible(charging)
      .setPosition(h.x, h.y + HAND)
      .setRadius(lerp(16, 7, kk) + pulse)
      .setStrokeStyle(full ? 2 : 1, full ? 0xfff3a8 : 0xffffff, full ? 0.9 : 0.25 + 0.45 * kk);
  }
  if (!charging) return false;
  const tints = 'move' in look ? (look.shed ?? look.sparks) : look.sparks;
  w.shed -= dt;
  if (w.shed <= 0 && !full) {
    // motes drawn in toward the weapon, faster as it fills
    w.shed = lerp(120, 45, kk);
    const a = Math.random() * Math.PI * 2;
    const r = 9 + Math.random() * 6;
    s.fleck(tipX + Math.cos(a) * r, tipY + Math.sin(a) * r, pick(tints), { dx: -Math.cos(a) * r, dy: -Math.sin(a) * r, ms: 200, own });
  }
  if (!full || w.full) return false;
  w.full = true;
  // it is ready: a ring bursts from the weapon and sparks fly
  const pop = s.add.circle(tipX, tipY, 9).setStrokeStyle(2, 0xfff3a8, 1).setDepth(DEPTH.fx).setScale(0.3);
  if (own !== undefined) s.ownFx.set(pop, own);
  s.tweens.add({ targets: pop, scale: 1.7, alpha: 0, duration: 260, ease: 'Quad.easeOut', onComplete: () => pop.destroy() });
  for (let i = 0; i < 7; i++) {
    const a = (i / 7) * Math.PI * 2;
    s.fleck(tipX, tipY, i % 2 ? 0xfff3a8 : 0xffffff, { dx: Math.cos(a) * 11, dy: Math.sin(a) * 11, ms: 300, size: i % 3 ? 1 : 2, own });
  }
  return true;
}

/**
 * Draws a hero swinging the weapon in their hand, the way they aim: the weapon itself crossing its arc, the smear
 * it leaves, and the hero leaning into it. `sw` is the swing as the rules know it, for its reach and its width.
 */
export function showSwing(s: GameScene, h: Hero, sw: { range: number; half: number; tint?: number; look: SwingLook; full?: boolean; beat?: Beat }, own?: number): void {
  s.scenery.crossing?.strike(h, sw.range, sw.half);
  const st = handOf(h);
  const now = s.time.now;
  // a blow that was wound up starts from the side it was raised on
  const finisher = sw.beat === 3;
  const dir = sw.beat ? (sw.beat === 2 ? -1 : 1) : st.next ?? (now - st.at < COMBO_MS ? -st.dir : 1);
  st.dir = dir;
  st.next = null;
  st.at = now;
  const { look, range } = sw;
  const { held, move } = look;
  const aim = h.aim;
  const c = Math.cos(aim);
  const sn = Math.sin(aim);
  const blade = holdImage(s, h, held, !!held.sided && dir > 0);
  /** Puts the weapon in the hand, `d` pixels out from the hero's middle and pointing along `ang`. */
  const place = (ang: number, d: number, alpha: number, px = 0, py = 0) =>
    blade
      .setPosition(h.x + Math.cos(ang) * d + px, h.y + HAND + Math.sin(ang) * d + py)
      .setRotation(ang + held.tilt)
      .setAlpha(alpha)
      .setDepth(entDepth(h.y + Math.sin(ang) * 6));
  const leanIn = (t: number, by: number) => {
    h.lx = c * by * lean(t);
    h.ly = sn * by * lean(t);
  };

  if (move === 'thrust') {
    const quick = sw.beat === 1 || sw.beat === 2;
    const { out, hold, back, lunge, reach } = quick
      ? { out: 46, hold: 24, back: 72, lunge: 2, reach: 8 }
      : finisher ? { out: 64, hold: 84, back: 108, lunge: 5, reach: 14 } : THRUST;
    const total = out + hold + back;
    // the streak of the point, from where the spear's own length ends to the end of its reach
    // a charged lunge reaches further, and its streak is as much longer and brighter
    const long = Math.max(1, range / 36);
    const streak = s.add.image(h.x, h.y, 'fx', F.Thrust).setRotation(aim).setScale(1.6 * long, sw.full ? 1.6 : 1).setDepth(DEPTH.fx).setAlpha(0);
    if (sw.tint) streak.setTint(sw.tint);
    else if (sw.full) streak.setTint(0xfff3a8);
    const rails = s.add.image(h.x, h.y, 'fx', F.Slipstream).setRotation(aim).setScale(long, 1).setDepth(DEPTH.fx);
    const point = s.add.image(h.x, h.y, 'fx', F.Spark).setDepth(DEPTH.fx).setScale(sw.full ? 0.95 : 0.6);
    play(s, h, total, [blade, streak, rails, point], own, (t) => {
      const at = range * lerp(0.35, 0.72, Math.min(1, t / out));
      rails.setPosition(h.x + c * at, h.y + HAND + sn * at).setAlpha(Math.max(0, 1 - t / (out + hold)));
      point.setPosition(h.x + c * range, h.y + HAND + sn * range).setAlpha(Math.max(0, 1 - Math.abs(t - out) / 42));
      const d = t < out ? lerp(-2, reach, Cubic.Out(t / out)) : t < out + hold ? reach : lerp(reach, 2, Quad.InOut((t - out - hold) / back));
      place(aim, d, Math.min(1, (total - t) / 70));
      streak.setPosition(h.x + c * (range - 10.4 * long), h.y + HAND + sn * (range - 10.4 * long)).setAlpha(t < 20 ? 0 : Math.max(0, 1 - (t - 20) / (sw.full ? 200 : 130)));
      leanIn(t, sw.full ? lunge * 2 : lunge);
    }, THRUST.head);
    return;
  }

  if (move === 'jab' && finisher) {
    const trail = s.add.image(h.x, h.y, 'fx', F.Slipstream).setDepth(DEPTH.fx).setRotation(-Math.PI / 2).setTint(0xffe08a);
    play(s, h, 210, [blade, trail], own, (t) => {
      const rise = Quad.Out(Math.min(1, t / 100));
      const back = Math.max(0, (t - 100) / 110);
      const d = (range - 5) * (1 - back);
      place(aim - c * rise, d, 1 - back, 0, (5 - 12 * rise) * (1 - back)).setDepth(DEPTH.fx);
      trail.setPosition(blade.x, blade.y + 6).setAlpha(0.8 * (1 - back));
      leanIn(t, 3);
      h.ly -= 3 * Math.sin(Math.PI * t / 210);
    }, 24);
    return;
  }

  if (move === 'jab') {
    const { out, hold, back, lunge } = JAB;
    const total = out + hold + back;
    const far = range - 4;
    // one fist, then the other
    const px = -sn * dir * 2.5;
    const py = c * dir * 2.5;
    play(s, h, total, [blade], own, (t) => {
      const d = t < out ? lerp(3, far, Cubic.Out(t / out)) : t < out + hold ? far : lerp(far, 4, (t - out - hold) / back);
      place(aim, d, Math.min(1, (total - t) / 50), px, py);
      leanIn(t, lunge);
    }, JAB.head);
    return;
  }

  if (look === SWING_LOOKS.club && finisher) {
    const start = -Math.PI / 2 - c * 0.32;
    const arc = Phaser.Math.Angle.Wrap(aim - start);
    const x = h.x + c * (range - 4), y = h.y + sn * (range - 4);
    const trail = s.add.image(x, y - 7, 'fx', F.Slipstream).setDepth(DEPTH.fx).setRotation(Math.PI / 2).setTint(0xffdc94);
    let landed = false;
    play(s, h, 260, [blade, trail], own, (t) => {
      const down = Math.min(1, t / 90);
      const bounce = Math.sin(Math.PI * (t - 90) / 170);
      place(start + arc * down, 5 * down, Math.min(1, (260 - t) / 80), 0, down < 1 ? -4 * (1 - down) : -3 * bounce).setDepth(DEPTH.fx);
      trail.setAlpha(Math.max(0, 1 - Math.abs(t - 75) / 65));
      leanIn(t, 4);
      if (landed || down < 1) return;
      landed = true;
      for (let i = -3; i <= 3; i++) s.fleck(x, y, pick(WOOD), { dx: i * 4, dy: spread(3), rise: 4 + Math.abs(i), ms: 320, size: 2, own });
    }, 56);
    return;
  }

  const { sweep, after, lunge, head } = PACE[move];
  const total = sweep + after;
  const wide = look === SWING_LOOKS.longsword;
  // A waist-high sweep looks flatter from the side than it does looking along the blade.
  const level = look === SWING_LOOKS.sword && sw.beat === 1;
  const projection = level ? 1 - 0.55 * Math.abs(c) : 1;
  const diagonal = look === SWING_LOOKS.sword && sw.beat === 2;
  const tilt = diagonal ? -0.32 : 0;
  // A blade that goes all the way round starts and ends behind the hero.
  const arc = look.round ? Math.PI : wide ? sw.half : sw.half * 0.92;
  const size = (range - 1) / SWEEP.r;
  // the smear is drawn for the widest arc there is: a narrower one is the same picture, pressed in at the sides
  const narrow = sw.half >= Math.PI / 2 ? 1 : Math.min(1, Math.sin(sw.half) / Math.sin(SWEEP.half));
  const smear = s.add.image(h.x, h.y, 'swing', SW.Sweep0).setOrigin(SWEEP.cx / SHEETS.swing.w, SWEEP.cy / SHEETS.swing.h).setRotation(aim + tilt).setScale(size, size * narrow * projection * dir).setDepth(DEPTH.fx).setVisible(false);
  if (sw.tint) smear.setTint(sw.tint);
  else if (sw.full) smear.setTint(0xfff3a8);
  const ring = look.round ? s.add.circle(h.x, h.y + HAND, range, sw.tint ?? 0xffffff, 0.12).setStrokeStyle(2, sw.tint ?? 0xffffff, 0.9).setDepth(DEPTH.fx) : null;
  const flash = look.glint ? s.add.image(h.x, h.y, 'fx', F.Sparkle).setDepth(DEPTH.fx) : null;
  const echo = look.echo ? holdImage(s, h, held).setTintFill(0xbfe8ff).setDepth(DEPTH.fx) : null;
  let shedAt = 12;
  let landed = false;
  play(s, h, total, [blade, smear, ring, flash, echo].filter((o) => !!o), own, (t) => {
    ring?.setPosition(h.x, h.y + HAND).setScale(lerp(0.45, 1, Cubic.Out(Math.min(1, t / 170)))).setAlpha(Math.max(0, 1 - t / 170));
    const k = Math.min(1, t / sweep);
    // a heavy weapon swings past the end of its arc and settles back; a light one carries on a little and stops
    const p = move === 'chop' ? Back.Out(k, 1.3) : Cubic.Out(k);
    const on = t > sweep ? Quad.Out(Math.min(1, (t - sweep) / after)) : 0;
    const lift = diagonal ? 5 - 10 * p : 0;
    const turn = dir * (arc * (2 * p - 1) + (move === 'chop' ? 0 : 0.22 * on));
    const ang = aim + tilt + (level ? Math.atan2(projection * Math.sin(turn), Math.cos(turn)) : turn);
    const tip = (range - 2) * (level ? Math.hypot(projection * Math.sin(turn), Math.cos(turn)) : 1);
    place(ang, finisher ? 5 : 3, Math.min(1, (total - t) / 70), 0, lift);
    flash?.setPosition(h.x + Math.cos(ang) * tip, h.y + HAND + lift + Math.sin(ang) * tip)
      .setScale(range / 32).setAlpha(Math.max(0, 1 - Math.abs(t - 46) / 38));
    if (echo) {
      const behind = ang - dir * 0.85;
      echo.setPosition(h.x + Math.cos(behind) * 3, h.y + HAND + Math.sin(behind) * 3)
        .setRotation(behind + held.tilt).setAlpha(0.45 * (1 - t / total));
    }
    // the smear follows the blade: each frame of it ends where the blade has just been
    const fading = t < sweep + 25 ? SW.Sweep2 : t < sweep + 60 ? SW.Sweep3 : SW.Sweep4;
    const frame = look.round ? (p < 0.15 ? -1 : fading) : p < 0.3 ? -1 : p < 0.6 ? SW.Sweep0 : p < 0.85 ? SW.Sweep1 : fading;
    smear.setVisible(frame >= 0).setPosition(h.x, h.y + HAND + lift);
    if (wide) smear.setRotation(aim + dir * (arc - SWEEP.half) * (2 * p - 1));
    // a blade that goes all the way round outruns one picture of an arc: the whole smear turns with it, trailing behind
    if (look.round) smear.setRotation(ang - dir * SWEEP.half);
    if (frame >= 0) smear.setFrame((look.sweepFrame ?? SW.Sweep0) + frame).setAlpha(frame === SW.Sweep4 ? 0.5 : frame === SW.Sweep3 ? 0.75 : 1);
    leanIn(t, sw.full || finisher ? lunge * 1.8 : lunge);
    for (; look.shed && shedAt <= t && shedAt < sweep; shedAt += 15) {
      const r = range * (0.5 + Math.random() * 0.45);
      s.fleck(h.x + Math.cos(ang) * r, h.y + HAND + Math.sin(ang) * r, pick(look.shed), { dx: Math.cos(ang) * 3 + spread(2), dy: Math.sin(ang) * 3 - 6 - Math.random() * 4, ms: (look === SWING_LOOKS.ember ? 520 : 300) + Math.random() * 160, own });
    }
    if (move === 'chop' && !landed && k >= 1) {
      // the head comes down: it knocks a little dust out of the ground where the swing ends
      landed = true;
      const end = aim + dir * arc;
      const x = h.x + Math.cos(end) * (range - 5);
      const y = h.y + Math.sin(end) * (range - 5);
      if (held.frame === IC.Cleaver || held.frame === IC.Spade) {
        for (let i = 0; i < 4; i++) {
          s.fleck(x, y, pick(WOOD), { dx: spread(9), dy: 3 + spread(3), rise: 5 + Math.random() * 5, size: i % 2 + 1, ms: 340, own });
        }
      }
      const tint = s.dustOf(x, y) ?? 0xcdd6c0;
      for (let i = 0; i < (sw.full ? 7 : 3); i++) s.fleck(x + spread(sw.full ? 6 : 3), y + 2, tint, { dx: spread(sw.full ? 14 : 7), dy: -3 - Math.random() * (sw.full ? 5 : 2), ms: 300 + Math.random() * 80, puff: sw.full ? 0.42 : 0.3, grow: 1.8, alpha: 0.65, own });
    }
  }, head);
}

/** Draws a hero loosing a shot: the bow or the pipe in their hand, kicking as it lets go, and a puff from a spell. */
export function showShot(s: GameScene, h: Hero, look: ShotLook, own?: number): void {
  handOf(h).next = null;
  const aim = h.aim;
  const c = Math.cos(aim);
  const sn = Math.sin(aim);
  const held = look.held;
  const img = held ? holdImage(s, h, held) : null;
  const war = held?.frame === F.WarBowHeld;
  const air = war ? s.add.circle(h.x, h.y, 8).setStrokeStyle(1, look.sparks[1]).setDepth(DEPTH.fx) : null;
  play(s, h, SHOT_MS, [img, air].filter((o) => !!o), own, (t) => {
    const release = Math.min(1, t / 130);
    const radius = 6 + release * 9;
    air?.setPosition(h.x + c * radius, h.y + HAND + sn * radius)
      .setScale(0.35 + release).setAlpha(0.85 * (1 - release));
    h.lx = c * look.kick * lean(t);
    h.ly = sn * look.kick * lean(t);
    if (!img || !held) return;
    // it starts drawn back and springs forward as the string lets go
    const k = Back.Out(Math.min(1, t / 110), 2.2);
    const d = lerp(1, 4, k);
    img
      .setPosition(h.x + c * d, h.y + HAND + sn * d)
      .setRotation(aim + held.tilt)
      .setAlpha(Math.min(1, (SHOT_MS - t) / 70))
      .setDepth(entDepth(h.y + sn * 6));
    if (!held.tilt) img.setScale(held.scale * lerp(0.75, 1, k) + (war ? 0.1 * Math.sin(t / 9) * (1 - release) : 0), held.scale);
  });
  for (let i = 0; look.puff && i < 5; i++) {
    const a = aim + spread(0.7);
    s.fleck(h.x + c * 7, h.y + HAND + sn * 7, pick(look.puff), { dx: Math.cos(a) * (5 + Math.random() * 6), dy: Math.sin(a) * (5 + Math.random() * 6) - 2, ms: 220 + Math.random() * 120, own });
  }
}

/** The wisps follow the cut across the shade, reversing with the backswing. */
export function pullWisps(s: GameScene, h: Hero, x: number, y: number, angle: number): void {
  const across = angle + handOf(h).dir * Math.PI / 2;
  for (let i = -1; i <= 1; i++) {
    const a = across + 0.32 * i;
    const far = i ? 12 : 18;
    const wisp = s.add.image(x + i * 3, y - 5 + i * 2, 'fx', F.Soul)
      .setDepth(DEPTH.fx).setRotation(a + Math.PI / 2).setScale(0.55, 0.9).setTint(i ? 0xc9a8ff : 0xb0e8f6);
    s.fxHome.set(wisp, { x, y });
    s.tweens.add({
      targets: wisp, x: x + Math.cos(a) * far, y: y - 8 + Math.sin(a) * far,
      scaleX: 0.15, scaleY: 1.6, alpha: 0, duration: 340 + i * 50, ease: 'Quad.easeOut',
      onComplete: () => wisp.destroy(),
    });
  }
}

/**
 * A blow has landed at (x, y), travelling along `ang`: a star where it struck, bigger and warmer for a `blunt`
 * blow, and `n` sparks thrown on the way the blow was going. Only the host knows what was struck, so these are never drawn ahead of it.
 */
export function showHit(s: GameScene, x: number, y: number, ang: number, tints: number[], n = 5, blunt = false): void {
  const star = s.add.image(x, y, 'fx', blunt ? F.Punch : F.Spark).setDepth(DEPTH.fx).setRotation(Math.random() < 0.5 ? 0 : DIAG);
  if (!blunt) star.setTint(tints[0]);
  const size = blunt ? 0.45 : 0.7;
  star.setScale(size);
  s.tweens.add({ targets: star, scale: size * 2, alpha: 0, duration: blunt ? 170 : 130, ease: 'Quad.easeOut', onComplete: () => star.destroy() });
  for (let i = 0; i < n; i++) {
    const a = ang + spread(0.8);
    const far = 8 + Math.random() * 10;
    s.fleck(x, y, pick(tints), { dx: Math.cos(a) * far, dy: Math.sin(a) * far, rise: 3 + Math.random() * 4, ms: 260 + Math.random() * 160, size: i < 2 ? 2 : 1 });
  }
}

/**
 * One frame of what a missile leaves in the air behind it. `p.trail` counts down to its next fleck. `seen` is
 * false where nobody who could be shown it is looking, and then nothing is made, though the count goes on.
 */
export function shedTrail(s: GameScene, p: { x: number; y: number; vx: number; vy: number; spr: Img; trail?: number }, look: Trail, dt: number, seen: boolean, own?: number): void {
  if ((p.trail = (p.trail ?? 0) - dt) > 0) return;
  p.trail = look.every;
  if (!seen) return;
  if (look.spin) {
    const a = p.spr.rotation;
    s.fleck(p.x + 5 * Math.cos(a), p.y + 5 * Math.sin(a), pick(look.tints), { size: 2, ms: look.ms, own });
    return;
  }
  if (look.twinkle) {
    const light = s.add.circle(p.x, p.y + 4, 10, 0xffcd54, 0.23).setDepth(DEPTH.floor + 0.5).setScale(1, 0.55);
    if (own !== undefined) s.ownFx.set(light, own);
    s.tweens.add({ targets: light, alpha: 0, duration: 135, onComplete: () => light.destroy() });
    s.fx(F.Sparkle, p.x + spread(4), p.y + spread(4), look.ms, own);
    return;
  }
  const sp = Math.hypot(p.vx, p.vy) || 1;
  const ux = p.vx / sp;
  const uy = p.vy / sp;
  s.fleck(p.x - ux * 6 + spread(1), p.y - uy * 6 + spread(1), pick(look.tints), { dx: -ux * 3 + spread(1.5), dy: -uy * 3 - (look.rise ?? 0) + spread(1.5), ms: look.ms, alpha: 0.85, own });
}
