import type { Place, Shape } from './types';

export interface CountResult {
  count: number;
  nodes: number;
  aborted: boolean;
  /** The first solution found (piece-aligned), if any. */
  first: Place[] | null;
}

/**
 * Exhaustive exact-cover counter. Because pieces are rectangles, the first empty
 * cell in row-major order must be the top-left corner of whichever piece covers
 * it, which keeps the search tight. Stops after `limit` solutions.
 */
export function countSolutions(
  w: number,
  h: number,
  blocks: readonly number[],
  pieces: readonly Shape[],
  limit = 2,
  nodeLimit = 3_000_000,
): CountResult {
  const n = w * h;
  const occ = new Uint8Array(n);
  for (const b of blocks) occ[b] = 1;
  let free = 0;
  for (let i = 0; i < n; i++) if (!occ[i]) free++;
  let total = 0;
  for (const p of pieces) total += p.a * p.b;
  const res: CountResult = { count: 0, nodes: 0, aborted: false, first: null };
  if (free !== total) return res;

  const used = new Uint8Array(pieces.length);
  const cur: Place[] = new Array(pieces.length);

  const fill = (i: number, ow: number, oh: number, v: number) => {
    for (let dr = 0; dr < oh; dr++) {
      const base = i + dr * w;
      for (let dc = 0; dc < ow; dc++) occ[base + dc] = v;
    }
  };
  const fits = (i: number, ow: number, oh: number, run: number, r: number) => {
    if (ow > run || r + oh > h) return false;
    for (let dr = 1; dr < oh; dr++) {
      const base = i + dr * w;
      for (let dc = 0; dc < ow; dc++) if (occ[base + dc]) return false;
    }
    return true;
  };

  const rec = (start: number) => {
    if (res.count >= limit || res.aborted) return;
    let i = start;
    while (i < n && occ[i]) i++;
    if (i === n) {
      res.count++;
      if (!res.first) res.first = cur.map((p) => ({ ...p }));
      return;
    }
    if (++res.nodes > nodeLimit) {
      res.aborted = true;
      return;
    }
    const r = (i / w) | 0;
    const c = i % w;
    let run = 0;
    while (c + run < w && !occ[i + run]) run++;
    for (let p = 0; p < pieces.length; p++) {
      if (used[p]) continue;
      const { a, b } = pieces[p];
      for (let o = 0; o < (a === b ? 1 : 2); o++) {
        const ow = o ? b : a;
        const oh = o ? a : b;
        if (!fits(i, ow, oh, run, r)) continue;
        fill(i, ow, oh, 1);
        used[p] = 1;
        cur[p] = { r, c, w: ow, h: oh };
        rec(i + ow);
        used[p] = 0;
        fill(i, ow, oh, 0);
        if (res.count >= limit || res.aborted) return;
      }
    }
  };
  rec(0);
  return res;
}
