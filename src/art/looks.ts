import type { HeroLook, HeroProfile } from '../types';

// Palette keys in main, shadow, highlight order. Shared by both scales of hero art.
export const CLOTH = ['unU', 'Rro', 'HGy', 'OaY', 'kmq'];
export const HAIR = ['BbD', '213', 'OaY', 'Rro', 'Ppk', '435'];
export const SKIN = ['sS', 'ÀÁ', 'ÂÃ', 'ÄÅ', 'ÆÇ'];
export const SCARVES = ['', 'Rro', 'unU', 'HGy', 'OaY'];
export const GOLD = SCARVES.length - 1;
export const goldEarned = (p: HeroProfile): boolean => Array.isArray(p.feats) && p.feats.some(f => typeof f === 'string' && f.startsWith('deathless:'));

export function preset(color: number, gold = false): HeroLook {
  return { color, style: Number(color === 4), hair: color === 4 ? 4 : 0, skin: 0, beard: 0, scarf: gold ? GOLD : 0 };
}

export function validLook(a: HeroLook, gold: boolean): boolean {
  const within = (n: number, count: number) => Number.isInteger(n) && n >= 0 && n < count;
  return !!a && within(a.color, CLOTH.length) && within(a.style, 2) && within(a.hair, HAIR.length)
    && within(a.skin, SKIN.length) && within(a.beard, 2) && within(a.scarf, gold ? SCARVES.length : GOLD);
}

export function heroLook(p: HeroProfile): HeroLook {
  const gold = goldEarned(p);
  const color = typeof p.color === 'string' ? Number(p.color) : p.color;
  const base = preset(Number.isInteger(color) && color >= 0 && color < CLOTH.length ? color : 0, gold);
  const look = { ...base, ...p.cosmetics, color: base.color };
  return validLook(look, gold) ? look : base;
}

/** Check the hero’s achievements in the host save before granting gold. An unset scarf still auto-equips when earned. */
export function setLook(p: HeroProfile, look: HeroLook): boolean {
  const gold = goldEarned(p);
  if (!validLook(look, gold)) return false;
  const { color, style, hair, skin, beard, scarf } = look;
  p.color = color;
  p.cosmetics = { style, hair, skin, beard, ...(scarf || gold ? { scarf } : {}) };
  return true;
}
