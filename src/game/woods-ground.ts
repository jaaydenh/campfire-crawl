import type Phaser from 'phaser';
import { Terrain } from '../art/woods/terrain';
import { TILE } from '../types';
import type { GameScene } from './scene';
import type { WoodsTree } from './woods-tree';

const SPAN = 16;
const SIZE = SPAN * TILE;
type Patch = { texture: Phaser.Textures.CanvasTexture; image: Phaser.GameObjects.Image; dirty: boolean };

/** The painter works in world coordinates. Cache only the stretches that have
 * come into view, and repaint locally when a secret opens or a slab slides. */
export class WoodsGround {
  private terrain: Terrain;
  private patches = new Map<string, Patch>();

  constructor(private scene: GameScene, private trees: WoodsTree[]) {
    this.terrain = new Terrain(scene.world, key => scene.textures.get(key).getSourceImage() as HTMLImageElement);
  }

  invalidate(x: number, y: number): void {
    for (const patch of this.patches.values()) {
      const dx = x - patch.image.x / TILE, dy = y - patch.image.y / TILE;
      if (dx >= -3 && dy >= -3 && dx < SPAN + 3 && dy < SPAN + 3) patch.dirty = true;
    }
  }

  update(view: Phaser.Geom.Rectangle): void {
    const s = this.scene;
    const x0 = Math.max(0, Math.floor((view.x - TILE) / SIZE));
    const y0 = Math.max(0, Math.floor((view.y - TILE) / SIZE));
    for (let row = y0; row * SIZE < Math.min(view.bottom + TILE, s.world.h * TILE); row++) {
      for (let col = x0; col * SIZE < Math.min(view.right + TILE, s.world.w * TILE); col++) {
        const key = 'woods-ground-' + col + '-' + row;
        let patch = this.patches.get(key);
        const x = col * SIZE, y = row * SIZE;
        if (!patch) {
          const texture = s.textures.createCanvas(key, SIZE, SIZE)!;
          const image = s.add.image(x, y, key).setOrigin(0).setDepth(0.2);
          s.localOnly.add(image);
          patch = { texture, image, dirty: true };
          this.patches.set(key, patch);
        }
        if (!patch.dirty) continue;
        const c = patch.texture.context;
        this.terrain.paint(c, col * SPAN, row * SPAN);
        c.save();
        c.translate(-x, -y);
        for (const tree of this.trees) tree.paintShade(c);
        c.restore();
        patch.texture.refresh();
        patch.dirty = false;
      }
    }
  }

  destroy(): void {
    for (const { image, texture } of this.patches.values()) {
      image.destroy();
      this.scene.textures.remove(texture.key);
    }
    this.patches.clear();
  }
}
