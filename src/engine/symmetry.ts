import type { Place, Puzzle } from './types';

/**
 * The 8 symmetries of a square board (4 rotations × optional mirror).
 * Rotating or mirroring a puzzle keeps its solution unique and its difficulty
 * identical, but it looks like a different board.
 */
export function mapCell(t: number, n: number, r: number, c: number): [number, number] {
  for (let k = 0; k < (t & 3); k++) [r, c] = [c, n - 1 - r];
  if (t & 4) c = n - 1 - c;
  return [r, c];
}

export function mapPlace(t: number, n: number, p: Place): Place {
  const [r1, c1] = mapCell(t, n, p.r, p.c);
  const [r2, c2] = mapCell(t, n, p.r + p.h - 1, p.c + p.w - 1);
  return { r: Math.min(r1, r2), c: Math.min(c1, c2), w: Math.abs(c2 - c1) + 1, h: Math.abs(r2 - r1) + 1 };
}

export function transformPuzzle(p: Puzzle, t: number): Puzzle {
  if (t % 8 === 0 || p.w !== p.h) return p;
  const n = p.w;
  const blocks = p.blocks
    .map((b) => {
      const [r, c] = mapCell(t, n, Math.floor(b / n), b % n);
      return r * n + c;
    })
    .sort((a, b) => a - b);
  return {
    ...p,
    blocks,
    solution: p.solution.map((s) => mapPlace(t, n, s)),
    ...(p.bars ? { bars: p.bars.map((b) => mapPlace(t, n, b)) } : {}),
  };
}

/** Same layout up to rotation/mirroring → same key. */
export function canonicalKey(blocks: number[], n: number): string {
  const forms: string[] = [];
  for (let t = 0; t < 8; t++)
    forms.push(
      blocks
        .map((b) => {
          const [r, c] = mapCell(t, n, Math.floor(b / n), b % n);
          return r * n + c;
        })
        .sort((a, b) => a - b)
        .join('.'),
    );
  return forms.sort()[0];
}
