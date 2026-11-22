import { dayInfoForNumber } from '../engine/calendar';
import { pack, unpack, type PackedPuzzle } from '../engine/codec';
import type { LogicStep } from '../engine/logic';
import { transformPuzzle } from '../engine/symmetry';
import type { Puzzle, Tier } from '../engine/types';
import type { WorkerRequest, WorkerResponse } from '../engine/worker';
import { store } from './storage';

/* ───────── worker (logic analysis for hints and the walkthrough) ───────── */

let worker: Worker | null = null;
let nextId = 1;
const pending = new Map<number, (r: WorkerResponse) => void>();

function getWorker(): Worker {
  if (!worker) {
    worker = new Worker(new URL('../engine/worker.ts', import.meta.url), { type: 'module' });
    worker.onmessage = (e: MessageEvent<WorkerResponse>) => {
      const cb = pending.get(e.data.id);
      pending.delete(e.data.id);
      cb?.(e.data);
    };
  }
  return worker;
}

function call(req: Omit<Extract<WorkerRequest, { type: 'analyze' }>, 'id'>): Promise<WorkerResponse> {
  return new Promise((resolve, reject) => {
    const id = nextId++;
    pending.set(id, (r) => (r.type === 'error' ? reject(new Error(r.message)) : resolve(r)));
    getWorker().postMessage({ ...req, id } as WorkerRequest);
  });
}

/** Logic steps for the hint order and the post-game walkthrough. */
export async function analyze(p: Puzzle): Promise<LogicStep[]> {
  const res = await call({ type: 'analyze', puzzle: pack(p) });
  if (res.type !== 'analysis') throw new Error('unexpected');
  return res.steps;
}

/* ───────── the deck ───────── */

/**
 * Every fair layout for the fixed tray, verified offline (exactly one
 * solution, solvable by reasoning). `daily[0..6]` are Monday..Sunday
 * difficulty buckets; `hard` is the hardest third.
 */
export interface Deck {
  puzzles: PackedPuzzle[];
  daily: number[][];
  hard: number[];
}

let deckP: Promise<Deck> | null = null;
export const loadDeck = () => (deckP ??= import('../data/deck.json').then((m) => m.default as unknown as Deck));

export interface Loaded {
  puzzle: Puzzle;
  steps?: LogicStep[];
}

/** Which deck entry (and which rotation/mirror) a given day uses. */
export function scheduleFor(deck: Deck, mode: 'daily' | 'hard', day: number): { index: number; turn: number } {
  if (mode === 'hard') {
    const len = deck.hard.length;
    const k = day - 1;
    return { index: deck.hard[k % len], turn: (Math.floor(k / len) * 5) % 8 };
  }
  const weekday = dayInfoForNumber(day).weekday; // 0 = Sunday
  const bucket = deck.daily[(weekday + 6) % 7]; // Monday-first
  const k = Math.floor((day - 1) / 7); // each weekday occurs once per 7-day block
  return { index: bucket[k % bucket.length], turn: (Math.floor(k / bucket.length) * 3) % 8 };
}

export async function loadDay(mode: 'daily' | 'hard', day: number): Promise<Loaded> {
  const deck = await loadDeck();
  const { index, turn } = scheduleFor(deck, mode, day);
  return { puzzle: transformPuzzle(unpack(`${mode}-${day}`, deck.puzzles[index]), turn) };
}

/* ───────── Unlimited ───────── */

const SEEN_KEY = 'unlimited-seen';

/**
 * Unlimited level for a deck puzzle. Boards from the daily pool are Steady or
 * Tricky; the Hard pool's boards make up Unlimited's Hard level (stored as
 * 'fiendish', shown as "Hard"), which needs the bigger plan.
 */
export function unlimitedTierOf(p: PackedPuzzle, inHardPool: boolean): Tier {
  if (inHardPool) return 'fiendish';
  return p.t === 'gentle' || p.t === 'steady' ? 'steady' : 'tricky';
}

/** Deal an unseen deck puzzle of the given tier, in a random orientation. */
export async function dealUnlimited(tier: Tier): Promise<{ puzzle: Puzzle; index: number; turn: number }> {
  const deck = await loadDeck();
  const hard = new Set(deck.hard);
  const pool = deck.puzzles.map((p, i) => ({ p, i })).filter((x) => unlimitedTierOf(x.p, hard.has(x.i)) === tier);
  const seen = new Set(store.get<number[]>(SEEN_KEY) ?? []);
  let fresh = pool.filter((x) => !seen.has(x.i));
  if (!fresh.length) {
    // Seen every board at this level: start the cycle again.
    pool.forEach((x) => seen.delete(x.i));
    fresh = pool;
  }
  const rand = crypto.getRandomValues(new Uint32Array(2));
  const pick = fresh[rand[0] % fresh.length];
  const turn = rand[1] % 8;
  seen.add(pick.i);
  store.set(SEEN_KEY, [...seen]);
  const id = `u-${pick.i}-${turn}-${Date.now().toString(36)}`;
  return { puzzle: transformPuzzle(unpack(id, pick.p), turn), index: pick.i, turn };
}

export async function unlimitedFromDeck(index: number, turn: number, id: string): Promise<Puzzle> {
  const deck = await loadDeck();
  return transformPuzzle(unpack(id, deck.puzzles[index]), turn);
}

/** The 5×5 board used to teach the rules. Verified unique by the test suite. */
export const PRACTICE: PackedPuzzle = {
  w: 5,
  h: 5,
  k: [7, 9, 24],
  s: [
    [2, 0, 3, 3],
    [1, 3, 1, 4],
    [0, 0, 2, 2],
    [0, 2, 3, 1],
    [2, 4, 1, 2],
  ],
  t: 'gentle',
  sc: 7.1,
  d: [5, 1, 0],
};
