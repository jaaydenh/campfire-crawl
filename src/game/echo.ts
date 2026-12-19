import { G, run } from '../core';
import { TILE } from '../types';
import type { Hero } from './ents';
import type { GameScene } from './scene';

// A local memory, separate from progress and from remote players' snapshots.
type Step = [number, number, number, number, number];
const key = (slot: number, map: string, fire: number) => `campfire-crawl.echo.${slot}.${map}.${fire}`;
export function clearEchoes(slot: number): void {
  const prefix = `campfire-crawl.echo.${slot}.`;
  for (let i = localStorage.length - 1; i >= 0; --i) {
    const k = localStorage.key(i);
    if (k?.startsWith(prefix)) localStorage.removeItem(k);
  }
}

export class Echo {
  private path: Step[] = [];
  private past: Step[] = [];
  private time = 0;
  private index = 0;
  private spacing = 100;
  private image?: Hero['spr'];
  private readonly id = key(G.slot, run().mapId, run().checkpoint);
  private readonly save = G.save!.created;
  private readonly seed = run().seed;

  constructor(private scene: GameScene) {
    try {
      const record = JSON.parse(localStorage.getItem(this.id) ?? 'null');
      if (record?.save !== this.save) return;
      const path = record.seed === this.seed ? record.previous : record.path;
      if (!Array.isArray(path) || path.length > 1200 || !path.every(p => Array.isArray(p)
        && p.length === 5 && p.every(Number.isFinite) && Number.isInteger(p[3]) && p[3] >= 0 && p[3] < 24)) return;
      this.past = path;
    } catch { /* Storage is optional. */ }
  }

  update(h: Hero, dt: number, still: boolean): void {
    // A partner may still lift this hero. Pause the trail until control returns.
    if (h.dead) {
      this.image?.setVisible(false);
      return;
    }
    this.time += dt;
    if (!this.path.length || this.time - this.path.at(-1)![0] >= this.spacing) {
      this.path.push([Math.round(this.time), Math.round(h.x), Math.round(h.y), Number(h.spr.frame.name), Number(h.spr.flipX)]);
      if (this.path.length >= 1200) {
        this.path = this.path.filter((_, i) => i % 2 === 0);
        this.spacing *= 2;
      }
    }
    const w = this.scene.world;
    // Start slightly ahead, fade before the final step, never draw through fog.
    const t = this.time + 360;
    while (this.past[this.index + 1]?.[0] <= t) this.index++;
    const a = this.past[this.index], b = this.past[this.index + 1];
    this.image?.setVisible(false);
    if (still || !b || !a) return;
    const f = Math.max(0, (t - a[0]) / Math.max(1, b[0] - a[0]));
    const x = Math.round(a[1] + f * (b[1] - a[1])), y = Math.round(a[2] + f * (b[2] - a[2]));
    if (x < 0 || y < 0 || x >= w.w * TILE || y >= w.h * TILE || !w.visible[w.idx(Math.floor(x / TILE), Math.floor(y / TILE))]) return;
    if (!this.image) {
      this.image = this.scene.add.image(x, y, 'hero0').setDepth(9).setOrigin(h.spr.originX, h.spr.originY).setTintFill(0xa2efff);
      this.scene.localOnly.add(this.image);
    }
    const left = this.past.at(-1)![0] - t;
    this.image.setPosition(x, y).setFrame(a[3]).setFlipX(!!a[4]).setAlpha(0.32 * Math.min(1, left / 650)).setVisible(true);
  }

  finish(): void {
    this.image?.destroy();
    if (this.path.length < 8) return;
    try {
      localStorage.setItem(this.id, JSON.stringify({ save: this.save, seed: this.seed, path: this.path, previous: this.past }));
    } catch { /* Never block a checkpoint or defeat on browser storage. */ }
  }
}
