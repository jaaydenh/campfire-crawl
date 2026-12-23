// The coastline is sampled in world pixels. Only the seabed beneath tiles that have actually
// entered the view is cached. A moving crest can run through many of them without a seam.
import { TILE } from '../types';
import type { MapDef } from '../world/mapdef';
import { T } from './manifest';
import { hash, ink, mix, vnoise } from './map-ink';
import { PALETTE_HEX } from './palette';
import { dune, edging, masonry, paving, pick, seafloor, stone, timber, wall, type CoastPaint } from './bell/ground';
import { reefOn } from './sea';
import { blank } from './draw';

const DEEP = ['#0c1534', '#10234a', '#14305a', '#174069', '#1e5379', '#29658c'].map(ink);
const SOUND = ['#0b4862', '#075e77', '#047588', '#078899', '#0c9fa8', '#22b8b1', '#46d0b8', '#64e1be', '#89e8c6', '#afefcf'].map(ink);
const SAND = ['#986558', '#c68d65', '#db9969', '#f3b976', '#ffd490', '#ffe0a0'].map(ink);
const LAGOON = ['#33969d', '#53b7b1', '#78c9b1', '#a1d6af', '#ded89f'].map(ink);
const GLASS = ink('#82f8dd'), FOAM = ink('#e9fffb'), LIGHT = ink('#ffedb2');
const PILE = ink('#130f23'), BEAM = ink('#44293a');
const pigment = (c: string) => c === '.' ? 0 : ink(PALETTE_HEX[c]);
const ROCK = reefOn(blank()).px.map(pigment);
const roof = (t: T) => t === T.Roof || t === T.Roof2;
const boards = (t: T) => t === T.Planks;
const footing = (t: T) => roof(t) || boards(t);
const sand = (t: T) => t === T.Sand || t === T.Sand2 || t === T.Sand3;
export const oceanTile = (t: number) => t === T.Sea || t === T.Swell || t === T.Shoal || t === T.Reef;

/** Signed distance, in pixels, from each cell centre to a change in material. The two
 * sweeps measure to the nearest boundary along the eight compass directions. */
function coastDistance(tiles: Uint8Array, w: number, selected: (t: number, i: number) => boolean) {
  const field = new Float32Array(tiles.length).fill(96);
  const mask = new Uint8Array(tiles.length);
  for (let i = 0; i < tiles.length; i++) mask[i] = Number(selected(tiles[i], i));
  const offsets = [1, w, w - 1, w + 1];
  for (const step of [1, -1]) {
    for (let j = 0; j < tiles.length; j++) {
      const i = step === 1 ? j : tiles.length - 1 - j;
      for (const offset of offsets) {
        const k = i - offset * step;
        if (k < 0 || k >= tiles.length || Math.abs(i % w - k % w) > 1) continue;
        const d = offset === 1 || offset === w ? TILE : TILE * Math.SQRT2;
        field[i] = Math.min(field[i], mask[i] === mask[k] ? field[k] + d : d / 2);
      }
    }
  }
  for (let i = 0; i < tiles.length; i++) if (mask[i]) field[i] *= -1;
  return field;
}

interface Bed {
  base: Uint32Array;
  waves?: { surf: Int8Array; swell: Uint8Array; glint: Uint8Array };
}

export class OceanField {
  private beach: Float32Array;
  private quay: Float32Array;
  private deep: Float32Array;
  private shallow: Float32Array;
  private cache = new Map<number, Bed>();

  private changed = false;

  constructor(private tiles: Uint8Array, private w: number, private map?: Pick<MapDef, 'boss' | 'coast'>, private art?: CoastPaint) {
    this.beach = this.shoreline();
    this.quay = coastDistance(tiles, w, footing);
    this.deep = coastDistance(tiles, w, t => t === T.Swell);
    this.shallow = coastDistance(tiles, w, t => t === T.Shoal);
  }

