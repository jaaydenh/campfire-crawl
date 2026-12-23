// Scenery on this screen only. Use the live tiles for the tier and for any
// passages the party has opened. No new objects in the simulation or on the wire.
import type Phaser from 'phaser';
import { F, T, RIPPLE_FRAMES, rippleTile, swayTile } from '../art/manifest';
import { BurialGround, hash, oval, repeat } from '../art/hollow/terrain';
import { marker, plant, type Prop } from '../art/hollow/props';
import { TILE } from '../types';
import { GraveProp, type Subject } from './grave-prop';
import { DEPTH, type GameScene } from './scene';
import type { WeatherLayer } from './weather';

const SPAN = 12;
const SIZE = SPAN * TILE;
type Patch = { texture: Phaser.Textures.CanvasTexture; image: Phaser.GameObjects.Image; dirty: boolean };

function picture(url: URL): Promise<HTMLImageElement> {
  const image = new Image();
  image.src = url.href;
  return image.decode().then(() => image);
}

export class HollowGraves {
  private ground?: BurialGround;
  private veil?: Uint8ClampedArray[];
  private patches = new Map<string, Patch>();
  private props: Prop[] = [];
  private live = new Map<Prop, GraveProp>();
  private yews!: HTMLImageElement;
  private stones!: HTMLImageElement;
  private glints: Phaser.GameObjects.Graphics;
  private disposed = false;
  covered = false;
  fogDirty = false;

  constructor(private scene: GameScene, private tiles: Phaser.Tilemaps.TilemapLayer) {
    this.glints = scene.add.graphics().setDepth(0.7);
    scene.localOnly.add(this.glints);
    // Decode only when entering this map. Keep the underlying tile and object
    // sprites as a fallback until every sheet is available.
    Promise.all([
      picture(new URL('../art/hollow/ground.webp', import.meta.url)),
      picture(new URL('../art/hollow/hall.webp', import.meta.url)),
      picture(new URL('../art/hollow/yews.webp', import.meta.url)),
      picture(new URL('../art/hollow/stone.webp', import.meta.url)),
      picture(new URL('../art/hollow/veil.webp', import.meta.url)),
      picture(new URL('../art/hollow/paving.webp', import.meta.url)),
    ]).then(([ground, hall, yews, stone, veil, paving]) => {
      if (this.disposed) return;
      this.veil = [repeat(veil, 32), repeat(veil, 32, 1)];
      this.yews = yews;
      this.stones = stone;
      this.props = plant(scene.world);
      this.ground = new BurialGround(scene.world, ground, hall, paving);
      this.fogDirty = true;
      for (const [o, sprite] of scene.objSpr) {
        if (!marker(o)) continue;
        sprite.destroy();
        scene.objSpr.delete(o);
      }
    }, () => console.warn('Hollow Graves artwork unavailable. Keeping the original tiles.'));
  }

  get ready(): boolean {
    return !!this.ground;
  }

  invalidate(x: number, y: number): void {
    for (const patch of this.patches.values()) {
      const dx = x - patch.image.x / TILE, dy = y - patch.image.y / TILE;
      if (dx >= -3 && dy >= -3 && dx < SPAN + 3 && dy < SPAN + 3) patch.dirty = true;
    }
  }

  paintFog(c: CanvasRenderingContext2D, pixels: ImageData, left: number, top: number, scale: number): void {
    this.fogDirty = false;
    this.shadeFog(pixels, left / scale, top / scale);
    c.putImageData(pixels, 0, 0);
  }

  /** An independent pattern on the dark side of the veil. Only colour
   * changes. Fog opacity stays intact and nothing reads the scene beneath. */
  private shadeFog(image: ImageData, left: number, top: number): void {
    const eye = this.scene.eye;
    if (!this.veil || !eye) return;
    const { width, height, data } = image;
    const crypt = this.scene.world.indoor(Math.floor(eye.x / TILE), Math.floor(eye.y / TILE));
    const ink = this.veil[Number(crypt)];
    for (let y = 0; y < height; y++) {
      const v = (top + y) & 255;
      for (let x = 0; x < width; x++) {
        const k = (y * width + x) * 4;
        if (data[k + 3] < 190) continue;
        const u = (left + x) & 255;
        const i = (v * 256 + u) * 4;
        const amount = (data[k + 3] - 190) / (crypt ? 134 : 100);
        data[k] += (ink[i] - 9) * amount;
        data[k + 1] += (ink[i + 1] - 8) * amount;
        data[k + 2] += (ink[i + 2] - 22) * amount;
      }
    }
  }

