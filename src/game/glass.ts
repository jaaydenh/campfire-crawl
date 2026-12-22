// The rules of the Scoured Waste, where everything is glass. A shot is thrown back off a wall instead of ending
// there. Sunbeams run from lens to mirror to seal, and burn what stands in them. A looking-glass lets a reflection
// step out, which moves as its hero moves, mirrored, and can only be walked into harm. A pane or a shell of mirror
// sends a shot somewhere else. How the monsters here fight is in glassfolk.ts.
import { F } from '../art/manifest';
import { G } from '../core';
import { TILE } from '../types';
import { BEAM_DIRS, mirrored } from '../world/beam';
import { SOLID_TILES } from '../world/mapdef';
import type { Hero, Mon, Proj } from './ents';
import { damageMon, makeMon } from './monsters';
import { DEPTH, type GameScene } from './scene';
import { BEAM, GLASS, REBOUNDS, rebound, type Obj, type World } from './world';

export { GLASS, REBOUNDS, rebound };

const tx = (px: number): number => Math.floor(px / TILE);
const center = (t: number): number => t * TILE + TILE / 2;

/** The Sun Lens: how far its beam reaches, how wide it burns, and what it does. */
const LENS = { reach: 176, r: 5, dmg: 6, stun: 250 };
/** The Second Self: how long after a blow its echo lands. */
const ECHO_MS = 240;
const SLIVERS = [0xffffff, 0xd8f4ec, 0x9fe0d0];

/** What a rebound looks and sounds like, and what it does to the shot: it can hit again what it has already hit. */
export function showRebound(s: GameScene, p: Proj): void {
  p.bounced++;
  p.hit.clear();
  if (!p.spin) p.spr.setRotation(Math.atan2(p.vy, p.vx));
  s.fx(F.Glint, p.x, p.y, 160);
  s.sfxAt('chime', p.x, p.y);
}

/**
 * A guest draws their own shot ahead of the host, flying straight. Once something turns it (a pane, a mirror shell,
 * a thrown axe sent home early) that picture is wrong: the guest's copy ends here, and the host's shot is shown to
 * them like anyone else's.
 */
export function handBack(s: GameScene, p: Proj): void {
  if (!p.tag) return;
  s.net?.event({ k: 'shotEnd', ...p.tag });
  s.ownFx.delete(p.spr);
  p.tag = undefined;
}

/**
 * Sends a shot back: at `at` if there is somebody to send it at, or the way it came. It belongs to `owner` from
 * here on, who may be nobody: then it is a monster's shot, and hurts heroes.
 */
export function throwBack(s: GameScene, p: Proj, at: { x: number; y: number } | null, owner: Hero | null, dmg: number): void {
  const sp = Math.hypot(p.vx, p.vy) || 1;
  const a = at ? Math.atan2(at.y - 3 - p.y, at.x - p.x) : Math.atan2(-p.vy, -p.vx);
  p.vx = Math.cos(a) * sp;
  p.vy = Math.sin(a) * sp;
  handBack(s, p);
  p.owner = owner;
  p.archer = undefined;
  p.dmg = dmg;
  p.life = Math.max(p.life, 1300);
  p.pierce = p.fire = p.heavy = p.web = false;
  p.back = undefined;
  p.look = undefined;
  p.poison = 0;
  p.hit.clear();
  if (!p.spin) p.spr.setRotation(a);
  p.spr.setTint(0xcfe8ff).setScale(1);
  s.fx(F.Glint, p.x, p.y, 200);
  s.sfxAt('chime', p.x, p.y);
}

/** A shot glances off a shell of mirror and flies on, turned by the curve of it. */
export function glanceOff(s: GameScene, p: Proj, m: Mon): void {
  const nx = p.x - m.x;
  const ny = p.y - (m.y - 3);
  const n = Math.hypot(nx, ny) || 1;
  const dot = (p.vx * nx + p.vy * ny) / n;
  if (dot < 0) {
    p.vx -= (2 * dot * nx) / n;
    p.vy -= (2 * dot * ny) / n;
  }
  p.hit.add(m);
  handBack(s, p);
  if (!p.spin) p.spr.setRotation(Math.atan2(p.vy, p.vx));
  s.fx(F.Glint, p.x, p.y, 160);
  s.sfxAt('chime', p.x, p.y);
  if (p.owner && !s.toldGlance) {
    s.toldGlance = true;
    s.toast('The shot glances off its shell. It takes a blow to break a mirror scarab.', 'info', p.owner);
  }
}

