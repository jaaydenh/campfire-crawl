import type Phaser from 'phaser';
import { coastAtlas } from '../art/bell/atlas';
import { hash } from '../art/map-ink';
import { T } from '../art/manifest';
import { OceanField } from '../art/ocean';
import { TILE } from '../types';
import type { Coast } from '../world/mapdef';
import type { GameScene } from './scene';
import type { World } from './world';
import { current, RACE_RADIUS, streamAt, TIDE } from './tides';
import { BellScenery } from './bell-scenery';

// Leave two tiles on each edge for alignment and camera movement between paints.
const span = (pixels: number) => (Math.ceil(pixels / TILE) + 4) * TILE;
const mid = (t: number) => (t + 0.5) * TILE;

/** Local, below reflections. Movement cues keep their shape with motion reduced. */
export class Ocean {
  private field?: OceanField;
  private scenery?: BellScenery;
  private tex: Phaser.Textures.CanvasTexture;
  private pixels: ImageData;
  private image: Phaser.GameObjects.Image;
  private g: Phaser.GameObjects.Graphics;
  private frame = -1;
  private rising = false;

  constructor(private s: GameScene, private w: World, private coast: Coast) {
    const cam = s.cameras.main;
    const width = span(cam.width / cam.zoom), height = span(cam.height / cam.zoom);
    this.tex = s.textures.createCanvas('ocean', width, height)!;
    this.pixels = this.tex.context.createImageData(width, height);
    this.image = s.add.image(0, 0, 'ocean').setOrigin(0).setDepth(0.2);
    this.g = s.add.graphics().setDepth(1.6);
    s.localOnly.add(this.image).add(this.g);
    void coastAtlas().then(atlas => {
      if (!this.image.active) return;
      this.scenery = new BellScenery(s, atlas);
      this.field = new OceanField(w.tiles, w.w, w.def, atlas.ground);
      // The camera is already on the checkpoint at the ready screen. Fill
      // the cache there so a first paddle stroke only needs the moving layer.
      if (s.paused && !s.me) this.update(true);
    }, error => {
      if (!this.image.active) return;
      console.warn('Unable to load harbour scenery', error);
      this.field = new OceanField(w.tiles, w.w, w.def);
      if (s.paused && !s.me) this.update(true);
    });
  }

  dirty(x: number, y: number): void {
    this.field?.dirty(x, y);
    this.frame = -1;
  }

  destroy(): void {
    this.scenery?.destroy();
    this.image.destroy();
    this.g.destroy();
    this.s.textures.remove('ocean');
  }

  update(still: boolean): void {
    // The ordinary tile layer remains visible during decode. Avoid painting
    // the first viewport twice if the run starts while the art is arriving.
    if (!this.field) return;
    this.scenery?.update(still);
    const cam = this.s.cameras.main;
    const width = span(cam.width / cam.zoom), height = span(cam.height / cam.zoom);
    if (width !== this.pixels.width || height !== this.pixels.height) {
      this.tex.setSize(width, height);
      this.image.setSizeToFrame();
      this.pixels = this.tex.context.createImageData(width, height);
      this.frame = -1;
    }
    const x = Math.round((cam.scrollX + cam.width / 2 - width / 2) / TILE);
    const y = Math.round((cam.scrollY + cam.height / 2 - height / 2) / TILE);
    const frame = still ? 0 : Math.floor(this.s.clock / 100);
    const phase = this.s.clock % TIDE.period;
    const rising = phase > TIDE.low - 1100 && phase < TIDE.low;
    const moved = Math.abs(x * TILE - this.image.x) >= TILE * 2 || Math.abs(y * TILE - this.image.y) >= TILE * 2;
    if (!moved && this.frame === frame && rising === this.rising) return;
    this.rising = rising;
    // Keep the current arrows and fish at 10 Hz. Upload the slower surf every other beat,
    // or immediately when the camera moves beyond the margin or the tide changes.
    const surf = Math.floor(frame / 2);
    if (moved || surf !== Math.floor(this.frame / 2)) {
      this.field.paint(new Uint32Array(this.pixels.data.buffer), width, x, y, surf * 2);
      this.tex.context.putImageData(this.pixels, 0, 0);
      this.tex.refresh();
      this.image.setPosition(x * TILE, y * TILE);
    }
    this.frame = frame;
    this.g.clear();
    this.life(x, y, frame);
    if (x + width / TILE > this.coast.race.x && x < this.coast.race.x + this.coast.race.ys.length) this.streams(frame);
    const view = this.image.getBounds();
    this.spirals(frame, view);
    this.sandbar(frame, view, still ? 6 : (phase - TIDE.low + 1100) / 100);
    if (!still) this.wakes(frame);
  }

