import { solveLogically, type LogicResult } from './logic';
import { looksGood } from './specs';
import { Rng } from './rng';
import { countSolutions } from './solver';
import type { Place, Puzzle, Shape, Tier } from './types';
import { TIERS } from './types';

export interface GenSpec {
  w: number;
  h: number;
  /** Inclusive range for the number of tray pieces. */
  pieces: [number, number];
  /** Inclusive range for the number of knots. */
  knots: [number, number];
  minArea: number;
  maxArea: number;
  /** Longest side a piece may have. */
  maxSide: number;
  /** Max share of tray pieces that may be 1-wide strips (0..1). */
  maxStrips?: number;
  /** Accept only puzzles in these tiers. */
  tiers: Tier[];
  /** Highest lookahead level the logic rater may use (0..5). */
  probeLevel: number;
  /**
   * When set, every puzzle uses exactly this tray (and exactly `knots[0]`
   * knots). Only the knot layout changes from puzzle to puzzle.
   */
  fixedSet?: Shape[];
  /** With fixedSet: grey blocker bars placed instead of single knots (e.g. 1×1, 1×2, 1×3). */
  blockerSet?: Shape[];
  /** Allow blocker bars to sit against each other. */
  barsMayTouch?: boolean;
}

export interface Candidate {
  blocks: number[];
  pieces: Shape[];
  solution: Place[];
  /** Grey blocker bars, when the recipe uses bars rather than single knots. */
  bars?: Place[];
}

function shapePool(spec: GenSpec): Shape[] {
  const pool: Shape[] = [];
  for (let b = 1; b <= spec.maxSide; b++)
    for (let a = b; a <= spec.maxSide; a++) {
      const ar = a * b;
      if (ar >= spec.minArea && ar <= spec.maxArea) pool.push({ a, b });
    }
  return pool;
}

/**
 * Randomly tile the board with distinct rectangles, dropping single knots into
 * the tiling as it goes. Knots never touch each other orthogonally.
 */
export function randomTiling(rng: Rng, spec: GenSpec): Candidate | null {
  if (spec.fixedSet && spec.blockerSet) return barTiling(rng, spec, spec.fixedSet, spec.blockerSet);
  if (spec.fixedSet) return fixedTiling(rng, spec, spec.fixedSet);
  const { w, h } = spec;
  const n = w * h;
  const k = rng.int(spec.knots[0], spec.knots[1]);
  const targetCount = rng.int(spec.pieces[0], spec.pieces[1]);
  const targetArea = (n - k) / targetCount;
  const pool = shapePool(spec);
  // Each tiling gets its own taste in shapes, so trays vary from puzzle to puzzle.
  const taste = pool.map(() => 0.25 + rng.next() * 1.5);
  const breadth = rng.int(3, 8);

  const occ = new Uint8Array(n); // 0 empty, 1 piece, 2 knot
  const used = new Uint8Array(pool.length);
  const chosen: { s: number; place: Place }[] = [];
  const knots: number[] = [];
  let nodes = 0;
  let freeLeft = n;

  const rec = (start: number): boolean => {
    let i = start;
    while (i < n && occ[i]) i++;
    if (i === n) return chosen.length >= spec.pieces[0] && knots.length >= spec.knots[0];
    if (chosen.length > spec.pieces[1]) return false;
    if (++nodes > 3000) return false;
    const r = (i / w) | 0;
    const c = i % w;
    let run = 0;
    while (c + run < w && !occ[i + run]) run++;
    const options: { s: number; ow: number; oh: number; key: number }[] = [];
    // Knot option: probability tuned so the expected count lands near k.
    const knotsLeft = k - knots.length;
    if (knotsLeft > 0 && !(c > 0 && occ[i - 1] === 2) && !(r > 0 && occ[i - w] === 2)) {
      const stepsLeft = freeLeft / (targetArea + 1) + knotsLeft;
      const pk = Math.min(0.9, knotsLeft / Math.max(1, stepsLeft));
      options.push({ s: -1, ow: 1, oh: 1, key: rng.next() < pk ? 2 : -1 });
    }
    for (let s = 0; s < pool.length; s++) {
      if (used[s]) continue;
      const { a, b } = pool[s];
      for (let o = 0; o < (a === b ? 1 : 2); o++) {
        const ow = o ? b : a;
        const oh = o ? a : b;
        if (ow > run || r + oh > h) continue;
        let ok = true;
        for (let dr = 1; dr < oh && ok; dr++)
          for (let dc = 0; dc < ow; dc++)
            if (occ[i + dr * w + dc]) {
              ok = false;
              break;
            }
        if (!ok) continue;
        const ar = a * b;
        const closeness =
          (taste[s] * (b > 1 ? 1.4 : 1)) / (1 + Math.abs(ar - targetArea) / Math.max(2, targetArea * 0.4));
        options.push({ s, ow, oh, key: Math.pow(rng.next(), 1 / closeness) });
      }
    }
    options.sort((x, y) => y.key - x.key);
    for (const opt of options.slice(0, breadth)) {
      const v = opt.s < 0 ? 2 : 1;
      for (let dr = 0; dr < opt.oh; dr++) for (let dc = 0; dc < opt.ow; dc++) occ[i + dr * w + dc] = v;
      freeLeft -= opt.ow * opt.oh;
      if (opt.s < 0) knots.push(i);
      else {
        used[opt.s] = 1;
        chosen.push({ s: opt.s, place: { r, c, w: opt.ow, h: opt.oh } });
      }
      if (rec(i + opt.ow)) return true;
      if (opt.s < 0) knots.pop();
      else {
        chosen.pop();
        used[opt.s] = 0;
      }
      freeLeft += opt.ow * opt.oh;
      for (let dr = 0; dr < opt.oh; dr++) for (let dc = 0; dc < opt.ow; dc++) occ[i + dr * w + dc] = 0;
      if (nodes > 3000) return false;
    }
    return false;
  };
  if (!rec(0)) return null;
  const strips = chosen.filter((x) => pool[x.s].b === 1).length;
  if (strips > Math.ceil(chosen.length * (spec.maxStrips ?? 0.6))) return null;
  const items = chosen
    .map((x) => ({ shape: pool[x.s], place: x.place }))
    .sort((x, y) => y.shape.a * y.shape.b - x.shape.a * x.shape.b || y.shape.a - x.shape.a);
  return { blocks: knots.slice(), pieces: items.map((x) => x.shape), solution: items.map((x) => x.place) };
}