  private paint(left: number, top: number): void {
    const key = 'graveyard-' + left + '-' + top;
    let patch = this.patches.get(key);
    if (!patch) {
      const s = this.scene;
      const texture = s.textures.createCanvas(key, SIZE, SIZE)!;
      const image = s.add.image(left * TILE, top * TILE, key).setOrigin(0).setDepth(0.2);
      s.localOnly.add(image);
      patch = { texture, image, dirty: true };
      this.patches.set(key, patch);
    }
    if (!patch.dirty) return;
    const c = patch.texture.context;
    this.ground!.paint(c, left, top);
    for (const p of this.props) {
      const x = (p.x - left) * TILE + 8, y = (p.y - top) * TILE + 13;
      if (x < -48 || y < -20 || x > SIZE + 48 || y > SIZE + 20) continue;
      if (p.kind === 'gate') {
        for (const dx of [-39, 39]) oval(c, x + dx, y, 18, 5, '#0a092caf');
      } else {
        oval(c, x, y, Math.min(21, p.width >> 1), 4, '#0f0d2a88');
        oval(c, x + 4, y + 2, Math.min(26, p.width), 6, '#0f0d2a44');
      }
    }
    patch.texture.refresh();
    patch.dirty = false;
  }

  /** Reuse the exact flower, brush and water phases chosen by Stir. */
  private stir(x: number, y: number, t: T): void {
    const g = this.glints, seed = hash(x, y);
    const frame = this.tiles.layer.data[y][x].index;
    const px = x * TILE + 8, py = y * TILE + 8;
    if (t === T.Sod3) {
      const lean = frame === t ? 0 : frame === swayTile(t, 1) ? 1 : -1;
      for (let j = 0; j < 3; j++) {
        const u = px - 4 + (seed >> 3 * j & 7), v = py + (seed >> 6 * j & 3);
        g.fillStyle(0x23384c).fillRect(u, v - 3, 1, 5);
        g.fillStyle(0x68a89d).fillRect(u + 1, v - 1, 1, 2);
        g.fillStyle(j ? 0x988ccf : 0xe7d9ff).fillRect(u + lean, v - 4 - j, 2, 2);
      }
    } else {
      let phase = 0;
      while (phase < RIPPLE_FRAMES && frame !== rippleTile(t, phase)) phase++;
      const slide = [0, 1, 0, -1][phase % 4];
      const u = px + (seed % 7) - 3, v = py + (seed >> 4 & 7) - 4;
      g.fillStyle(0x99d0e3, 0.54).fillRect(u - 3 + slide, v, 4, 1);
      g.fillStyle(0xa6ddf9, 0.28).fillRect(u - slide, v + 2, 4, 1);
    }
  }

  update(still: boolean, weather: WeatherLayer): void {
    if (!this.ground) return;
    const s = this.scene, w = s.world, view = s.cameras.main.worldView;
    const x0 = Math.max(0, Math.floor(view.x / TILE) - 2), y0 = Math.max(0, Math.floor(view.y / TILE) - 2);
    const x1 = Math.min(w.w, Math.ceil(view.right / TILE) + 2), y1 = Math.min(w.h, Math.ceil(view.bottom / TILE) + 2);
    for (let y = y0 - y0 % SPAN; y < y1; y += SPAN) {
      for (let x = x0 - x0 % SPAN; x < x1; x += SPAN) this.paint(x, y);
    }
    const subjects: Subject[] = [];
    this.glints.clear();
    for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) {
      const t = w.tile(x, y);
      if (t === T.Sod3 || t === T.Puddle || t === T.Pool) this.stir(x, y, t);
      // The bomb clue is part of the wall, so it has no object sprite below.
      if (t === T.CryptCracked && w.visible[w.idx(x, y)]) subjects.push({ x: x * TILE + 8, y: y * TILE + 12 });
    }

    // Consider only pictures actually visible here, including the host's
    // mirrors on a guest. A concealed ghoul never opens a hole in the canopy.
    const seen = (p: Subject) => w.visible[w.idx(Math.floor(p.x / TILE), Math.floor(p.y / TILE))];
    for (const h of s.heroes) if (!h.dead && h.spr.visible && seen(h)) subjects.push(h.spr);
    for (const child of s.children.list) {
      if (child.type !== 'Image' || !child.active || s.localOnly.has(child)) continue;
      const im = child as Phaser.GameObjects.Image;
      if (!im.visible || im.depth < DEPTH.floor || im.depth >= DEPTH.fx) continue;
      if (!seen(im)) continue;
      const key = im.texture.key;
      if (key === 'fx' && (Number(im.frame.name) === F.Mound0 || Number(im.frame.name) === F.Mound1)) continue;
      if (im.depth < DEPTH.ent && key !== 'objects' && key !== 'icons' && key !== 'fx') continue;
      subjects.push(im);
    }
    this.covered = false;
    for (const p of this.props) {
      let art = this.live.get(p);
      if (p.x < x0 - 7 || p.y < y0 - 1 || p.x > x1 + 7 || p.y > y1 + 7 || !w.explored[w.idx(p.x, p.y)]) {
        if (art) {
          art.destroy();
          this.live.delete(p);
        }
        continue;
      }
      if (!art) {
        art = new GraveProp(s, p, this.yews, this.stones);
        this.live.set(p, art);
      }
      if (art.update(subjects, s.me?.spr, weather, still)) this.covered = true;
    }
  }

  destroy(): void {
    this.disposed = true;
    this.glints.destroy();
    for (const p of this.live.values()) p.destroy();
    for (const patch of this.patches.values()) {
      patch.image.destroy();
      this.scene.textures.remove(patch.texture.key);
    }
  }
}
