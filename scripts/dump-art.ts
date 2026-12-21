// Dumps every art sheet to scripts/out/*.png for eyeballing.
//   npx tsx scripts/dump-art.ts
//
//   <sheet>.png            the sheet strip, 8x nearest-neighbour
//   seams.png              every terrain tile as a 6x6 patch (2x)
//   seams_a.png / _b / _c  the same patches, larger (4x): map 1, map 2, map 3
//   scene.png              grass / trees / cave tiles mixed, with sprites on top and treetops over them
//   scene3.png             the same for map 3: graveyard and crypt, with its objects, monsters and effects
//   view_<map>_<n>.png     the real map round checkpoint n, and after the last checkpoint round the boss, dressed
//                          as the game dresses it (no objects or monsters)
//   contact_<sheet>.png    frames wrapped onto rows, shown over grass and cave floor (map 3's monsters: sod and crypt paving)
//   contact_graves.png     map 3's objects, effects, icons and NPCs, over sod and crypt paving
//   camp_<place>.png       the camp scene at a campfire (4x), one for each kind of place, with a party of four, the merchant and the cat
//   camp_heroes.png        every hero as the camp draws them (4x): from the front and turned to the fire, eyes open and shut, and their portrait
//   atlas_<save>.png       the camp's world map (2x) as three saves know it: a new one, one three maps in, and
//                          one with every place on the sheet. `npx tsx scripts/dump-art.ts atlas` writes only these

import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { deflateSync } from 'node:zlib';
import { artWarnings, buildArtPixels } from '../src/art/art';
import { OceanField } from '../src/art/ocean';
import { F, HERO, IC, O, SHEETS, T, sheetCols, type SheetKey, type SheetPixels } from '../src/art/manifest';
import { PALETTE, PALETTE_HEX } from '../src/art/palette';
import { getMap } from '../src/data/maps';
import { dressTile } from '../src/world/dress';
import { paintAtlas, type Shown } from '../src/art/worldmap';
import { PLACES, ROADS, atlasOf } from '../src/atlas';
import { newSave } from '../src/save';
import { type CampView, campHero, campPortrait } from '../src/art/camp';
import type { Img } from '../src/art/draw';
import { CAMP_H, CAMP_W, CampPainter, type Biome } from '../src/ui/campscene';
import { bonfire, fireGlow, warmFire } from '../src/ui/flame';

// ---------------------------------------------------------------- minimal PNG encoder

const CRC_TABLE = (() => {
  const t = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    t[n] = c >>> 0;
  }
  return t;
})();

function crc32(buf: Uint8Array): number {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) c = CRC_TABLE[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

function chunk(type: string, data: Uint8Array): Buffer {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length, 0);
  const body = Buffer.concat([Buffer.from(type, 'ascii'), Buffer.from(data)]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(body), 0);
  return Buffer.concat([len, body, crc]);
}

function encodePng(width: number, height: number, rgba: Uint8Array | Uint8ClampedArray): Buffer {
  const header = Buffer.alloc(13);
  header.writeUInt32BE(width, 0);
  header.writeUInt32BE(height, 4);
  header[8] = 8; // bit depth
  header[9] = 6; // RGBA
  const stride = width * 4;
  const raw = Buffer.alloc((stride + 1) * height);
  for (let y = 0; y < height; y++) {
    raw[y * (stride + 1)] = 0; // filter: none
    for (let i = 0; i < stride; i++) raw[y * (stride + 1) + 1 + i] = rgba[y * stride + i];
  }
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', header),
    chunk('IDAT', deflateSync(raw, { level: 9 })),
    chunk('IEND', new Uint8Array(0)),
  ]);
}

// ---------------------------------------------------------------- tiny RGBA surface

class Surface {
  readonly data: Uint8ClampedArray;
  constructor(
    readonly width: number,
    readonly height: number,
    fill: [number, number, number, number] = [0, 0, 0, 0],
  ) {
    this.data = new Uint8ClampedArray(width * height * 4);
    for (let i = 0; i < width * height; i++) this.data.set(fill, i * 4);
  }

