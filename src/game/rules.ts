import { signature } from '../engine/codec';
import { SPARES } from '../engine/specs';
import type { Place, Puzzle } from '../engine/types';

export type Mode = 'daily' | 'hard' | 'unlimited' | 'practice';
export type Status = 'playing' | 'won' | 'lost';

/**
 * Everything needed to resume a game exactly where it was left.
 * Rules: placing a piece from the tray is free. Lifting or moving a piece that
 * is already on the board costs one spare. With no spares left the board is
 * "set in ink": placed pieces are locked, and a wrong piece ends the game.
 */
export interface GameState {
  puzzleId: string;
  mode: Mode;
  /** Board placement per piece (null = in the tray). */
  at: (Place | null)[];
  /** Tray orientation per piece: false = long side horizontal. */
  turned: boolean[];
  /** Times each piece was lifted/moved after landing. */
  lifts: number[];
  /** Pieces placed by a hint (locked in place). */
  hinted: boolean[];
  sparesUsed: number;
  hintsUsed: number;
  status: Status;
  /** Active play time in ms, excluding time the tab was hidden. */
  elapsed: number;
  /** Whether this result has been written to stats. */
  recorded: boolean;
  /** Order in which pieces first landed (for the share card). */
  landed: number[];
  /** Fingerprint of the puzzle this state belongs to. */
  sig: string;
  /** Every placement, move or lift counts as one move. Perfect = one per block. */
  moves: number;
}

export function newGame(p: Puzzle, mode: Mode): GameState {
  const n = p.pieces.length;
  return {
    puzzleId: p.id,
    mode,
    at: new Array(n).fill(null),
    turned: new Array(n).fill(false),
    lifts: new Array(n).fill(0),
    hinted: new Array(n).fill(false),
    sparesUsed: 0,
    hintsUsed: 0,
    status: 'playing',
    elapsed: 0,
    recorded: false,
    landed: [],
    sig: signature(p),
    moves: 0,
  };
}

export const sparesLeft = (g: GameState) => SPARES - g.sparesUsed;

/** Size of piece `i` in a given orientation. */
export function dims(p: Puzzle, i: number, turned: boolean) {
  const { a, b } = p.pieces[i];
  return turned ? { w: b, h: a } : { w: a, h: b };
}

/** Cell → piece index map (-2 hard, -1 empty), optionally ignoring one piece. */
export function occupancy(p: Puzzle, g: GameState, ignore = -1): Int16Array {
  const occ = new Int16Array(p.w * p.h).fill(-1);
  for (const b of p.blocks) occ[b] = -2;
  g.at.forEach((pl, i) => {
    if (!pl || i === ignore) return;
    for (let r = 0; r < pl.h; r++) for (let c = 0; c < pl.w; c++) occ[(pl.r + r) * p.w + pl.c + c] = i;
  });
  return occ;
}

export function fits(p: Puzzle, g: GameState, piece: number, pl: Place): boolean {
  if (pl.r < 0 || pl.c < 0 || pl.r + pl.h > p.h || pl.c + pl.w > p.w) return false;
  const occ = occupancy(p, g, piece);
  for (let r = 0; r < pl.h; r++)
    for (let c = 0; c < pl.w; c++) if (occ[(pl.r + r) * p.w + pl.c + c] !== -1) return false;
  return true;
}

export const samePlace = (a: Place | null, b: Place | null) =>
  !!a && !!b && a.r === b.r && a.c === b.c && a.w === b.w && a.h === b.h;

/** Pieces that can no longer move: hinted pieces always, everything once out of spares. */
export function isLocked(g: GameState, i: number) {
  return g.hinted[i] || (g.at[i] !== null && sparesLeft(g) <= 0);
}

export type MoveResult = { ok: true; state: GameState; cost: number } | { ok: false; reason: string };

