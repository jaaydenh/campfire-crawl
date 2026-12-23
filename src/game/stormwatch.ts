// All of the Pass artwork is local to the viewing screen. Only the host's
// existing tile changes, object states and combat warnings travel over the wire.
import Phaser from 'phaser';
import { O, T } from '../art/manifest';
import alpine from '../art/pass/alpine.webp';
import stone from '../art/pass/stone.webp';
import keep from '../art/pass/keep.webp';
import abyss from '../art/pass/abyss.webp';
import vault from '../art/pass/vault.webp';
import warden from '../art/pass/warden.webp';
import treeline from '../art/pass/treeline.webp';
import { PassTerrain, hash, clamp, type Art } from '../art/pass/terrain';
import { G, run } from '../core';
import { TILE } from '../types';
import { SOLID_TILES } from '../world/mapdef';
import { DEPTH, entDepth, type GameScene } from './scene';
import type { Hero } from './ents';
import type { WeatherLayer } from './weather';
import type { Obj } from './world';

type Img = Phaser.GameObjects.Image;
type Sheet = { image: Img; tex: Phaser.Textures.CanvasTexture };
type Walker = { x: number; y: number };

export async function passArt(): Promise<Art> {
  const files = { alpine, stone, keep, abyss, warden, treeline, vault };
  const art = {} as Art;
  await Promise.all((Object.keys(files) as (keyof Art)[]).map(async key => {
    const img = new Image();
    img.src = files[key];
    await img.decode();
    art[key] = img;
  }));
  return art;
}

const SPAN = 12 * TILE;
const mid = (x: number) => x * TILE + 8;

// Cut, then root pivot (fractions of the cut). Roots and the bases of
// pillars stay on solid ground, regardless of where the crown reaches.
const CUTS = {
  bent:   [0, 0, 110, 85, 0.36, 0.88],
  snowy:  [112, 0, 78, 103, 0.43, 0.91],
  fork:   [224, 0, 91, 79, 0.35, 0.87],
  stand:  [0, 104, 85, 96, 0.5, 0.92],
  slate:  [112, 104, 96, 93, 0.5, 0.92],
  ice:    [224, 104, 104, 91, 0.5, 0.92],
  pillar: [0, 120, 39, 68, 0.5, 1],
  red:    [40, 120, 31, 51, 0.5, 1],
  blue:   [96, 120, 31, 51, 0.5, 1],
  suit:   [72, 120, 23, 47, 0.5, 1],
} as const;
type Kind = keyof typeof CUTS;
type Prop = { x: number; y: number; kind: Kind; width: number; flip?: boolean };
const pines: Prop[] = [
  { x: 9, y: 109, kind: 'bent', width: 82 },
  { x: 19, y: 104, kind: 'fork', width: 78 },
  { x: 34, y: 87, kind: 'snowy', width: 58 },
  { x: 40, y: 20, kind: 'bent', width: 74 },
  { x: 68, y: 58, kind: 'snowy', width: 53 },
  { x: 85, y: 66, kind: 'fork', width: 63, flip: true },
];

class Overhang {
  private source = document.createElement('canvas');
  private mask: Uint8ClampedArray;
  private faded = false;
  private bend = 0;
  private sway: boolean;
  readonly px: number;
  readonly py: number;
  readonly width: number;
  readonly height: number;

  constructor(readonly prop: Prop, readonly sheet: Sheet, art: Art) {
    const { kind, x, y, flip, width } = prop;
    const [u, v, w, h, pivot, foot] = CUTS[kind];
    const pillar = kind === 'pillar';
    const armour = kind === 'suit' || kind === 'blue' || kind === 'red';
    this.sway = kind === 'bent' || kind === 'fork' || kind === 'snowy' || kind === 'stand';
    const height = Math.round(width * h / w);
    this.width = this.source.width = width + 6;
    this.height = this.source.height = height;
    const c = this.source.getContext('2d')!;
    if (flip) {
      c.translate(this.width, 0);
      c.scale(-1, 1);
    }
    c.drawImage(pillar || armour ? art.keep : art.alpine, u, v, w, h, 3, 0, width, height);
    const cut = c.getImageData(0, 0, this.width, height);
    this.mask = cut.data;
    for (let i = 3; i < this.mask.length; i += 4) this.mask[i] = this.mask[i] > 115 ? 255 : 0;
    c.putImageData(cut, 0, 0);
    this.px = mid(x) + (pillar ? 8 : 0) - Math.round(width * (flip ? 1 - pivot : pivot)) - 3;
    const base = mid(y) + (pillar ? 24 : 6);
    this.py = base - Math.round(height * foot);
    sheet.tex.setSize(this.width, height);
    sheet.image.setSizeToFrame().setPosition(this.px, this.py).setDepth(entDepth(base - 5));
    this.redraw(0);
    sheet.tex.refresh();
  }

