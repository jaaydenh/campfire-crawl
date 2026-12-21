// The chart's weather is painted on the same grid as the coastline. None of it uses game time or game RNG.
import { fbm, hash, ink, mix, SHEET_H as H, SHEET_W as W, vnoise } from './map-ink';
import type { AtlasSpot } from './worldmap';

const mist = ['#141933', '#1b2445', '#27345b', '#34416a', '#495280', '#656895', '#8281a7', '#a6a0b7', '#dbb3ad', '#ffddb2'].map(ink);
const foam = ink('#edffff');
const gold = ink('#ffda61');
const ember = ink('#ff741d');
const wisp = ink('#78f6ff');
const night = ink('#141b34');

let sky: Uint32Array | undefined;

/** Layer rounded, side-lit banks in front of one another. The clouds have no relation to the concealed geography. */
export function cloudSea(): Uint32Array {
  if (sky) return sky;
  sky = new Uint32Array(W * H);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const shade = fbm(x / 150, y / 74, 700);
    sky[y * W + x] = mix(mist[0], mist[4], shade * 0.8);
  }
  for (let row = 0; row < 19; row++) {
    for (let j = -1; j < 10; j++) {
      const x = Math.round(j * 90 + 86 * hash(j, row, 701));
      const y = Math.round(row * 28 + 18 * hash(j, row, 702));
      const w = 40 + Math.floor(50 * hash(j, row, 703));
      const h = 10 + Math.floor(27 * hash(j, row, 704));
      const sun = 2 + Math.floor(7 * vnoise(x / 111, y / 87, 705));
      const top = new Int16Array(w * 2 + 1);
      for (let k = 0; k < 13; k++) {
        const r = Math.round(4 + hash(k, x, y) * w * 0.3);
        const cx = Math.round((hash(k, x, y + 1) * 2 - 1) * (w - r));
        const rise = (1 - Math.abs(cx) / w) * h * (0.56 + hash(k, y, x) * 0.6);
        for (let dx = -r; dx <= r; dx++) {
          const i = w + cx + dx;
          // The lobes share a lower bank, so small tufts sit on a bank instead of floating in isolation.
          top[i] = Math.max(top[i], rise - Math.min(r, rise) * (1 - Math.sqrt(1 - (dx / r) ** 2)));
        }
      }
      for (let u = 0; u < top.length; u++) {
        top[u] = Math.max(top[u], Math.round(h * 0.4 * (1 - Math.abs(u - w) / w)));
        const xx = x + u - w;
        if (xx < 0 || xx >= W || !top[u]) continue;
        const bright = top[u] > top[u - 1] ? 1 : 0;
        for (let dy = -top[u]; dy <= 4; dy++) {
          const yy = y + dy;
          if (yy < 0 || yy >= H) continue;
          const depth = dy + top[u];
          const shade = Math.floor(sun - (depth / h) * 6 + vnoise(xx / 18, yy / 3, 706));
          const c = mist[Math.max(1, depth === 0 ? sun + bright : shade)];
          const i = yy * W + xx;
          sky[i] = mix(sky[i], c, Math.min(0.88, (4 - dy) / 11));
        }
      }
    }
  }
  // Gaps between the clouds have pinpricks of starlight and long, wind-swept threads of mist.
  for (let k = 0; k < 920; k++) {
    const x = Math.floor(hash(k, 1, 708) * (W - 24)) + 2;
    const y = Math.floor(hash(k, 2, 709) * (H - 4)) + 2;
    const i = y * W + x;
    if (k % 2) {
      const w = 3 + hash(k, 3, 710) * 18;
      for (let dx = 0; dx < w; dx++) sky[i + dx] = mix(sky[i + dx], mist[7], 0.11);
    } else {
      sky[i] = mix(sky[i], foam, 0.28 + hash(k, 4, 711) * 0.5);
      if (k % 18 === 0) {
        for (const d of [1, -1, W, -W]) sky[i + d] = mix(sky[i + d], mist[9], 0.5);
      }
    }
  }
  return sky;
}