  private shoreline() {
    // At low tide, follow the sides of the bar all the way onto the beach.
    // There should be no line of surf across either end of the path.
    const bar = this.map?.coast?.bar;
    return coastDistance(this.tiles, this.w, (t, i) => sand(t) || (t === T.Shoal && !!bar?.includes(i)));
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
    const base = new Uint32Array(size);
    const terrain = this.tiles[i];
    const eaves = roof(terrain);
    const dry = sand(terrain);
    const inland = dry && this.beach[i] < -16;
    if (inland || boards(terrain) || wall(terrain) || masonry(terrain) || eaves) {
      const land = { base };
      const same = boards(terrain) ? boards : wall(terrain) ? wall : masonry;
      const edge = edging(this.tiles, this.w, i, same);
      const bx = (this.map?.boss.x ?? 0) * TILE + 8, by = (this.map?.boss.y ?? 0) * TILE + 8;
      for (let v = 0, k = 0; v < TILE; v++) for (let u = 0; u < TILE; u++, k++) {
        const x = tx * TILE + u, y = ty * TILE + v;
        if (inland) {
          base[k] = this.art ? dune(this.art.dunes, x, y) : SAND[4];
        } else if (eaves) {
          // The shattered courses under a gable disappear into the water.
          const brick = hash(Math.floor((x + (y >> 3) * 6) / 13), y >> 3, 687);
          base[k] = pick(DEEP, 0.5 + brick * 1.4 + hash(x, y, 610));
        } else {
          base[k] = boards(terrain) ? timber(x, y, edge)
            : stone(x, y, edge, terrain, bx, by, this.art);
        }
      }
      this.cache.set(i, land);
      return land;
    }
    const surf = new Int8Array(size).fill(100);
    const swell = new Uint8Array(size), glint = new Uint8Array(size);
    const bar = this.map?.coast?.bar.includes(i);
    const crossing = bar && terrain === T.Shoal;
    const northBank = crossing && sand(this.tiles[i - this.w]);
    const southBank = crossing && sand(this.tiles[i + this.w]);
    const underPier = boards(this.tiles[i - this.w]);
    const interior = terrain === T.Shoal && !!this.map && Math.abs(tx - this.map.boss.x) < 10;
    for (let v = 0, k = 0; v < TILE; v++) for (let u = 0; u < TILE; u++, k++) {
      const x = tx * TILE + u, y = ty * TILE + v;
      // Bilinear interpolation rounds both convex and concave corners of the collision grid.
      const dx = u < 8 ? -1 : 1, dy = v < 8 ? -this.w : this.w;
      const a = Math.abs(u - 7.5) / TILE, b = Math.abs(v - 7.5) / TILE;
      const sample = (f: Float32Array) => (1 - b) * ((1 - a) * f[i] + a * (f[i + dx] ?? f[i]))
        + b * ((1 - a) * (f[i + dy] ?? f[i]) + a * (f[i + dx + dy] ?? f[i]));
      const grain = hash(x, y, 610);
      const chop = vnoise(x / 9, y / 5, 611) - 0.5;
      const shore = this.beach[i] > 48 ? 48 : sample(this.beach) + chop * 4 + grain - 0.5;
      if (dry && shore < -3) {
        const dryInk = this.art ? dune(this.art.dunes, x, y) : SAND[4];
        const wetInk = pick(SAND, 1.9 - shore * 0.17 + grain + chop);
        base[k] = mix(wetInk, dryInk, (-shore - 3) / 10);
        continue;
      }
      if (!this.art && terrain === T.Reef && ROCK[k]) {
        base[k] = ROCK[k];
        continue;
      }
      const edge = Math.abs(this.deep[i]) > 40 ? this.deep[i] : sample(this.deep) + chop * 3;
      const shoal = this.shallow[i] > 48 ? 48 : sample(this.shallow) + chop * 2;
      if (crossing && shore < -2) {
        const ripple = vnoise(x / 11, y / 3, 640);
        const pale = pick(SAND, 4.6 + ripple + chop + grain * 0.4 - Math.max(0, 1 + shore / 5));
        const end = northBank ? v : southBank ? 15 - v : TILE;
        base[k] = this.art && end < 9 ? mix(dune(this.art.dunes, x, y), pale, end / 8 + chop * 0.4) : pale;
        continue;
      }
      // The submerged reef and refracted light are fixed to world coordinates.
      // Leave the dark outside of the channel markedly cooler, even under a crest.
      const bank = vnoise(x / 68, y / 39, 614);
      const mottling = vnoise(x / 17, y / 9, 616);
      const light = 5 * (bank - 0.5) + 1.7 * (mottling - 0.5) + chop * 0.7 + grain * 0.22;
      const below = this.art && edge >= 0 && seafloor(this.art.bed, x, y, bank);
      let c: number;
      if (shore < 0) {
        c = pick(SAND, 0.7 - shore * 0.6 + grain * 0.8);
      } else if (!crossing && (shoal < 0 || interior)) {
        c = pick(LAGOON, (interior ? 0.65 : 2.2) + light + grain * 0.5);
        if (below) c = mix(c, below, interior ? 0.42 : 0.25);
        const slab = interior && this.art ? paving(this.art.hall, x, y) : undefined;
        if (slab !== undefined) {
          // The broken paving shows through the two tide pools in the nave.
          const lip = shoal + 2.2 * chop + grain;
          if (lip > -0.5) { base[k] = slab; continue; }
          c = mix(c, slab, Math.max(0.18, 0.88 + lip * 0.09));
          if (lip > -2.3 && grain > 0.4) c = mix(c, GLASS, 0.66);
        }
      } else if (edge < 0 || bar) {
        c = pick(DEEP, 1.85 + light + Math.max(0, 2.1 + edge / 9));
      } else {
        c = pick(SOUND, 4.2 + light + Math.max(0, 3.6 - Math.min(shore, shoal) / 8));
        if (below) c = mix(c, below, 0.56);
      }
      // Wet ochre, pale breaking water, a turquoise lip and a second broken line of surf.
      if (shore >= 0 && shore < 13) c = mix(c, GLASS, 0.61 - Math.floor(shore / 3) * 0.13);
      const jetty = this.quay[i] < 24 ? sample(this.quay) + chop * 4 + grain : 24;
      if (underPier && v < 5 + chop * 3) {
        // Tarred beams under the jetty, with the ends of the piles in shadow.
        c = mix(c, x % 23 < 5 ? PILE : BEAM, 0.87 - v * 0.08);
      } else if (jetty < 13) {
        c = mix(c, DEEP[0], Math.min(0.56, 0.57 - jetty / 23));
      }
      if (Math.abs(jetty) < 10) surf[k] = Math.round(jetty - (underPier ? 4 : 0)) + 40;
      else if (shore < 15) surf[k] = Math.round(shore);
      else if (Math.abs(edge) < 6 && shoal > 0) surf[k] = Math.round(edge) + 40;
      base[k] = c;
      if (shore < 0) continue;
      // Each blue band has its own shape. A second, shorter run of ripples cuts the long crests into flecks.
      const comb = vnoise(x / 45, y / 22, 620);
      swell[k] = (y * 11 + x * 0.9 + comb * 117 + chop * 29) & 255;
      const streak = vnoise(x / 8, y / 1.65, 621);
      const shine = 228 * streak + 81 * (comb - 0.48) + 18 * grain;
      glint[k] = Math.max(1, Math.min(255, shine));
    }
    const bed = { base, waves: { surf, swell, glint } };
    this.cache.set(i, bed);
    return bed;
  }

