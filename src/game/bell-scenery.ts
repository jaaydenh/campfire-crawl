import type Phaser from 'phaser';
import { CUT, type Atlas, type Motif } from '../art/bell/atlas';
import { HERO, T } from '../art/manifest';
import { hash } from '../art/map-ink';
import { HERO_COLORS } from '../art/palette';
import { G, profileOf, run } from '../core';
import { TILE } from '../types';
import { DEPTH, entDepth, type GameScene } from './scene';
import type { Hero } from './ents';

type Img = Phaser.GameObjects.Image;
type At = { x: number; y: number };
type Relief = {
  img: Img;
  tex: Phaser.Textures.CanvasTexture;
  source: ImageData;
  faded: ImageData;
  last: string;
};
const mid = (t: number) => Math.round((t + 0.5) * TILE);

/** A tiny feathered opening follows the silhouette under a sail or branch.
 * Start each change from the original. Overlapping apertures never compound. */
function clearView(piece: Relief, walkers: At[], covered: Set<At>) {
  const { img, source, faded } = piece;
  const { width, height, data } = source;
  let key = '';
  const holes: At[] = [];
  for (const p of walkers) {
    const x = Math.round(p.x - img.x), y = Math.round(p.y - img.y) - 4;
    if (x < -6 || x >= width + 6 || y < -7 || y >= height + 7) continue;
    let touches = false;
    for (let j = Math.max(0, y - 7); !touches && j <= Math.min(height - 1, y + 7); j++)
      for (let i = Math.max(0, x - 6); i <= Math.min(width - 1, x + 6); i++)
        if (data[(j * width + i) * 4 + 3]) { touches = true; break; }
    if (!touches) continue;
    covered.add(p);
    key += x + ',' + y + '/';
    holes.push({ x, y });
  }
  if (key === piece.last) return;
  piece.last = key;
  if (holes.length) {
    faded.data.set(data);
    for (const { x, y } of holes) {
      for (let j = Math.max(0, y - 21); j <= Math.min(height - 1, y + 21); j++) {
        for (let i = Math.max(0, x - 21); i <= Math.min(width - 1, x + 21); i++) {
          const k = (j * width + i) * 4 + 3;
          if (!data[k]) continue;
          const d = (x - i) ** 2 + (y - j) ** 2;
          const fade = 32 + Math.max(0, d - 90) * 0.72 + ((i + j) % 2) * 13;
          faded.data[k] = Math.min(faded.data[k], fade);
        }
      }
    }
  }
  piece.tex.context.putImageData(holes.length ? faded : source, 0, 0);
  piece.tex.refresh();
}

export class BellScenery {
  private images: Img[] = [];
  private textures: string[] = [];
  private reliefs: Relief[] = [];
  private rims: Img[] = [];
  private lights: { img: Img; strength: number }[] = [];
  private windows: { img: Img; tile: number }[] = [];
  private rays: { img: Img; x: number; indoors: boolean }[] = [];

