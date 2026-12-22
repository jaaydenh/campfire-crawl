// Route clues are local scenery. Only the run seed and the existing object states
// are shared. A guest may follow the bird while the host walks straight past.
import type Phaser from 'phaser';
import { F } from '../art/manifest';
import { seeded } from '../rng';
import { TILE } from '../types';
import type { GameScene } from './scene';
import type { Obj, World } from './world';

type Point = [number, number];
type Image = Phaser.GameObjects.Image;
const mid = (t: number) => Math.round((t + 0.5) * TILE);
const JAY: Point[] = [[26, 51], [27, 53], [27, 56], [27, 58], [28, 60]];
const FROG: Point[] = [[90, 18], [90, 16], [90, 14], [92, 12], [94, 12]];
const MARCH: Point[] = [[120, 24], [122, 24], [132, 17], [144, 13], [149, 12]];
const CHALK = 0xfff5d3;
const TEAL = 0x89ede2;

export class RouteDetails {
  private ground: Phaser.GameObjects.Graphics;
  private detail: Phaser.GameObjects.Graphics;
  private guide?: Image;
  private step = 0;
  private hop = 0;
  private arrived = 0;
  private march = 0;
  private portrait: Image[] = [];
  private fires: Obj[] = [];
  private valves: Obj[] = [];
  private levels = new Map<string, boolean>();
  private ripple = new Map<string, number>();

  constructor(private scene: GameScene, private world: World, seed: number) {
    this.ground = scene.add.graphics().setDepth(3);
    // Above tall props in the bottom rows of the map, below the canopy and attack warnings.
    this.detail = scene.add.graphics().setDepth(39);
    scene.localOnly.add(this.ground).add(this.detail);
    const id = world.def.id;
    if ((id === 'map1' || id === 'map2') && seeded(seed, 'guide:' + id).chance(0.65)) {
      this.guide = scene.add.image(0, 0, 'fx', F.Bird0).setOrigin(0.5, 0.7).setVisible(false).setDepth(14);
      if (id === 'map2') this.guide.setTintFill(0xc3ffe9).setAlpha(0.85);
      scene.localOnly.add(this.guide);
    }
    if (id === 'map2') {
      this.fires = world.ofPuzzle('fires', 'brazier');
      this.valves = world.objs.filter(o => o.def.type === 'valve');
      for (const v of this.valves) this.levels.set(v.def.channel!, v.on);
      for (let i = 0; i < 4; i++) {
        const strip = scene.add.image(mid(60), mid(105), 'priest', 0).setFlipY(true).setTint(TEAL)
          .setCrop(i * 8, 0, 8, 32).setDepth(2.9).setVisible(false);
        this.portrait.push(strip);
        scene.localOnly.add(strip);
      }
    }
  }

  destroy(): void {
    this.ground.destroy();
    this.detail.destroy();
    this.guide?.destroy();
    for (const strip of this.portrait) strip.destroy();
  }

  private seen(x: number, y: number): boolean {
    return !!this.world.visible[this.world.idx(Math.round(x), Math.round(y))];
  }

  private near(x: number, y: number, tiles: number): boolean {
    const eye = this.scene.eye;
    return !!eye && Math.hypot(eye.x - mid(x), eye.y - mid(y)) < TILE * tiles;
  }

  update(dt: number, still: boolean): void {
    this.ground.clear();
    this.detail.clear();
    const id = this.world.def.id;
    if (id === 'map1') this.woods();
    if (id === 'map2') this.mire(dt, still);
    if (id === 'map3') this.graves(dt, still);
    if (this.guide) this.follow(dt, still, id === 'map1');
  }

