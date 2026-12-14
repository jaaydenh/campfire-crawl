// The flame every campfire on the menus burns with: heat rising through a small grid, painted in the game's fire
// colours at the game's pixel size, and the sparks it spits. Pure data: nothing here touches the page, so the same
// fire can be drawn by the title screen's canvas, by the camp scene, or by a script.
import { PALETTE } from '../art/palette';

/** Milliseconds to one step of the fire. */
export const TICK_MS = 66;
/** Heat lost per row on average: the tallest tongues reach about 1 / COOL rows. */
const COOL = 0.031;

/** A palette key as a pixel of an ImageData seen through a Uint32Array. */
export const colour = (key: string, alpha = 255): number => {
  const [r, g, b] = PALETTE[key];
  return ((alpha << 24) | (b << 16) | (g << 8) | r) >>> 0;
};

/** Coolest to hottest: the flame is banded like the game's other fire, not blended. */
const FLAME: ReadonlyArray<readonly [number, number]> = [
  [0.8, colour('Y')],
  [0.6, colour('O')],
  [0.4, colour('o')],
  [0.22, colour('R')],
  [0.1, colour('r')],
];
const SPARK = [colour('R'), colour('o'), colour('O'), colour('Y')];

/** A spark, placed from the middle of the fire and the ground under it: up is negative. */
interface Spark {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  span: number;
}

export interface Fire {
  /** How big it is against the title screen's fire. */
  k: number;
  /** The grid the heat rises through. Its bottom row sits where the logs cross. */
  w: number;
  h: number;
  /** How far above the ground the bottom row of the grid sits: the height of the crossed logs. */
  lift: number;
  heat: Float32Array;
  tongue: Float32Array;
  want: Float32Array;
  /** How wide the fuel burns on each of the grid's bottom rows. */
  bowl: number[];
  sparks: Spark[];
  time: number;
  flare: number;
  nextPop: number;
  wind: number;
  /** Brightness of the fire against its own average, about 0.8 to 1.2. */
  glow: number;
  average: number;
  warm: boolean;
}

/** A fire `k` times the size of the title screen's. */
export function makeFire(k = 1): Fire {
  const w = Math.round((30 * k) / 2) * 2;
  const h = Math.round(44 * k);
  const rows = Math.max(3, Math.round(3 * k));
  return {
    k,
    w,
    h,
    lift: Math.round(6 * k),
    heat: new Float32Array(w * h),
    tongue: new Float32Array(w).fill(0.8),
    want: new Float32Array(w).fill(0.8),
    bowl: Array.from({ length: rows }, (_, j) => k * (5 + 3.5 * Math.pow(j / (rows - 1), 0.8))),
    sparks: [],
    time: 0,
    flare: 0,
    nextPop: 60,
    wind: 0,
    glow: 1,
    average: 0,
    warm: false,
  };
}

/** One fire for the menus: screens are redrawn often, and the flame should not start over each time. */
export const fire = makeFire();
/** The camp's fire: a bigger one, for a scene drawn round it. */
export const bonfire = makeFire(1.35);

function spit(f: Fire, n: number, hard: boolean): void {
  for (let i = 0; i < n; i++) {
    const span = (10 + Math.random() * (hard ? 26 : 16)) * Math.sqrt(f.k);
    f.sparks.push({
      x: -0.5 + (Math.random() - 0.5) * 9 * f.k,
      y: (-12 - Math.random() * 10) * f.k,
      vx: (Math.random() - 0.5) * (hard ? 1.5 : 0.6),
      vy: -(0.5 + Math.random() * (hard ? 1.5 : 0.7)) * Math.sqrt(f.k),
      life: span,
      span,
    });
  }
}