/** The Second Self: the blow lands again a beat later, for half. It is no blow of its own: nothing answers it. */
export function echoBlow(s: GameScene, m: Mon, dmg: number, by: Hero): void {
  s.time.delayedCall(ECHO_MS, () => {
    if (m.dead || by.dead || s.ending) return;
    s.fx(F.Glint, m.x, m.y - 6, 180);
    // `dmg` is half of what landed, multipliers and all: it is not multiplied again
    damageMon(s, m, dmg, 0, 0, 0, by, false, 'echo');
  });
}

// ---------------------------------------------------------------- sunbeams

/** Traces the beams from where the mirrors stand, lights the seals, and burns whatever stands in the light. */
export function updateBeams(s: GameScene, dt: number): void {
  const w = s.world;
  const res = w.updateBeams();
  if (!w.beams.length) return;
  for (const o of res.changed) {
    s.refreshObjSprite(o);
    if (!o.lit) continue;
    s.sfxAt('sunlit', center(o.x), center(o.y));
    s.fx(F.Sparkle, center(o.x), center(o.y) - 6, 420);
  }
  for (const p of res.solved) s.sealsLit(p);
  for (const h of s.heroes) {
    if (h.dead || !w.beamTiles.has(w.idx(tx(h.x), tx(h.y)))) continue;
    if (s.hurtHero(h, h.stats.trapDmg + s.tier.trapDmg + BEAM.dmg, h.x, h.y + 4, { knock: 0, beam: true })) s.sfxAt('sizzle', h.x, h.y);
  }
  const dmg = Math.max(1, Math.round(BEAM.mon * s.tier.hp));
  for (const m of s.mons) {
    if (m.dead || m.boss || m.def.ai === 'generator' || m.def.ai === 'reflection' || (m.def.lurks && !m.alerted)) continue;
    m.beamT = (m.beamT ?? 0) - dt;
    if (m.beamT > 0 || !w.beamTiles.has(w.idx(tx(m.x), tx(m.y)))) continue;
    m.beamT = BEAM.tick;
    damageMon(s, m, dmg, 0, 0, 0, null, false, 'tick');
    s.sfxAt('sizzle', m.x, m.y);
    s.fleck(m.x, m.y - 6, 0xfff3a8, { dy: -8, ms: 300, puff: 0.3, grow: 1.6, alpha: 0.7 });
  }
}

/**
 * The Sun Lens: a beam from the hero's hand toward where they aim. It burns every monster along it, turns at a
 * mirror on a pivot, and is thrown back once off glass. It lights what fire lights.
 */