  /** Paint a tile-aligned viewport. Transparent pixels keep the authored land under this layer. */
  paint(out: Uint32Array, width: number, x0: number, y0: number, frame: number): void {
    if (this.changed) {
      this.beach = this.shoreline();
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
      if (!oceanTile(t) && !(this.art && roof(t)) && !sand(t) && !boards(t) && !wall(t) && !masonry(t)) continue;
      const { base, waves } = this.bed(i, x, y);
      if (!waves) {
        for (let v = 0, k = 0; v < TILE; v++) {
          let j = (row * TILE + v) * width + col * TILE;
          for (let u = 0; u < TILE; u++) out[j++] = base[k++];
        }
        continue;
      }
      const { surf, swell, glint } = waves;
      for (let v = 0, k = 0; v < TILE; v++) {
        let j = (row * TILE + v) * width + col * TILE;
        for (let u = 0; u < TILE; u++, j++, k++) {
          let c = base[k];
          const crest = Math.abs(((swell[k] - frame * 5) & 255) - 128);
          const shine = glint[k];
          if (surf[k] < 52) {
            const far = surf[k] > 24;
            const wash = crest / 36;
            const d = surf[k] - (far ? 40 : 0) - wash;
            if (Math.abs(d) < 0.9 && (!far || shine > 96)) c = far ? mix(c, GLASS, 0.62) : FOAM;
            else if (d < 0 && !far && surf[k] >= 0) c = mix(c, FOAM, 0.52);
            else if (d > 0 && d < 3 && shine > 128) c = mix(c, GLASS, 0.62);
            else if (Math.abs(d - 6) < 0.75 && shine > 152) c = mix(c, FOAM, 0.65);
          }
          if (shine) {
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