  private redraw(bend: number): void {
    const c = this.sheet.tex.context;
    c.clearRect(0, 0, this.width, this.height);
    // A whole-pixel lean near the windward tips with the roots pinned.
    if (!bend) c.drawImage(this.source, 0, 0);
    else for (let y = 0; y < this.height; y += 4)
      c.drawImage(this.source, 0, y, this.width, 4, this.lean(bend, y), y, this.width, 4);
    this.bend = bend;
  }

  private lean(bend: number, y: number): number {
    return Math.round(bend * clamp(1 - 1.5 * (y & ~3) / this.height));
  }

  update(clock: number, weather: WeatherLayer, still: boolean, walkers: Walker[], covered: Set<Walker>): void {
    const t = clock / 1260 + this.px;
    const bend = this.sway && !still ? Math.round(Math.sin(t) + weather.wave(this.px, this.py) * weather.force * 1.6) : 0;
    const dirty = this.faded || this.bend !== bend;
    this.faded = false;
    for (const p of walkers) {
      const u = Math.round(p.x - this.px), v = Math.round(p.y - this.py) - 4;
      if (v < -7 || v > this.height + 4 || u < -6 || u > this.width + 6) continue;
      if (entDepth(p.y) > this.sheet.image.depth) continue;
      let overlaps = false;
      for (let y = Math.max(0, v - 7); y < Math.min(v + 9, this.height) && !overlaps; y++) {
        const center = u - this.lean(bend, y);
        for (let x = Math.max(0, center - 6); x < Math.min(center + 7, this.width); x++)
          if (this.mask[(y * this.width + x) * 4 + 3]) { overlaps = true; break; }
      }
      if (!overlaps) continue;
      covered.add(p);
      if (!this.faded) this.redraw(bend);
      this.faded = true;
      const c = this.sheet.tex.context;
      const aperture = c.createRadialGradient(u, v, 8, u, v, 19);
      aperture.addColorStop(0, '#000d');
      aperture.addColorStop(1, '#0000');
      c.save();
      c.globalCompositeOperation = 'destination-out';
      c.fillStyle = aperture;
      c.fillRect(u - 19, v - 19, 38, 38);
      c.restore();
    }
    if (dirty && !this.faded) this.redraw(bend);
    if (dirty || this.faded) this.sheet.tex.refresh();
  }
}

export class Stormwatch {
  private terrain: PassTerrain;
  private patches = new Map<string, Sheet & { dirty: boolean }>();
  private props: Overhang[] = [];
  private lights: { glow: Img; x: number; y: number; flame?: Img }[] = [];
  private cameraX = NaN;
  private cameraY = NaN;
  private roof = 0;
  private rims = new Map<Hero, Img>();
  private sky: Img[] = [];
  private mist: Sheet;
  private objects: Obj[] = [];
  readonly covered = new Set<Walker>();