export function sunLens(s: GameScene, h: Hero, mult: number): void {
  const w = s.world;
  let x = h.x;
  let y = h.y - 2;
  let dx = Math.cos(h.aim);
  let dy = Math.sin(h.aim);
  const pts: { x: number; y: number }[] = [{ x, y }];
  let glass = 1;
  let turned: Obj | null = null;
  for (let far = 0; far < LENS.reach; far += 2) {
    const px = x;
    const py = y;
    x += dx * 2;
    y += dy * 2;
    const cx = tx(x);
    const cy = tx(y);
    if (!w.solid(cx, cy)) {
      turned = null;
      continue;
    }
    const o = w.objAt(cx, cy);
    if (o?.def.type === 'mirror') {
      if (o === turned) continue; // on its way out of the mirror it has just turned at
      // it turns about the line of the mirror, from the mirror's middle
      const ux = Math.SQRT1_2;
      const uy = w.mirrorBack(o) ? Math.SQRT1_2 : -Math.SQRT1_2;
      const dot = dx * ux + dy * uy;
      dx = 2 * dot * ux - dx;
      dy = 2 * dot * uy - dy;
      x = center(cx);
      y = center(cy);
      pts.push({ x, y });
      turned = o;
      continue;
    }
    if (!o && glass > 0) {
      const ray = { x, y, vx: dx, vy: dy, bounces: glass, skips: 0 };
      if (rebound(w, ray, px, py)) {
        glass--;
        ({ x, y } = ray);
        dx = ray.vx;
        dy = ray.vy;
        pts.push({ x, y });
        continue;
      }
    }
    if (o) s.hitObject(o, true);
    x = px;
    y = py;
    break;
  }
  pts.push({ x, y });
  const g = s.add.graphics().setDepth(DEPTH.fx);
  g.lineStyle(5, 0xfff3a8, 0.45);
  for (let i = 1; i < pts.length; i++) g.lineBetween(pts[i - 1].x, pts[i - 1].y, pts[i].x, pts[i].y);
  g.lineStyle(1, 0xffffff, 1);
  for (let i = 1; i < pts.length; i++) g.lineBetween(pts[i - 1].x, pts[i - 1].y, pts[i].x, pts[i].y);
  s.tweens.add({ targets: g, alpha: 0, duration: 260, onComplete: () => g.destroy() });
  for (const p of pts.slice(1)) s.fx(F.Glint, p.x, p.y, 220);
  s.sfx('sunlit');
  // how near a point comes to the beam anywhere along it
  const off = (mx: number, my: number): number => {
    let best = Infinity;
    for (let i = 1; i < pts.length; i++) {
      const a = pts[i - 1];
      const b = pts[i];
      const len2 = (b.x - a.x) ** 2 + (b.y - a.y) ** 2 || 1;
      const t = Math.max(0, Math.min(1, ((mx - a.x) * (b.x - a.x) + (my - a.y) * (b.y - a.y)) / len2));
      best = Math.min(best, Math.hypot(mx - (a.x + (b.x - a.x) * t), my - (a.y + (b.y - a.y) * t)));
    }
    return best;
  };
  for (const m of s.mons) {
    if (m.dead || m.def.ai === 'reflection' || (m.def.lurks && !m.alerted) || off(m.x, m.y - 3) > LENS.r + m.r) continue;
    damageMon(s, m, LENS.dmg * mult, 0, 0, LENS.stun, h);
    s.fleck(m.x, m.y - 6, 0xfff3a8, { dy: -8, ms: 300, puff: 0.3, grow: 1.6, alpha: 0.7 });
  }
}

// ---------------------------------------------------------------- looking-glasses and reflections

/** Flecks of glass and a ring of it where a reflection was. */
function sparkle(s: GameScene, x: number, y: number): void {
  s.fx(F.Glint, x, y - 5, 260);
  for (let i = 0; i < 7; i++) {
    const a = (i / 7) * Math.PI * 2;
    s.fleck(x, y - 5, SLIVERS[i % 3], { dx: Math.cos(a) * 11, dy: Math.sin(a) * 8, rise: 4, ms: 340, size: i % 2 ? 1 : 2 });
  }
}

/** A reflection is gone, broken or faded: its glass stands empty for a while. */
function gone(s: GameScene, m: Mon, broken: boolean): void {
  m.dead = true;
  m.spr.setVisible(false);
  if (m.glass) m.glass.timer = GLASS.rest;
  if (!broken) {
    s.fx(F.Glint, m.x, m.y - 5, 220);
    return;
  }
  sparkle(s, m.x, m.y);
  s.sfxAt('shatter', m.x, m.y);
  if (!G.save!.bestiary.includes(m.def.id)) G.save!.bestiary.push(m.def.id);
}

/**
 * Every looking-glass with nobody's reflection out lets one step out, onto the tile before it, for the first hero
 * who comes near and in sight of it. The reflection is that hero's from then on.
 */