export enum Water { Dry, River, Sea, Falls }

export interface AtlasPainting {
  width: number;
  height: number;
  /** The resting frame, also used by the art preview and when motion is reduced. */
  data: Uint8ClampedArray;
  /** Paint into a reusable buffer. Time is measured since arriving at camp. */
  frame: (out: Uint32Array, seconds: number) => void;
}

type Dot = (x: number, y: number, color: number, opacity: number) => void;

// From time to time a silhouette crosses the pass. The wing tips lag behind the shoulders on each
// downstroke, then stretch out for the glide. A wave runs out to the very end of the tail.
function dragon(dot: Dot, woods: AtlasSpot, seconds: number): void {
  const t = (seconds % 38) - 1;
  if (t < 0 || t > 13) return;
  const beat = t * 3.9;
  const glide = Math.max(0, Math.sin(t * 1.45));
  const x = Math.round(woods.x - 134 + t * 24);
  const y = Math.round(woods.y - 55 - 5 * Math.sin(t * 0.75) + Math.sin(beat) * (1 - glide));
  const opacity = Math.min(0.96, t / 2, (13 - t) / 2.8);
  const wing = (far: boolean): void => {
    let last = 0;
    for (let j = 0; j <= 21; j++) {
      const u = j / 21;
      const lift = Math.cos(beat - u * 0.85) * (1 - glide) + glide * 0.56;
      const h = Math.round(j * (lift * 0.78 + (far ? 0.34 : 0.12)));
      const wrist = j < 15 ? 2 + j * 0.2 : 5 - (j - 15) * 3.8;
      const shift = (far ? 6 : 0) * u;
      const right = Math.round(wrist + shift);
      const left = Math.round(-8 - 10 * u + 3 * Math.abs(Math.sin(j * 0.5)) + shift);
      for (let dy = Math.min(last, h); dy <= Math.max(last, h); dy++) {
        for (let dx = left; dx <= right; dx++) {
          const rim = dx === right || (j >= 15 && dx >= right - 3 && dy === h);
          const color = rim ? mist[4] : far ? mist[1] : dx < -j * 0.58 ? mist[0] : night;
          dot(x + dx, y - 1 - dy, color, opacity);
        }
      }
      last = h;
    }
  };
  wing(true);
  for (let k = 0; k < 32; k++) {
    const tip = Math.round(0.15 * k + Math.sin(k * 0.21 - t * 2.7) * k * 0.13);
    const r = k < 6 ? 2 : k < 16 || k === 29 ? 1 : 0;
    for (let j = -r; j <= r; j++) dot(x - k, y + tip + j, night, opacity);
    if (k < 17) dot(x - k, y + tip - r, mist[3], opacity);
  }
  const body = [
    '..............#.......',
    '...............##.....',
    '............##.####...',
    '..............###*#...',
    '............##########',
    '..........####....####',
    '....#########.........',
    '#############.........',
    '############..........',
    '###########...........',
    '...##....##...........',
    '..##......##..........',
    '...##.....#...........',
  ];
  for (let j = 0; j < body.length; j++) for (let k = 0; k < body[j].length; k++) {
    const c = body[j][k];
    if (c !== '.') dot(x + k - 3, y + j - 8, c === '*' ? ember : night, opacity);
  }
  wing(false);
}

