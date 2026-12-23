import type { HeroLook, HeroProfile } from '../types';

// The first two colours are also the wardrobe swatches. Then come sunlight and a small glint.
export const CLOTH = ['unUc', 'Rro!', 'HGyY', 'OaYw', 'kmqè'];
export const HAIR = ['Bb:D', '213E', 'Oa!Y', 'Rro!', 'Ppkq', '435w'];
export const SKIN = ['sSÀ', 'ÀÁè', 'ÂÃs', 'ÄÅÂ', 'ÆÇé'];
export const SCARVES = ['', CLOTH[1], CLOTH[0], CLOTH[2], CLOTH[3]];

/** Hair # % + X, cloth T t E F, skin s S h. Both scales use the same drawing keys. */
export function heroDyes(a: HeroLook): Record<string, string> {
  const [T, t, E, F] = CLOTH[a.color];
  const [s, S, h] = SKIN[a.skin];
  const [main, shade, light, glint] = HAIR[a.hair];
  return { T, t, E, F, s, S, h, '#': main, '%': shade, '+': light, X: glint };
}

export const GOLD = SCARVES.length - 1;
export const goldEarned = (p: HeroProfile): boolean => Array.isArray(p.feats) && p.feats.some(f => typeof f === 'string' && f.startsWith('deathless:'));

export function preset(color: number, gold = false): HeroLook {
  return { color, style: Number(color === 4), hair: color === 4 ? 4 : 0, skin: 0, beard: 0, scarf: gold ? GOLD : 0 };
}

export function validLook(a: HeroLook, gold: boolean): boolean {
  const within = (n: number, count: number) => Number.isInteger(n) && n >= 0 && n < count;
  return !!a && within(a.color, CLOTH.length) && within(a.style, 4) && within(a.hair, HAIR.length)
    && [a.head, a.cape, a.pose].every(v => v === undefined || within(v, 3))
    && (a.pin === undefined || within(a.pin, 3))
    && within(a.skin, SKIN.length) && within(a.beard, 2) && within(a.scarf, gold ? SCARVES.length : GOLD);
}

export function lockReason(p: HeroProfile, key: keyof HeroLook, value: number): string {
  const earned = (id: string) => (Array.isArray(p.feats) && p.feats.includes(id))
    || (Array.isArray(p.honours?.halfway) && p.honours.halfway.includes(id));
  if (key === 'scarf' && value === GOLD && !goldEarned(p)) return 'Clear a route without falling';
  if (key === 'head' && value === 1 && !p.honours?.flawless) return 'Beat the Chief without taking a hit in his hall';
  if (key === 'head' && value === 2 && !p.honours?.reeds) return 'Find all seven Mire secrets across the three tiers';
  if (key === 'cape' && value === 2 && !earned('clear:map3:3')) return 'Defeat the Sexton on Legend';
  if (key === 'pin' && value && (p.honours?.rescues ?? 0) < (value === 1 ? 1 : 10)) return value === 1 ? 'Rescue another hero' : 'Rescue ten other heroes';
  if ((key === 'style' && value === 2 || key === 'cape' && value === 1) && !earned('half:map1')) return 'Reach the halfway fire in the Woods';
  if ((key === 'style' && value === 3 || key === 'pose' && value === 1) && !earned('half:map2')) return 'Reach the halfway fire in the Mire';
  if (key === 'pose' && value === 2 && !earned('half:map3')) return 'Reach the halfway fire in the Graves';
  return '';
}

function allowed(p: HeroProfile, a: HeroLook): boolean {
  return validLook(a, goldEarned(p)) && (['style', 'head', 'cape', 'pin', 'pose'] as const)
    .every(key => !lockReason(p, key, a[key] ?? 0));
}

export function heroLook(p: HeroProfile): HeroLook {
  const gold = goldEarned(p);
  const color = typeof p.color === 'string' ? Number(p.color) : p.color;
  const base = preset(Number.isInteger(color) && color >= 0 && color < CLOTH.length ? color : 0, gold);
  const look = { ...base, ...p.cosmetics, color: base.color };
  return allowed(p, look) ? look : base;
}

/** Check the hero’s achievements in the host save before granting gold. An unset scarf still auto-equips when earned. */
export function setLook(p: HeroProfile, look: HeroLook): boolean {
  const gold = goldEarned(p);
  if (!allowed(p, look)) return false;
  const { color, style, hair, skin, beard, scarf } = look;
  p.color = color;
  p.cosmetics = { style, hair, skin, beard, ...(scarf || gold ? { scarf } : {}) };
  for (const key of ['head', 'cape', 'pin', 'pose'] as const) if (look[key]) p.cosmetics[key] = look[key];
  return true;
}
