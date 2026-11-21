import type { GenSpec } from './generator';
import type { Puzzle, Shape, Tier } from './types';

/**
 * Blokdle is always played on the same 8×8 board with the same eight blocks.
 * Only the six knots move from day to day, so players get to know their set
 * the way you get to know a physical puzzle box.
 */
export const BOARD = { w: 8, h: 8 };

/** The set, largest first. 58 cells + 6 blocker cells = 64. */
export const PATCH_SET: Shape[] = [
  { a: 4, b: 3 },
  { a: 6, b: 2 },
  { a: 3, b: 3 },
  { a: 7, b: 1 },
  { a: 3, b: 2 },
  { a: 5, b: 1 },
  { a: 2, b: 2 },
  { a: 3, b: 1 },
];

/** Grey blocker bars: one each of 1×1, 1×2 and 1×3. Only where they sit changes. */
export const BLOCKER_SET: Shape[] = [
  { a: 3, b: 1 },
  { a: 2, b: 1 },
  { a: 1, b: 1 },
];

export const KNOTS = BOARD.w * BOARD.h - PATCH_SET.reduce((s, p) => s + p.a * p.b, 0);

/** Generator settings for harvesting the deck (see scripts/harvest.ts). */
export const DECK_SPEC: GenSpec = {
  w: BOARD.w,
  h: BOARD.h,
  pieces: [PATCH_SET.length, PATCH_SET.length],
  knots: [KNOTS, KNOTS],
  minArea: 1,
  maxArea: 64,
  maxSide: 8,
  tiers: ['gentle', 'steady', 'tricky', 'fiendish'],
  probeLevel: 5,
  fixedSet: PATCH_SET,
  blockerSet: BLOCKER_SET,
  barsMayTouch: true,
};

/** Aesthetic gate used by the generator: at most two corners blocked. */
export function looksGood(p: Puzzle): boolean {
  const { w, h, blocks } = p;
  const corners = [0, w - 1, (h - 1) * w, h * w - 1].filter((c) => blocks.includes(c)).length;
  return corners <= 2;
}

/** Unlimited difficulty choices. */
export const UNLIMITED_TIERS: Tier[] = ['steady', 'tricky', 'fiendish'];

/** Spare lifts per game. Uniform on purpose: "three spares" is the whole rule. */
export const SPARES = 3;
