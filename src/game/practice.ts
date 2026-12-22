import { MapBuilder, type MapDef } from '../world/mapdef';
import type { GameScene } from './scene';
import type { Mon } from './ents';

export function clearing(def: MapDef): MapDef {
  const zone = def.id === 'map2' ? 'swamp' : def.id === 'map3' ? 'graveyard' : def.id === 'map4' ? 'pass' : def.id === 'bell' ? 'shore' : def.id === 'map5' ? 'waste' : 'forest';
  const b = new MapBuilder(def.w, def.h, () => zone, 517);
  b.rect(12, 15, 28, 25);
  b.rect(14, 14, 26, 26);
  b.obj('campfire', 15, 20, { index: 0 });
  return { ...def, coast: undefined, name: 'Practice clearing', tiles: b.tiles, water: {}, objects: b.objects,
    checkpoints: [{ x: 19, y: 20 }], spawns: [], secrets: [], sectionNames: ['Practice clearing'] };
}

export function dummy(scene: GameScene, m: Mon): void {
  if (!scene.textures.exists('practice-post')) {
    const g = scene.add.graphics();
    g.fillStyle(0x422617).fillRect(6, 1, 5, 15).fillRect(0, 6, 16, 4);
    g.fillStyle(0xb57840).fillRect(7, 2, 3, 13).fillRect(1, 7, 14, 2);
    g.fillStyle(0xf7cd72).fillRect(4, 0, 8, 6).fillRect(3, 1, 10, 2);
    g.fillStyle(0x432416).fillRect(5, 3, 2, 1).fillRect(9, 3, 2, 1);
    g.fillStyle(0xb5322e).fillCircle(8, 9, 4);
    g.fillStyle(0xffe8ae).fillCircle(8, 9, 2);
    g.generateTexture('practice-post', 16, 16);
    g.destroy();
  }
  m.def = { ...m.def, name: 'Training dummy', speed: 0, dmg: 1 };
  m.hp = m.maxHp = 10000;
  m.doze = false;
  m.alerted = true;
  m.state = 'chase';
  m.spr.setTexture('practice-post');
}
