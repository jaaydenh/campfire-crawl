// Checks that a map can actually be played: everything is reachable in the intended
// order and every gate really gates. Run with: npm run validate
import { T } from '../src/art/manifest';
import { GLASS, GUST } from '../src/game/world';
import { MAPS } from '../src/data/maps';
import { MONSTERS } from '../src/data/monsters';
import { TILE } from '../src/types';
import { BEAM_DIRS, mirrored, traceBeam, type Beam } from '../src/world/beam';
import { DEEP_TILES, JETTY_TILES, PIT_TILES, SEA_TILES, SOLID_OBJECTS, SOLID_TILES, TREE_TILES, blocksWalk, opensForGood, type MapDef, type MapObject } from '../src/world/mapdef';

const ascii = process.argv.includes('--ascii');
let failures = 0;
const fail = (msg: string) => {
  failures++;
  console.log('  FAIL ' + msg);
};

/**
 * Every tile that can be walked to, or rowed to: the sound is entered and left only across a jetty's planks.
 * Water is part of the search: a state is a tile and the level of every
 * channel, and standing next to a sluice wheel lets the level of its channel change. With `tricks` false the
 * water stays where it starts and the search never dives into a well.
 */
function reach(m: MapDef, from: { x: number; y: number }, open: (o: MapObject) => boolean, tricks = true): Uint8Array {
  const chans = Object.keys(m.water);
  const kind = new Map<number, { bit: number; float: boolean }>();
  let start = 0;
  chans.forEach((ch, n) => {
    const c = m.water[ch];
    if (c.low) start |= 1 << n;
    for (const i of c.flood) kind.set(i, { bit: 1 << n, float: false });
    for (const i of c.float) kind.set(i, { bit: 1 << n, float: true });
  });
  const turn = new Map<number, number>(); // tile next to a wheel -> the channels it can turn there
  for (const o of m.objects) {
    if (o.type !== 'valve') continue;
    const bit = 1 << chans.indexOf(o.channel!);
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const j = (o.y + dy) * m.w + o.x + dx;
      turn.set(j, (turn.get(j) ?? 0) | bit);
    }
  }
  const wells = new Map<number, number>();
  if (tricks) for (const [a, b] of m.coast?.pools ?? []) {
    wells.set(a, b);
    wells.set(b, a);
  }
  const masks = 1 << chans.length;
  const size = m.w * m.h;
  const blocked = new Uint8Array(m.w * m.h);
  for (const o of m.objects) {
    if (opensForGood(o.type)) {
      if (!open(o)) blocked[o.y * m.w + o.x] = 1;
    } else if ((SOLID_OBJECTS.has(o.type) || (o.type === 'decor' && o.solid)) && !((o.type === 'gate' || o.type === 'door') && open(o)) && o.type !== 'block' && o.type !== 'pot')
      blocked[o.y * m.w + o.x] = 1;
  }
  const hidden = new Set(m.objects.filter((o) => opensForGood(o.type)).map((o) => o.y * m.w + o.x));
  const byJetty = (i: number): boolean => {
    const x = i % m.w;
    const y = (i - x) / m.w;
    for (let dy = -1; dy <= 1; dy++)
      for (let dx = -1; dx <= 1; dx++) if (x + dx >= 0 && x + dx < m.w && y + dy >= 0 && y + dy < m.h && JETTY_TILES.has(m.tiles[i + dy * m.w + dx])) return true;
    return false;
  };
  const walk = (j: number, mask: number, from: number): boolean => {
    if (blocked[j]) return false;
    // a skiff: from planks or water onto the sound, and off it onto planks or more water. Ground that touches a
    // jetty counts as its foot (World.heroBlocked), so a step between water and ground is good where both do.
    const foot = byJetty(j) && byJetty(from);
    if (SEA_TILES.has(m.tiles[j])) return SEA_TILES.has(m.tiles[from]) || JETTY_TILES.has(m.tiles[from]) || foot;
    if (SEA_TILES.has(m.tiles[from]) && !JETTY_TILES.has(m.tiles[j]) && !foot) return false;
    const k = kind.get(j);
    if (k) return k.float ? !(mask & k.bit) : !!(mask & k.bit); // a raft rides at high water; a channel is floor at low water
    const t = m.tiles[j];
    return !((SOLID_TILES.has(t) || PIT_TILES.has(t)) && !hidden.has(j)) && !DEEP_TILES.has(t);
  };
  const seenAt = new Uint8Array(size * masks);
  const seen = new Uint8Array(size);
  const q = [(from.y * m.w + from.x) * masks + start];
  seenAt[q[0]] = 1;
  while (q.length) {
    const s = q.pop()!;
    const mask = s % masks;
    const i = (s - mask) / masks;
    seen[i] = 1;
    const x = i % m.w;
    const y = (i - x) / m.w;
    const push = (j: number, mk: number) => {
      const n = j * masks + mk;
      if (seenAt[n]) return;
      seenAt[n] = 1;
      q.push(n);
    };
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const j = (y + dy) * m.w + x + dx;
      if (walk(j, mask, i)) push(j, mask);
    }
    const other = wells.get(i);
    if (other !== undefined && !blocked[other]) push(other, mask);
    const bits = tricks ? (turn.get(i) ?? 0) : 0;
    for (let n = 0; n < chans.length; n++) if (bits & (1 << n)) push(i, mask ^ (1 << n));
  }
  return seen;
}