  private woods(): void {
    const g = this.detail;
    if (this.seen(114, 21)) {
      const x = mid(114), y = mid(21);
      g.fillStyle(0x281827).fillRect(x - 3, y - 5, 6, 10);
      g.fillStyle(0x78412d).fillRect(x - 2, y - 4, 4, 8);
      g.fillStyle(0xc38e56).fillRect(x - 2, y - 4, 4, 1).fillRect(x - 2, y - 3, 1, 4);
      g.fillStyle(CHALK).fillRect(x, y - 3, 1, 4).fillRect(x, y, 3, 1);
    }
    if (this.seen(111, 17)) {
      const x = mid(111), y = mid(17);
      g.fillStyle(0x48232b).fillRect(x - 6, y - 4, 12, 2).fillRect(x - 4, y - 7, 2, 4);
      g.fillStyle(0xc38e56).fillRect(x - 5, y - 4, 9, 1).fillRect(x - 4, y - 7, 1, 3);
    }
    for (const [x, y] of [[114, 21], [112, 19], [111, 17], [112, 14], [115, 11]]) {
      if (!this.seen(x, y)) continue;
      const px = mid(x) + 2, py = mid(y) - 3;
      const side = y % 2 ? -1 : 1;
      // A bent cord with two frayed ends, tied at the hook and chest.
      for (let i = 0; i < 7; i++) {
        const sx = px + Math.round(Math.sin(i * 0.8) * 1.5) * side;
        g.fillStyle(0x551b28).fillRect(sx - 1, py + i, 3, 2);
        g.fillStyle(i === 1 ? 0xffb184 : 0xff493e).fillRect(sx, py + i, 2, 1);
      }
      g.fillStyle(0xff6453).fillRect(px - 3 * side, py + 7, 1, 2);
    }
    for (const [x, y] of [[119, 40], [121, 40], [9, 76], [19, 76], [9, 86], [19, 86]]) {
      if (!this.seen(x, y)) continue;
      for (const h of [-3, 1]) for (let i = -2; i <= 2; i++) {
        const px = mid(x) + i * 2, py = mid(y) + h - i;
        g.fillStyle(0x211835).fillRect(px, py, 3, 2).fillStyle(0xb1a7bc).fillRect(px, py + 2, 2, 1);
      }
    }
  }

  /** Each hop waits for the viewer. On reduced motion the guide simply changes perches. */
  private follow(dt: number, still: boolean, bird: boolean): void {
    const path = bird ? JAY : FROG;
    const sprite = this.guide!;
    const [x, y] = path[this.step];
    const next = path[this.step + 1];
    const last = !next;
    if (last) this.arrived += dt;
    else if (this.hop || (this.near(x, y, 2.4) && this.seen(x, y))) this.hop += dt;
    const t = still ? 0 : Math.min(1, this.hop / 410);
    const px = next ? x + (next[0] - x) * t : x;
    const py = next ? y + (next[1] - y) * t : y;
    const peck = !still && this.scene.clock % 1300 < 280;
    const frame = bird ? (t ? F.BirdFly0 : peck ? F.Bird1 : F.Bird0) : t ? F.FrogHop : F.Frog0;
    sprite.setFrame(frame).setPosition(mid(px), mid(py) - Math.round(5 * Math.sin(t * Math.PI)))
      .setVisible(this.seen(px, py) && (!last || bird));
    if (next && (t >= 1 || (still && this.hop > 0))) {
      this.step++;
      this.hop = 0;
    }
    if (bird && this.seen(28, 60)) {
      // A low cut stump under the jay, with the red thread still visible above it.
      const x = mid(28), y = mid(60);
      this.ground.fillStyle(0x372028).fillRect(x - 5, y + 1, 10, 4).fillRect(x - 4, y, 8, 6)
        .fillStyle(0x85472e).fillRect(x - 4, y + 1, 8, 3).fillRect(x - 3, y + 4, 2, 1).fillRect(x + 1, y + 4, 1, 1)
        .fillStyle(0xd5a368).fillRect(x - 4, y + 1, 8, 1).fillRect(x - 3, y + 2, 6, 1)
        .fillStyle(0x835632).fillRect(x - 1, y + 1, 2, 1).fillRect(x, y + 3, 1, 2)
        .fillStyle(0xffdd94).fillRect(x - 3, y + 1, 2, 1);
      if (last && this.world.objAt(29, 61, 'chest')?.open) {
        this.detail.fillStyle(0xff6453).fillRect(x + 3, y - 3, 4, 1).fillRect(x + 6, y - 2, 1, 4);
      }
    }
    if (!bird && last && this.arrived < 5000 && this.seen(94, 12) && this.seen(95, 12)) this.ferry(still);
  }