  /** Copy one frame of a sheet to (dx, dy); transparent source pixels are skipped. `alpha` blends it in. */
  frame(sheet: SheetPixels, fw: number, index: number, dx: number, dy: number, alpha = 1): void {
    const cols = sheet.width / fw;
    const rows = Math.ceil(SHEET_FRAMES.get(sheet)! / cols);
    const fh = sheet.height / rows;
    const sx = (index % cols) * fw;
    const sy = Math.floor(index / cols) * fh;
    for (let y = 0; y < fh; y++) {
      for (let x = 0; x < fw; x++) {
        const s = ((sy + y) * sheet.width + sx + x) * 4;
        if (sheet.data[s + 3] === 0) continue;
        const tx = dx + x;
        const ty = dy + y;
        if (tx < 0 || ty < 0 || tx >= this.width || ty >= this.height) continue;
        const d = (ty * this.width + tx) * 4;
        for (let c = 0; c < 3; c++) this.data[d + c] = Math.round(this.data[d + c] * (1 - alpha) + sheet.data[s + c] * alpha);
        this.data[d + 3] = 255;
      }
    }
  }

  scaled(k: number): Surface {
    const out = new Surface(this.width * k, this.height * k);
    for (let y = 0; y < out.height; y++) {
      for (let x = 0; x < out.width; x++) {
        const s = (Math.floor(y / k) * this.width + Math.floor(x / k)) * 4;
        const d = (y * out.width + x) * 4;
        out.data[d] = this.data[s];
        out.data[d + 1] = this.data[s + 1];
        out.data[d + 2] = this.data[s + 2];
        out.data[d + 3] = this.data[s + 3];
      }
    }
    return out;
  }

  save(path: string, k = 1): void {
    const s = k === 1 ? this : this.scaled(k);
    writeFileSync(path, encodePng(s.width, s.height, s.data));
  }
}

function rng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// ---------------------------------------------------------------- main

const outDir = join(dirname(fileURLToPath(import.meta.url)), 'out');
mkdirSync(outDir, { recursive: true });

// 0. the world map, as three saves know it
{
  const dump = (name: string, shown?: Shown[]): void => {
    const save = newSave();
    if (name === 'mid') {
      save.mapsUnlocked = 4;
      for (const id of ['map1', 'map2', 'map3']) save.knowledge[id] = { secrets: [], prizes: [], shortcuts: [], bestCheckpoint: 0, clears: 1, tierClears: [1, id === 'map2' ? 1 : 0, 0] };
      save.runsPlayed = 5;
    }
    const { art } = atlasOf(save);
    if (shown) {
      // every place, so every road too: a new save's own list leaves out the roads to places it has not heard of
      const index = (id: string): number => PLACES.findIndex((p) => p.id === id);
      art.spots.forEach((s, i) => (s.shown = shown[i]));
      art.routes = ROADS.map((r) => ({ from: index(r.from), to: index(r.to), bend: r.bend, walked: true }));
    }
    const img = paintAtlas(art);
    const s = new Surface(img.width, img.height, [38, 26, 18, 255]);
    for (let i = 0; i < img.width * img.height; i++) if (img.data[i * 4 + 3]) s.data.set(img.data.subarray(i * 4, i * 4 + 4), i * 4);
    s.save(join(outDir, `atlas_${name}.png`), 2);
  };
  dump('new');
  dump('mid');
  dump('all', PLACES.map(() => 3));
  if (process.argv.includes('atlas')) process.exit(0);
}

const art = buildArtPixels();
const keys = Object.keys(SHEETS) as SheetKey[];
/** How many frames each sheet holds, to find its rows. */
const SHEET_FRAMES = new Map<SheetPixels, number>(keys.map((k) => [art[k], SHEETS[k].frames]));
const BACKDROP: [number, number, number, number] = [24, 24, 28, 255];

// 1. raw strips, 8x
for (const key of keys) {
  const sheet = art[key];
  const s = new Surface(sheet.width, sheet.height);
  s.data.set(sheet.data);
  s.save(join(outDir, `${key}.png`), 8);
}