/** One step of a fire. True when a log popped on this step: the fire flared and spat a handful of sparks. */
export function stepFire(f: Fire = fire): boolean {
  const { w, h } = f;
  const mid = (w - 1) / 2;
  f.time++;
  f.wind = Math.sin(f.time * 0.07) * 0.5 + Math.sin(f.time * 0.19 + 1.3) * 0.3;

  // Every few seconds a log pops.
  let popped = false;
  if (f.time >= f.nextPop) {
    f.nextPop = f.time + 35 + Math.random() * 75;
    f.flare = 1;
    spit(f, 4 + Math.floor(Math.random() * 5), true);
    popped = true;
  }
  f.flare *= 0.75;
  if (Math.random() < 0.1) spit(f, 1, false);

  // Heat climbs a row a tick, cooling as it goes and faster toward the sides, which gives the flame its point.
  // Now and then it comes from the cell beside the one below: that is what makes the tongues lean and lick.
  const heat = f.heat;
  const cool = COOL / f.k;
  let sum = 0;
  for (let y = 0; y < h - 1; y++) {
    const lean = f.wind * (1 - y / h) * 0.14;
    for (let x = 0; x < w; x++) {
      const r = Math.random();
      const sx = x + (r < 0.22 - lean ? 1 : r > 0.78 - lean ? -1 : 0);
      const below = sx < 0 || sx >= w ? 0 : heat[(y + 1) * w + sx];
      const dx = (x - mid) / (10 * f.k);
      const v = below - cool * (0.35 + Math.random() * 1.3) * (1 + 2 * dx * dx);
      heat[y * w + x] = v > 0 ? v : 0;
      sum += heat[y * w + x];
    }
  }

  // The fuel: a shallow bowl of heat where the logs cross, each column burning at its own changing strength.
  const breath = 0.92 + 0.07 * Math.sin(f.time * 0.11) + 0.3 * f.flare;
  for (let x = 0; x < w; x++) {
    if (Math.random() < 0.3) f.want[x] = 0.5 + Math.random() * 0.5;
    f.tongue[x] += (f.want[x] - f.tongue[x]) * 0.5;
    for (let j = 0; j < f.bowl.length; j++) {
      const dx = (x - mid) / f.bowl[j];
      const v = f.tongue[x] * breath * (1 - dx * dx);
      const i = (h - 1 - j) * w + x;
      if (v > heat[i]) heat[i] = v;
    }
  }

  const ceiling = 84 * f.k;
  for (let i = f.sparks.length - 1; i >= 0; i--) {
    const s = f.sparks[i];
    s.vx += (Math.random() - 0.5) * 0.16 + f.wind * 0.015;
    s.vy *= 0.97;
    s.x += s.vx;
    s.y += s.vy;
    if (--s.life <= 0 || s.y < -ceiling) f.sparks.splice(i, 1);
  }

  f.average = f.average ? f.average + (sum - f.average) * 0.02 : sum;
  const now = f.average ? sum / f.average : 1;
  f.glow += (Math.min(1.25, Math.max(0.75, now)) - f.glow) * 0.4;
  return popped;
}

/** A fire is already burning when it is first seen. */
export function warmFire(f: Fire = fire): void {
  if (f.warm) return;
  f.warm = true;
  for (let i = 0; i < 90; i++) stepFire(f);
}

/** 0 at a fire's dimmest flicker, 1 at its brightest. */
export const fireGlow = (f: Fire = fire): number => Math.min(1, Math.max(0, (f.glow - 0.8) / 0.4));

/**
 * Paints a fire's flame and its sparks into a picture `w` pixels wide and `h` high. `fx` is the column the fire is
 * centred on and `gy` the row of the ground it stands on.
 */
export function paintFlame(px: Uint32Array, w: number, h: number, fx: number, gy: number, f: Fire = fire): void {
  const left = fx - f.w / 2;
  const top = gy - f.lift - (f.h - 1);
  for (let y = 0; y < f.h; y++) {
    const row = top + y;
    if (row < 0 || row >= h) continue;
    for (let x = 0; x < f.w; x++) {
      const v = f.heat[y * f.w + x];
      if (v < 0.1) continue;
      const col = left + x;
      if (col < 0 || col >= w) continue;
      for (const [min, c] of FLAME) {
        if (v >= min) {
          px[row * w + col] = c;
          break;
        }
      }
    }
  }
  for (const s of f.sparks) {
    const x = Math.round(fx + s.x);
    const y = Math.round(gy + s.y);
    if (x < 0 || x >= w || y < 0 || y >= h) continue;
    px[y * w + x] = SPARK[Math.min(SPARK.length - 1, Math.floor((s.life / s.span) * SPARK.length))];
  }
}

let claims = 0;
/** Takes the page's fire for a new picture of it. The answer says whether that picture is still the newest: an older one stops stepping its fire. */
export function claimFire(): () => boolean {
  const mine = ++claims;
  return () => mine === claims;
}