  /** An upside-down hull, pole and lantern broken into strips on the dark water. */
  private ferry(still: boolean): void {
    const g = this.ground;
    const fade = Math.min(1, this.arrived / 400, (5000 - this.arrived) / 800);
    if (still) {
      g.fillStyle(TEAL, 0.65 * fade).fillRect(mid(94) - 4, mid(12), 23, 1).fillRect(mid(94) + 1, mid(12) + 3, 14, 1);
      return;
    }
    for (let i = 0; i < 15; i++) {
      const shift = Math.round(1.5 * Math.sin(this.arrived / 260 + i));
      const x = mid(94) + 6 + shift, y = mid(12) - 4 + i;
      const hull = i < 5;
      const width = hull ? 6 + i * 2 : i < 10 ? 3 : 2;
      g.fillStyle(i === 4 ? CHALK : TEAL, fade * (i % 3 ? 0.75 : 0.4));
      g.fillRect(x - width - (hull ? 0 : 4), y, width * 2, 1);
      if (i > 4) g.fillRect(x + 4 + Math.floor(i / 3), y, 1, 1);
      if (i > 7 && i < 12) g.fillStyle(0xffd88f, fade).fillRect(x + 3, y, 3, 1);
    }
    g.fillStyle(TEAL, 0.45 * fade).fillRect(mid(94) - 5, mid(12) - 6, 19, 1);
  }

  private wave(tx: number, ty: number, double: boolean): void {
    if (!this.seen(tx, ty)) return;
    const x = mid(tx) - 5, y = mid(ty) + 3;
    this.detail.fillStyle(0x152939, 0.92).fillRect(x - 1, y - 1, 12, double ? 7 : 4);
    for (let j = 0; j <= Number(double); j++) for (let i = 0; i < 5; i++) {
      this.detail.fillStyle(CHALK).fillRect(x + 2 * i, y + j * 3 + i % 2, 2, 1);
    }
  }

  private mire(dt: number, still: boolean): void {
    for (const [x, y] of [[131, 28], [146, 27], [157, 13]]) {
      if (this.seen(x, y)) this.detail.fillStyle(CHALK).fillRect(mid(x) - 5, mid(y) + 3, 11, 1);
    }
    // A trail of shells runs uphill to the witch-doctor’s hut.
    for (const [x, y] of [[143, 24], [145, 22], [147, 20], [150, 17], [152, 15]]) {
      if (this.seen(x, y)) this.ground.fillStyle(CHALK).fillRect(mid(x), mid(y), 3, 2).fillRect(mid(x) + 1, mid(y) - 1, 1, 1);
    }
    for (const v of this.valves) {
      const ch = v.def.channel!;
      if (ch !== 'court') this.wave(v.x, v.y, ch === 'weir');
      if (this.levels.get(ch) !== v.on) {
        this.levels.set(ch, v.on);
        this.ripple.set(ch, 0);
      }
    }
    for (const [x, y] of [[86, 78], [83, 87], [76, 80], [73, 81]]) this.wave(x, y, false);
    for (const [x, y] of [[90, 74], [89, 71], [67, 80], [64, 81]]) this.wave(x, y, true);
    for (const [ch, elapsed] of this.ripple) {
      if (elapsed > 700) { this.ripple.delete(ch); continue; }
      this.ripple.set(ch, elapsed + dt);
      const water = this.world.def.water[ch];
      for (const group of [water.flood, water.float]) {
        group.forEach((i, n) => {
          if (!this.world.visible[i]) return;
          const t = still ? 0.5 : (elapsed - 350 * n / group.length) / 350;
          if (t < 0 || t > 1) return;
          this.ground.fillStyle(TEAL, 0.8 * (1 - t)).fillRect((i % this.world.w) * TILE, Math.floor(i / this.world.w) * TILE + Math.floor(t * 14), TILE, 2);
        });
      }
    }
    const count = this.fires.filter(o => o.lit).length;
    this.portrait.forEach((strip, i) => {
      const show = i < count && this.seen(59.25 + i / 2, 105);
      strip.setVisible(show);
      if (!show) return;
      strip.setFrame(count === 4 ? 2 : 0).setAlpha(count === 4 ? 0.64 : 0.43);
      strip.x = mid(60) + (still ? 0 : Math.round(Math.sin(this.scene.clock / 310 + i)));
    });
  }