  private life(left: number, top: number, frame: number): void {
    const g = this.g;
    const right = left + this.pixels.width / TILE, bottom = top + this.pixels.height / TILE;
    for (let y = top; y < bottom; y++) for (let x = left; x < right; x++) {
      if (this.w.tile(x, y) !== T.Sea) continue;
      const n = hash(x, y, 513), seed = hash(x, y, 514);
      const px = mid(x), py = mid(y);
      // Tiny shoals, in shadow under the surface. Their turns are offset along the school.
      if (n < 0.022) {
        for (let k = 0; k < 5; k++) {
          const a = seed * 54 + frame * 0.078 - k * 0.19;
          const fx = Math.round(px + Math.sin(a) * 19 + (k % 3) * 5);
          const fy = Math.round(py + Math.cos(a) * 6 + k * 3);
          if (!this.w.sea(Math.floor(fx / TILE), Math.floor(fy / TILE))) continue;
          const side = Math.cos(a) > 0 ? 1 : -1;
          g.fillStyle(0x0e3b60, 0.58).fillRect(fx - 2, fy, 5, 1).fillRect(fx - 1, fy + 1, 3, 1)
            .fillRect(fx - side * 3, fy - 1, 1, 3);
          g.fillStyle(0xa9f5d0, 0.5).fillRect(fx + side, fy, 1, 1);
        }
      } else if (n < 0.08) {
        // Rock gardens, sea fans and little patches of eelgrass under the clear water.
        for (let j = -2; j <= 2; j++) {
          const h = 3 + Math.floor(hash(x + j, y, 530) * 8);
          const xx = px + j * 3, yy = py + Math.floor(hash(x, y + j, 532) * 5);
          g.fillStyle(0x073256, 0.38).fillRect(xx - 2, yy, 6, 2);
          for (let k = 0; k < h; k++) {
            const sway = Math.round(Math.sin(k / 2 + frame / 9 + seed * 21) * k / 5);
            g.fillStyle(k > h - 3 ? (seed < 0.3 ? 0xff9b94 : 0x79e2b4) : 0x114f62, 0.62)
              .fillRect(xx + sway, yy - k, 2, 1);
          }
        }
      } else if (n > 0.76) {
        const t = (frame + Math.floor(seed * 89)) % 43;
        if (t > 7) continue;
        const len = Math.min(t, 7 - t);
        const xx = px + Math.floor(seed * 16) - 8;
        g.fillStyle(0xe0ffff, 0.8).fillRect(xx - len, py, len * 2 + 1, 1);
        if (len >= 2) g.fillRect(xx, py - len + 1, 1, len * 2 - 1);
      }
    }
  }

  /** The direction is the actual bow, including a skiff carried by the race. */
  private wakes(frame: number) {
    for (const h of this.s.heroes) {
      if (!h.boat?.visible || !h.spr.visible || h.dead) continue;
      const a = (h.boatDir ?? 0) * Math.PI / 2;
      const ux = Math.round(Math.cos(a)), uy = Math.round(Math.sin(a));
      const moving = this.s.clock - h.walkedAt < 180 || current(this.coast.race, h.x, h.y);
      for (const side of [-1, 1]) for (let i = 0; i < (moving ? 23 : 8); i++) {
        const along = 12 - i * 1.7;
        const across = side * (5 + Math.floor(i / 3) + Math.sin(frame + i * 0.6));
        const x = Math.round(h.boat.x + along * ux - across * uy);
        const y = Math.round(h.boat.y + along * uy + across * ux);
        if (!this.w.sea(Math.floor(x / TILE), Math.floor(y / TILE)) || (i + frame) % 7 === 0) continue;
        this.g.fillStyle(i % 3 ? 0xe5fffa : 0x79f9e9, (moving ? 0.88 : 0.44) - i * 0.033)
          .fillRect(x, y, 1 + Math.abs(ux), 1 + Math.abs(uy));
      }
    }
  }

