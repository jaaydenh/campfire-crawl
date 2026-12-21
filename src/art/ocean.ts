// The coastline is sampled in world pixels. Only the seabed beneath tiles that have actually
// entered the view is cached. A moving crest can run through many of them without a seam.
import { TILE } from '../types';
import type { MapDef } from '../world/mapdef';
import { T } from './manifest';
import { fbm, hash, ink, mix, vnoise } from './map-ink';
import { PALETTE_HEX } from './palette';
import { chimney, reefOn } from './sea';
import { blank } from './draw';

const DEEP = ['#121d42', '#152951', '#1c355e', '#24446c', '#28547b', '#316891'].map(ink);
const SOUND = ['#124467', '#15577a', '#146885', '#157e94', '#1b92a1', '#25a9ad', '#39bfb7', '#57d2be', '#82deca', '#a5e4c6'].map(ink);
const SAND = ['#b87e54', '#cf9762', '#e7b976', '#f5d698'].map(ink);
const LAGOON = ['#56b4b8', '#74c9bf', '#91d5bb', '#addab3', '#c8ddae'].map(ink);
const GLASS = ink('#80f6ed'), FOAM = ink('#e3ffff'), LIGHT = ink('#ffedb2');
const pigment = (c: string) => c === '.' ? 0 : ink(PALETTE_HEX[c]);
const ROCK = reefOn(blank()).px.map(pigment);
const CHIMNEY = chimney().px.map(pigment);
const CLAY = ['#3e2c38', '#5e3d41', '#794943', '#a15e49', '#bc7655', '#dc9263', '#e7af76'].map(ink);
const DRY = ['d', 'D', 's'].map(pigment);
const roof = (t: number) => t === T.Roof || t === T.Roof2;
const STONE = ['#283845', '#304a54', '#38555e', '#425e68', '#4a6870', '#536f74', '#657e7e'].map(ink);
const BRASS = ['#765943', '#a58250', '#d4ad68'].map(ink);
const masonry = (t: number) => t === T.TempleFloor || t === T.TempleFloor2 || t === T.TempleFloor3;
const sand = (t: number) => t === T.Sand || t === T.Sand2 || t === T.Sand3;
export const oceanTile = (t: number) => t === T.Sea || t === T.Swell || t === T.Shoal || t === T.Reef;
const pick = (colours: number[], n: number) => colours[Math.max(0, Math.min(colours.length - 1, Math.floor(n)))];

/** Curved courses of sea-worn slate. Eight brass points in the floor keep the axes
 * of the toll visible when the bell itself is almost hidden by the fight. */
function belfry(x: number, y: number): number {
  const d = Math.hypot(x, y);
  const a = Math.atan2(y, x);
  const grain = hash(x, y, 642);
  const age = vnoise(x / 14, y / 12, 643);
  const course = Math.floor(d / 10);
  const count = 4 * (course + 1);
  const position = (a / (2 * Math.PI) + 1) * count + (course % 2) * 0.5;
  const block = Math.floor(position);
  const seam = position - block;
  const tone = 1.6 + hash(block % count, course, 640) * 1.9 + age + grain * 0.7;
  let c = pick(STONE, tone);
  if (d % 10 < 1 || seam < 0.06) c = STONE[1];
  else if (d % 10 < 2 || seam < 0.11) c = pick(STONE, tone + 1);
  if (d > 82) return c;

  const point = Math.round(a * 4 / Math.PI);
  const local = a - point * Math.PI / 4;
  const across = Math.sin(local) * d;
  const length = point % 2 ? 48 : 68;
  const width = (length - d) * 0.15;
  if (Math.abs(across) < width) c = across > 0 ? BRASS[1] : STONE[6];
  if (Math.abs(Math.abs(across) - width) < 1 && d < length) c = STONE[0];
  if (d < 16) c = STONE[1];
  if (Math.abs(d - 16) < 1 || Math.abs(d - 71) < 1 || Math.abs(d - 80) < 1) c = BRASS[1];
  if (d > 72 && d < 79) {
    const tick = Math.abs(Math.sin(a * 32));
    c = tick < 0.3 && (d < 75 || Math.abs(across) < 2) ? BRASS[2] : STONE[1];
  }
  return mix(c, age < 0.5 ? STONE[0] : STONE[4], grain * 0.34);
}

/** Hipped roofs with a sunlit face, a cap of ridge tiles and salt staining along the eaves. */
function shingles(x: number, y: number, height: number, edge: number, colours: number[]) {
  const ridge = Math.floor(height / 2);
  const course = Math.floor(y / 5);
  const u = x + (course % 2) * 3;
  const chip = hash(Math.floor(u / 6), course, 650);
  const shade = Math.min(y, height - y) > edge ? 1 : y < ridge ? 0 : 2;
  const light = (u % 6 === 0 || y % 5 === 4 ? -1.4 : y % 5 === 0 ? 0.7 : 0) + chip * 1.75;
  if (y >= height - 4 || edge < 2 || y < 2) return colours[y === height - 3 || edge === 1 ? 2 : 0];
  if (Math.abs(y - ridge) <= 2 && edge > ridge - 3) return colours[x % 8 ? ridge - y + 3 : 1];
  if (vnoise(x / 12, y / 7, 652) + chip * 0.26 > 0.98) return STONE[3];
  return pick(colours, 3.1 + light - shade);
}

