import { candidates, propagate, State, subsetSums, type LogicStep } from './logic';
import type { Place, Puzzle } from './types';

/**
 * Reasons in the solver's own terms. `solveLogically` records which placements it
 * ruled out; this file works out why, so the coach can repeat a proven reason
 * instead of making one up.
 */

/**
 * What finally goes wrong: a piece with nowhere to go, or a square nothing can cover.
 * `because` says how strictly: no room at all, or room only where it leaves a gap the
 * other pieces can't fill (`gap`) or where it was ruled out earlier (`gap-or-ruled-out`).
 */
export type DeadEnd = ({ kind: 'piece'; p: number } | { kind: 'cell'; cell: number }) & {
  because: 'no-room' | 'gap' | 'gap-or-ruled-out';
};

export type Reason =
  /** It leaves the board, or covers a blocker or a placed piece. */
  | { kind: 'no-room'; cell: number | null }
  /** It cuts off a pocket whose area the remaining pieces can't add up to. */
  | { kind: 'pocket'; cells: number[] }
  /** Following the forced moves from here ends badly. */
  | { kind: 'dead-end'; forced: Placement[]; end: DeadEnd }
  /** Nothing fails quickly: it takes a what-if on top of this what-if. */
  | { kind: 'deeper'; forced: Placement[] };

export type Placement = Extract<LogicStep, { kind: 'spot' | 'fit' }>;

export type Verdict = { kind: 'solution' } | Reason;

export interface Explained {
  step: Placement;
  /** How many spots had to be ruled out just before this placement. */
  ruledOut: number;
  /** One of them with its reason: a rival for this placement when there is one, and the shortest argument. */
  example: { p: number; place: Place; reason: Reason; rival: boolean } | null;
}

const cellsOf = (w: number, pl: Place) =>
  Array.from({ length: pl.w * pl.h }, (_, i) => (pl.r + Math.floor(i / pl.w)) * w + pl.c + (i % pl.w));

/** The solver's key for a placement (see candKey in logic.ts). */
function keyOf(s: State, p: number, pl: Place) {
  const upright = s.pieces[p].a !== s.pieces[p].b && pl.w < pl.h ? 1 : 0;
  return (p * 2 + upright) * s.w * s.h + pl.r * s.w + pl.c;
}

const applyTo = (s: State, p: number, pl: Place) => s.apply({ p, ...pl, key: keyOf(s, p, pl) });

/** Connected groups of empty squares. */
function pockets(s: State): number[][] {
  const seen = new Set<number>();
  const out: number[][] = [];
  s.occ.forEach((v, start) => {
    if (v !== -1 || seen.has(start)) return;
    const group = [start];
    seen.add(start);
    for (let k = 0; k < group.length; k++) {
      const i = group[k];
      const c = i % s.w;
      for (const j of [c > 0 ? i - 1 : -1, c < s.w - 1 ? i + 1 : -1, i - s.w, i + s.w])
        if (j >= 0 && j < s.occ.length && s.occ[j] === -1 && !seen.has(j)) {
          seen.add(j);
          group.push(j);
        }
    }
    out.push(group.sort((a, b) => a - b));
  });
  return out;
}

function badPocket(s: State): number[] | null {
  const rest = s.pieces.filter((_, i) => !s.placed[i]).map((x) => x.a * x.b);
  const sums = subsetSums(rest, rest.reduce((x, y) => x + y, 0));
  return pockets(s).find((g) => !sums[g.length]) ?? null;
}

/** Is there bare room for piece `p`, over `cell` if given, whatever that does to the rest? */
function hasRoom(s: State, p: number, cell?: number): boolean {
  const { a, b } = s.pieces[p];
  for (const [w, h] of [[a, b], [b, a]])
    for (let r = 0; r + h <= s.h; r++)
      for (let c = 0; c + w <= s.w; c++) {
        const cells = cellsOf(s.w, { r, c, w, h });
        if ((cell === undefined || cells.includes(cell)) && cells.every((i) => s.occ[i] === -1)) return true;
      }
  return false;
}