/** Gather moving details once, keeping only those on the visible side of the fog. */
export function movingAtlas(
  data: Uint8ClampedArray, spots: AtlasSpot[], currents: [number, number][][], water: Uint8Array,
): AtlasPainting {
  const base = new Uint32Array(data.buffer);
  const falls: number[] = [];
  const ripples: number[] = [];
  for (let i = 0; i < water.length; i++) {
    if (water[i] === Water.Falls) falls.push(i);
    if (water[i] === Water.Sea && hash(i, 0, 501) < 0.021) ripples.push(i);
  }
  const camp = spots.find(s => s.landmark === 'camp' && s.shown === 3);
  const woods = spots.find(s => s.landmark === 'cave' && s.shown === 3);
  const next = spots.find(s => s.shown === 2);
  const haunted = spots.filter(s => s.shown === 3 && (s.biome === 'swamp' || s.biome === 'graves'));

  function frame(out: Uint32Array, seconds: number) {
    out.set(base);
    const dot = (x: number, y: number, c: number, a = 1): void => {
      const i = Math.round(y) * W + Math.round(x);
      if (x >= 15 && x < W - 15 && y >= 15 && y < H - 15 && base[i]) out[i] = mix(out[i], c, a);
    };
    const glow = (x: number, y: number, r: number, c: number, a: number): void => {
      for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) {
        const d = 1 - (dx * dx + dy * dy) / (r * r);
        if (d > 0) dot(x + dx, y + dy, c, a * d * d);
      }
    };

    // Vary the width of each row of low mist. Each strand drifts independently and fades before wrapping.
    const drift = (x: number, y: number, width: number, seed: number, strength: number): void => {
      const t = (seconds * 0.055 + seed * 0.37) % 1;
      const a = Math.sin(t * Math.PI) * strength;
      const start = x + (t - 0.5) * width * 1.8;
      for (let j = 0; j < 12; j++) {
        const row = hash(seed, j, 751);
        const length = Math.floor(width * (0.1 + row * 0.75));
        const left = start - length / 2 + (hash(seed, j, 752) - 0.5) * width;
        for (let u = 0; u < length; u++) {
          dot(left + u, y - j / 2 + Math.sin(t * 6 + j) * 1.2, mist[7], a * (1 - Math.abs(u / length - 0.5) * 2));
        }
      }
    };

    // A wave catches the light, breaks, then disappears. River glints follow the bends downstream.
    for (const i of ripples) {
      const wave = Math.sin(seconds * 1.8 + i);
      if (wave <= 0) continue;
      const length = Math.round(wave * 4);
      for (let dx = 0; dx < length; dx++) {
        const j = i + dx + Math.round(Math.sin(seconds + i) * 2);
        if (water[j] === Water.Sea) out[j] = mix(base[j], foam, wave * 0.64);
      }
    }
    for (const run of currents) {
      for (let k = 0; k < 5; k++) {
        for (let j = (Math.floor(seconds * 12) + k * 7) % 17; j < run.length; j += 17) {
          const [x, y] = run[j];
          const i = y * W + x + k - 2;
          if (water[i] === Water.River) out[i] = mix(base[i], foam, 0.86);
          if (water[i + 1] === Water.River) out[i + 1] = mix(base[i + 1], foam, 0.55);
        }
      }
    }
    for (const i of falls) {
      const phase = (Math.floor(seconds * 22) + (i % W) * 3 - Math.floor(i / W) + H) % 8;
      if (phase < 2) out[i] = foam;
      if (water[i + W] !== Water.Falls) {
        out[i] = foam;
        const lift = (seconds * 2.5 + i * 0.27) % 1;
        const x = (i % W) + Math.sin(i) * lift * 5;
        const y = Math.floor(i / W) + 2 - 3 * Math.sin(lift * Math.PI);
        dot(x, y, foam, 1 - lift);
        dot(x + 1, y, foam, 1 - lift);
      }
    }

    if (camp) {
      const x = camp.x + 11, y = camp.y + 5;
      const flicker = Math.sin(seconds * 11) * 0.6 + Math.cos(seconds * 17) * 0.4;
      glow(x, y, 15, ember, 0.6 + 0.16 * flicker);
      glow(x, y, 6, gold, 0.72);
      for (let j = 0; j < 5 + flicker; j++) dot(x + Math.sin(seconds * 8 + j * 0.6), y + 1 - j, j < 3 ? foam : gold);
      for (let j = 0; j < 5; j++) {
        const rise = (seconds * 8 + j * 3.4) % 17;
        dot(x + rise / 4 + Math.sin(seconds * 3 + j) * 1.5, y - rise, gold, 1 - rise / 17);
      }
    }
    if (woods) {
      dragon(dot, woods, seconds);
      for (let k = 0; k < 7; k++) {
        drift(woods.x - 105 + k * 34, woods.y - 56 - 12 * Math.sin(k * 3.7), 45, k + 1, 0.66);
      }
      // A pair of lanterns at the cave, then fireflies in the undergrowth.
      for (const dx of [-13, 8]) {
        const x = woods.x + dx, y = woods.y + 5;
        glow(x, y, 7, ember, 0.56 + 0.12 * Math.sin(seconds * 7 + dx));
        dot(x, y, gold);
        dot(x, y - 1, foam);
      }
      for (let k = 0; k < 27; k++) {
        const a = Math.sin(k * 9 + seconds * 1.7);
        if (a <= 0) continue;
        const x = woods.x + Math.cos(k * 7) * (28 + k * 1.8) + Math.sin(seconds * 0.7 + k) * 4;
        const y = woods.y + Math.sin(k * 7) * 33 + 3 * Math.sin(seconds + k);
        glow(x, y, 4, gold, a * 0.4);
        dot(x, y, gold, a);
      }
    }
    for (const spot of haunted) {
      for (let j = 0; j < 5; j++) {
        const x = spot.x + Math.cos(j * 5) * 44;
        const y = spot.y + Math.sin(j * 5) * 32;
        drift(x, y, 44, j + 4, 0.6);
        const a = 0.55 + Math.sin(seconds * 1.8 + j * 12) * 0.38;
        glow(x, y - a * 6, 7, wisp, a * 0.4);
        dot(x, y - a * 6, wisp, a);
      }
    }
    if (next) {
      const { x, y } = next;
      // The storm moves with the frontier, never giving away the places beyond it.
      const storm = 0.6 + Math.cos(seconds * 0.42) * 0.3;
      const lightning = Math.max(0, 1 - Math.abs((seconds % 13) - 7) * 2.5);
      if (lightning > 0) {
        glow(x + 6, y - 54, 36, mist[7], lightning * 0.6);
        for (let j = 0; j < 35; j++) {
          const bend = j < 15 ? -j * 0.6 : j < 19 ? (j - 15) * 1.5 - 9 : -(j - 19) * 0.6 - 3;
          dot(x + 7 + bend + hash(j, 1, 755), y - 67 + j, foam, lightning);
        }
      }
      for (let k = 0; k < 125; k++) {
        const t = (seconds * (0.78 + hash(k, 2, 756) * 0.5) + hash(k, 3, 757)) % 1;
        const dx = (hash(k, 4, 758) - 0.5) * 86;
        const a = storm * (1 - Math.abs(dx / 43)) * Math.sin(t * Math.PI);
        const sx = x + dx + 7 - 15 * t;
        const sy = y - 80 + 76 * t;
        dot(sx, sy, mist[7], a);
        dot(sx, sy - 1, mist[7], a * 0.8);
        dot(sx + 1, sy - 2, mist[7], a * 0.5);
      }
      for (let j = 0; j < 6; j++) drift(x, y - 67 + j * 14, 51, j + 33, 0.72);
      const pulse = 0.5 + Math.sin(seconds * 2) * 0.25;
      // Cold light in the doorway and three wandering lights just above the sketch.
      for (let k = 0; k < 3; k++) {
        const t = (seconds * 0.23 + k / 3) % 1;
        const sx = x + Math.sin(k * 9 + seconds * 1.6) * (4 + t * 6);
        const sy = y - 5 - t * 21;
        const a = Math.sin(t * Math.PI);
        glow(sx, sy, 5, wisp, a * 0.66);
        dot(sx, sy, foam, a);
      }
      glow(x, y - 5, 15, wisp, pulse * 0.54);
      glow(x, y - 5, 5, wisp, pulse);
      dot(x, y - 5, foam);
    }
  }
  const still = new Uint8ClampedArray(data.length);
  frame(new Uint32Array(still.buffer), 0);
  return { width: W, height: H, data: still, frame };
}