// 2. seams: each terrain tile as a 6x6 patch
function seams(tileIds: number[], perRow: number): Surface {
  const cell = 96 + 4;
  const rows = Math.ceil(tileIds.length / perRow);
  const s = new Surface(perRow * cell + 4, rows * cell + 4, BACKDROP);
  tileIds.forEach((id, i) => {
    const ox = 4 + (i % perRow) * cell;
    const oy = 4 + Math.floor(i / perRow) * cell;
    for (let ty = 0; ty < 6; ty++) for (let tx = 0; tx < 6; tx++) s.frame(art.tiles, 16, id, ox + tx * 16, oy + ty * 16);
  });
  return s;
}
const allTiles = Array.from({ length: T.COUNT }, (_, i) => i);
seams(allTiles, 7).save(join(outDir, 'seams.png'), 2);
seams(allTiles.slice(0, T.Mud), 4).save(join(outDir, 'seams_a.png'), 4);
seams(allTiles.slice(T.Mud, T.Sod), 4).save(join(outDir, 'seams_b.png'), 4);
seams(allTiles.slice(T.Sod), 4).save(join(outDir, 'seams_c.png'), 4);

/** Draws one tile of ground with the scenery that lies on it. */
function ground(s: Surface, tile: number, d: ReturnType<typeof dressTile>, px: number, py: number): void {
  s.frame(art.tiles, 16, tile, px, py);
  details(s, d, px, py);
}

function details(s: Surface, d: ReturnType<typeof dressTile>, px: number, py: number): void {
  if (d.under >= 0) s.frame(art.detail, 16, d.under, px, py);
  if (d.over >= 0) s.frame(art.detail, 16, d.over, px, py);
  if (d.shade >= 0) s.frame(art.shade, 16, d.shade, px, py, 0.36);
}