/**
 * Tile the board with exactly the given set plus a fixed number of single
 * knots. Randomised depth-first search from the first empty cell; knots are
 * dropped in as it goes and never touch each other.
 */
function fixedTiling(rng: Rng, spec: GenSpec, set: Shape[]): Candidate | null {
  const { w, h } = spec;
  const n = w * h;
  const area = set.reduce((acc, s) => acc + s.a * s.b, 0);
  const k = n - area;
  if (k < 0) return null;
  const occ = new Uint8Array(n);
  const used = new Uint8Array(set.length);
  const at: Place[] = new Array(set.length);
  const knots: number[] = [];
  let nodes = 0;
  let placed = 0;
  const LIMIT = 6000;

  const rec = (start: number): boolean => {
    let i = start;
    while (i < n && occ[i]) i++;
    if (i === n) return placed === set.length && knots.length === k;
    if (++nodes > LIMIT) return false;
    const r = (i / w) | 0;
    const c = i % w;
    let run = 0;
    while (c + run < w && !occ[i + run]) run++;
    const options: { s: number; ow: number; oh: number; key: number }[] = [];
    const knotsLeft = k - knots.length;
    if (knotsLeft > 0 && !(c > 0 && occ[i - 1] === 2) && !(r > 0 && occ[i - w] === 2)) {
      const piecesLeft = set.length - placed;
      const pk = knotsLeft / (knotsLeft + piecesLeft);
      options.push({ s: -1, ow: 1, oh: 1, key: rng.next() < pk ? 1.5 : rng.next() * 0.6 });
    }
    for (let s = 0; s < set.length; s++) {
      if (used[s]) continue;
      const { a, b } = set[s];
      for (let o = 0; o < (a === b ? 1 : 2); o++) {
        const ow = o ? b : a;
        const oh = o ? a : b;
        if (ow > run || r + oh > h) continue;
        let ok = true;
        for (let dr = 1; dr < oh && ok; dr++)
          for (let dc = 0; dc < ow; dc++)
            if (occ[i + dr * w + dc]) {
              ok = false;
              break;
            }
        if (ok) options.push({ s, ow, oh, key: rng.next() });
      }
    }
    options.sort((x, y) => y.key - x.key);
    for (const opt of options) {
      const v = opt.s < 0 ? 2 : 1;
      for (let dr = 0; dr < opt.oh; dr++) for (let dc = 0; dc < opt.ow; dc++) occ[i + dr * w + dc] = v;
      if (opt.s < 0) knots.push(i);
      else {
        used[opt.s] = 1;
        at[opt.s] = { r, c, w: opt.ow, h: opt.oh };
        placed++;
      }
      if (rec(i + opt.ow)) return true;
      if (opt.s < 0) knots.pop();
      else {
        used[opt.s] = 0;
        placed--;
      }
      for (let dr = 0; dr < opt.oh; dr++) for (let dc = 0; dc < opt.ow; dc++) occ[i + dr * w + dc] = 0;
      if (nodes > LIMIT) return false;
    }
    return false;
  };
  if (!rec(0)) return null;
  return { blocks: knots.slice().sort((x, y) => x - y), pieces: set.slice(), solution: at.slice() };
}

/**
 * Tile the board with the fixed tray plus a fixed set of grey blocker bars.
 * Bars are tiled exactly like pieces (any orientation), then the layout is
 * rejected if two bars touch, so each bar reads as its own shape.
 */
