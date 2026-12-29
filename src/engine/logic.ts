import type { Place, Rating, Shape, Tier } from './types';

/**
 * A human-style solver. It only uses reasoning a player can do by looking at the
 * board, and it records each step so we can (a) grade difficulty and (b) explain
 * the solution afterwards.
 *
 *  Direct steps
 *   - "only spot":  a piece has exactly one legal place left.
 *   - "only fit":   an empty square can only be covered by one placement.
 *  A placement is legal if it fits, and every pocket of empty squares it creates
 *  has an area that some of the remaining pieces could add up to.
 *
 *  Lookahead steps ("what if")
 *   - assume a placement, follow direct steps a few moves deep, and if that hits
 *     a dead end, rule the placement out.
 *  Deep steps
 *   - the same, but the dead end only appears after a long chain, or needs a
 *     lookahead inside the lookahead.
 */

export interface Cand {
  p: number;
  r: number;
  c: number;
  w: number;
  h: number;
  key: number;
}

export type LogicStep =
  | { kind: 'spot'; p: number; place: Place }
  | { kind: 'fit'; cell: number; p: number; place: Place }
  | { kind: 'rule-out'; p: number; place: Place; depth: number; deep: boolean };

type Status = 'solved' | 'contradiction' | 'stuck' | 'limit';

export class State {
  occ: Int16Array; // -2 knot, -1 empty, >=0 piece index
  placed: Uint8Array;
  placedCount: number;
  elim: Set<number>;
  constructor(
    public w: number,
    public h: number,
    public pieces: readonly Shape[],
    blocks?: readonly number[],
  ) {
    this.occ = new Int16Array(w * h).fill(-1);
    if (blocks) for (const b of blocks) this.occ[b] = -2;
    this.placed = new Uint8Array(pieces.length);
    this.placedCount = 0;
    this.elim = new Set();
  }
  clone(): State {
    const s = new State(this.w, this.h, this.pieces);
    s.occ.set(this.occ);
    s.placed.set(this.placed);
    s.placedCount = this.placedCount;
    s.elim = new Set(this.elim);
    return s;
  }
  apply(c: Cand) {
    const { w } = this;
    for (let dr = 0; dr < c.h; dr++)
      for (let dc = 0; dc < c.w; dc++) this.occ[(c.r + dr) * w + c.c + dc] = c.p;
    this.placed[c.p] = 1;
    this.placedCount++;
  }
}

/** Scratch buffers shared across calls (single-threaded). */
let stampBuf = new Int32Array(0);
let stamp = 1;
let stack = new Int32Array(0);

function ensureBuffers(n: number) {
  if (stampBuf.length < n) {
    stampBuf = new Int32Array(n);
    stack = new Int32Array(n);
    stamp = 1;
  }
}

export function subsetSums(areas: number[], max: number): Uint8Array {
  const ok = new Uint8Array(max + 1);
  ok[0] = 1;
  for (const a of areas) for (let s = max; s >= a; s--) if (ok[s - a]) ok[s] = 1;
  return ok;
}

function candKey(n: number, p: number, vertical: number, cell: number) {
  return (p * 2 + vertical) * n + cell;
}