// 3. scene: forest on the left, cave on the right
{
  const W = 22;
  const H = 12;
  const r = rng(4242);
  const map: number[][] = [];
  const grass = () => {
    const v = r();
    return v < 0.6 ? T.Grass : v < 0.85 ? T.Grass2 : T.Grass3;
  };
  const floor = () => {
    const v = r();
    return v < 0.65 ? T.CaveFloor : v < 0.83 ? T.CaveFloor2 : T.CaveFloor3;
  };
  for (let y = 0; y < H; y++) {
    map.push([]);
    for (let x = 0; x < W; x++) map[y].push(x < 11 ? grass() : T.CaveWall);
  }
  // forest edge: a solid mass of trees, plus a few loners
  for (let x = 0; x < 11; x++) {
    map[0][x] = r() < 0.6 ? T.Tree : T.Tree2;
    map[1][x] = r() < 0.6 ? T.Tree : T.Tree2;
    if (x < 5) map[2][x] = r() < 0.5 ? T.Tree : T.Tree2;
  }
  for (let y = 0; y < H; y++) map[y][0] = r() < 0.7 ? T.Tree : T.Tree2;
  map[5][4] = T.Tree;
  map[9][7] = T.Tree2;
  map[10][2] = T.Tree;
  map[4][8] = T.Bush;
  map[9][4] = T.Bush;
  map[5][2] = T.Rock;
  map[10][9] = T.Rock;
  for (let y = 3; y <= 4; y++) for (let x = 5; x <= 7; x++) map[y][x] = T.Water;
  for (let x = 1; x < 11; x++) map[7][x] = r() < 0.7 ? T.Dirt : T.Dirt2;
  // cave room
  for (let y = 3; y <= 10; y++) for (let x = 12; x <= 20; x++) map[y][x] = floor();
  map[7][11] = T.CaveFloor;
  for (let y = 5; y <= 6; y++) for (let x = 15; x <= 16; x++) map[y][x] = T.CaveWall; // pillar
  for (let x = 18; x <= 20; x++) {
    map[8][x] = T.PitEdge;
    map[9][x] = T.Pit;
    map[10][x] = T.Pit;
  }
  map[9][19] = T.Planks;
  map[8][19] = T.Planks;
  map[10][19] = T.Planks;
  map[4][20] = T.Rubble;
  // wall faces wherever floor lies directly below a wall
  for (let y = 0; y < H - 1; y++) {
    for (let x = 11; x < W; x++) {
      const below = map[y + 1][x];
      const isFloor = below === T.CaveFloor || below === T.CaveFloor2 || below === T.CaveFloor3 || below === T.Rubble;
      if (map[y][x] === T.CaveWall && isFloor) map[y][x] = T.CaveWallFace;
    }
  }
  map[2][14] = T.Cracked;

  const s = new Surface(W * 16, H * 16, [0, 0, 0, 255]);
  const at = (x: number, y: number): number => map[y]?.[x] ?? T.Void;
  const dressed = map.map((row, y) => row.map((_, x) => dressTile(at, x, y, false)));
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) ground(s, map[y][x], dressed[y][x], x * 16, y * 16);

  const put = (key: SheetKey, index: number, tx: number, ty: number) => {
    const def = SHEETS[key];
    s.frame(art[key], def.w, index, Math.round(tx * 16), Math.round(ty * 16));
  };
  // forest
  put('hero0', HERO.DOWN + HERO.WALK, 3, 7);
  put('hero1', HERO.SIDE + HERO.STAND, 4, 7);
  put('hero2', HERO.UP + HERO.WALK + 2, 5, 7);
  put('hero3', HERO.DOWN + HERO.WALK + 1, 6, 7);
  put('hero4', HERO.DOWN + HERO.WALK, 4, 8);
  put('hero4', HERO.SIDE + HERO.STAND, 5, 8);
  put('slime', 0, 8, 6);
  put('slime', 1, 9, 5);
  put('wolf', 0, 6, 9);
  put('wolf', 1, 8, 10);
  put('objects', O.Den, 9, 9);
  put('objects', O.Sign, 2, 6);
  put('objects', O.Stump, 3, 9);
  put('objects', O.CampfireOn0, 6, 6);
  put('objects', O.Tent, 9, 3);
  put('objects', O.Crate, 10, 4);
  put('objects', O.Barrel, 10, 5);
  put('npc', 0, 2, 4);
  put('npc', 1, 3, 4);
  put('fx', F.Heart, 5, 8);
  put('fx', F.Coin0, 6, 8);
  put('fx', F.KeyRed, 7, 8);
  put('fx', F.Arrow, 8, 8);
  put('fx', F.Slash0, 4.6, 7);
  // cave
  put('objects', O.Sconce, 13, 2);
  put('objects', O.SconceOdd, 17, 2);
  put('objects', O.DoorRed, 11, 7);
  put('objects', O.ChestClosed, 12, 3);
  put('objects', O.ChestOpen, 13, 3);
  put('objects', O.Pot, 14, 3);
  put('objects', O.PotBroken, 15, 3);
  put('objects', O.BrazierOn0, 16, 3);
  put('objects', O.Shrine, 17, 3);
  put('objects', O.Pedestal, 18, 3);
  put('objects', O.Block, 12, 5);
  put('objects', O.PlateUp, 13, 5);
  put('objects', O.LeverOff, 14, 5);
  put('objects', O.SpikesUp, 17, 5);
  put('objects', O.SpikesDown, 18, 5);
  put('objects', O.ArrowTrap, 19, 5);
  put('objects', O.Gate, 20, 6);
  put('objects', O.Nest, 12, 9);
  put('objects', O.Mushroom, 13, 10);
  put('objects', O.Bones, 14, 10);
  put('bandit', 0, 12, 7);
  put('archer', 0, 13, 7);
  put('bat', 0, 14, 8);
  put('bat', 1, 15, 8);
  put('spider', 0, 13, 9);
  put('spider', 1, 14, 9);
  put('chief', 0, 15.5, 8.6);
  put('hero0', HERO.SIDE + HERO.STAND, 17, 7);
  put('fx', F.Firebolt0, 18, 7);
  put('fx', F.Bomb1, 16, 7);
  put('fx', F.Explosion1, 19, 6);
  put('fx', F.KeyBlue, 20, 7);
  // whatever stands over the tile behind it goes over whoever is there
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (dressed[y][x].canopy >= 0) s.frame(art.canopy, 16, dressed[y][x].canopy, x * 16, y * 16);
  s.save(join(outDir, 'scene.png'), 4);
}