  constructor(private s: GameScene, private art: Art) {
    this.terrain = new PassTerrain(s.world, art);
    this.mist = this.sheet('mist', 1);
    this.mist.image.setDepth(DEPTH.fog);
    const w = s.world;
    const add = (prop: Prop) => {
      const layer = this.sheet('prop-' + this.props.length, 1);
      this.props.push(new Overhang(prop, layer, art));
      if (prop.kind === 'pillar') {
        // Bronze fire cups at the feet of the sheltering pillars.
        const { x, y } = prop;
        const flame = s.add.image(mid(x) + 8, mid(y) + 14, 'objects', O.FSconce).setDepth(layer.image.depth + 0.01).setVisible(false);
        s.localOnly.add(flame);
        const glow = this.glow(flame.x, flame.y, 0xff821d, 146, DEPTH.fx - 5);
        this.lights.push({ x, y, flame, glow });
      }
    };
    for (const p of pines) if (w.tile(p.x, p.y) === T.CragPine) add(p);
    // Leave a clear line to breakable rock, including on a return trip
    // when the wall itself may already have become rubble.
    const coversCrack = (x: number, y: number) => {
      for (let dy = -3; dy <= 0; dy++) for (let dx = -2; dx <= 2; dx++)
        if (w.def.tiles[w.idx(x + dx, y + dy)] === T.CragCracked) return true;
      return false;
    };
    const hall = w.def.boss.arena;
    for (let y = 1; y < w.h - 1; y++) for (let x = 1; x < w.w - 1; x++) {
      const t = w.tile(x, y);
      if (t === T.Tor) add({ x, y, kind: 'slate', width: 23 });
      if (t === T.FortWall && x > hall.x0 && x < hall.x1 && y > hall.y0 && y < hall.y1 && w.tile(x - 1, y) !== t && w.tile(x, y - 1) !== t)
        add({ x, y, kind: 'pillar', width: 35 });
      if (t !== T.CragWall && t !== T.CragWallFace) continue;
      const near = (x: number, y: number) => !SOLID_TILES.has(w.tile(x, y)) && !w.pit(x, y);
      if (!near(x - 1, y) && !near(x + 1, y) && !near(x, y - 1) && !near(x, y + 1)) continue;
      const n = hash(x, y);
      if (n > 0.26 || coversCrack(x, y)) continue;
      const kind = n < 0.055 ? 'stand' : n < 0.09 ? 'snowy' : n < 0.14 ? 'ice' : n < 0.17 ? 'fork' : 'slate';
      if (this.props.some(({ prop }) => Math.max(Math.abs(prop.x - x), Math.abs(prop.y - y)) < (prop.kind === kind ? 5 : 2))) continue;
      const width = Math.floor((kind === 'stand' ? 52 : 32) + 13 * hash(y, x));
      add({ x, y, kind, width, flip: near(x - 1, y) });
    }
    for (const o of w.objs) {
      const { x, y, def: d } = o;
      if (d.type === 'decor' && (d.frame === O.Banner || d.frame === O.Suit)) {
        const suit = d.frame === O.Suit;
        add({ x, y, kind: suit ? 'suit' : x > 160 ? 'blue' : 'red', width: suit ? 16 : 23 });
      } else if (d.type === 'sconce' && d.frame !== O.FSconceOdd) {
        const glow = this.glow(mid(x), mid(y) - 4, 0xff7719, 154, DEPTH.fx - 5);
        this.lights.push({ glow, x, y });
      } else if (!['secret', 'hidden', 'gust', 'bridge'].includes(d.type)) {
        this.objects.push(o);
      }
    }
    for (let i = 0; i < 24; i++) this.sky.push(this.glow(0, 0, 0xffdb8e, 150, 1.65).setScale(1.26, 0.44).setAngle(-32));
  }

  private glow(x: number, y: number, tint: number, size: number, depth: number): Img {
    const img = this.s.add.image(x, y, 'glow-fire').setDisplaySize(size, size).setDepth(depth)
      .setBlendMode(Phaser.BlendModes.ADD).setTint(tint).setVisible(false);
    this.s.localOnly.add(img);
    return img;
  }

  private sheet(name: string, size: number): Sheet {
    const key = 'stormwatch-' + name;
    const tex = this.s.textures.createCanvas(key, size, size)!;
    const image = this.s.add.image(0, 0, key).setOrigin(0).setVisible(false);
    this.s.localOnly.add(image);
    return { tex, image };
  }

  retile(x: number, y: number): void {
    for (const patch of this.patches.values()) {
      const dx = x * TILE - patch.image.x, dy = y * TILE - patch.image.y;
      // Allow for the height of the exposed face beneath a ledge.
      if (dx >= -TILE && dy >= -64 && dx <= SPAN && dy <= SPAN) patch.dirty = true;
    }
  }

  private ground(view: Phaser.Geom.Rectangle): void {
    const s = this.s;
    for (let y = Math.max(0, Math.floor((view.y - TILE) / SPAN) * SPAN); y < Math.min(view.bottom + TILE, s.world.h * TILE); y += SPAN) {
      for (let x = Math.max(0, Math.floor((view.x - TILE) / SPAN) * SPAN); x < Math.min(view.right + TILE, s.world.w * TILE); x += SPAN) {
        const key = x + '-' + y;
        let patch = this.patches.get(key);
        if (!patch) {
          patch = { ...this.sheet(key, SPAN), dirty: true };
          patch.image.setPosition(x, y).setDepth(1.4).setVisible(true);
          this.patches.set(key, patch);
        }
        if (!patch.dirty) continue;
        const c = patch.tex.context;
        this.terrain.paint(c, x, y);
        c.save();
        c.translate(-x, -y);
        for (const { prop } of this.props) {
          const { x, y, width, kind } = prop;
          const pillar = kind === 'pillar';
          const cx = mid(x) + (pillar ? 8 : 0), cy = mid(y) + (pillar ? 22 : 5);
          if (cx + width < patch.image.x || cx - width > patch.image.x + SPAN ||
              cy + 22 < patch.image.y || cy - 6 > patch.image.y + SPAN) continue;
          if (pillar) {
            c.fillStyle = '#080e2677';
            c.beginPath();
            c.moveTo(cx - 16, cy);
            c.lineTo(cx + 16, cy);
            c.lineTo(cx + 36, cy + 21);
            c.lineTo(cx + 4, cy + 21);
            c.fill();
          }
          c.fillStyle = '#090d26a0';
          c.beginPath();
          c.ellipse(cx, cy, pillar ? 21 : width * 0.38, pillar ? 6 : 4, 0, 0, Math.PI * 2);
          c.fill();
        }
        c.restore();
        patch.tex.refresh();
        patch.dirty = false;
      }
    }
  }

