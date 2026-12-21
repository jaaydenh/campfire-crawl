// The camp map and its moving layers share a single pixel grid and packed RGBA inks.
export const SHEET_W = 768;
export const SHEET_H = 480;

/** A colour as the canvas stores it. */
export const ink = (hex: string): number => {
  const n = parseInt(hex.slice(1), 16);
  return (0xff000000 | ((n & 0xff) << 16) | (n & 0xff00) | (n >>> 16)) >>> 0;
};

/** Blend two opaque inks, keeping the result in the same byte order as ImageData. */
export function mix(a: number, b: number, t: number): number {
  if (t <= 0) return a;
  if (t >= 1) return b;
  const s = 1 - t;
  const r = (a & 255) * s + (b & 255) * t;
  const g = ((a >> 8) & 255) * s + ((b >> 8) & 255) * t;
  const blue = ((a >> 16) & 255) * s + ((b >> 16) & 255) * t;
  return (0xff000000 | (blue << 16) | (g << 8) | r) >>> 0;
}

export function hash(x: number, y: number, s: number): number {
  let h = (Math.imul(x, 0x27d4eb2d) ^ Math.imul(y, 0x165667b1) ^ Math.imul(s, 0x9e3779b1)) >>> 0;
  h = Math.imul(h ^ (h >>> 15), 0x85ebca6b) >>> 0;
  h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35) >>> 0;
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

export function vnoise(x: number, y: number, s: number): number {
  const xi = Math.floor(x);
  const yi = Math.floor(y);
  const fx = x - xi;
  const fy = y - yi;
  const u = fx * fx * (3 - 2 * fx);
  const v = fy * fy * (3 - 2 * fy);
  const a = hash(xi, yi, s);
  const b = hash(xi + 1, yi, s);
  const c = hash(xi, yi + 1, s);
  const d = hash(xi + 1, yi + 1, s);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}

/** Layered noise, 0 to 1. */
export function fbm(x: number, y: number, s: number, octaves = 3): number {
  let v = 0;
  let amp = 0.5;
  let total = 0;
  for (let o = 0; o < octaves; o++) {
    v += vnoise(x, y, s + o * 17) * amp;
    total += amp;
    x *= 2;
    y *= 2;
    amp *= 0.5;
  }
  return v / total;
}