// 3b. scene3: map 3's graveyard on the left, its crypt on the right, with everything that lives there
{
  const W = 22;
  const H = 12;
  const r = rng(5353);
  const map: number[][] = [];
  const sod = () => {
    const v = r();
    return v < 0.6 ? T.Sod : v < 0.82 ? T.Sod2 : T.Sod3;
  };
  const floor = () => {
    const v = r();
    return v < 0.65 ? T.CryptFloor : v < 0.83 ? T.CryptFloor2 : T.CryptFloor3;
  };
  for (let y = 0; y < H; y++) {
    map.push([]);
    for (let x = 0; x < W; x++) map[y].push(x < 11 ? sod() : T.CryptWall);
  }
  // a yew hedge along the top and the west, a few bare trees standing alone
  for (let x = 0; x < 11; x++) {
    map[0][x] = r() < 0.75 ? T.YewTree : T.BareTree;
    map[1][x] = r() < 0.75 ? T.YewTree : T.BareTree;
  }
  for (let y = 0; y < H; y++) map[y][0] = T.YewTree;
  map[4][3] = T.BareTree;
  map[9][8] = T.BareTree;
  map[10][2] = T.YewTree;
  map[5][9] = T.YewTree;
  for (let x = 4; x <= 8; x++) map[3][x] = T.Fence;
  for (let x = 1; x < 11; x++) map[7][x] = r() < 0.7 ? T.Dirt : T.Dirt2;
  for (let y = 8; y < H; y++) map[y][5] = T.Dirt;
  // the crypt
  for (let y = 3; y <= 10; y++) for (let x = 12; x <= 20; x++) map[y][x] = floor();
  map[7][11] = T.CryptFloor;
  for (let y = 6; y <= 7; y++) for (let x = 15; x <= 16; x++) map[y][x] = T.CryptWall; // pillar
  map[4][20] = T.CryptRubble;
  for (let y = 0; y < H - 1; y++) {
    for (let x = 11; x < W; x++) {
      const below = map[y + 1][x];
      const isFloor = below === T.CryptFloor || below === T.CryptFloor2 || below === T.CryptFloor3 || below === T.CryptRubble;
      if (map[y][x] === T.CryptWall && isFloor) map[y][x] = T.CryptWallFace;
    }
  }
  map[2][18] = T.CryptCracked;

  const s = new Surface(W * 16, H * 16, [0, 0, 0, 255]);
  const at = (x: number, y: number): number => map[y]?.[x] ?? T.Void;
  const dressed = map.map((row, y) => row.map((_, x) => dressTile(at, x, y, false)));
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) ground(s, map[y][x], dressed[y][x], x * 16, y * 16);

  const put = (key: SheetKey, index: number, tx: number, ty: number) => {
    const def = SHEETS[key];
    s.frame(art[key], def.w, index, Math.round(tx * 16), Math.round(ty * 16));
  };
  // graveyard
  put('objects', O.Headstone, 2, 5);
  put('objects', O.Headstone2, 4, 5);
  put('objects', O.Cross, 6, 5);
  put('objects', O.Headstone, 8, 5);
  put('objects', O.Tomb, 2, 9);
  put('objects', O.Angel, 7, 4);
  put('objects', O.GraveGen, 3, 10);
  put('objects', O.LampOn0, 4, 6);
  put('objects', O.LampOff, 8, 6);
  put('objects', O.Skulls, 9, 10);
  put('fx', F.Mound0, 6, 9);
  put('fx', F.Mound1, 7, 10);
  put('fx', F.Hand, 6, 10);
  put('npc', 4, 2, 6);
  put('npc', 5, 3, 6);
  put('hero0', HERO.SIDE + HERO.STAND, 5, 7);
  put('skeleton', 0, 7, 7);
  put('skeleton', 2, 9, 7);
  put('ghoul', 0, 8, 8);
  put('gloom', 0, 1, 8);
  put('caller', 0, 10, 8);
  put('fx', F.CurseBolt, 9, 8);
  put('fx', F.Javelin, 6, 7);
  // crypt
  put('objects', O.CSconce, 13, 2);
  put('objects', O.CSconceOdd, 16, 2);
  put('objects', O.Urn, 12, 3);
  put('objects', O.LampOn1, 14, 3);
  put('objects', O.Tomb, 17, 3);
  put('objects', O.Skulls, 19, 3);
  put('objects', O.LampOff, 20, 10);
  put('fx', F.Mound0, 13, 9);
  put('fx', F.Soul, 18, 4);
  put('fx', F.Bone, 17, 7);
  put('skeleton', 1, 12, 5);
  put('boneknight', 0, 13, 5);
  put('boneknight', 2, 14, 5);
  put('ghoul', 1, 12, 7);
  put('rotghoul', 0, 13, 7);
  put('wraith', 0, 17, 5);
  put('banshee', 1, 18, 5);
  put('gloom', 1, 19, 5);
  put('caller', 1, 12, 9);
  put('prelate', 0, 14, 9);
  put('sexton', 0, 16, 8);
  put('sexton', 2, 18.4, 8);
  put('hero1', HERO.SIDE + HERO.STAND, 15, 9);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (dressed[y][x].canopy >= 0) s.frame(art.canopy, 16, dressed[y][x].canopy, x * 16, y * 16);
  s.save(join(outDir, 'scene3.png'), 4);
}

