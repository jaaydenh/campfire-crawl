import { T } from '../manifest';
import { Rng } from '../../rng';
import { TILE } from '../../types';
import type { World } from '../../game/world';
import { inSanctum, oval, prop, seed, thicket, type Art, type Pen } from './atlas';

function lily(c: Pen, x: number, y: number, flower: boolean): void {
  oval(c, x, y + 1, 5, 2, '#092c37');
  oval(c, x, y, 5, 2, '#477539');
  oval(c, x - 1, y - 1, 4, 1, '#8dc544');
  c.fillStyle = '#cde96a';
  c.fillRect(x - 3, y - 2, 4, 1);
  c.fillStyle = '#235345';
  c.fillRect(x + 1, y, 5, 1);
  if (!flower) return;
  c.fillStyle = '#ca4469';
  c.fillRect(x - 2, y - 2, 5, 2);
  c.fillStyle = '#ffb5c2';
  c.fillRect(x - 3, y - 4, 2, 2);
  c.fillRect(x + 1, y - 4, 2, 2);
  c.fillStyle = '#fff5d1';
  c.fillRect(x - 1, y - 5, 2, 3);
  c.fillStyle = '#ffbb30';
  c.fillRect(x - 1, y - 2, 2, 1);
}

// The causeway is one long deck. A rotten float is three transverse
// boards tied together, with daylight between it and the next one.
function timber(c: Pen, x: number, y: number, r: Rng, loose: boolean, vertical: boolean, edge: number): void {
  c.save();
  c.translate(x, y);
  if (vertical) c.transform(0, 1, 1, 0, 0, 0);
  c.fillStyle = '#1b1424';
  c.fillRect(0, 1, loose ? 14 : 16, 15);
  const count = loose ? 3 : 4;
  for (let i = 0; i < count; i++) {
    const u = i * (loose ? 5 : 4), v = loose ? r.int(0, 3) : edge === 0 ? r.int(0, 1) : 0;
    const w = loose ? 4 : r.int(3, 4), h = loose ? r.int(10, 16 - v) : 15;
    c.fillStyle = r.pick(loose ? ['#a45335', '#cc7241', '#b96735'] : ['#8d4836', '#a45938', '#c67942']);
    c.fillRect(u, v, w, h);
    c.fillStyle = loose ? '#ffc46c' : '#e9ab65';
    c.fillRect(u, v, w, 1);
    c.fillRect(u, v, 1, h - r.int(3, 9));
    c.fillStyle = '#522937';
    c.fillRect(u + 2, v + r.int(2, 6), 1, r.int(2, 5));
    c.fillRect(u + w - 1, v + h - 3, 1, 3);
  }
  for (const v of loose ? [4, 11] : [edge]) {
    if (v < 0) continue;
    c.fillStyle = '#482637';
    c.fillRect(0, v, loose ? 14 : 16, 3);
    c.fillStyle = loose ? '#e5ab58' : '#bf7848';
    c.fillRect(0, v, loose ? 14 : 16, 2);
    c.fillStyle = loose ? '#fff39e' : '#ffcf83';
    for (let i = 0; i < 15; i += 3) c.fillRect(i, v, 2, 1);
  }
  if (loose) {
    c.fillStyle = '#531d2b';
    const u = r.int(5, 10);
    c.fillRect(u, 6, 2, 2);
    c.fillRect(u - 2, 8, 3, 2);
  }
  c.restore();
}

