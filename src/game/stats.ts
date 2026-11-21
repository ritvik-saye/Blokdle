import type { Tier } from '../engine/types';
import type { GameState, Mode } from './rules';
import { store } from './storage';

export interface ModeStats {
  played: number;
  won: number;
  /** Wins by extra moves beyond one per block: 0, 1–2, 3–5, 6+. */
  dist: number[];
  currentStreak: number;
  maxStreak: number;
  /** Daily/Hard: puzzle number of the last win (for streaks). */
  lastWonDay: number | null;
  /** Daily/Hard: puzzle number of the last finished game. */
  lastPlayedDay: number | null;
  totalWinTime: number;
  bestTime: number | null;
  perfect: number;
  hinted: number;
  /** Sum of moves over wins, and the fewest moves in a win. */
  totalWinMoves: number;
  bestMoves: number | null;
}

export interface AllStats {
  daily: ModeStats;
  hard: ModeStats;
  unlimited: Record<Tier, ModeStats>;
}

export const emptyStats = (): ModeStats => ({
  played: 0,
  won: 0,
  dist: [0, 0, 0, 0],
  currentStreak: 0,
  maxStreak: 0,
  lastWonDay: null,
  lastPlayedDay: null,
  totalWinTime: 0,
  bestTime: null,
  perfect: 0,
  hinted: 0,
  totalWinMoves: 0,
  bestMoves: null,
});

const KEY = 'stats';

export function loadStats(): AllStats {
  const s = store.get<AllStats>(KEY);
  const base: AllStats = {
    daily: emptyStats(),
    hard: emptyStats(),
    unlimited: { gentle: emptyStats(), steady: emptyStats(), tricky: emptyStats(), fiendish: emptyStats() },
  };
  if (!s) return base;
  return {
    daily: { ...base.daily, ...s.daily },
    hard: { ...base.hard, ...s.hard },
    unlimited: {
      gentle: { ...base.unlimited.gentle, ...s.unlimited?.gentle },
      steady: { ...base.unlimited.steady, ...s.unlimited?.steady },
      tricky: { ...base.unlimited.tricky, ...s.unlimited?.tricky },
      fiendish: { ...base.unlimited.fiendish, ...s.unlimited?.fiendish },
    },
  };
}

/**
 * Streak as it should be displayed today: a streak survives until the end of
 * the day after the last win.
 */
export function liveStreak(s: ModeStats, todayNumber: number): number {
  if (s.lastWonDay === null) return 0;
  return s.lastWonDay >= todayNumber - 1 ? s.currentStreak : 0;
}

/** Record a finished game exactly once. Returns the updated state + stats. */
export function recordResult(
  g: GameState,
  opts: { mode: Mode; dayNumber?: number; tier?: Tier },
): { game: GameState; stats: AllStats } {
  const stats = loadStats();
  if (g.recorded || g.status === 'playing' || opts.mode === 'practice') return { game: g, stats };
  const s: ModeStats =
    opts.mode === 'unlimited' ? stats.unlimited[opts.tier ?? 'steady'] : stats[opts.mode as 'daily' | 'hard'];
  const won = g.status === 'won';
  s.played++;
  if (g.hintsUsed > 0) s.hinted++;
  if (won) {
    s.won++;
    s.dist[extraMovesBucket(g)]++;
    s.totalWinTime += g.elapsed;
    s.bestTime = s.bestTime === null ? g.elapsed : Math.min(s.bestTime, g.elapsed);
    const mv = g.moves ?? 0;
    s.totalWinMoves += mv;
    s.bestMoves = s.bestMoves === null ? mv : Math.min(s.bestMoves, mv);
    if ((g.moves ?? 0) <= g.at.length && g.hintsUsed === 0) s.perfect++;
  }
  if (opts.mode === 'unlimited') {
    s.currentStreak = won ? s.currentStreak + 1 : 0;
  } else {
    const day = opts.dayNumber!;
    if (won) {
      s.currentStreak = s.lastWonDay === day - 1 ? s.currentStreak + 1 : 1;
      s.lastWonDay = day;
    } else {
      s.currentStreak = 0;
    }
    s.lastPlayedDay = day;
  }
  s.maxStreak = Math.max(s.maxStreak, s.currentStreak);
  store.set(KEY, stats);
  return { game: { ...g, recorded: true }, stats };
}

export function combine(list: ModeStats[]): ModeStats {
  const out = emptyStats();
  for (const s of list) {
    out.played += s.played;
    out.won += s.won;
    s.dist.forEach((v, i) => (out.dist[i] += v));
    out.totalWinTime += s.totalWinTime;
    if (s.bestTime !== null) out.bestTime = out.bestTime === null ? s.bestTime : Math.min(out.bestTime, s.bestTime);
    out.perfect += s.perfect;
    out.totalWinMoves += s.totalWinMoves;
    if (s.bestMoves !== null) out.bestMoves = out.bestMoves === null ? s.bestMoves : Math.min(out.bestMoves, s.bestMoves);
    out.hinted += s.hinted;
    out.maxStreak = Math.max(out.maxStreak, s.maxStreak);
    out.currentStreak = Math.max(out.currentStreak, s.currentStreak);
  }
  return out;
}

export function formatTime(ms: number): string {
  const total = Math.round(ms / 1000);
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  return h ? `${h}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}` : `${m}:${String(s).padStart(2, '0')}`;
}

/** Distribution bucket for a win: 0 = perfect, 1 = +1–2, 2 = +3–5, 3 = +6 or more. */
export function extraMovesBucket(g: GameState): number {
  const extra = (g.moves ?? 0) - g.at.length;
  return extra <= 0 ? 0 : extra <= 2 ? 1 : extra <= 5 ? 2 : 3;
}

export const EXTRA_MOVE_LABELS = ['Perfect', '+1–2', '+3–5', '+6 or more'];