// 4. views: the real maps round each checkpoint
for (const id of ['map1', 'map2', 'map3', 'map4', 'map5', 'bell']) {
  const m = getMap(id, 1);
  const ocean = m.coast && new OceanField(m.tiles, m.w, m);
  const at = (x: number, y: number): number => (x < 0 || y < 0 || x >= m.w || y >= m.h ? T.Void : m.tiles[y * m.w + x]);
  const W = 32;
  const H = 22;
  const spots = [...m.checkpoints, { x: m.boss.x, y: m.boss.y }];
  spots.forEach((cp, n) => {
    const x0 = Math.max(0, Math.min(m.w - W, cp.x - W / 2));
    const y0 = Math.max(0, Math.min(m.h - H, cp.y - H / 2));
    const s = new Surface(W * 16, H * 16, [0, 0, 0, 255]);
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) s.frame(art.tiles, 16, at(x0 + x, y0 + y), x * 16, y * 16);
    // As in the game, the surf lies over the terrain and under the scenery.
    if (ocean) {
      const pixels = new Uint32Array(s.data.buffer);
      const surf = new Uint32Array(pixels.length);
      ocean.paint(surf, s.width, x0, y0, 0);
      for (let i = 0; i < surf.length; i++) if (surf[i]) pixels[i] = surf[i];
    }
    const tops: Array<[number, number, number]> = [];
    for (let y = 0; y < H; y++) {
      for (let x = 0; x < W; x++) {
        const d = dressTile(at, x0 + x, y0 + y, !!m.coast);
        details(s, d, x * 16, y * 16);
        if (d.canopy >= 0) tops.push([d.canopy, x * 16, y * 16]);
      }
    }
    s.frame(art.hero0, 16, 0, (cp.x - x0) * 16, (cp.y - y0) * 16 - 3);
    s.frame(art.hero1, 16, 0, (cp.x - x0 + 2) * 16, (cp.y - y0) * 16 + 1); // pressed against whatever is below
    for (const [frame, px, py] of tops) s.frame(art.canopy, 16, frame, px, py);
    s.save(join(outDir, `view_${id}_${n}.png`), 3);
  });
}