function slab(c: Pen, x: number, y: number, r: Rng, fragile: boolean): void {
  c.save();
  c.translate(x, y);
  if (r.chance(0.5)) { c.translate(16, 0); c.scale(-1, 1); }
  c.fillStyle = '#100f25';
  c.fillRect(0, 1, 16, 15);
  c.fillStyle = fragile ? '#5f4046' : '#2e596c';
  c.fillRect(1, 1, 14, 14);
  c.fillStyle = fragile ? r.pick(['#b08978', '#aa897d', '#a2847e']) : '#699b9f';
  c.fillRect(1, 2, 14, 10);
  c.fillRect(2, 1, 12, 12);
  c.fillStyle = fragile ? '#ffe9af' : '#97ffef';
  c.fillRect(2, 1, 11, 1);
  c.fillRect(1, 2, 1, 8);
  if (fragile) {
    const notch = r.int(4, 10);
    let u = notch;
    for (let i = 0; i < 14; i++) {
      if (i % 2 === 0) u = Math.max(2, Math.min(11, u + r.int(-2, 2)));
      c.fillStyle = '#f7be78';
      c.fillRect(u + 1, i, 2, 1);
      c.fillStyle = '#29182a';
      c.fillRect(u, i, i < 4 ? 3 : 2, 1);
      if (i > 5) c.fillRect(Math.min(13, notch - 7 + i), i - 1, 2, 1);
    }
    c.fillStyle = '#6a473e';
    for (let i = 0; i < 9; i++) c.fillRect(r.int(2, 12), r.int(2, 11), r.int(1, 2), 1);
    c.fillStyle = '#140e23';
    c.fillRect(12, 11, 3, 3);
  } else {
    c.fillStyle = '#326075';
    c.fillRect(3, 3, 10, 8);
    c.fillStyle = '#ffc559';
    for (let i = 0; i < 5; i++) c.fillRect(3 + i * 2, 6 + i % 2, 2, 2);
  }
  c.restore();
}

// Long elevation strips continue behind the corners. Only build upwards
// through solid stone. One-tile partitions stay a single course high.
export function facade(c: Pen, art: Art, w: World, tx: number, ty: number): void {
  const h = w.tile(tx, ty - 1) === T.TempleWall ? 32 : 16;
  c.drawImage(art.temple, ((tx + ty * 7) % 9) * 32, 96, 32, 96, tx * TILE, (ty + 1) * TILE - h, TILE, h);
}

function masonry(c: Pen, art: Art, w: World, tx: number, ty: number, face: boolean): void {
  if (inSanctum(tx, ty)) return; // freestanding pillars
  const x = tx * TILE, y = ty * TILE;
  if (face) {
    facade(c, art, w, tx, ty);
    c.fillStyle = '#0c102952';
    c.fillRect(x, y + 16, 16, 4);
    return;
  }
  const left = w.tile(tx - 1, ty), right = w.tile(tx + 1, ty);
  const solid = (t: T) => t === T.TempleWall || t === T.TempleWallFace;
  if (!solid(left) || !solid(right)) {
    const u = solid(left) ? x + 11 : x;
    c.fillStyle = '#101327';
    c.fillRect(u, y, 5, 16);
    c.fillStyle = '#2b485a';
    c.fillRect(u + 1, y, 3, 15);
    c.fillStyle = '#71898b';
    c.fillRect(u + 1, y, 1, 14);
    if (ty % 3 === 0) {
      c.fillStyle = '#a08550';
      c.fillRect(u - 1, y + 2, 7, 2);
      c.fillRect(u, y + 5, 5, 1);
    }
  }
  if (!solid(w.tile(tx, ty - 1))) {
    c.fillStyle = '#10162c';
    c.fillRect(x, y, 16, 6);
    c.fillStyle = '#536977';
    c.fillRect(x, y, 16, 2);
    c.fillStyle = '#ac844c';
    c.fillRect(x, y + 3, 16, 1);
  }
}