  constructor(private s: GameScene, atlas: Atlas) {
    const w = s.world;
    const image = (key: string, x: number, y: number, depth: number) => {
      const img = s.add.image(x, y, key).setDepth(depth);
      s.localOnly.add(img);
      this.images.push(img);
      return img;
    };
    const light = (x: number, y: number, size: number, strength = 0.7, tint = 0xffad42) => {
      const img = image('glow-fire', x, y, DEPTH.fx - 4).setTint(tint).setScale(size / 88).setBlendMode('ADD');
      this.lights.push({ img, strength });
    };
    // X/Y are the foot, measured from tile centres. Only scenery that can
    // rise above a walker needs a live mask. Keep small beach litter low.
    const place = (name: Motif, tx: number, ty: number, width: number, height: number,
      options: { flip?: boolean; flat?: boolean; roof?: boolean; high?: boolean } = {}) => {
      const [sheet, u, v, sw, sh, foot] = CUT[name];
      const key = 'bell-view-' + this.textures.length;
      const tex = s.textures.createCanvas(key, width, height)!;
      this.textures.push(key);
      const c = tex.context;
      const x = mid(tx) - Math.round(width * (options.flip ? 1 - foot / sw : foot / sw));
      const y = mid(ty) + 7 - height;
      c.save();
      c.imageSmoothingEnabled = false;
      if (options.flip) { c.translate(width, 0); c.scale(-1, 1); }
      c.drawImage(atlas[sheet], u, v, sw, sh, 0, 0, width, height);
      c.restore();
      if (options.roof) {
        // Some gables are cut away to make a landing. Keep every last board exposed.
        for (let j = Math.floor(y / TILE); j <= Math.floor((y + height) / TILE); j++)
          for (let i = Math.floor(x / TILE); i <= Math.floor((x + width) / TILE); i++)
            if (w.jetty(i, j)) c.clearRect(i * TILE - x, j * TILE - y, TILE, TILE);
      }
      tex.refresh();
      const flat = options.flat || options.roof || options.high;
      const depth = options.high ? DEPTH.fog + 0.1 : flat ? 1.4 : entDepth(mid(ty)) + 0.001;
      const img = image(key, x, y, depth).setOrigin(0);
      if (options.high) {
        // Only the north facade extends into the black above the level.
        // Its foot must be in sight. It never extends onto playable ground.
        this.windows.push({ img, tile: w.idx(tx, ty) });
        img.setVisible(false);
      }
      if (!flat) {
        const source = c.getImageData(0, 0, width, height);
        this.reliefs.push({ img, tex, source, faded: c.createImageData(width, height), last: '' });

        const shade = this.textures.length + '-bell-shade';
        this.textures.push(shade);
        const length = Math.ceil(height * 0.32);
        const shadow = s.textures.createCanvas(shade, width + length, length)!;
        const ctx = shadow.context;
        // Project the silhouette from its foot. Let a little sun through the crown.
        ctx.save();
        ctx.imageSmoothingEnabled = false;
        ctx.setTransform(1, 0, -0.32, -0.32, length, length);
        ctx.drawImage(tex.canvas, 0, 0);
        ctx.resetTransform();
        ctx.globalCompositeOperation = 'source-in';
        const fade = ctx.createLinearGradient(0, 0, 0, length);
        fade.addColorStop(0, '#15204078');
        fade.addColorStop(1, '#291e4833');
        ctx.fillStyle = fade;
        ctx.fillRect(0, 0, shadow.width, shadow.height);
        ctx.restore();
        shadow.refresh();
        image(shade, x, y + height - 5, 1.31).setOrigin(0);
      }
    };
    const low = { flat: true };
    const lamp = (x: number, y: number, size = 32) => {
      place('post', x, y, Math.round(size * 0.7), size);
      light(mid(x) - 4, mid(y) + 7 - Math.round(size * 0.65), size);
    };
    // Group adjoining reef tiles into one outcrop. Keep the break between
    // rocks at the eastern well wide enough to see the silver spiral.
    for (let i = 0; i < w.tiles.length; i++) {
      if (w.tiles[i] !== T.Reef || w.tiles[i - 1] === T.Reef) continue;
      const x = i % w.w, y = Math.floor(i / w.w);
      const pair = w.tiles[i + 1] === T.Reef;
      const h = Math.round(hash(x, y, 881) * 5);
      place('rocks', x + (pair ? 0.5 : 0), y, pair ? 37 : 20, (pair ? 17 : 13) + h, { flat: true, flip: h < 3 });
    }
    // The ferryman's garden. Roots and foundations sit on the outside edge
    // or on an existing solid prop. The approach to the east jetty stays open.
    place('pine', 6.3, 10.5, 95, 78);
    place('hut', 12.4, 8.65, 76, 55);
    light(mid(11.55), mid(7.3), 34);
    place('palm', 18.7, 9.4, 71, 70);
    place('rocks', 4.35, 13.4, 38, 25);
    place('wreck', 7.8, 15.15, 57, 49);
    place('driftwood', 10.3, 16.1, 34, 22, low);
    place('grass', 14.1, 16.1, 20, 15, low);
    place('palm', 18.65, 17.45, 58, 57, { flip: true });
    place('rocks', 19.7, 16.65, 38, 25);
    lamp(20, 12, 38);
    lamp(27, 12.55);
    place('beacon', 29.46, 7.95, 43, 64);
    light(mid(29.46), mid(5.2), 52);
    place('rocks', 35.6, 21.5, 38, 24);
    place('grass', 40.5, 19.4, 24, 17, low);
    lamp(38.48, 16);
    lamp(50, 13.52);
    place('palm', 58.3, 8.97, 63, 64);
    place('pine', 66.3, 10.1, 81, 66, { flip: true });
    place('driftwood', 54.2, 16.5, 41, 26, low);
    place('flags', 65, 18, 63, 45);
    place('grass', 56.6, 17.7, 25, 17, low);
    lamp(59.55, 23);

    // Fish Street. The spire stands behind the chapel landing. The cooper's
    // two surviving gable ends frame his loft without covering the walkable deck.
    const roofs: Record<number, Motif> = {
      25: 'clay', 27: 'cedar', 26: 'slate', 32: 'chapel', 35: 'slate',
      41: 'cedar', 42: 'clay', 44: 'slate', 48: 'clay', 50: 'cedar', 31: 'clay', 36: 'slate',
    };
    for (const { x, y, r } of [...s.def.coast!.roofs].reverse()) {
      const name = roofs[y];
      const height = name === 'chapel' ? 132 : name === 'cedar' ? 93 : 108;
      place(name, x, y + 2.32, (2 * r + 1) * TILE + 6, height, { roof: true, flip: y === 48 || y === 44 });
      if (name === 'chapel' || name === 'clay' && y !== 31) {
        light(mid(x) + (name === 'chapel' ? 0 : y === 48 ? 25 : -25), mid(y) + (name === 'chapel' ? 8 : 11), 30);
      }
    }
    lamp(50, 29.7, 26);
    lamp(70.65, 37, 31);
    lamp(60.48, 50);
    place('flags', 68.3, 54.3, 69, 46);
    place('rocks', 49.5, 59, 42, 30);
    place('grass', 57, 61, 31, 20, low);
    place('grass', 66, 61, 24, 16, low);
    place('mariner', 67, 60, 32, 43);
    light(mid(67.5), mid(58.6), 32);
    place('driftwood', 71.6, 58, 40, 28, low);
    place('palm', 54.6, 67, 47, 49);
    place('rocks', 68.5, 68.4, 39, 30);
    place('grass', 66.4, 65.85, 23, 14, low);
    lamp(60.5, 74);

    // The wreck, tidal race and bell rock.
    place('mast', 39, 79, 84, 94);
    place('bow', 48.9, 79.6, 58, 46);
    place('flags', 35.55, 77.2, 67, 48);
    place('beacon', 109.4, 87, 37, 65);
    light(mid(109.4), mid(84.2), 46);
    lamp(86, 80.5);
    place('rocks', 92.5, 80.1, 50, 34);
    place('driftwood', 98.6, 83.6, 42, 24, low);
    place('grass', 104.2, 83.5, 24, 16, low);
    place('pine', 111.9, 81, 68, 62, { flip: true });

    // Old stone, a pair of ringers and their light.
    for (const [x, y] of [[95, 76], [107, 70]]) {
      place('mariner', x, y, 34, 43);
      light(mid(x) + 7, mid(y) - 22, 43);
    }
    for (const [x, y] of [[97, 68], [105, 68], [96, 48], [106, 48]]) light(mid(x), mid(y), 40);
    for (const side of [-1, 1]) {
      place('pillar', 101 + side * 4, 77.6, 23, 44);
      place('arcade', 101 + side * 4, 68.3, 70, 46, low);
      place('pillar', 101 + side * 8.49, 57.5, 23, 45);
      place('serpent', 101 + side * 6.6, 50, 40, 40, { flip: side > 0 });
      place('arcade', 101 + side * 3, 48, 56, 43, { high: true });
      place('pillar', 101 + side * 2, 61.4, 19, 31);
    }
    place('window', 101, 48, 46, 55, { high: true });
    light(mid(101), mid(48), 71, 0.55, 0x42f2ff);
    for (const [x, y] of [[45, 8], [31, 86], [53, 55], [107, 65]]) {
      place('chain', x, y - 1.86, 42, 22, low);
    }

    // A tilted fan of light, painted once. Only its position and strength
    // change as the breaks in the clouds drift past.
    const key = 'bell-shafts';
    const tex = s.textures.createCanvas(key, 232, 212)!;
    const c = tex.context;
    const ray = c.createLinearGradient(0, 0, 0, tex.height);
    ray.addColorStop(0, '#fff6c400');
    ray.addColorStop(0.34, '#ffe39469');
    ray.addColorStop(1, '#ffbb6100');
    c.fillStyle = ray;
    for (const [start, width] of [[2, 7], [14, 37], [53, 6], [76, 15], [93, 3]]) {
      c.beginPath();
      c.moveTo(start, 0);
      c.lineTo(start + width, 0);
      c.lineTo(start + width + 135, tex.height);
      c.lineTo(start + 130, tex.height);
      c.fill();
    }
    tex.refresh();
    this.textures.push(key);
    for (const [tx, ty] of [[11, 12], [21, 16], [36, 12], [60, 14], [59, 29], [65, 39], [59, 60],
      [40, 79], [60, 80], [80, 83], [101, 81], [102, 72], [101, 51]]) {
      const indoors = w.indoor(tx, ty);
      const img = image(key, mid(tx), mid(ty), 1.51).setBlendMode('ADD');
      if (indoors) img.setScale(0.7).setTint(0x67e7ff);
      this.rays.push({ img, x: mid(tx), indoors });
    }
  }