  private graves(dt: number, still: boolean): void {
    const g = this.detail;
    const lamp = this.world.objAt(86, 99, 'lamp');
    if (lamp?.lit && this.world.objAt(97, 97, 'gate')?.open) {
      for (const x of [82, 86, 90]) if (this.seen(x, 91)) {
        g.fillStyle(0xb9efff).fillRect(mid(x) - 3, mid(91), 7, 1).fillRect(mid(x) - 1, mid(91) - 2, 2, 5);
      }
    }
    // Keep the lantern just ahead of the party. It waits at a bend if they stop.
    const leg = Math.min(MARCH.length - 2, Math.floor(this.march));
    const [ax, ay] = MARCH[leg], [bx, by] = MARCH[leg + 1];
    const d = Math.hypot(bx - ax, by - ay);
    const ux = (bx - ax) / d, uy = (by - ay) / d;
    const x = ax + ux * d * (this.march - leg), y = ay + uy * d * (this.march - leg);
    if (!still && this.near(x, y, 3.2) && this.seen(x, y)) this.march = Math.min(MARCH.length - 1, this.march + dt * 0.005 / d);
    const lit = still ? this.near(127, 19, 3) : Math.hypot(x - 127, y - 19) < 3;
    if (this.seen(127, 19)) {
      const cx = mid(127), cy = mid(19);
      g.fillStyle(0x938eaa).fillRect(cx - 6, cy + 6, 13, 2).fillRect(cx - 4, cy - 7, 9, 13);
      g.fillStyle(lit ? 0xe4ddcb : 0x302744).fillRect(cx - 2, cy - 6, 5, 4)
        .fillRect(cx - 3, cy - 2, 7, 5).fillRect(cx - 4, cy + 3, 9, 3);
      g.fillStyle(0x17172c).fillRect(cx - 1, cy - 5, 3, 2);
    }
    if (this.march >= MARCH.length - 1) return;
    for (let i = 0; i < 3; i++) {
      const px = still ? 122 + 3 * i : x - ux * i * 0.85;
      const py = still ? 24 - 2 * i : y - uy * i * 0.85;
      if (!this.seen(px, py)) continue;
      const cx = mid(px), cy = mid(py) - (still ? 0 : Math.round(Math.sin(this.scene.clock / 340 + i)));
      if (!still) {
        g.fillStyle(0xbddcff, 0.48).fillRect(cx - 2, cy - 9, 5, 5).fillRect(cx - 3, cy - 4, 7, 6)
          .fillRect(cx - 4, cy + 2, 3, 2).fillRect(cx + 2, cy + 2, 2, 2);
        g.fillStyle(0x394168, 0.8).fillRect(cx - 1, cy - 7, 3, 2);
      }
      g.fillStyle(0xffedaf, 0.3).fillCircle(cx + 4, cy - 2, 4).fillStyle(CHALK).fillRect(cx + 3, cy - 4, 3, 4);
    }
  }
}
