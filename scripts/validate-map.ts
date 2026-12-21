// Checks that a map can actually be played: everything is reachable in the intended
// order and every gate really gates. Run with: npm run validate
import { T } from '../src/art/manifest';
import { GUST } from '../src/game/world';
import { MAPS } from '../src/data/maps';
import { MONSTERS } from '../src/data/monsters';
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
    };
    const sym: Record<string, string> = { valve: 'V', vent: 'v', campfire: 'C', chest: '$', pot: 'o', sign: '?', npc: 'N', door: 'D', gate: 'G', hidden: 'H', tree: 'T', plate: '_', block: 'B', lever: 'L', brazier: 'b', spikes: '^', arrowtrap: 'A', shrine: '+', pedestal: 'P', sconce: 't', decor: 'd', lamp: 'l', bridge: 'U' };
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