  /** Paint into the existing opaque fog, without punching holes in it.
   * The distant silhouettes contain no map data. Only a known root or
   * wall may extend its upper outline past the edge of explored ground. */
  backdrop(mask: HTMLCanvasElement, x: number, y: number, scale: number): void {
    const { tex, image } = this.mist;
    this.cameraX = Math.round(this.s.cameras.main.scrollX);
    this.cameraY = Math.round(this.s.cameras.main.scrollY);
    const s = this.s, w = s.world;
    const width = mask.width * scale, height = mask.height * scale;
    if (tex.width !== width || tex.height !== height) {
      tex.setSize(width, height);
      image.setSizeToFrame();
    }
    image.setPosition(x, y).setVisible(true);
    const c = tex.context;
    c.save();
    c.imageSmoothingEnabled = false;
    c.globalCompositeOperation = 'copy';
    c.drawImage(mask, 0, 0, width, height);
    c.globalCompositeOperation = 'source-atop';
    // A distant backdrop with a little parallax. Keep the entire window
    // within the painting, including at the far ends of the map.
    const { worldView } = s.cameras.main;
    const cx = this.cameraX + worldView.width / 2, cy = this.cameraY + worldView.height / 2;
    const ex = cx / TILE, ey = cy / TILE;
    const high = Math.max(clamp((ex - 62) / 11) * clamp((57 - ey) / 10),
      clamp((ex - 124) / 9), clamp((ex - 83) / 9) * clamp((ey - 88) / 9));
    c.translate(-x, -y);
    const u = Math.floor(cx - 430 - cx * 0.031), v = Math.floor(cy - 302 - cy * 0.086);
    c.globalAlpha = 0.52 * (1 - high) * (1 - this.roof);
    if (c.globalAlpha) c.drawImage(this.art.treeline, u, v, 886, 724);
    c.globalAlpha = 0.42 * high * (1 - this.roof);
    if (c.globalAlpha) c.drawImage(this.art.abyss, u, v, 886, 724);
    c.globalAlpha = 0.75 * this.roof;
    if (c.globalAlpha) c.drawImage(this.art.vault, Math.floor(cx - 326), Math.floor(cy - 217), 652, 435);
    const vignette = c.createRadialGradient(cx, cy, 76, cx, cy, width * 0.47);
    vignette.addColorStop(0, '#09082100');
    vignette.addColorStop(1, '#09081bb8');
    c.globalAlpha = 1;
    c.fillStyle = vignette;
    c.fillRect(x, y, width, height);
    const hall = w.def.boss.arena;
    for (let ty = y / TILE; ty < (y + height) / TILE; ty++) {
      for (let tx = x / TILE; tx < (x + width) / TILE; tx++) {
        if (w.tile(tx, ty) !== T.FortWallFace || !w.explored[w.idx(tx, ty)] || !w.explored[w.idx(tx, ty + 1)]) continue;
        if (tx >= hall.x0 && tx <= hall.x1 && ty >= hall.y0 && ty <= hall.y1) continue;
        c.globalAlpha = w.visible[w.idx(tx, ty)] ? 0.94 : 0.4;
        const h = w.indoor(tx, ty) ? 64 : 56;
        this.terrain.arch(c, tx, ty, h);
        const bottom = (ty + 1) * TILE;
        const shade = c.createLinearGradient(0, bottom - h, 0, bottom - 10);
        shade.addColorStop(0, '#07071bdc');
        shade.addColorStop(0.55, '#0d102828');
        shade.addColorStop(1, '#080d2400');
        c.fillStyle = shade;
        c.fillRect(tx * TILE, bottom - h, TILE, h);
      }
    }
    // Let amber light fall up the arches as well as down across the floor.
    for (const { glow, x, y, flame } of this.lights) {
      if (flame || !w.visible[w.idx(x, y)]) continue;
      c.globalAlpha = glow.alpha;
      const pool = c.createRadialGradient(glow.x, glow.y, 0, glow.x, glow.y, 46);
      pool.addColorStop(0, '#ffcd56da');
      pool.addColorStop(0.33, '#ff721c69');
      pool.addColorStop(1, '#df291900');
      c.fillStyle = pool;
      c.fillRect(glow.x - 46, glow.y - 46, 92, 92);
    }
    for (const p of this.props) {
      if (!p.sheet.image.visible) continue;
      c.globalAlpha = w.visible[w.idx(p.prop.x, p.prop.y)] ? 0.87 : 0.33;
      c.drawImage(p.sheet.tex.canvas, p.px, p.py);
    }
    c.restore();
    tex.refresh();
  }

