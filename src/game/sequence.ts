// Count released attacks, including misses. Cooldown checks and cancelled wind-ups never advance the sequence.
export type Beat = 0 | 1 | 2 | 3;
export interface Combo {
  id: string;
  slot: number;
  next: 2 | 3;
  left: number;
}

export const COMBO_MS = 900;
export const SWORD_STEP = 5;

export function nextBeat(combo: Combo | undefined, id: string, slot: number, charge = 0): Beat {
  if (id !== 'fists' && id !== 'sword' && id !== 'longsword' && id !== 'club' && id !== 'spear') return 0;
  // Allow for a finger lifting just after the spear's minimum wind-up. A deliberate hold stands alone.
  if (id === 'spear' && charge > 0.15) return 0;
  return combo && combo.id === id && combo.slot === slot && combo.left > 0 ? combo.next : 1;
}

export function afterStrike(id: string, slot: number, beat: Beat): Combo | undefined {
  return beat === 1 || beat === 2 ? { id, slot, next: beat === 1 ? 2 : 3, left: COMBO_MS } : undefined;
}

interface Blow {
  range: number;
  half: number;
  dmg: number;
  knock: number;
  heft: number;
}

/** Leave the shared weapon definitions untouched. A finisher changes the shove much more than the damage. */
export function sequenceSwing<T extends Blow>(base: T, id: string, beat: Beat): T & { beat?: Beat } {
  if (!beat) return base;
  const swing = { ...base, beat };
  if (id === 'longsword') swing.half = beat === 3 ? 1.72 : 1.46;
  if (beat === 3) {
    swing.dmg *= 1.1;
    swing.heft = Math.min(1, base.heft + 0.2);
    swing.knock *= id === 'sword' ? 1.7 : id === 'fists' ? 1.6 : 1.35;
    if (id === 'spear') swing.range = 49;
  }
  return swing;
}

/** Two quick jabs and a longer recovery. Even fully upgraded, a jab plus wind-up outlasts its stun. */
export function attackCooldown(base: number, id: string, beat: Beat): number {
  if (id !== 'spear' || !beat) return base;
  return beat === 3 ? base + 120 : base - 80;
}
