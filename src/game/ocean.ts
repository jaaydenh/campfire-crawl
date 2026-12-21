import type Phaser from 'phaser';
import { hash } from '../art/map-ink';
import { T } from '../art/manifest';
import { OceanField } from '../art/ocean';
import { TILE } from '../types';
import type { Coast } from '../world/mapdef';
import type { GameScene } from './scene';
import type { World } from './world';
import { RACE_RADIUS, streamAt } from './tides';

// Leave two tiles on each edge for alignment and camera movement between paints.
const span = (pixels: number) => (Math.ceil(pixels / TILE) + 4) * TILE;
const mid = (t: number) => (t + 0.5) * TILE;

/** Local, below reflections. Movement cues keep their shape with motion reduced. */
export class Ocean {
  private field?: OceanField;
  private tex: Phaser.Textures.CanvasTexture;
  private pixels: ImageData;
  private image: Phaser.GameObjects.Image;
  private g: Phaser.GameObjects.Graphics;
  private frame = -1;

  constructor(private s: GameScene, private w: World, private coast: Coast) {
    const cam = s.cameras.main;
    const width = span(cam.width / cam.zoom), height = span(cam.height / cam.zoom);
    this.tex = s.textures.createCanvas('ocean', width, height)!;
    this.pixels = this.tex.context.createImageData(width, height);
    this.image = s.add.image(0, 0, 'ocean').setOrigin(0).setDepth(0.2);
    this.g = s.add.graphics().setDepth(1.6);
    s.localOnly.add(this.image).add(this.g);
  }

  dirty(x: number, y: number): void {
    this.field?.dirty(x, y);
    this.frame = -1;
  }

  destroy(): void {
    this.image.destroy();
    this.g.destroy();
    this.s.textures.remove('ocean');
  }

  update(still: boolean): void {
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
    const moved = Math.abs(x * TILE - this.image.x) >= TILE * 2 || Math.abs(y * TILE - this.image.y) >= TILE * 2;
    if (!moved && this.frame === frame) return;
    // Keep the current arrows and fish at 10 Hz. Upload the slower surf every other beat,
    // or immediately when the camera moves beyond the margin or the tide changes.
    const surf = Math.floor(frame / 2);
    if (moved || surf !== Math.floor(this.frame / 2)) {
      this.field ??= new OceanField(this.w.tiles, this.w.w, this.w.def);
      this.field.paint(new Uint32Array(this.pixels.data.buffer), width, x, y, surf * 2);
      this.tex.context.putImageData(this.pixels, 0, 0);
      this.tex.refresh();
      this.image.setPosition(x * TILE, y * TILE);
    }
    this.frame = frame;
    this.g.clear();
    this.life(x, y, frame);
    this.streams(frame);
    this.spirals(frame);
    this.sandbar(frame);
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

  /** Lines of bubbles bend along the two flows. Gold chevrons point into the race. */
  private streams(frame: number): void {
    const g = this.g, race = this.coast.race;
    const length = (race.ys.length - 1) * TILE;
    for (let row = -4; row <= 4; row++) {
      const forward = Math.abs(row * 11) < RACE_RADIUS;
      const side = forward ? 1 : -1;
      const colour = forward ? 0xffe18a : 0x8adfff;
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
            const size = forward ? 5 : 3;
            const ux = side / Math.hypot(1, slope), uy = ux * slope;
            for (const shadow of [1, 0]) {
              g.fillStyle(shadow ? 0x164668 : colour, shadow ? 0.8 : 1);
              for (let n = -size; n <= size; n++) {
                const dx = Math.round(-Math.abs(n) * ux - n * uy);
                const dy = Math.round(-Math.abs(n) * uy + n * ux);
                g.fillRect(x + dx, y + dy + shadow, 2, 2);
              }
            }
          } else if (hash(pos, row, 588) < 0.48) {
            g.fillStyle(colour, 0.64 - lag * 0.02).fillRect(x, y, 2, 1);
          }
        }
      }
    }
  }

  private spirals(frame: number): void {
    const g = this.g;
    for (const pair of this.coast.pools) for (const i of pair) {
      const px = mid(i % this.w.w), py = mid(Math.floor(i / this.w.w));
      g.fillStyle(0x10264d, 0.85).fillEllipse(px, py, 16, 10);
      for (let k = 0; k < 48; k++) {
        const a = k * 0.28 - frame * 0.17;
        const r = 1 + k * 0.21;
        g.fillStyle(k < 26 ? 0x6ee9f5 : 0xe3ffff, 0.92)
          .fillRect(px + Math.round(Math.cos(a) * r), py + Math.round(Math.sin(a) * r * 0.62), 2, 1);
      }
    }
  }

  private sandbar(frame: number): void {
    const high = this.w.tiles[this.coast.bar[0]] === T.Swell;
    for (const i of this.coast.bar) {
      const px = mid(i % this.w.w), py = mid(Math.floor(i / this.w.w));
      // Foam traces the drowned path even at high water. Shell prints pick out the crossing on the ebb.
      if (high) {
        for (let n = 0; n < 7; n++) {
          const y = py + Math.floor(hash(i, n, 82) * 14) - 7;
          const x = px + (frame + Math.floor(hash(n, i, 81) * 14)) % 14 - 7;
          this.g.fillStyle(0xc3ffff, 0.57).fillRect(x, y, 4, 1);
        }
      } else {
        this.g.fillStyle(0xffda96, 0.9).fillRect(px - 2, py, 4, 2).fillRect(px - 1, py + 2, 2, 1);
        this.g.fillStyle(0xfff3d1).fillRect(px - 1, py, 2, 1);
      }
    }
  }
}