  // The camera also moves between fog updates. Keep the distant scenery
  // aligned with it, reusing the last mask until sight actually changes.
  follow(mask: HTMLCanvasElement, scale: number): void {
    const cam = this.s.cameras.main;
    if (Math.round(cam.scrollX) === this.cameraX && Math.round(cam.scrollY) === this.cameraY) return;
    const { image } = this.mist;
    this.backdrop(mask, image.x, image.y, scale);
  }

  update(still: boolean, weather: WeatherLayer, dt: number): void {
    const s = this.s, w = s.world, view = s.cameras.main.worldView;
    this.ground(view);
    const roof = s.eye && w.indoor(s.eye.x >> 4, s.eye.y >> 4) ? 1 : 0;
    this.roof = still || !Number.isFinite(this.cameraX) ? roof : clamp(this.roof + (roof ? dt : -dt) / 440);
    const walkers: Walker[] = [...s.heroes.filter(h => !h.dead && h.spr.visible), ...s.picks, ...run().ground];
    for (const o of this.objects) if (!o.open && w.explored[w.idx(o.x, o.y)]) walkers.push({ x: mid(o.x), y: mid(o.y) });
    for (const m of s.mons) if (!m.dead && m.spr.visible) walkers.push(m);
    if (G.role === 'guest') walkers.push(...s.net?.bodies() ?? []);
    this.covered.clear();
    for (const p of this.props) {
      const { x, y } = p.prop;
      const show = !!w.explored[w.idx(x, y)] && p.px < view.right + TILE && p.py < view.bottom + TILE &&
        p.px + p.width > view.x - TILE && p.py + p.height > view.y - TILE;
      p.sheet.image.setVisible(show);
      if (show) p.update(s.clock, weather, still, walkers, this.covered);
    }
    for (const [h, rim] of this.rims) {
      if (!h.spr.active) { rim.destroy(); this.rims.delete(h); }
      else rim.setVisible(false);
    }
    for (const h of s.heroes) {
      if (h === s.me || !this.covered.has(h)) continue;
      let rim = this.rims.get(h);
      if (!rim) {
        rim = s.add.image(0, 0, 'heroRim', 0).setDisplayOrigin(9, 1 + 16 * 0.7).setDepth(DEPTH.fx - 2).setTint(0xffecad);
        s.localOnly.add(rim);
        this.rims.set(h, rim);
      }
      s.alignHeroRim(h, rim);
    }
    const t = still ? 0 : s.clock;
    for (const { glow, flame, x, y } of this.lights) {
      const lit = !!w.visible[w.idx(x, y)];
      glow.setVisible(lit).setAlpha(0.84 + 0.1 * Math.sin(t / 106 + x) + 0.05 * Math.cos(t / 51 + y));
      flame?.setVisible(lit);
    }
    // Shafts of light under drifting cloud, slow and broad enough to stay
    // distinct from the short, sharp gust warnings.
    const left = Math.floor(view.x / 180) - 1, top = Math.floor(view.y / 184) - 1;
    this.sky.forEach((beam, i) => {
      const u = left + i % 6, v = top + Math.floor(i / 6);
      const phase = u + v * 7;
      const cx = u * 180 + 66 * Math.sin(v), cy = v * 184 + 72;
      const x = Math.round(cx + 46 * Math.sin(phase + t / 5700));
      const y = Math.round(cy + 42 * Math.sin(phase + t / 3500));
      beam.setPosition(x, y).setVisible(!w.indoor(cx >> 4, cy >> 4)).setAlpha((1 - this.roof) * (0.38 + 0.18 * Math.sin(phase + t / 2600)));
    });
  }

  destroy(): void {
    for (const { image, tex } of [this.mist, ...this.patches.values(), ...this.props.map(p => p.sheet)]) {
      image.destroy();
      this.s.textures.remove(tex.key);
    }
    for (const img of this.sky) img.destroy();
    for (const { glow, flame } of this.lights) {
      glow.destroy();
      flame?.destroy();
    }
    for (const img of this.rims.values()) img.destroy();
  }
}