/** All legal placements per piece in the current state. */
export function candidates(s: State): Cand[][] {
  const { w, h, pieces, occ } = s;
  const n = w * h;
  ensureBuffers(n);
  const remainingAreas: number[] = [];
  let totalRemaining = 0;
  for (let p = 0; p < pieces.length; p++)
    if (!s.placed[p]) {
      const ar = pieces[p].a * pieces[p].b;
      remainingAreas.push(ar);
      totalRemaining += ar;
    }
  const out: Cand[][] = pieces.map(() => []);
  // Cache subset sums by excluded area (pieces have distinct shapes but may share area).
  const sumsByArea = new Map<number, Uint8Array>();

  for (let p = 0; p < pieces.length; p++) {
    if (s.placed[p]) continue;
    const { a, b } = pieces[p];
    const ar = a * b;
    let sums = sumsByArea.get(ar);
    if (!sums) {
      const rest = remainingAreas.slice();
      rest.splice(rest.indexOf(ar), 1);
      sums = subsetSums(rest, totalRemaining);
      sumsByArea.set(ar, sums);
    }
    for (let o = 0; o < (a === b ? 1 : 2); o++) {
      const ow = o ? b : a;
      const oh = o ? a : b;
      for (let r = 0; r + oh <= h; r++) {
        for (let c = 0; c + ow <= w; c++) {
          const key = candKey(n, p, o, r * w + c);
          if (s.elim.has(key)) continue;
          let free = true;
          for (let dr = 0; dr < oh && free; dr++) {
            const base = (r + dr) * w + c;
            for (let dc = 0; dc < ow; dc++)
              if (occ[base + dc] !== -1) {
                free = false;
                break;
              }
          }
          if (!free) continue;
          if (!pocketsOk(s, r, c, ow, oh, sums)) continue;
          out[p].push({ p, r, c, w: ow, h: oh, key });
        }
      }
    }
  }
  return out;
}

/** After hypothetically placing (r,c,ow,oh), check every pocket it touches. */
function pocketsOk(s: State, r: number, c: number, ow: number, oh: number, sums: Uint8Array): boolean {
  const { w, h, occ } = s;
  for (let dr = 0; dr < oh; dr++)
    for (let dc = 0; dc < ow; dc++) occ[(r + dr) * w + c + dc] = -3;
  const cur = ++stamp;
  let ok = true;
  const check = (rr: number, cc: number) => {
    if (!ok || rr < 0 || cc < 0 || rr >= h || cc >= w) return;
    const start = rr * w + cc;
    if (occ[start] !== -1 || stampBuf[start] === cur) return;
    // flood fill
    let sp = 0;
    let size = 0;
    stack[sp++] = start;
    stampBuf[start] = cur;
    while (sp) {
      const i = stack[--sp];
      size++;
      const ir = (i / w) | 0;
      const ic = i - ir * w;
      if (ic > 0 && occ[i - 1] === -1 && stampBuf[i - 1] !== cur) {
        stampBuf[i - 1] = cur;
        stack[sp++] = i - 1;
      }
      if (ic < w - 1 && occ[i + 1] === -1 && stampBuf[i + 1] !== cur) {
        stampBuf[i + 1] = cur;
        stack[sp++] = i + 1;
      }
      if (ir > 0 && occ[i - w] === -1 && stampBuf[i - w] !== cur) {
        stampBuf[i - w] = cur;
        stack[sp++] = i - w;
      }
      if (ir < h - 1 && occ[i + w] === -1 && stampBuf[i + w] !== cur) {
        stampBuf[i + w] = cur;
        stack[sp++] = i + w;
      }
    }
    if (size >= sums.length || !sums[size]) ok = false;
  };
  for (let dc = 0; dc < ow && ok; dc++) {
    check(r - 1, c + dc);
    check(r + oh, c + dc);
  }
  for (let dr = 0; dr < oh && ok; dr++) {
    check(r + dr, c - 1);
    check(r + dr, c + ow);
  }
  for (let dr = 0; dr < oh; dr++)
    for (let dc = 0; dc < ow; dc++) occ[(r + dr) * w + c + dc] = -1;
  return ok;
}

const toPlace = (c: Cand): Place => ({ r: c.r, c: c.c, w: c.w, h: c.h });