/** True if a solid object stands on a tile. */
const taken0 = (m: MapDef, x: number, y: number) => m.objects.some((o) => o.x === x && o.y === y && (SOLID_OBJECTS.has(o.type) || (o.type === 'decor' && !!o.solid)));

/**
 * Every sunbeam of a map with its mirrors standing as `turned` says: bit n set is mirror n swung off the way it
 * starts. Traced as the game traces them, with every gate shut and every pot whole.
 */
function beamsOf(m: MapDef, mirrors: MapObject[], turned: number): Beam[] {
  const at = new Map<number, MapObject>();
  for (const o of m.objects) if (SOLID_OBJECTS.has(o.type) || (o.type === 'decor' && o.solid)) at.set(o.y * m.w + o.x, o);
  return m.objects
    .filter((o) => o.type === 'lens')
    .map((l) =>
      traceBeam(m.w, m.h, l.x, l.y, l.dir ?? 0, (x, y) => {
        const i = y * m.w + x;
        if (SOLID_TILES.has(m.tiles[i])) return 'stop';
        const o = at.get(i);
        if (!o) return 'open';
        if (o.type === 'seal') return 'seal';
        if (o.type !== 'mirror') return 'stop';
        return !!o.turned !== !!(turned & (1 << mirrors.indexOf(o))) ? 'back' : 'slash';
      }),
    );
}

/**
 * The fewest steps in which a hero can walk the reflection of `glass` onto `plate`, or -1 if they never can. A
 * step is one tile: the hero takes it if the tile is theirs to walk, and the reflection takes its mirror image
 * unless something solid stops it. It is never walked over a drop (that ends it), onto the hero, or off its leash.
 */