/** Signed distance, in pixels, from each cell centre to a change in material. The two
 * sweeps measure to the nearest boundary along the eight compass directions. */
function coastDistance(tiles: Uint8Array, w: number, selected: (t: number) => boolean) {
  const field = new Float32Array(tiles.length).fill(96);
  for (const step of [1, -1]) {
    for (let j = 0; j < tiles.length; j++) {
      const i = step === 1 ? j : tiles.length - 1 - j;
      const inside = selected(tiles[i]);
      for (const offset of [1, w, w - 1, w + 1]) {
        const k = i - offset * step;
        if (k < 0 || k >= tiles.length || Math.abs(i % w - k % w) > 1) continue;
        const d = offset === 1 || offset === w ? TILE : TILE * Math.SQRT2;
        field[i] = Math.min(field[i], inside === selected(tiles[k]) ? field[k] + d : d / 2);
      }
    }
  }
  for (let i = 0; i < tiles.length; i++) if (selected(tiles[i])) field[i] *= -1;
  return field;
}

interface Bed {
  base: Uint32Array;
  surf: Int8Array;
  swell: Uint8Array;
  glint: Uint8Array;
}

export class OceanField {
  private beach: Float32Array;
  private deep: Float32Array;
  private shallow: Float32Array;
  private cache = new Map<number, Bed>();

  private changed = false;

  constructor(private tiles: Uint8Array, private w: number, private map?: Pick<MapDef, 'boss' | 'coast'>) {
    this.beach = coastDistance(tiles, w, sand);
    this.deep = coastDistance(tiles, w, t => t === T.Swell);
    this.shallow = coastDistance(tiles, w, t => t === T.Shoal);
  }

  /** Only the bar and steps change material. Their shallows shade up to 29px beyond
   * the new edge. Keep all distant beds cached, even when a tide turns offscreen. */
  dirty(x: number, y: number): void {
    this.changed = true;
    for (let dy = -3; dy <= 3; dy++) for (let dx = -3; dx <= 3; dx++) this.cache.delete((y + dy) * this.w + x + dx);
  }

  private bed(i: number, tx: number, ty: number): Bed {
    const found = this.cache.get(i);
    if (found) return found;
    const size = TILE * TILE;
    const base = new Uint32Array(size), surf = new Int8Array(size).fill(100);
    const swell = new Uint8Array(size), glint = new Uint8Array(size);
    const terrain = this.tiles[i];
    const building = roof(terrain) && this.map?.coast?.roofs.find(({ x, y, r }) =>
      Math.abs(ty - y) <= 2 && Math.abs(tx - x) <= r - Number(Math.abs(ty - y) === 2));
    for (let v = 0, k = 0; v < TILE; v++) for (let u = 0; u < TILE; u++, k++) {
      const x = tx * TILE + u, y = ty * TILE + v;
      if (building) {
        const dx = Math.abs(x - building.x * TILE - 7.5);
        const edge = Math.floor((building.r + 0.5 - Number(Math.abs(ty - building.y) === 2)) * TILE - dx);
        const colours = building.x % 3 === 0 ? STONE : CLAY;
        base[k] = (terrain === T.Roof2 && CHIMNEY[k]) || shingles(x, (ty - building.y + 2) * TILE + v, 5 * TILE, edge, colours);
        continue;
      }
      if (this.map && masonry(terrain)) {
        base[k] = belfry(x - this.map.boss.x * TILE - 7.5, y - this.map.boss.y * TILE - 7.5);
        continue;
      }
      // Bilinear interpolation rounds both convex and concave corners of the collision grid.
      const dx = u < 8 ? -1 : 1, dy = v < 8 ? -this.w : this.w;
      const a = Math.abs(u - 7.5) / TILE, b = Math.abs(v - 7.5) / TILE;
      const sample = (f: Float32Array) => (1 - b) * ((1 - a) * f[i] + a * (f[i + dx] ?? f[i]))
        + b * ((1 - a) * (f[i + dy] ?? f[i]) + a * (f[i + dx + dy] ?? f[i]));
      const grain = hash(x, y, 610);
      const chop = vnoise(x / 9, y / 5, 611) - 0.5;
      const shore = sample(this.beach) + chop * 3 + grain - 0.5;
      if (sand(terrain) && shore < -4) {
        // Keep shell and wrack sprites. Break up the unmarked stretches with wind-blown streaks.
        if (terrain === T.Sand) {
          const ripple = vnoise(x / 10, y / 2, 640);
          base[k] = grain < 0.044 || ripple < 0.12 ? DRY[0] : grain > 0.97 || ripple > 0.88 ? DRY[2] : DRY[1];
        }
        continue;
      }
      if (terrain === T.Reef && ROCK[k]) {
        base[k] = ROCK[k];
        continue;
      }
      const edge = sample(this.deep) + chop * 3;
      const shoal = sample(this.shallow) + chop * 2;
      const sandbar = fbm(x / 82, y / 45, 614);
      const mottling = vnoise(x / 17, y / 9, 616);
      const light = 8 * (sandbar - 0.5) + 1.4 * (mottling - 0.5) + chop * 0.7 + grain * 0.22;
      let c: number;
      if (shore < 0) c = pick(SAND, 3.6 + shore * 0.55 + grain * 0.8);
      else if (shoal < 0) c = pick(LAGOON, 1.8 + light + grain * 0.5);
      else if (edge < 0) c = pick(DEEP, 2.6 + light + Math.max(0, 2 + edge / 9));
      else c = pick(SOUND, 3.7 + light + Math.max(0, 3.6 - Math.min(shore, shoal) / 8));
      // Wet ochre, pale breaking water, a turquoise lip and a second broken line of surf.
      if (shore >= 0 && shore < 13) c = mix(c, GLASS, 0.61 - Math.floor(shore / 3) * 0.13);
      if (shore < 15) surf[k] = Math.round(shore);
      else if (Math.abs(edge) < 6 && shoal > 0) surf[k] = Math.round(edge) + 40;
      base[k] = c;
      if (shore < 0) continue;
      // Each blue band has its own shape. A second, shorter run of ripples cuts the long crests into flecks.
      const comb = vnoise(x / 45, y / 22, 620);
      swell[k] = (y * 11 + x * 0.9 + comb * 117 + chop * 29) & 255;
      const streak = vnoise(x / 8, y / 1.65, 621);
      glint[k] = Math.max(1, Math.min(255, 228 * streak + 81 * (comb - 0.48) + 18 * grain));
    }
    const bed = { base, surf, swell, glint };
    this.cache.set(i, bed);
    return bed;
  }

