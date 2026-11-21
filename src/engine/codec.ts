import type { Place, Puzzle, Rating, Shape, Tier } from './types';

/** Compact on-disk form used by the curated banks. */
export interface PackedPuzzle {
  w: number;
  h: number;
  /** knot cell indices */
  k: number[];
  /** solution placements [r, c, w, h], one per piece, largest piece first */
  s: [number, number, number, number][];
  /** tier */
  t: Tier;
  /** rating score */
  sc: number;
  /** rating detail: direct, lookahead, deep */
  d: [number, number, number];
  /** blocker bars [r, c, w, h] */
  b?: [number, number, number, number][];
}

export function pack(p: Puzzle): PackedPuzzle {
  return {
    w: p.w,
    h: p.h,
    k: p.blocks.slice(),
    s: p.solution.map((x) => [x.r, x.c, x.w, x.h]),
    t: p.rating.tier,
    sc: p.rating.score,
    d: [p.rating.direct, p.rating.lookahead, p.rating.deep],
    ...(p.bars ? { b: p.bars.map((x) => [x.r, x.c, x.w, x.h] as [number, number, number, number]) } : {}),
  };
}

export function unpack(id: string, x: PackedPuzzle): Puzzle {
  const solution: Place[] = x.s.map(([r, c, w, h]) => ({ r, c, w, h }));
  const pieces: Shape[] = solution.map((s) => ({ a: Math.max(s.w, s.h), b: Math.min(s.w, s.h) }));
  const rating: Rating = { tier: x.t, score: x.sc, direct: x.d[0], lookahead: x.d[1], deep: x.d[2] };
  const bars = x.b?.map(([r, c, w, h]) => ({ r, c, w, h }));
  return { id, w: x.w, h: x.h, blocks: x.k.slice(), pieces, solution, rating, ...(bars ? { bars } : {}) };
}

/** Stable fingerprint, used to avoid repeats. Ignores rating. */
export function signature(p: { w: number; h: number; blocks: number[]; pieces: Shape[] }): string {
  const tray = p.pieces
    .map((s) => `${s.b}x${s.a}`)
    .sort()
    .join(',');
  return `${p.w}x${p.h}|${p.blocks.slice().sort((a, b) => a - b).join('.')}|${tray}`;
}

/** Tray-only fingerprint, to avoid the same set of pieces on nearby days. */
export function traySignature(p: { pieces: Shape[] }): string {
  return p.pieces
    .map((s) => `${s.b}x${s.a}`)
    .sort()
    .join(',');
}