  update(still: boolean) {
    const s = this.s;
    const view = s.cameras.main.worldView;
    for (const { img, tile } of this.windows) img.setVisible(!!s.world.visible[tile]);
    const t = still ? 0 : s.clock / 1000;
    for (const { x, img, indoors } of this.rays) {
      const sun = 0.65 + 0.32 * Math.sin(x + t * 0.72);
      const intensity = indoors ? 0.39 : (1 - s.scenery.weather.rain) * 0.34;
      img.setX(x + Math.round(Math.sin(x + t * 0.21) * 26)).setAlpha(sun * intensity);
    }
    const heroes = s.heroes.filter(h => !h.dead && h.spr.visible);
    const walkers: At[] = [...heroes];
    for (const m of s.mons) if (!m.dead && m.spr.visible) walkers.push(m);
    if (G.role === 'guest') walkers.push(...s.net?.bodies() ?? []);
    for (const p of s.picks) if (p.spr.visible) walkers.push(p);
    for (const p of run().ground) if (s.world.visible[s.world.idx(Math.floor(p.x / TILE), Math.floor(p.y / TILE))]) walkers.push(p);
    for (const { x, y, def, exists, open } of s.world.objs) {
      if (!exists || open || def.type === 'decor' || def.type === 'hidden' || def.type === 'secret' || !s.world.visible[s.world.idx(x, y)]) continue;
      walkers.push({ x: mid(x), y: mid(y) });
      if (def.merchant) walkers.push({ x: mid(x + 1), y: mid(y) });
    }
    const covered = new Set<At>();
    for (const part of this.reliefs) {
      const { x, y, width, height } = part.img;
      if (x > view.right || x + width < view.left || y > view.bottom || y + height < view.top) continue;
      clearView(part, walkers, covered);
    }
    // Hooks, jelly pulses and the Bell can paint over the party at once.
    // Trace the hero above their warnings without cutting into the danger area.
    let n = 0;
    for (const h of heroes) {
      if (covered.has(h) || s.tele.commandBuffer.length) this.rim(h, n++, covered.has(h) ? 1 : 0.74);
    }
    for (; n < this.rims.length; n++) this.rims[n].setVisible(false);
    for (const { img, strength } of this.lights) {
      const pulse = still ? 1 : 0.9 + Math.sin(s.clock / 350 + img.x) * 0.1;
      img.setAlpha(strength * pulse);
    }
  }

  private rim(h: Hero, n: number, alpha: number) {
    const s = this.s;
    const p = profileOf(s.rh(h));
    const look = p.cosmetics?.style ? 4 : p.cosmetics ? 0 : p.color;
    if (!this.rims[n]) {
      this.rims[n] = s.add.image(0, 0, 'heroRim', 0).setDisplayOrigin(9, 1 + 16 * 0.7).setDepth(DEPTH.fx - 0.9);
      s.localOnly.add(this.rims[n]);
    }
    this.rims[n].setFrame(look * HERO.FRAMES + Number(h.spr.frame.name)).setFlipX(h.spr.flipX)
      .setPosition(h.spr.x, h.spr.y).setAlpha(alpha).setVisible(true)
      .setTint(h.iframes > 0 ? 0xffe6a3 : parseInt(HERO_COLORS[p.color].slice(1), 16));
  }

  destroy() {
    for (const img of [...this.images, ...this.rims]) img.destroy();
    for (const key of this.textures) this.s.textures.remove(key);
  }
}