function deadEnd(s: State): DeadEnd | null {
  const because = (room: boolean) => (!room ? 'no-room' : s.elim.size ? 'gap-or-ruled-out' : 'gap');
  const cands = candidates(s);
  const p = cands.findIndex((list, i) => !s.placed[i] && list.length === 0);
  if (p >= 0) return { kind: 'piece', p, because: because(hasRoom(s, p)) };
  const covered = new Set(cands.flat().flatMap((c) => cellsOf(s.w, c)));
  const cell = s.occ.findIndex((v, i) => v === -1 && !covered.has(i));
  if (cell < 0) return null;
  return { kind: 'cell', cell, because: because(s.pieces.some((_, i) => !s.placed[i] && hasRoom(s, i, cell))) };
}

/** Why piece `p` can't go at `place` in state `s`. Doesn't change `s`. */
function reasonAgainst(s: State, p: number, place: Place): Reason {
  if (place.r < 0 || place.c < 0 || place.r + place.h > s.h || place.c + place.w > s.w) return { kind: 'no-room', cell: null };
  const taken = cellsOf(s.w, place).find((i) => s.occ[i] !== -1);
  if (taken !== undefined) return { kind: 'no-room', cell: taken };
  const t = s.clone();
  applyTo(t, p, place);
  const pocket = badPocket(t);
  if (pocket) return { kind: 'pocket', cells: pocket };
  const forced: LogicStep[] = [];
  const status = propagate(t, Infinity, forced);
  const end = status === 'contradiction' ? deadEnd(t) : null;
  return end ? { kind: 'dead-end', forced: forced as Placement[], end } : { kind: 'deeper', forced: forced as Placement[] };
}

/** On the empty board: is this where the piece goes, and if not, why not? */
export function explainSpot(puzzle: Puzzle, p: number, place: Place): Verdict {
  const sol = puzzle.solution[p];
  if (sol.r === place.r && sol.c === place.c && sol.w === place.w && sol.h === place.h) return { kind: 'solution' };
  return reasonAgainst(new State(puzzle.w, puzzle.h, puzzle.pieces, puzzle.blocks), p, place);
}

const chainLength = (r: Reason) => (r.kind === 'dead-end' ? r.forced.length : r.kind === 'deeper' ? Infinity : 0);

/** The solver's steps, one entry per placed piece, each with a worked reason for the spots ruled out on the way. */
export function explainSteps(puzzle: Puzzle, steps: LogicStep[]): Explained[] {
  const s = new State(puzzle.w, puzzle.h, puzzle.pieces, puzzle.blocks);
  const out: Explained[] = [];
  let group: { p: number; place: Place }[] = [];

  const exampleFor = (step: Placement): Explained['example'] => {
    // What else could have gone here: the same piece elsewhere, or another piece on the same square.
    const isRival = (x: { p: number; place: Place }) =>
      step.kind === 'spot' ? x.p === step.p : cellsOf(s.w, x.place).includes(step.cell);
    const rivals = group.some(isRival);
    // Replay the rule-outs in order, so a reason never leans on one that came later.
    const t = s.clone();
    let best: Explained['example'] = null;
    for (const x of group) {
      if (isRival(x) === rivals) {
        const reason = reasonAgainst(t, x.p, x.place);
        if (!best || chainLength(reason) < chainLength(best.reason)) best = { ...x, reason, rival: rivals };
      }
      t.elim.add(keyOf(t, x.p, x.place));
    }
    return best;
  };

  for (const step of steps) {
    if (step.kind === 'rule-out') {
      group.push({ p: step.p, place: step.place });
      continue;
    }
    out.push({ step, ruledOut: group.length, example: exampleFor(step) });
    for (const x of group) s.elim.add(keyOf(s, x.p, x.place));
    group = [];
    applyTo(s, step.p, step.place);
  }
  return out;
}