  /** Paint a tile-aligned viewport. Transparent pixels keep the authored land under this layer. */
  paint(out: Uint32Array, width: number, x0: number, y0: number, frame: number): void {
    if (this.changed) {
      this.deep = coastDistance(this.tiles, this.w, t => t === T.Swell);
      this.shallow = coastDistance(this.tiles, this.w, t => t === T.Shoal);
      this.changed = false;
    }
    out.fill(0);
    const h = this.tiles.length / this.w;
    const rows = out.length / width / TILE, cols = width / TILE;
    for (let row = 0; row < rows; row++) for (let col = 0; col < cols; col++) {
      const x = x0 + col, y = y0 + row;
      if (x < 0 || y < 0 || x >= this.w || y >= h) continue;
      const i = y * this.w + x;
      const t = this.tiles[i];
      const ar = this.map?.boss.arena;
      const hall = ar && masonry(t) && x >= ar.x0 && x <= ar.x1 && y >= ar.y0 && y <= ar.y1;
      if (!hall && !oceanTile(t) && !roof(t) && t !== T.Sand && !(sand(t) && this.beach[i] >= -16)) continue;
      const { base, surf, swell, glint } = this.bed(i, x, y);
      for (let v = 0, k = 0; v < TILE; v++) {
        let j = (row * TILE + v) * width + col * TILE;
        for (let u = 0; u < TILE; u++, j++, k++) {
          let c = base[k];
          if (!c) continue;
          const phase = (swell[k] - frame * 5) & 255;
          const shine = glint[k];
          if (surf[k] < 52) {
            const far = surf[k] > 24;
            const wash = Math.abs(128 - phase) / 36;
            const d = surf[k] - (far ? 40 : 0) - wash;
            if (Math.abs(d) < 0.9 && (!far || shine > 96)) c = far ? mix(c, GLASS, 0.62) : FOAM;
            else if (d < 0 && !far && surf[k] >= 0) c = mix(c, FOAM, 0.52);
            else if (d > 0 && d < 3 && shine > 128) c = mix(c, GLASS, 0.62);
            else if (Math.abs(d - 6) < 0.75 && shine > 152) c = mix(c, FOAM, 0.65);
          }
          if (shine) {
            const crest = Math.abs(phase - 128);
            if (crest < 15 && shine > 118) c = mix(c, GLASS, crest < 6 ? 0.38 : 0.16);
            if (shine > 200 && crest < 22) c = mix(c, shine > 228 ? LIGHT : FOAM, 0.84);
            else if (shine > 170 && crest < 64) c = mix(c, FOAM, 0.24);
            else if (shine < 60 && crest > 84) c = mix(c, DEEP[0], 0.16);
          }
          out[j] = c;
        }
      }
    }
  }
}