function barTiling(rng: Rng, spec: GenSpec, set: Shape[], bars: Shape[]): Candidate | null {
  const { w, h } = spec;
  const n = w * h;
  const items = [...set.map((s) => ({ s, bar: false })), ...bars.map((s) => ({ s, bar: true }))];
  if (items.reduce((acc, x) => acc + x.s.a * x.s.b, 0) !== n) return null;
  const occ = new Uint8Array(n);
  const used = new Uint8Array(items.length);
  const at: Place[] = new Array(items.length);
  let nodes = 0;
  const LIMIT = 6000;
  const barBias = 0.35 + rng.next() * 0.5;

  const rec = (start: number, placed: number): boolean => {
    let i = start;
    while (i < n && occ[i]) i++;
    if (i === n) return placed === items.length;
    if (++nodes > LIMIT) return false;
    const r = (i / w) | 0;
    const c = i % w;
    let run = 0;
    while (c + run < w && !occ[i + run]) run++;
    const options: { s: number; ow: number; oh: number; key: number }[] = [];
    for (let s = 0; s < items.length; s++) {
      if (used[s]) continue;
      const { a, b } = items[s].s;
      for (let o = 0; o < (a === b ? 1 : 2); o++) {
        const ow = o ? b : a;
        const oh = o ? a : b;
        if (ow > run || r + oh > h) continue;
        let ok = true;
        for (let dr = 1; dr < oh && ok; dr++)
          for (let dc = 0; dc < ow; dc++)
            if (occ[i + dr * w + dc]) {
              ok = false;
              break;
            }
        if (ok) options.push({ s, ow, oh, key: rng.next() * (items[s].bar ? barBias : 1) });
      }
    }
    options.sort((x, y) => y.key - x.key);
    for (const opt of options) {
      for (let dr = 0; dr < opt.oh; dr++) for (let dc = 0; dc < opt.ow; dc++) occ[i + dr * w + dc] = 1;
      used[opt.s] = 1;
      at[opt.s] = { r, c, w: opt.ow, h: opt.oh };
      if (rec(i + opt.ow, placed + 1)) return true;
      used[opt.s] = 0;
      for (let dr = 0; dr < opt.oh; dr++) for (let dc = 0; dc < opt.ow; dc++) occ[i + dr * w + dc] = 0;
      if (nodes > LIMIT) return false;
    }
    return false;
  };
  if (!rec(0, 0)) return null;

  const barPlaces = at.slice(set.length);
  // Bars must not touch each other (not even corner to edge), so each reads clearly.
  const owner = new Int8Array(n).fill(-1);
  barPlaces.forEach((p, k) => {
    for (let dr = 0; dr < p.h; dr++) for (let dc = 0; dc < p.w; dc++) owner[(p.r + dr) * w + p.c + dc] = k;
  });
  for (let i = 0; i < n && !spec.barsMayTouch; i++) {
    if (owner[i] < 0) continue;
    const r = (i / w) | 0;
    const c = i % w;
    if (c + 1 < w && owner[i + 1] >= 0 && owner[i + 1] !== owner[i]) return null;
    if (r + 1 < h && owner[i + w] >= 0 && owner[i + w] !== owner[i]) return null;
  }
  const blocks: number[] = [];
  for (let i = 0; i < n; i++) if (owner[i] >= 0) blocks.push(i);
  return { blocks, pieces: set.slice(), solution: at.slice(0, set.length), bars: barPlaces };
}

export interface GenStats {
  tries: number;
  tilings: number;
  unique: number;
  logical: number;
}

/** Generate one verified puzzle: unique solution, solvable by logic, tier in range. */
export function generatePuzzle(
  seed: string,
  spec: GenSpec,
  maxTries = 4000,
  stats?: GenStats,
  accept?: (p: Puzzle, logic: LogicResult) => boolean,
  reject?: (p: Puzzle) => boolean,
): (Puzzle & { logic: LogicResult }) | null {
  const rng = new Rng(seed);
  for (let t = 0; t < maxTries; t++) {
    if (stats) stats.tries++;
    const cand = randomTiling(rng, spec);
    if (!cand) continue;
    if (stats) stats.tilings++;
    const shell: Puzzle = {
      id: '',
      w: spec.w,
      h: spec.h,
      blocks: cand.blocks,
      pieces: cand.pieces,
      solution: cand.solution,
      bars: cand.bars,
      rating: null as never,
    };
    if (!looksGood(shell)) continue;
    if (reject?.(shell)) continue;
    const verdict = verify(spec.w, spec.h, cand, spec.probeLevel);
    if (!verdict.unique) continue;
    if (stats) stats.unique++;
    if (!verdict.logical) continue;
    if (stats) stats.logical++;
    if (!spec.tiers.includes(verdict.rating.tier)) continue;
    const puzzle = { ...shell, rating: verdict.rating, logic: verdict.logic! };
    if (accept && !accept(puzzle, verdict.logic!)) continue;
    return puzzle;
  }
  return null;
}

export function verify(w: number, h: number, cand: Candidate, probeLevel = 5) {
  const count = countSolutions(w, h, cand.blocks, cand.pieces, 2);
  const unique = count.count === 1 && !count.aborted;
  if (!unique) return { unique, logical: false, rating: null as never };
  const logic = solveLogically(w, h, cand.blocks, cand.pieces, probeLevel);
  return { unique, logical: logic.solved, rating: logic.rating, logic };
}

export const tierIndex = (t: Tier) => TIERS.indexOf(t);