/** Put piece `i` on the board at `pl`. From the tray: free. Moving on the board: one spare. */
export function placePiece(p: Puzzle, g: GameState, i: number, pl: Place): MoveResult {
  if (g.status !== 'playing') return { ok: false, reason: 'over' };
  if (isLocked(g, i)) return { ok: false, reason: 'locked' };
  if (!fits(p, g, i, pl)) return { ok: false, reason: 'blocked' };
  const wasOnBoard = g.at[i] !== null;
  if (wasOnBoard && samePlace(g.at[i], pl)) return { ok: false, reason: 'same' };
  if (wasOnBoard && sparesLeft(g) <= 0) return { ok: false, reason: 'no-spares' };
  const next = clone(g);
  next.at[i] = { ...pl };
  next.turned[i] = pl.w < pl.h;
  if (wasOnBoard) {
    next.lifts[i]++;
    next.sparesUsed++;
  }
  if (!next.landed.includes(i)) next.landed.push(i);
  next.moves = (next.moves ?? 0) + 1;
  return { ok: true, state: settle(p, next), cost: wasOnBoard ? 1 : 0 };
}

/** Lift piece `i` back to the tray. Costs one spare. */
export function liftPiece(p: Puzzle, g: GameState, i: number): MoveResult {
  if (g.status !== 'playing') return { ok: false, reason: 'over' };
  if (g.at[i] === null) return { ok: false, reason: 'in-tray' };
  if (isLocked(g, i)) return { ok: false, reason: 'locked' };
  if (sparesLeft(g) <= 0) return { ok: false, reason: 'no-spares' };
  const next = clone(g);
  next.at[i] = null;
  next.lifts[i]++;
  next.sparesUsed++;
  next.moves = (next.moves ?? 0) + 1;
  return { ok: true, state: settle(p, next), cost: 1 };
}

export function rotateInTray(g: GameState, i: number): GameState {
  if (g.at[i] !== null || g.status !== 'playing') return g;
  const next = clone(g);
  next.turned[i] = !next.turned[i];
  return next;
}

/**
 * Hint: pin the next piece a careful solver would place, following the logic
 * order. Any pieces in its way go back to the tray at no cost.
 */
export function applyHint(p: Puzzle, g: GameState, order: number[]): { state: GameState; piece: number } | null {
  if (g.status !== 'playing') return null;
  const target = order.find((i) => !samePlace(g.at[i], p.solution[i]));
  if (target === undefined) return null;
  const next = clone(g);
  const sol = p.solution[target];
  const occ = occupancy(p, next, target);
  const bumped = new Set<number>();
  for (let r = 0; r < sol.h; r++)
    for (let c = 0; c < sol.w; c++) {
      const v = occ[(sol.r + r) * p.w + sol.c + c];
      if (v >= 0) bumped.add(v);
    }
  bumped.forEach((b) => (next.at[b] = null));
  next.at[target] = { ...sol };
  next.turned[target] = sol.w < sol.h;
  next.hinted[target] = true;
  next.hintsUsed++;
  if (!next.landed.includes(target)) next.landed.push(target);
  return { state: settle(p, next), piece: target };
}

/** Pieces currently on the board but not where the solution has them. */
export function misplaced(p: Puzzle, g: GameState): number[] {
  return g.at.flatMap((pl, i) => (pl && !samePlace(pl, p.solution[i]) ? [i] : []));
}

/** Resolve win / loss after any change. */
function settle(p: Puzzle, g: GameState): GameState {
  const allPlaced = g.at.every((x) => x !== null);
  if (allPlaced) {
    // A full board is always the unique solution, but check rather than assume.
    g.status = misplaced(p, g).length === 0 ? 'won' : 'lost';
    return g;
  }
  if (sparesLeft(g) <= 0 && misplaced(p, g).length > 0) g.status = 'lost';
  return g;
}

export function giveUp(g: GameState): GameState {
  if (g.status !== 'playing') return g;
  const next = clone(g);
  next.status = 'lost';
  return next;
}

function clone(g: GameState): GameState {
  return {
    ...g,
    at: g.at.map((x) => (x ? { ...x } : null)),
    turned: g.turned.slice(),
    lifts: g.lifts.slice(),
    hinted: g.hinted.slice(),
    landed: g.landed.slice(),
  };
}

export const HINTS_ALLOWED: Record<Mode, number> = { daily: 1, hard: 0, unlimited: 2, practice: 1 };
