import { useCallback, useEffect, useRef, useState } from 'react';
import { today, type DayInfo } from '../engine/calendar';
import { signature, unpack } from '../engine/codec';
import type { LogicStep } from '../engine/logic';
import type { Puzzle, Tier } from '../engine/types';
import { newGame, type GameState, type Mode } from './rules';
import { analyze, dealUnlimited, loadDay, PRACTICE, unlimitedFromDeck } from './sources';
import { recordResult, type AllStats } from './stats';
import { store } from './storage';

export interface Session {
  loading: boolean;
  error: string | null;
  puzzle: Puzzle | null;
  game: GameState | null;
  steps: LogicStep[] | null;
  day: DayInfo | null;
  tier: Tier | null;
  /** Update the game; persists immediately and records results once. */
  commit: (g: GameState) => void;
  /** Unlimited only: deal a fresh board. */
  nextPuzzle: (tier?: Tier) => void;
  /** Unlimited only: replay the same puzzle from scratch. */
  restart: () => void;
  lastStats: AllStats | null;
}

/** The Unlimited board in progress: a deck entry, its orientation and its id. */
interface UnlimitedCurrent {
  id: string;
  tier: Tier;
  index: number;
  turn: number;
}

const gameKey = (id: string) => `game:${id}`;

export function useSession(mode: Mode, tierPref: Tier, dayOverride?: DayInfo): Session {
  const [puzzle, setPuzzle] = useState<Puzzle | null>(null);
  const [game, setGame] = useState<GameState | null>(null);
  const [steps, setSteps] = useState<LogicStep[] | null>(null);
  const [day, setDay] = useState<DayInfo | null>(null);
  const [tier, setTier] = useState<Tier | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [lastStats, setLastStats] = useState<AllStats | null>(null);
  const token = useRef(0);

  const adopt = useCallback((p: Puzzle, known: LogicStep[] | undefined, t: Tier | null, d: DayInfo | null) => {
    const saved = store.get<GameState>(gameKey(p.id));
    const g = saved && saved.sig === signature(p) ? saved : newGame(p, mode);
    setPuzzle(p);
    setGame(g);
    setDay(d);
    setTier(t);
    setSteps(known ?? null);
    setLoading(false);
    if (!known) {
      const my = token.current;
      analyze(p)
        .then((s) => token.current === my && setSteps(s))
        .catch(() => undefined);
    }
  }, [mode]);

  const generate = useCallback(
    (t: Tier) => {
      const my = ++token.current;
      setLoading(true);
      setError(null);
      dealUnlimited(t)
        .then(({ puzzle: p, index, turn }) => {
          if (token.current !== my) return;
          const cur: UnlimitedCurrent = { id: p.id, tier: t, index, turn };
          store.set('unlimited-current', cur);
          adopt(p, undefined, t, null);
        })
        .catch((e) => token.current === my && (setError(String(e)), setLoading(false)));
    },
    [adopt],
  );

  useEffect(() => {
    const my = ++token.current;
    setLoading(true);
    setError(null);
    if (mode === 'practice') {
      store.remove(gameKey('practice'));
      adopt(unpack('practice', PRACTICE), undefined, 'gentle', null);
      return;
    }
    if (mode === 'unlimited') {
      const cur = store.get<UnlimitedCurrent>('unlimited-current');
      if (cur && cur.tier === tierPref && typeof cur.index === 'number') {
        unlimitedFromDeck(cur.index, cur.turn, cur.id)
          .then((p) => token.current === my && adopt(p, undefined, cur.tier, null))
          .catch((e) => token.current === my && (setError(String(e)), setLoading(false)));
      } else {
        generate(tierPref);
      }
      return;
    }
    const d = dayOverride ?? today();
    loadDay(mode, d.number)
      .then(({ puzzle: p, steps: s }) => {
        if (token.current !== my) return;
        adopt(p, s, p.rating.tier, d);
      })
      .catch((e) => token.current === my && (setError(String(e)), setLoading(false)));
  }, [mode, tierPref, dayOverride, adopt, generate]);

  // Keep tabs in sync: if the same daily is played in another tab, follow it.
  useEffect(() => {
    if (!puzzle) return;
    const onStorage = (e: StorageEvent) => {
      if (!e.key?.endsWith(gameKey(puzzle.id)) || !e.newValue) return;
      try {
        setGame(JSON.parse(e.newValue) as GameState);
      } catch {
        /* ignore */
      }
    };
    window.addEventListener('storage', onStorage);
    return () => window.removeEventListener('storage', onStorage);
  }, [puzzle]);

  const commit = useCallback(
    (g: GameState) => {
      if (!puzzle) return;
      let next = g;
      if (g.status !== 'playing' && !g.recorded && mode !== 'practice') {
        const res = recordResult(g, { mode, dayNumber: day?.number, tier: tier ?? undefined });
        next = res.game;
        setLastStats(res.stats);
      }
      store.set(gameKey(puzzle.id), next);
      setGame(next);
    },
    [puzzle, mode, day, tier],
  );

  const nextPuzzle = useCallback((t?: Tier) => generate(t ?? tier ?? tierPref), [generate, tier, tierPref]);

  const restart = useCallback(() => {
    if (!puzzle || !game) return;
    const fresh = { ...newGame(puzzle, mode), recorded: game.recorded || game.status !== 'playing' };
    store.set(gameKey(puzzle.id), fresh);
    setGame(fresh);
  }, [puzzle, game, mode]);

  return { loading, error, puzzle, game, steps, day, tier, commit, nextPuzzle, restart, lastStats };
}

/** Peek at a saved daily/hard game without loading the puzzle. */
export function savedGame(mode: 'daily' | 'hard', dayNumber: number): GameState | null {
  return store.get<GameState>(gameKey(`${mode}-${dayNumber}`));
}
