// Entry point for the code-authored pixel art.
//   buildArtPixels()   pure RGBA data for every sheet in the manifest (runs in Node)
//   buildArtCanvases() the same, as canvases ready to hand to Phaser

import { SHEETS, sheetCols, type ArtPixels, type SheetKey, type SheetPixels } from './manifest';
import { type Img, artWarnings, blank, outline, over, toSheet } from './draw';
import { buildShade } from './edges';
import { buildBoughs, buildCanopy, buildDetail, buildMirror, buildTiles } from './tiles';
import { bearFrames } from './bear';
import { buildObjects } from './objects';
import { buildWoodsObjects } from './woods/objects';
import { buildWoodsCombat, woodsSweep } from './woods/combat';
import { buildFx, buildSwing } from './fx';
import { buildIcons } from './icons';
import { buildGraveMonsters, buildSexton } from './graves';
import { buildMireMonsters, buildPriest } from './mire';
import { buildStormMonsters, buildWarden } from './storm';
import { buildBell, buildSeaMonsters, buildSkiff } from './sea';
import { buildGlassMonsters, buildRegent } from './glass';
import { buildChief, buildDigits, buildHero, buildMonsters, buildNpcs } from './sprites';

export { artWarnings };

export function buildArtFrames(): Record<SheetKey, Img[]> {
  const monsters = buildMonsters();
  const heroes = [0, 1, 2, 3, 4].map(buildHero);
  const objects = buildObjects();
  const icons = buildIcons();
  const fx = buildFx();
  return {
    ...buildMireMonsters(),
    priest: buildPriest(),
    ...buildGraveMonsters(),
    sexton: buildSexton(),
    ...buildStormMonsters(),
    warden: buildWarden(),
    ...buildSeaMonsters(),
    skiff: buildSkiff(),
    bell: buildBell(),
    ...buildGlassMonsters(),
    regent: buildRegent(),
    tiles: buildTiles(),
    detail: buildDetail(),
    canopy: buildCanopy(),
    mirror: buildMirror(),
    boughs: buildBoughs(),
    shade: buildShade(),
    objects,
    woodsObjects: buildWoodsObjects(objects),
    fx,
    icons,
    ...buildWoodsCombat(icons, fx),
    swing: buildSwing(),
    woodsSwing: buildSwing(woodsSweep),
    heroRim: heroes.flat().map((hero) => {
      // Only the edge goes over other sprites. Leave the hero's status colours visible inside.
      const body = over(blank(18, 18), hero, 1, 1);
      const rim = outline(body, 'w');
      body.px.forEach((c, i) => { if (c !== '.') rim.px[i] = '.'; });
      return rim;
    }),
    hero0: heroes[0],
    hero1: heroes[1],
    hero2: heroes[2],
    hero3: heroes[3],
    hero4: heroes[4],
    ...monsters,
    bear: bearFrames(),
    chief: buildChief(),
    npc: buildNpcs(),
    digits: buildDigits(),
  };
}

export function buildArtPixels(): ArtPixels {
  artWarnings.length = 0;
  const frames = buildArtFrames();
  const out = {} as Record<SheetKey, SheetPixels>;
  for (const key of Object.keys(SHEETS) as SheetKey[]) {
    const def = SHEETS[key];
    out[key] = toSheet(key, frames[key], def.w, def.h, def.frames, sheetCols(key));
  }
  return out;
}

export function buildArtCanvases(): Record<SheetKey, HTMLCanvasElement> {
  const pixels = buildArtPixels();
  const out = {} as Record<SheetKey, HTMLCanvasElement>;
  for (const key of Object.keys(SHEETS) as SheetKey[]) {
    const sheet = pixels[key];
    const canvas = document.createElement('canvas');
    canvas.width = sheet.width;
    canvas.height = sheet.height;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error(`2D canvas context unavailable for sheet "${key}"`);
    const image = ctx.createImageData(sheet.width, sheet.height);
    image.data.set(sheet.data);
    ctx.putImageData(image, 0, 0);
    out[key] = canvas;
  }
  return out;
}