/** Apply direct deductions until stuck. Optionally stop after `maxPlacements`. */
export function propagate(s: State, maxPlacements: number, log?: LogicStep[]): Status {
  let placedHere = 0;
  const n = s.w * s.h;
  for (;;) {
    if (s.placedCount === s.pieces.length) return 'solved';
    if (placedHere >= maxPlacements) return 'limit';
    const cands = candidates(s);
    let forced: Cand | null = null;
    for (let p = 0; p < cands.length; p++) {
      if (s.placed[p]) continue;
      if (cands[p].length === 0) return 'contradiction';
      if (!forced && cands[p].length === 1) forced = cands[p][0];
    }
    if (forced) {
      s.apply(forced);
      placedHere++;
      log?.push({ kind: 'spot', p: forced.p, place: toPlace(forced) });
      continue;
    }
    const cover = new Int16Array(n);
    const last: (Cand | null)[] = new Array(n).fill(null);
    for (const list of cands)
      for (const c of list)
        for (let dr = 0; dr < c.h; dr++)
          for (let dc = 0; dc < c.w; dc++) {
            const i = (c.r + dr) * s.w + c.c + dc;
            cover[i]++;
            last[i] = c;
          }
    let fitCell = -1;
    for (let i = 0; i < n; i++) {
      if (s.occ[i] !== -1) continue;
      if (cover[i] === 0) return 'contradiction';
      if (fitCell < 0 && cover[i] === 1) fitCell = i;
    }
    if (fitCell >= 0) {
      const c = last[fitCell]!;
      s.apply(c);
      placedHere++;
      log?.push({ kind: 'fit', cell: fitCell, p: c.p, place: toPlace(c) });
      continue;
    }
    return 'stuck';
  }
}

interface Probe {
  /** Max placements followed inside a "what if". */
  depth: number;
  /** Only probe the most constrained pieces / squares. */
  narrow: boolean;
  /** Allow a nested lookahead inside the probe. */
  nested: boolean;
}

/** Candidate placements a person would naturally try first: the tightest pieces and squares. */
function probeOrder(s: State, narrow: boolean): Cand[] {
  const cands = candidates(s);
  const n = s.w * s.h;
  const seen = new Set<number>();
  const out: Cand[] = [];
  const pieceLists = cands
    .map((l, p) => ({ l, p }))
    .filter((x) => !s.placed[x.p])
    .sort((x, y) => x.l.length - y.l.length);
  for (const { l } of pieceLists) {
    if (narrow && l.length > 3) break;
    for (const c of l) if (!seen.has(c.key)) (seen.add(c.key), out.push(c));
  }
  if (narrow) {
    const byCell: Cand[][] = Array.from({ length: n }, () => []);
    for (const l of cands)
      for (const c of l)
        for (let dr = 0; dr < c.h; dr++)
          for (let dc = 0; dc < c.w; dc++) byCell[(c.r + dr) * s.w + c.c + dc].push(c);
    const cells = byCell
      .map((l, i) => ({ l, i }))
      .filter((x) => s.occ[x.i] === -1 && x.l.length === 2);
    for (const { l } of cells) for (const c of l) if (!seen.has(c.key)) (seen.add(c.key), out.push(c));
  }
  return out;
}

/** Does assuming `c` lead to a dead end within the probe's budget? */
function refutes(s: State, c: Cand, probe: Probe): boolean {
  const t = s.clone();
  t.apply(c);
  let budget = probe.depth;
  for (;;) {
    const st = propagate(t, budget);
    if (st === 'contradiction') return true;
    if (st !== 'stuck' || !probe.nested) return false;
    // nested: one inner short lookahead
    const inner = probeOrder(t, true);
    let progressed = false;
    for (const ic of inner) {
      if (refutes(t, ic, { depth: 3, narrow: true, nested: false })) {
        t.elim.add(ic.key);
        progressed = true;
        break;
      }
    }
    if (!progressed) return false;
    budget = Math.max(1, budget - 1);
  }
}

export interface LogicResult {
  solved: boolean;
  steps: LogicStep[];
  rating: Rating;
  /** Number of legal placements at the start, averaged per piece. */
  openness: number;
  /** Hardest probe level needed (-1 = direct steps only). */
  maxLevel: number;
  /** Rounds of lookahead used, per level. */
  rounds: number[];
}