export function updateGlasses(s: GameScene, dt: number): void {
  const w = s.world;
  for (const o of w.objs) {
    if (o.def.type !== 'glass') continue;
    if (s.mons.some((m) => !m.dead && m.glass === o)) continue;
    o.timer -= dt;
    if (o.timer > 0) continue;
    const [dx, dy] = BEAM_DIRS[o.def.dir ?? 0];
    const sx = center(o.x + dx);
    const sy = center(o.y + dy);
    if (!w.walkable(o.x + dx, o.y + dy)) continue;
    // not while somebody stands where it would step out: it would be on them before they had seen it
    const h = s.heroes.find((v) => !v.dead && Math.hypot(v.x - center(o.x), v.y - center(o.y)) < GLASS.near && Math.hypot(v.x - sx, v.y - sy) > 1.6 * TILE && w.los(o.x, o.y, tx(v.x), tx(v.y)));
    if (!h) continue;
    const m = makeMon(s, o.def.flip === 'both' ? 'inverse' : 'reflection', sx, sy, null, null);
    m.glass = o;
    m.target = h;
    m.wx = h.x;
    m.wy = h.y;
    m.doze = false;
    m.hitCd = 500;
    s.mons.push(m);
    sparkle(s, sx, sy);
    s.sfxAt('chime', sx, sy);
    s.bounce(s.objSpr.get(o), 0.12);
    if (!s.toldGlass) {
      s.toldGlass = true;
      s.toast('Your reflection steps out of the glass. It moves as you move, mirrored, and no blow touches it.', 'info', h);
    }
  }
}

/**
 * One frame of a reflection. It takes every step its hero takes, mirrored the way its glass mirrors, and is
 * stopped by walls as they are, but not by a drop: it walks off an edge, and that is the end of it. So are raised
 * spikes and a sunbeam. Its touch hurts. A twin plate answers to its weight and to nothing else.
 */
export function updateReflection(s: GameScene, m: Mon, dt: number): void {
  const w = s.world;
  const h = m.target;
  const o = m.glass;
  m.hitCd -= dt;
  if (!o || !h || h.dead || Math.hypot(m.x - center(o.x), m.y - center(o.y)) > GLASS.leash || Math.hypot(h.x - center(o.x), h.y - center(o.y)) > GLASS.far) return gone(s, m, false);
  let dx = h.x - m.wx;
  let dy = h.y - m.wy;
  m.wx = h.x;
  m.wy = h.y;
  // hauled back out of a pit, or brought into a hall with the party: that is not a step
  if (Math.hypot(dx, dy) > Math.max(20, dt * 0.6)) dx = dy = 0;
  const [mx, my] = mirrored(o.def.flip, dx, dy);
  const far = Math.hypot(mx, my);
  const n = Math.max(1, Math.ceil(far / 4));
  for (let i = 0; i < n; i++) s.moveBody(m, mx / n, my / n, 4, true);
  if (Math.abs(mx) > 0.05) m.face = mx < 0 ? -1 : 1;
  m.anim += far * 14;

  const cx = tx(m.x);
  const cy = tx(m.y);
  const spikes = w.objAt(cx, cy, 'spikes');
  if (w.pit(cx, cy) || w.deep(cx, cy) || w.beamTiles.has(w.idx(cx, cy)) || (spikes?.exists && spikes.up)) return gone(s, m, true);
  const plate = w.twinAt(cx, cy);
  if (plate) s.twinPressed(plate);
  if (m.hitCd <= 0) {
    for (const v of s.heroes) {
      if (!v.dead && Math.hypot(v.x - m.x, v.y - m.y) < m.r + 5 && s.hurtHero(v, m.def.dmg, m.x, m.y, { knock: 170, glass: true })) m.hitCd = GLASS.touch;
    }
  }
  m.spr
    .setPosition(Math.round(m.x), Math.round(m.y))
    .setDepth(DEPTH.ent + m.y / 100)
    .setFrame(Math.floor(m.anim / 230) % 2)
    .setFlipX(m.face < 0)
    .setAlpha(0.8 + 0.1 * Math.sin(s.clock / 260 + m.seed))
    .clearTint();
}