  /** Lines of bubbles bend along the two flows. Gold chevrons point into the race. */
  private streams(frame: number): void {
    const g = this.g, race = this.coast.race;
    const length = (race.ys.length - 1) * TILE;
    const top = this.image.y, bottom = top + this.pixels.height;
    if (!race.ys.some(y => mid(y) + 72 > top && mid(y) - 72 < bottom)) return;
    // Trace the whole width of the forward stream so the turn is visible
    // between arrows. The two cooler streaks on its flanks run west.
    for (let i = 0; i < length; i += 2) {
      const x = mid(race.x) + i;
      const y = streamAt(race, x)!.y;
      const flash = Math.sin(i / 11 - frame * 0.25);
      g.fillStyle(0xf9ca54, 0.13 + flash * 0.04).fillRect(x, y - RACE_RADIUS, 2, RACE_RADIUS * 2);
      for (const side of [-1, 1]) {
        const edge = Math.round(y + side * RACE_RADIUS);
        if (((i - frame * 2 + side * 12) % 28 + 28) % 28 < 18)
          g.fillStyle(0xffde76, 0.6).fillRect(x, edge, 2, 1);
        g.fillStyle(0x146ffa, 0.19).fillRect(x, side < 0 ? edge - 23 : edge, 2, 23);
      }
    }
    for (let row = -4; row <= 4; row++) {
      const forward = Math.abs(row * 11) < RACE_RADIUS;
      const side = forward ? 1 : -1;
      const colour = forward ? 0xffdc51 : 0x83e6ff;
      // Sample each arrow at its tip. Turn the whole mark together, even at a bend.
      const phase = (side * frame * 3 + row * 17) % 48;
      for (let i = (phase + 48) % 48; i < length; i += 48) {
        for (let lag = 0; lag <= 24; lag++) {
          const pos = i - lag * side;
          if (pos < 0 || pos >= length) continue;
          const x = mid(race.x) + pos;
          const line = streamAt(race, x)!;
          const y = line.y + row * 11;
          const slope = line.slope;
          if (!this.w.sea(Math.floor(x / TILE), Math.floor(y / TILE))) continue;
          if (!lag && (row === 0 || Math.abs(row) === 3)) {
            const size = forward ? 5 : 4;
            const ux = side / Math.hypot(1, slope), uy = ux * slope;
            for (const shadow of [1, 0]) {
              g.fillStyle(shadow ? 0x091d49 : colour, shadow ? 0.85 : 1);
              for (let dot = 1; dot <= size + 3; dot++) {
                g.fillRect(x - Math.round(dot * ux) - shadow, y - Math.round(dot * uy), 2 + shadow * 2, 2 + shadow);
              }
              for (let n = -size; n <= size; n++) {
                const dx = Math.round(-Math.abs(n) * ux - n * uy);
                const dy = Math.round(-Math.abs(n) * uy + n * ux);
                g.fillRect(x + dx - shadow, y + dy, 2 + shadow * 2, 2 + shadow);
              }
            }
          } else if (hash(pos, row, 588) < 0.48) {
            g.fillStyle(colour, 0.64 - lag * 0.02).fillRect(x, y, 2, 1);
          }
        }
      }
    }
  }

  private spirals(frame: number, view: Phaser.Geom.Rectangle): void {
    const g = this.g;
    for (const pair of this.coast.pools) for (const i of pair) {
      const px = mid(i % this.w.w), py = mid(Math.floor(i / this.w.w));
      if (!view.contains(px, py)) continue;
      g.fillStyle(0x10264d, 0.85).fillEllipse(px, py, 16, 10);
      for (let k = 0; k < 48; k++) {
        const a = k * 0.28 - frame * 0.17;
        const r = 1 + k * 0.21;
        g.fillStyle(k < 26 ? 0x6ee9f5 : 0xe3ffff, 0.92)
          .fillRect(px + Math.round(Math.cos(a) * r), py + Math.round(Math.sin(a) * r * 0.62), 2, 1);
      }
    }
  }

  private sandbar(frame: number, view: Phaser.Geom.Rectangle, reach: number): void {
    const high = this.w.tiles[this.coast.bar[0]] === T.Swell;
    for (const i of this.coast.bar) {
      const px = mid(i % this.w.w), py = mid(Math.floor(i / this.w.w));
      if (!view.contains(px, py)) continue;
      // Foam traces the drowned path even at high water. Shell prints pick out the crossing on the ebb.
      if (high) {
        for (let n = 0; n < 9; n++) {
          const y = py + Math.floor(hash(i, n, 82) * 14) - 7;
          const x = px + (frame + Math.floor(hash(n, i, 81) * 14)) % 14 - 7;
          this.g.fillStyle(n % 2 ? 0xbdeeff : 0x57bedd, 0.77).fillRect(x, y, 3 + n % 4, 1);
        }
      } else {
        const x = px + Math.round(hash(i, 12, 82) * 8) - 4;
        const y = py + Math.round(hash(i, 13, 82) * 10) - 5;
        this.g.fillStyle(0xbe7945).fillRect(x - 2, y, 5, 2).fillRect(x - 1, y + 2, 3, 1);
        this.g.fillStyle(0xfff6db).fillRect(x - 2, y - 1, 5, 2).fillRect(x - 1, y + 1, 3, 1);
        this.g.fillStyle(0xf5b994).fillRect(x, y, 1, 2);
        if (this.rising) {
          for (const side of [-1, 1]) if (!this.coast.bar.includes(i + side)) {
            // Join the advancing foam across a one-cell bend in the bar.
            const bend = (row: number) => {
              const next = i + row * this.w.w;
              if (this.coast.bar.includes(next + side)) return side;
              if (!this.coast.bar.includes(next) && this.coast.bar.includes(next - side)) return -side;
              return 0;
            };
            const north = bend(-1), south = bend(1);
            for (let j = -8; j < 8; j++) {
              const edge = px + (j < 0 ? -j * north : j * south);
              const xx = edge + side * Math.round(10 - reach * 0.65 + 1.5 * Math.sin((py + j) * 0.25 + frame));
              this.g.fillStyle(0x53d2d6, 0.72).fillRect(xx - 2, py + j, 5, 1);
              this.g.fillStyle(0xeeffff).fillRect(xx - side * 2, py + j, 1, 1);
            }
          }
        }
      }
    }
  }
}