function twinSteps(m: MapDef, glass: MapObject, plate: MapObject, walk: Uint8Array): number {
  // The reflection is given no help: every gate, hidden wall and felled tree stands shut in its way, and a gap that
  // a bridge would cover is still the drop under it, whatever the party may have opened on the way. A walk found
  // that way works however the map is met. It can only err by failing a map that could be solved, which is loud,
  // and never by passing one that cannot.
  const solid = new Uint8Array(m.w * m.h);
  for (let i = 0; i < solid.length; i++) if (SOLID_TILES.has(m.tiles[i])) solid[i] = 1;
  for (const o of m.objects) if ((SOLID_OBJECTS.has(o.type) || (o.type === 'decor' && o.solid) || opensForGood(o.type)) && o.type !== 'bridge') solid[o.y * m.w + o.x] = 1;
  const drop = (i: number) => PIT_TILES.has(m.tiles[i]) || DEEP_TILES.has(m.tiles[i]);
  const [fx, fy] = BEAM_DIRS[glass.dir ?? 0];
  const front = (glass.y + fy) * m.w + glass.x + fx;
  if (solid[front] || drop(front)) return -1;
  const far = (i: number, lim: number) => Math.hypot((i % m.w) - glass.x, Math.floor(i / m.w) - glass.y) * TILE > lim;
  const sees = (i: number): boolean => {
    const x = i % m.w, y = Math.floor(i / m.w);
    const n = Math.ceil(Math.hypot(x - glass.x, y - glass.y) * 3);
    for (let k = 1; k < n; k++) {
      const j = Math.round(glass.y + ((y - glass.y) * k) / n) * m.w + Math.round(glass.x + ((x - glass.x) * k) / n);
      if (j !== glass.y * m.w + glass.x && solid[j]) return false;
    }
    return true;
  };
  const size = m.w * m.h;
  const dist = new Map<number, number>();
  let q: number[] = [];
  for (let i = 0; i < size; i++) {
    if (!walk[i] || solid[i] || i === front) continue;
    const d = Math.hypot((i % m.w) - glass.x, Math.floor(i / m.w) - glass.y) * TILE;
    const off = Math.hypot((i % m.w) - (front % m.w), Math.floor(i / m.w) - Math.floor(front / m.w));
    if (d < GLASS.near && off > 1.6 && sees(i)) {
      dist.set(i * size + front, 0);
      q.push(i * size + front);
    }
  }
  const goal = plate.y * m.w + plate.x;
  while (q.length) {
    const next: number[] = [];
    for (const s of q) {
      const r = s % size;
      const h = (s - r) / size;
      const d = dist.get(s)!;
      if (r === goal) return d;
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const h2 = h + dy * m.w + dx;
        if (!walk[h2] || solid[h2] || far(h2, GLASS.far)) continue;
        const [rx, ry] = mirrored(glass.flip, dx, dy);
        let r2 = r + ry * m.w + rx;
        if (solid[r2]) r2 = r;
        if (drop(r2) || r2 === h2 || far(r2, GLASS.leash)) continue;
        const k = h2 * size + r2;
        if (dist.has(k)) continue;
        dist.set(k, d + 1);
        next.push(k);
      }
    }
    q = next;
  }
  return -1;
}

const near = (m: MapDef, seen: Uint8Array, x: number, y: number) =>
  [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1]].some(([dx, dy]) => seen[(y + dy) * m.w + x + dx]);