// 5. contact sheets: each frame over open ground and over a cave floor (map 3's, over sod and crypt paving)
const GRAVE_SHEETS = new Set<SheetKey>(['skeleton', 'ghoul', 'wraith', 'gloom', 'caller', 'boneknight', 'rotghoul', 'banshee', 'prelate', 'sexton']);
const STORM_SHEETS = new Set<SheetKey>(['ram', 'harpy', 'gargoyle', 'watchman', 'stormcaller', 'thunderram', 'fury', 'bulwark', 'tempest', 'warden']);
const GLASS_SHEETS = new Set<SheetKey>(['scarab', 'shardling', 'glazier', 'bearer', 'reflection', 'mirrorscarab', 'prism', 'master', 'knight', 'inverse', 'regent']);
function contact(file: string, cells: Array<[SheetKey, number]>, w: number, h: number, backs: number[], perRow: number, scale: number): void {
  const cellW = w + 2;
  const cellH = h + 2;
  const rows = Math.ceil(cells.length / perRow);
  const bands = Math.max(1, backs.length);
  const s = new Surface(perRow * cellW + 2, rows * bands * cellH + 2, BACKDROP);
  cells.forEach(([key, index], i) => {
    const cx = 2 + (i % perRow) * cellW;
    const row = Math.floor(i / perRow);
    for (let b = 0; b < bands; b++) {
      const cy = 2 + (row * bands + b) * cellH;
      if (backs.length) {
        const bg = backs[b];
        for (let ty = 0; ty < h; ty += 16) {
          for (let tx = 0; tx < w; tx += 16) {
            // clip the backdrop tile to the cell
            for (let y = 0; y < 16 && ty + y < h; y++) {
              for (let x = 0; x < 16 && tx + x < w; x++) {
                const si = (y * art.tiles.width + bg * 16 + x) * 4; // 'tiles' is a single strip
                const di = ((cy + ty + y) * s.width + cx + tx + x) * 4;
                s.data[di] = art.tiles.data[si];
                s.data[di + 1] = art.tiles.data[si + 1];
                s.data[di + 2] = art.tiles.data[si + 2];
                s.data[di + 3] = 255;
              }
            }
          }
        }
      }
      s.frame(art[key], w, index, cx, cy);
    }
  });
  s.save(join(outDir, file), scale);
}
for (const key of keys) {
  const def = SHEETS[key];
  const backs = key === 'tiles' ? [] : GRAVE_SHEETS.has(key) ? [T.Sod, T.CryptFloor] : STORM_SHEETS.has(key) ? [T.Scree, T.FortFloor] : GLASS_SHEETS.has(key) ? [T.Grit, T.MirrorFloor] : [T.Grass, T.CaveFloor];
  const cells = Array.from({ length: def.frames }, (_, i): [SheetKey, number] => [key, i]);
  contact(`contact_${key}.png`, cells, def.w, def.h, backs, def.w >= 32 ? 3 : 8, def.w >= 32 ? 6 : key === 'digits' ? 12 : 8);
}
// map 3's share of the sheets it shares with the other maps, over its own ground
{
  const from = (key: SheetKey, first: number, end: number): Array<[SheetKey, number]> => Array.from({ length: end - first }, (_, i): [SheetKey, number] => [key, first + i]);
  const cells = [...from('objects', O.LampOff, O.COUNT), ...from('fx', F.Bone, F.COUNT), ...from('icons', IC.Candle, IC.COUNT), ...from('npc', 4, 6)];
  contact('contact_graves.png', cells, 16, 16, [T.Sod, T.CryptFloor], 8, 8);
}
// and map 4's
{
  const from = (key: SheetKey, first: number, end: number): Array<[SheetKey, number]> => Array.from({ length: end - first }, (_, i): [SheetKey, number] => [key, first + i]);
  const cells = [...from('objects', O.Roost, O.COUNT), ...from('fx', F.Lightning, F.COUNT), ...from('icons', IC.Crampons, IC.COUNT), ...from('npc', 6, 8)];
  contact('contact_storm.png', cells, 16, 16, [T.Scree, T.FortFloor], 8, 8);
}
// and map 5's
{
  const from = (key: SheetKey, first: number, end: number): Array<[SheetKey, number]> => Array.from({ length: end - first }, (_, i): [SheetKey, number] => [key, first + i]);
  const cells = [...from('objects', O.Burrow, O.COUNT), ...from('fx', F.Shard, F.COUNT), ...from('icons', IC.SmokedLens, IC.COUNT), ...from('npc', 8, 10)];
  contact('contact_glass.png', cells, 16, 16, [T.Grit, T.MirrorFloor], 8, 8);
}

