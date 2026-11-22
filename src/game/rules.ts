import { signature } from '../engine/codec';
import type { Place, Puzzle } from '../engine/types';

export type Mode = 'daily' | 'hard' | 'unlimited' | 'practice';
export type Status = 'playing' | 'won' | 'lost';

/**
 * Everything needed to resume a game exactly where it was left.
 * Rules: there are no limits. Place, move and pick up blocks as often as you
 * like; a full board is the win. Moves and time are the score. The only way a
 * game ends unsolved is giving up, and even then the answer stays hidden until
 * the player asks to see it.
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
  /** After giving up: has the player asked to see the answer? */
  revealed?: boolean;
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
    hintsUsed: 0,
    status: 'playing',
    elapsed: 0,
    recorded: false,
    landed: [],
    sig: signature(p),
    moves: 0,
  };
}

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

/** Only hinted pieces are pinned; everything else can always move. */
export function isLocked(g: GameState, i: number) {
  return g.hinted[i];
}

export type MoveResult = { ok: true; state: GameState; moved: boolean } | { ok: false; reason: string };

/** Put piece `i` on the board at `pl` (from the tray, or moving it on the board). */
export function placePiece(p: Puzzle, g: GameState, i: number, pl: Place): MoveResult {
  if (g.status !== 'playing') return { ok: false, reason: 'over' };
  if (isLocked(g, i)) return { ok: false, reason: 'locked' };
  if (!fits(p, g, i, pl)) return { ok: false, reason: 'blocked' };
  const wasOnBoard = g.at[i] !== null;
  if (wasOnBoard && samePlace(g.at[i], pl)) return { ok: false, reason: 'same' };
  const next = clone(g);
  next.at[i] = { ...pl };
  next.turned[i] = pl.w < pl.h;
  if (wasOnBoard) next.lifts[i]++;
  if (!next.landed.includes(i)) next.landed.push(i);
  next.moves = (next.moves ?? 0) + 1;
  return { ok: true, state: settle(p, next), moved: wasOnBoard };
}

/** Lift piece `i` back to the tray. */
export function liftPiece(p: Puzzle, g: GameState, i: number): MoveResult {
  if (g.status !== 'playing') return { ok: false, reason: 'over' };
  if (g.at[i] === null) return { ok: false, reason: 'in-tray' };
  if (isLocked(g, i)) return { ok: false, reason: 'locked' };
  const next = clone(g);
  next.at[i] = null;
  next.lifts[i]++;
  next.moves = (next.moves ?? 0) + 1;
  return { ok: true, state: settle(p, next), moved: true };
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

/** A full board is the win. (It is always the unique solution; checked anyway.) */
function settle(p: Puzzle, g: GameState): GameState {
  if (g.at.every((x) => x !== null) && misplaced(p, g).length === 0) g.status = 'won';
  return g;
}


/** Give up: the game ends unsolved. The answer is NOT shown (see revealAnswer). */
export function giveUp(g: GameState): GameState {
  if (g.status !== 'playing') return g;
  const next = clone(g);
  next.status = 'lost';
  next.revealed = false;
  return next;
}

/** After giving up, show the answer, only because the player asked. */
export function revealAnswer(g: GameState): GameState {
  if (g.status !== 'lost' || g.revealed) return g;
  return { ...clone(g), revealed: true };
}

/** Is the answer visible on the board? */
export const answerShown = (g: GameState) => g.status === 'lost' && g.revealed === true;

/**
 * Clear the board: every block goes back to the tray except blocks pinned by a
 * hint. Doesn't add to the move count; returns null if there's nothing to clear.
 */
export function resetBoard(g: GameState): GameState | null {
  if (g.status !== 'playing') return null;
  if (!g.at.some((pl, i) => pl && !g.hinted[i])) return null;
  const next = clone(g);
  next.at = next.at.map((pl, i) => (next.hinted[i] ? pl : null));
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

/** Hints per board: as many as you like, but outside practice each one costs a short ad. */
export const HINTS_ALLOWED: Record<Mode, number> = { daily: Infinity, hard: Infinity, unlimited: Infinity, practice: 1 };
export const HINT_NEEDS_AD: Record<Mode, boolean> = { daily: true, hard: true, unlimited: true, practice: false };