export function dress(c: Pen, art: Art, w: World, left: number, top: number, span: number): void {
  // Include the same neighbours whichever side of a patch the viewer enters.
  for (let ty = top - 2; ty < top + span + 3; ty++) for (let tx = left - 2; tx < left + span + 2; tx++) {
    const t = w.tile(tx, ty), below = w.tile(tx, ty + 1);
    const n = seed(tx, ty), x = tx * TILE, y = ty * TILE;
    const r = new Rng(n);
    if (thicket(t)) {
      const verge = !thicket(below) || !thicket(w.tile(tx - 1, ty)) || !thicket(w.tile(tx + 1, ty)) || !thicket(w.tile(tx, ty - 1));
      if (!verge && t !== T.Reeds) continue;
      const rush = t === T.Reeds || r.chance(0.39);
      const size = t === T.Reeds ? 29 : r.int(16, 33);
      prop(c, art, rush ? 4 : 5, x + r.int(5, 11), y + r.int(16, 22), size, r.chance(0.5));
    } else if (t === T.Bog || t === T.Bog2) {
      if (t === T.Bog2 && !w.indoor(tx, ty)) {
        lily(c, x + 5, y + r.int(4, 9), r.chance(0.57));
        if (r.chance(0.6)) lily(c, x + 12, y + 12, false);
      }
      if (!w.indoor(tx, ty) && r.chance(0.43)) {
        for (let j = 0; j < 9; j++) {
          c.fillStyle = r.pick(['#c4df6390', '#70b03d80', '#224e36aa']);
          c.fillRect(x + r.int(2, 14), y + 4 + r.int(-2, 3), r.int(1, 3), 1);
        }
      }
    } else if (t === T.Mud2 && n % 3 !== 0) {
      // Short silver scratches in wet mud, distinct from the green shallows.
      const u = x + r.int(4, 11), v = y + r.int(6, 12);
      oval(c, u, v, 7, 2, '#28223966');
      c.fillStyle = '#a1bbbe88';
      c.fillRect(u - 4, v - 1, 6, 1);
      c.fillRect(u + 1, v + 1, 4, 1);
    } else if (tx === 140 && ty >= 50 && ty <= 54) {
      // Descending into the gate, leave the keyhole and the path clear.
      for (const step of [0, 8]) {
        c.fillStyle = '#9cc8ba7c';
        c.fillRect(x, y + step, TILE, 1);
        c.fillStyle = '#11142abd';
        c.fillRect(x, y + step + 5, TILE, 3);
        c.fillStyle = '#b19458';
        c.fillRect(x, y + step, 2, 4);
        c.fillRect(x + 14, y + step, 2, 4);
      }
    } else if (t === T.Sinking || t === T.Planks) {
      const edge = below !== T.Planks ? 12 : w.tile(tx, ty - 1) !== T.Planks ? 0 : -1;
      timber(c, x, y, r, t === T.Sinking, w.def.tiles[w.idx(tx, ty + 1)] === T.Sinking || w.def.tiles[w.idx(tx, ty - 1)] === T.Sinking, edge);
    } else if (t === T.Crumble || t === T.Raft) {
      slab(c, x, y, r, t === T.Crumble);
    } else if (t === T.TempleWall || t === T.TempleWallFace) {
      masonry(c, art, w, tx, ty, t === T.TempleWallFace);
    } else if (t === T.CaveWall || t === T.CaveWallFace) {
      c.drawImage(art.temple, (tx % 9) * 32, 192 + (ty % 3) * 32, 32, 32, x, y, 16, 16);
      c.fillStyle = t === T.CaveWall ? '#121634aa' : '#171d3455';
      c.fillRect(x, y, 16, 16);
      if (n % 4 === 0) prop(c, art, 5, x + 6, y + 13, 17);
    } else if (t === T.Drained && r.chance(0.31)) {
      // Little puddles of silt left in the low parts of the gutter.
      const u = x + r.int(4, 12), v = y + r.int(4, 12);
      oval(c, u, v, r.int(4, 9), 2, '#2a223866');
      c.fillStyle = '#eab877a0';
      c.fillRect(u - 3, v, 4, 1);
      c.fillRect(u + 2, v + 2, 3, 1);
    }
  }

  // The original bomb hint and rubble show through at their exact hit boxes.
  for (let y = top; y < top + span; y++) for (let x = left; x < left + span; x++) {
    const t = w.tile(x, y);
    if (t === T.Cracked || t === T.Rubble || t === T.TempleRubble) c.clearRect(x * TILE, y * TILE, TILE, TILE);
  }
}