/**
 * Lookahead techniques from easiest to hardest. A round at a level tests every
 * candidate the technique considers and rules out all that fail.
 */
export const PROBES: { probe: Probe; weight: number; deep: boolean; label: string }[] = [
  { probe: { depth: 2, narrow: true, nested: false }, weight: 3, deep: false, label: 'short what-if on a tight piece' },
  { probe: { depth: 4, narrow: true, nested: false }, weight: 5, deep: false, label: 'what-if on a tight piece' },
  { probe: { depth: 2, narrow: false, nested: false }, weight: 6, deep: false, label: 'short what-if anywhere' },
  { probe: { depth: 4, narrow: false, nested: false }, weight: 9, deep: true, label: 'what-if anywhere' },
  { probe: { depth: 7, narrow: false, nested: false }, weight: 13, deep: true, label: 'long what-if chain' },
  { probe: { depth: 5, narrow: true, nested: true }, weight: 18, deep: true, label: 'what-if inside a what-if' },
];

export function solveLogically(
  w: number,
  h: number,
  blocks: readonly number[],
  pieces: readonly Shape[],
  maxProbeLevel = PROBES.length - 1,
): LogicResult {
  const s = new State(w, h, pieces, blocks);
  const steps: LogicStep[] = [];
  const start = candidates(s);
  const openness = start.reduce((acc, l) => acc + l.length, 0) / pieces.length;
  const rounds = PROBES.map(() => 0);
  let score = 0;
  let direct = 0;
  let lookahead = 0;
  let deep = 0;
  let maxLevel = -1;
  let solved = false;

  for (;;) {
    const before = steps.length;
    const st = propagate(s, Infinity, steps);
    for (let i = before; i < steps.length; i++) {
      direct++;
      score += steps[i].kind === 'spot' ? 0.5 : 0.8;
    }
    if (st === 'solved') {
      solved = true;
      break;
    }
    if (st === 'contradiction') break; // cannot happen for a valid puzzle
    let progressed = false;
    for (let lvl = 0; lvl <= maxProbeLevel && !progressed; lvl++) {
      const { probe, weight, deep: isDeep } = PROBES[lvl];
      const outs: Cand[] = [];
      for (const c of probeOrder(s, probe.narrow)) if (refutes(s, c, probe)) outs.push(c);
      if (!outs.length) continue;
      for (const c of outs) {
        s.elim.add(c.key);
        steps.push({ kind: 'rule-out', p: c.p, place: toPlace(c), depth: probe.depth, deep: isDeep });
      }
      rounds[lvl]++;
      maxLevel = Math.max(maxLevel, lvl);
      score += weight * (1 + 0.05 * Math.min(outs.length, 20));
      if (isDeep) deep++;
      else lookahead++;
      progressed = true;
    }
    if (!progressed) break;
  }

  score += Math.max(0, openness - 8) * 0.25;
  const tier = tierFor(score, maxLevel, rounds);
  return {
    solved,
    steps,
    openness,
    maxLevel,
    rounds,
    rating: { tier, score: Math.round(score * 10) / 10, direct, lookahead, deep },
  };
}

/**
 * Tiers, calibrated on Blokdle's fixed set and blocker bars (score percentiles:
 * p10 ≈ 40, p50 ≈ 87, p90 ≈ 158).
 *   gentle   – almost entirely direct steps (practice boards)
 *   steady   – a few short what-ifs
 *   tricky   – several rounds of what-ifs
 *   fiendish – long chains of what-ifs, or a what-if nested in a what-if
 */
export function tierFor(score: number, maxLevel: number, _rounds: number[]): Tier {
  if (maxLevel >= 4 || score >= 115) return 'fiendish';
  if (score >= 60) return 'tricky';
  if (score >= 30) return 'steady';
  return 'gentle';
}
