// Where the Sunken Bell's voice falls, and the numbers of its fight: plain arithmetic, with nothing of the engine
// in it, so the rules can be checked without a screen.
import { TILE } from '../types';

/** Blows that make it answer (`enraged` in its last phase), the least ms between two that count, and how long it waits before it tolls unasked. */
export const STROKES = { need: 4, enraged: 3, apart: 170, own: 3200 };
/**
 * A toll: its warning, the gap before the other half is struck when it tolls twice, and how long it hangs still
 * afterwards. Its voice reaches `band` pixels past the bell into the other half, so being beside the bell is not
 * being behind it.
 */
export const TOLL = { wind: 1080, second: 910, rest: 960, band: 17, knock: 180 };

/** The first note spares a band between two circles. The next draws the party back under the Bell. */
export const UNDERTONE = { inner: 38, outer: 70, return: 29, wind: 1060, second: 850, knock: 145 };

export function quietBand(back: boolean) {
  return back ? { inner: 0, outer: UNDERTONE.return } : { inner: UNDERTONE.inner, outer: UNDERTONE.outer };
}

export const ringing = (mode: string) => mode === 'tollWind' || mode === 'echoWind' || mode === 'pealWind' || mode === 'undertone';

export type Box = { x0: number; y0: number; x1: number; y1: number };
type Arena = { x0: number; y0: number; x1: number; y1: number };
type At = { x: number; y: number };

/** The belfry, in pixels. */
export const hallOf = (a: Arena): Box => ({ x0: a.x0 * TILE, y0: a.y0 * TILE, x1: (a.x1 + 1) * TILE, y1: (a.y1 + 1) * TILE });

/** The half a toll fills: west and east are 0/1, north and south are 2/3. Flip the low bit to cross back. */
export function tollHalf(a: Arena, bell: At, side: number): Box {
  const h = hallOf(a);
  if (side >= 2) return side === 2 ? { ...h, y1: bell.y + TOLL.band } : { ...h, y0: bell.y - TOLL.band };
  return side === 0 ? { ...h, x1: bell.x + TOLL.band } : { ...h, x0: bell.x - TOLL.band };
}

/** A quarter of the belfry, clockwise from the north-east. */
export function pealQuarter(a: Arena, bell: At, q: number): Box {
  const h = hallOf(a);
  const east = q === 0 || q === 1;
  const south = q === 1 || q === 2;
  return { x0: east ? bell.x : h.x0, x1: east ? h.x1 : bell.x, y0: south ? bell.y : h.y0, y1: south ? h.y1 : bell.y };
}

export const within = (b: Box, x: number, y: number): boolean => x >= b.x0 && x < b.x1 && y >= b.y0 && y < b.y1;

/** The undertone pushes or pulls toward the quiet band, and stops at the hall walls. */
export function undertoneKnock(hall: Box, bell: At, hero: At, band: ReturnType<typeof quietBand>): number {
  if (!within(hall, hero.x, hero.y)) return 0;
  const d = Math.hypot(hero.x - bell.x, hero.y - bell.y);
  return d < band.inner ? UNDERTONE.knock : d > band.outer ? -UNDERTONE.knock : 0;
}

/** The quarter someone stands in, as pealQuarter numbers them. */
export const quarterOf = (bell: At, h: At): number => (h.x >= bell.x ? (h.y < bell.y ? 0 : 1) : h.y >= bell.y ? 2 : 3);
export const strokesNeeded = (phase: number): number => (phase >= 2 ? STROKES.enraged : STROKES.need);