for (const info of MAPS)
  for (const tier of [1, 2, 3]) {
  if (!info.build) continue;
  const m = info.build(tier);
  console.log(`${info.name}, tier ${tier}: ${m.w}x${m.h}, ${m.objects.length} objects, ${m.spawns.length} monster spawns, ${m.checkpoints.length - 1} campfires`);

  // 1. Everything stands on sensible ground.
  for (const o of m.objects) {
    const t = m.tiles[o.y * m.w + o.x];
    const onWall = SOLID_TILES.has(t);
    const wantsWall = o.type === 'arrowtrap' || o.type === 'sconce' || opensForGood(o.type);
    // a secret and a gust are areas, not things; a drawbridge spans a drop and nothing else
    if (o.type === 'secret') continue;
    if (o.type === 'gust') {
      // the game reads a gust's rectangle as it stands: it must be whole, on the map, over ground to stand on and never over a wall
      const w = o.w ?? 1, h = o.h ?? 1;
      if (!Number.isInteger(w) || !Number.isInteger(h) || w < 1 || h < 1) fail(`${o.id} at ${o.x},${o.y} has no size: ${w} by ${h}`);
      else if (o.x < 0 || o.y < 0 || o.x + w > m.w || o.y + h > m.h) fail(`${o.id} at ${o.x},${o.y}, ${w} by ${h}, runs off the map`);
      else {
        let floor = 0;
        for (let y = o.y; y < o.y + h; y++)
          for (let x = o.x; x < o.x + w; x++) {
            const g = m.tiles[y * m.w + x];
            if (SOLID_TILES.has(g)) fail(`${o.id} blows through ${T[g]} at ${x},${y}`);
            else if ((!PIT_TILES.has(g) && !DEEP_TILES.has(g)) || m.objects.some((b) => b.type === 'bridge' && b.x === x && b.y === y)) floor++; // a drawbridge is ground once it is down
          }
        if (!floor) fail(`${o.id} at ${o.x},${o.y} blows over nothing a hero can stand on`);
      }
      if (![0, 1, 2, 3].includes(o.dir ?? 0)) fail(`${o.id} blows no way at all: ${o.dir}`);
      if (o.phase !== undefined && !(o.phase >= 0 && o.phase < 1)) fail(`${o.id} starts outside its own cycle: ${o.phase}`);
      if (o.period !== undefined && !(o.period > GUST.blow + GUST.warn)) fail(`${o.id} leaves no quiet between blows: every ${o.period} ms`);
      continue;
    }
    if (o.type === 'bridge') {
      if (!PIT_TILES.has(t)) fail(`${o.id} at ${o.x},${o.y} bridges ${T[t]}, not a drop`);
      if (!o.puzzle) fail(`${o.id} has nothing to lower it`);
      continue;
    }
    if (wantsWall !== onWall) fail(`${o.id} at ${o.x},${o.y} is on ${T[t]}`);
    if (PIT_TILES.has(t)) fail(`${o.id} at ${o.x},${o.y} is over a pit`);
    // a buoy or a mast may stand in the sound, for a skiff to steer round; nothing with a use may
    if (DEEP_TILES.has(t) && !(o.type === 'decor' && SEA_TILES.has(t))) fail(`${o.id} at ${o.x},${o.y} is in deep water`);
  }
  // A marked tree is a tree with open ground in front of it: its trunk, and the mark on it, show only from the south.
  // Behind it is a hidden wall of the same puzzle, so felling it opens a way through and no ground shows before then.
  for (const o of m.objects) {
    if (o.type !== 'tree') continue;
    if (!TREE_TILES.has(m.tiles[o.y * m.w + o.x])) fail(`${o.id} at ${o.x},${o.y} is not on a tree`);
    if (blocksWalk(m.tiles[(o.y + 1) * m.w + o.x]) || taken0(m, o.x, o.y + 1)) fail(`${o.id} at ${o.x},${o.y} has no open ground in front of it`);
    if (!m.objects.some((h) => h.type === 'hidden' && h.x === o.x && h.y === o.y - 1 && h.puzzle === o.puzzle))
      fail(blocksWalk(m.tiles[(o.y - 1) * m.w + o.x]) ? `felling ${o.id} at ${o.x},${o.y} leaves the wall behind it standing` : `open ground shows behind ${o.id} at ${o.x},${o.y}`);
    if (!o.puzzle) fail(`${o.id} has no puzzle to solve`);
  }
  // A wheel is turned from the tile beside it, so that tile must never be water of the wheel's own channel.
  for (const o of m.objects) {
    if (o.type !== 'valve') continue;
    const c = m.water[o.channel!];
    if (!c) fail(`${o.id} works a channel that does not exist: ${o.channel}`);
    else for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) if ([...c.flood, ...c.float].includes((o.y + dy) * m.w + o.x + dx)) fail(`${o.id} can be turned from its own water at ${o.x + dx},${o.y + dy}`);
  }
  // The boss arena's flood must leave its walls alone.
  for (const i of (m.boss.flood ?? []).flat()) if (blocksWalk(m.tiles[i])) fail(`arena flood covers a tile nothing can stand on: ${i % m.w},${Math.floor(i / m.w)}`);
  for (const a of m.boss.anchors ?? []) if (blocksWalk(m.tiles[a.y * m.w + a.x]) || taken0(m, a.x, a.y)) fail(`boss anchor ${a.x},${a.y} is blocked`);
  const taken = new Map<number, string>();
  for (const o of m.objects) {
    if (o.type === 'secret' || o.type === 'gust') continue;
    const k = o.y * m.w + o.x;
    if (taken.has(k)) fail(`${o.id} overlaps ${taken.get(k)} at ${o.x},${o.y}`);
    taken.set(k, o.id);
  }
  for (const s of m.spawns) {
    const t = m.tiles[s.y * m.w + s.x];
    // what lives in the sound is put in it, and nothing else is
    const swims = s.options.every((id) => MONSTERS[id]?.sea);
    if (swims ? !SEA_TILES.has(t) : blocksWalk(t)) fail(`spawn ${s.id} at ${s.x},${s.y} is on ${T[t]}`);
    if (!swims && s.options.some((id) => MONSTERS[id]?.sea)) fail(`spawn ${s.id} at ${s.x},${s.y} may be a monster of the sound, on land`);
    if (taken.has(s.y * m.w + s.x)) fail(`spawn ${s.id} overlaps ${taken.get(s.y * m.w + s.x)}`);
  }
  for (const [i, c] of m.checkpoints.entries()) {
    const t = m.tiles[c.y * m.w + c.x];
    if (blocksWalk(t) || taken.has(c.y * m.w + c.x)) fail(`checkpoint ${i} spawn tile ${c.x},${c.y} is blocked`);
  }

  // 2. With every gate open, everything is reachable on foot (secrets behind pits and cracks excepted).
  const all = reach(m, m.checkpoints[0], () => true);
  for (const [i, c] of m.checkpoints.entries()) if (!all[c.y * m.w + c.x]) fail(`checkpoint ${i} unreachable even with all gates open`);
  for (const s of m.spawns) if (!all[s.y * m.w + s.x]) fail(`spawn ${s.id} (${s.options[0]}) at ${s.x},${s.y} unreachable`);
  if (!all[m.boss.y * m.w + m.boss.x]) fail('boss unreachable');
  const needsGear = new Set<string>();
  for (const o of m.objects) {
    if (['chest', 'lever', 'brazier', 'lamp', 'shrine', 'pedestal', 'npc', 'sign', 'plate', 'block', 'valve'].includes(o.type) && !near(m, all, o.x, o.y)) needsGear.add(`${o.type} ${o.id} at ${o.x},${o.y}`);
  }
  console.log(`  not reachable on foot (should only be gear-gated extras): ${[...needsGear].join('; ') || 'none'}`);

  // 3. With everything closed, each checkpoint only reaches the next one through its puzzle.
  const closed = (from: number) => reach(m, m.checkpoints[from], () => false);
  for (let i = 0; i < m.checkpoints.length - 1; i++) {
    const seen = closed(i);
    const next = m.checkpoints[i + 1];
    const got = !!seen[next.y * m.w + next.x];
    console.log(`  checkpoint ${i} -> ${i + 1} with all gates shut: ${got ? 'open path' : 'gated'}`);
  }
  // Main-path puzzle pieces must be reachable before their gate.
  const mainPuzzles = new Set(m.objects.filter((o) => o.type === 'gate' && !o.meta).map((o) => o.puzzle));
  for (const o of m.objects) {
    if (!o.puzzle || !mainPuzzles.has(o.puzzle) || o.puzzle === m.boss.gate || o.type === 'gate') continue;
    const sec = o.section;
    const seen = reach(m, m.checkpoints[sec], (g) => g.section < sec);
    if (!near(m, seen, o.x, o.y)) console.log(`  note: ${o.type} ${o.id} for puzzle '${o.puzzle}' is not walkable-adjacent from checkpoint ${sec} (fine only if it is meant to be shot)`);
  }
  for (const o of m.objects) {
    if (o.type === 'chest' && o.loot?.startsWith('key:')) {
      const seen = reach(m, m.checkpoints[o.section], () => false);
      if (!near(m, seen, o.x, o.y)) fail(`key chest ${o.id} cannot be reached before its door`);
    }
  }
  // Sunbeams. Every puzzle of seals can be lit all at once by some way of standing the mirrors, none is lit as the
  // map starts, every mirror can be walked up to, and nothing starts its day standing in the light.
  const lenses = m.objects.filter((o) => o.type === 'lens');
  const mirrors = m.objects.filter((o) => o.type === 'mirror');
  const seals = m.objects.filter((o) => o.type === 'seal');
  for (const l of lenses) if (![0, 1, 2, 3].includes(l.dir ?? 0)) fail(`${l.id} shines no way at all: ${l.dir}`);
  if (mirrors.length > 16) fail(`${mirrors.length} mirrors are more than the checks can try every way`);
  else if (seals.length) {
    // which seals are lit for each way the mirrors can stand: traced once, and asked of by every puzzle
    const litBy = Array.from({ length: 1 << mirrors.length }, (_, turned) => new Set(beamsOf(m, mirrors, turned).map((b) => b.seal).filter((i) => i >= 0)));
    const lit = (turned: number) => litBy[turned];
    for (const p of new Set(seals.map((o) => o.puzzle))) {
      const mine = seals.filter((o) => o.puzzle === p);
      if (!p || !m.objects.some((o) => (o.type === 'gate' || opensForGood(o.type)) && o.puzzle === p)) fail(`seal puzzle '${p}' opens nothing`);
      let ways = 0;
      let best = Infinity;
      for (let t = 0; t < 1 << mirrors.length; t++) {
        const on = lit(t);
        if (!mine.every((o) => on.has(o.y * m.w + o.x))) continue;
        ways++;
        best = Math.min(best, t.toString(2).replace(/0/g, '').length);
      }
      if (!ways) fail(`no way of standing the mirrors lights every seal of '${p}'`);
      else if (mine.some((o) => lit(0).has(o.y * m.w + o.x))) fail(`a seal of '${p}' is lit before a mirror is turned`);
      else console.log(`  seals '${p}': ${mine.length} lit at once after ${best} turn(s) of a mirror at the least`);
    }
    const first = beamsOf(m, mirrors, 0);
    const inLight = new Set(first.flatMap((b) => b.tiles));
    for (const s of m.spawns) if (inLight.has(s.y * m.w + s.x)) fail(`spawn ${s.id} at ${s.x},${s.y} starts in a sunbeam`);
    for (const [i, c] of m.checkpoints.entries()) if (inLight.has(c.y * m.w + c.x)) fail(`checkpoint ${i} is in a sunbeam`);
    for (const o of m.objects) if (o.type === 'glass') {
      const [dx, dy] = BEAM_DIRS[o.dir ?? 0];
      if (inLight.has((o.y + dy) * m.w + o.x + dx)) fail(`${o.id} lets its reflection out into a sunbeam`);
    }
  }
  for (const o of mirrors) {
    const seen = reach(m, m.checkpoints[o.section], (g) => g.section < o.section);
    if (!near(m, seen, o.x, o.y)) fail(`${o.id} at ${o.x},${o.y} cannot be walked up to from checkpoint ${o.section}`);
  }
  // Looking-glasses. One lets its reflection out onto open floor; a twin plate has a glass whose reflection can be
  // walked onto it by somebody who has got no further than the plate's own section.
  for (const o of m.objects) {
    if (o.type === 'glass') {
      const [dx, dy] = BEAM_DIRS[o.dir ?? 0];
      const j = (o.y + dy) * m.w + o.x + dx;
      if (blocksWalk(m.tiles[j]) || taken0(m, o.x + dx, o.y + dy)) fail(`${o.id} at ${o.x},${o.y} has nowhere for its reflection to step out`);
      if (o.flip && !['x', 'y', 'both'].includes(o.flip)) fail(`${o.id} mirrors no way at all: ${o.flip}`);
    }
    if (o.type !== 'plate' || !o.twin) continue;
    const walk = reach(m, m.checkpoints[o.section], (g) => g.section < o.section);
    let best = -1;
    for (const g of m.objects) {
      if (g.type !== 'glass' || Math.hypot(g.x - o.x, g.y - o.y) * TILE > GLASS.leash) continue;
      const n = twinSteps(m, g, o, walk);
      if (n >= 0 && (best < 0 || n < best)) best = n;
    }
    if (best < 0) fail(`no reflection can be walked onto twin plate ${o.id} at ${o.x},${o.y}`);
    else console.log(`  twin plate '${o.puzzle}': pressed after ${best} step(s) at the least`);
  }
  // Secrets must not be reachable without their trick. Turning the water is a trick: the search leaves the wheels alone.
  // A drawbridge on the road is no trick: its winch is walked up to. One whose winch cannot be walked to is.
  // "Walked to" is judged by this same search, with no trick done: a winch behind a secret's own wall lowers nothing.
  const winches = m.objects.filter((o) => (o.type === 'lever' || o.type === 'plate') && m.objects.some((g) => g.type === 'bridge' && g.puzzle === o.puzzle));
  for (const o of m.objects) if (o.type === 'bridge' && !winches.some((l) => l.puzzle === o.puzzle)) fail(`${o.id} has no winch: ${o.puzzle}`);
  const worked = new Set<string | undefined>();
  const untricked = () => reach(m, m.checkpoints[0], (g) => (g.type === 'bridge' ? worked.has(g.puzzle) : !opensForGood(g.type)), false);
  let secretSeen = untricked();
  for (let grew = true; grew; ) {
    grew = false;
    for (const o of winches) {
      if (worked.has(o.puzzle) || !near(m, secretSeen, o.x, o.y)) continue;
      worked.add(o.puzzle);
      grew = true;
    }
    // a bridge that came down may lead to the next winch
    if (grew) secretSeen = untricked();
  }
  for (const o of m.objects) {
    if (o.type !== 'secret') continue;
    const seen = secretSeen;
    if (seen[(o.y + 1) * m.w + o.x + 1]) fail(`secret ${o.secret} is reachable without its trick`);
  }
  if (m.coast) {
    // With the bar submerged, the next fire must be out of reach even by boat.
    const tiles = m.tiles.slice();
    for (const i of m.coast.bar) tiles[i] = T.Swell;
    const high = reach({ ...m, tiles }, m.checkpoints[1], () => true);
    const fire = m.checkpoints[2];
    if (high[fire.y * m.w + fire.x]) fail('the tidal crossing can be bypassed');
    if (needsGear.size) fail('the harbour should be fully accessible by skiff, on foot and through wells');
    for (const [mouth, pool] of m.coast.pools) {
      if (!secretSeen[mouth] || !all[pool] || secretSeen[pool]) fail('well must connect accessible water to an isolated pool');
      for (const i of [mouth, pool]) {
        if (![T.Shoal, T.Sea].includes(m.tiles[i]) || taken0(m, i % m.w, Math.floor(i / m.w))) fail('blocked or dry well');
      }
    }
    for (const o of m.objects) if (o.type === 'secret') {
      const zone = new Set<number>();
      for (let y = o.y; y < o.y + o.h!; y++) for (let x = o.x; x < o.x + o.w!; x++) {
        zone.add(y * m.w + x);
      }
      // Leave every other well open so a route through a neighbouring secret is caught too.
      const pools = m.coast.pools.filter(([, pool]) => !zone.has(pool));
      if (pools.length !== m.coast.pools.length - 1) {
        fail(`secret ${o.secret} must contain exactly one well exit`);
        continue;
      }
      const withoutWell = reach({ ...m, coast: { ...m.coast, pools } }, m.checkpoints[0], () => true);
      for (const i of zone) if (withoutWell[i]) {
        fail(`secret ${o.secret} can be entered without its well at ${i % m.w},${Math.floor(i / m.w)}`);
        break;
      }
    }
  }
  // Every secret this tier lists has its zone, and the other way round.
  const zones = new Set(m.objects.filter((o) => o.type === 'secret').map((o) => o.secret));
  for (const s of m.secrets) if (!zones.has(s.id)) fail(`secret ${s.id} has no zone on tier ${tier}`);
  for (const z of zones) if (!m.secrets.some((s) => s.id === z)) fail(`secret zone ${z} is not one of tier ${tier}'s secrets`);

  if (ascii) {
    const ch: Record<number, string> = {
      [T.Tree]: '#', [T.Tree2]: '#', [T.CaveWall]: '%', [T.CaveWallFace]: '=', [T.Cracked]: 'X', [T.Pit]: '~', [T.PitEdge]: '~', [T.Water]: 'w', [T.Dirt]: ',', [T.Dirt2]: ',',
      [T.MireTree]: '#', [T.MireTree2]: '#', [T.Reeds]: '|', [T.Bog]: ':', [T.Bog2]: ':', [T.Murk]: 'w', [T.Sinking]: '-', [T.Planks]: '=',
      [T.TempleWall]: '%', [T.TempleWallFace]: '=', [T.TempleCracked]: 'X', [T.Flood]: 'W', [T.Drained]: 'u', [T.Raft]: 'R', [T.Crumble]: '-',
      [T.CragPine]: '#', [T.Tor]: 'O', [T.CragWall]: '%', [T.CragWallFace]: '=', [T.CragCracked]: 'X', [T.FortWall]: '%', [T.FortWallFace]: '=', [T.FortCracked]: 'X', [T.Snow]: '*',
      [T.YewTree]: '#', [T.BareTree]: '#', [T.Fence]: '|', [T.CryptWall]: '%', [T.CryptWallFace]: '=', [T.CryptCracked]: 'X', [T.Puddle]: ';', [T.Pool]: ';',
      [T.Swell]: ' ', [T.Sea]: '~', [T.Shoal]: ':', [T.Roof]: '#', [T.Roof2]: '#', [T.Reef]: '^',
      [T.GlassWall]: '%', [T.GlassWallFace]: '=', [T.GlassCracked]: 'X', [T.MirrorWall]: '%', [T.MirrorWallFace]: '=', [T.MirrorCracked]: 'X', [T.Spire]: 'O', [T.Glaze]: '*', [T.Road]: ',',
    };
    const sym: Record<string, string> = { valve: 'V', vent: 'v', campfire: 'C', chest: '$', pot: 'o', sign: '?', npc: 'N', door: 'D', gate: 'G', hidden: 'H', tree: 'T', plate: '_', block: 'B', lever: 'L', brazier: 'b', spikes: '^', arrowtrap: 'A', shrine: '+', pedestal: 'P', sconce: 't', decor: 'd', lamp: 'l', bridge: 'U', lens: 'S', mirror: '/', seal: 'Q', glass: 'M' };
    const grid: string[][] = [];
    for (let y = 0; y < m.h; y++) grid.push(Array.from({ length: m.w }, (_, x) => ch[m.tiles[y * m.w + x]] ?? '.'));
    for (const o of m.objects) if (sym[o.type]) grid[o.y][o.x] = sym[o.type];
    for (const s of m.spawns) grid[s.y][s.x] = s.options[0][0];
    grid[m.checkpoints[0].y][m.checkpoints[0].x] = '@';
    grid[m.boss.y][m.boss.x] = '!';
    const rows = grid.map((r) => r.join(''));
    const first = rows.findIndex((r) => /[^#% ]/.test(r));
    const last = rows.length - 1 - [...rows].reverse().findIndex((r) => /[^#% ]/.test(r));
    console.log(rows.slice(Math.max(0, first - 1), last + 2).join('\n'));
  }
}
console.log(failures ? `\n${failures} problem(s) found` : '\nMap checks passed');
process.exit(failures ? 1 : 0);
