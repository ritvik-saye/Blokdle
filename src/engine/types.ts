/** A rectangle shape in canonical form: a >= b. */
export interface Shape {
  a: number;
  b: number;
}

/** A concrete placement on the board. w = columns spanned, h = rows spanned. */
export interface Place {
  r: number;
  c: number;
  w: number;
  h: number;
}

export type Tier = 'gentle' | 'steady' | 'tricky' | 'fiendish';

export const TIERS: Tier[] = ['gentle', 'steady', 'tricky', 'fiendish'];

export interface Rating {
  tier: Tier;
  /** Continuous difficulty score from the logic rater. */
  score: number;
  /** Count of single-step deductions (only spot / only fit). */
  direct: number;
  /** Count of short "what if" eliminations. */
  lookahead: number;
  /** Count of long or nested "what if" eliminations. */
  deep: number;
}

export interface Puzzle {
  id: string;
  w: number;
  h: number;
  /** Indices (r * w + c) of fixed knot cells. */
  blocks: number[];
  /** Tray pieces, sorted largest first. */
  pieces: Shape[];
  /** Solution placement for each piece (aligned with pieces). */
  solution: Place[];
  /** Grey blocker bars covering exactly the `blocks` cells (absent: draw each block alone). */
  bars?: Place[];
  rating: Rating;
}

export const shapeName = (s: Shape) => `${s.b}×${s.a}`;
export const area = (s: Shape) => s.a * s.b;