// 5b. the camp scene, in every kind of place. Building it also checks the camp's own art, which is on no sheet.
{
  warmFire(bonfire);
  // the cat is a stage nearer in each: its eyes outdoors and in, at the edge of the light, nearer, asleep, and asleep and stroked
  const CATS: Record<Biome, number> = { forest: 1, cave: 1, swamp: 2, temple: 3, graveyard: 4, crypt: 4, pass: 2, fortress: 3, shore: 2, waste: 1, mausoleum: 3 };
  for (const biome of ['forest', 'cave', 'swamp', 'temple', 'graveyard', 'crypt', 'pass', 'fortress', 'shore', 'waste', 'mausoleum'] as Biome[]) {
    const px = new CampPainter({ biome, heroes: [0, 4, 2, 1], merchant: true, props: true, cat: CATS[biome] }).paint({ glow: fireGlow(bonfire), time: bonfire.time, pet: biome === 'crypt' ? 12 : undefined });
    const s = new Surface(CAMP_W, CAMP_H);
    s.data.set(new Uint8Array(px.buffer));
    s.save(join(outDir, `camp_${biome}.png`), 4);
  }
  // every hero the scene does not seat above, and what it never shows in one still: eyes shut, and the nameplate's portrait.
  // A column a hero: from the front, the same blinking, turned to the fire, the same blinking, and their portrait.
  const HEROES = 5;
  const CELL = 30;
  const sheet = new Surface(HEROES * CELL, 5 * CELL, [38, 30, 26, 255]);
  const put = (img: Img, col: number, row: number): void => {
    for (let y = 0; y < img.h; y++) {
      for (let x = 0; x < img.w; x++) {
        const key = img.px[y * img.w + x];
        if (key !== '.') sheet.data.set(PALETTE[key], ((row * CELL + 1 + y) * sheet.width + col * CELL + 4 + x) * 4);
      }
    }
  };
  for (let h = 0; h < HEROES; h++) {
    (['front', 'quarter'] as CampView[]).forEach((view, v) => [false, true].forEach((blink, b) => put(campHero(h, view, 'neutral', blink), h, v * 2 + b)));
    put(campPortrait(h), h, 4);
  }
  sheet.save(join(outDir, 'camp_heroes.png'), 4);
}

// 6. report
const used = new Set<string>();
for (const key of keys) {
  const d = art[key].data;
  for (let i = 0; i < d.length; i += 4) {
    if (d[i + 3] === 0) continue;
    used.add('#' + [d[i], d[i + 1], d[i + 2]].map((v) => v.toString(16).padStart(2, '0')).join(''));
  }
}
const unused = Object.entries(PALETTE_HEX).filter(([, hex]) => !used.has(hex));
console.log(`sheets: ${keys.length}, palette: ${Object.keys(PALETTE_HEX).length} colours, ${used.size} used`);
if (unused.length) console.log('unused palette keys:', unused.map(([k]) => k).join(' '));
for (const key of keys) {
  const def = SHEETS[key];
  const cols = sheetCols(key);
  const ok = art[key].width === def.w * cols && art[key].height === def.h * Math.ceil(def.frames / cols);
  if (!ok) console.log(`SIZE MISMATCH ${key}: ${art[key].width}x${art[key].height}`);
}
if (artWarnings.length) {
  console.log(`${artWarnings.length} art warnings:`);
  for (const w of artWarnings) console.log('  ' + w);
  process.exitCode = 1;
} else {
  console.log('no art warnings');
}
console.log(`wrote PNGs to ${outDir}`);
