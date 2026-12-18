// One mark per living monster, shared by everyone hitting it. A slow from a lantern or
// whirlpool is neither soaking nor frost. All deadlines use the host's simulation clock.
export interface Marked {
  markUntil?: number;
  element?: 'water' | 'ice';
}

export const FROST_MS = 3000;
export const FREEZE_MS = 1100;
export const SHATTER_BONUS = 3;

export function activeMark(m: Marked, now: number): Marked['element'] {
  return now < (m.markUntil ?? 0) ? m.element : undefined;
}

export function soak(m: Marked, now: number, duration: number): void {
  m.element = 'water';
  m.markUntil = now + duration;
}

/** Nova leaves ice even on a dry target. Only a wet target freezes in place. */
export function frost(m: Marked & { slowT: number }, now: number): boolean {
  const freeze = activeMark(m, now) === 'water';
  m.slowT = FROST_MS;
  m.element = 'ice';
  m.markUntil = now + FROST_MS;
  return freeze;
}

/** A single heavy blow gets the bonus. The ordinary movement slow runs its course. */
export function shatter(m: Marked, now: number): boolean {
  if (activeMark(m, now) !== 'ice') return false;
  m.element = undefined;
  return true;
}
