import { beforeEach, describe, expect, it } from 'vitest';
import { unpack } from '../engine/codec';
import { answerShown, applyHint, giveUp, isLocked, isSpotless, liftPiece, newGame, placePiece, resetBoard, revealAnswer, rotateInTray, type GameState } from './rules';
import { shareText } from './share';
import { PRACTICE } from './sources';
import { liveStreak, loadStats, recordResult } from './stats';

const P = unpack('practice', PRACTICE);
const sol = P.solution;

function must(r: ReturnType<typeof placePiece>): GameState {
  if (!r.ok) throw new Error(r.reason);
  return r.state;
}

describe('rules', () => {
  it('a full correct board wins, and placing each block once is 8 moves', () => {
    let g = newGame(P, 'daily');
    for (let i = 0; i < sol.length; i++) g = must(placePiece(P, g, i, sol[i]));
    expect(g.status).toBe('won');
    expect(g.moves).toBe(sol.length);
    expect(isSpotless(P, g)).toBe(true);
  });

  it('refuses overlaps, blockers and out-of-bounds drops without counting a move', () => {
    const g = newGame(P, 'daily');
    expect(placePiece(P, g, 4, { r: 1, c: 2, w: 1, h: 2 }).ok).toBe(false); // blocker at (1,2)
    expect(placePiece(P, g, 0, { r: 3, c: 3, w: 3, h: 3 }).ok).toBe(false); // off the board
    const g2 = must(placePiece(P, g, 0, sol[0]));
    expect(placePiece(P, g2, 2, { r: 2, c: 0, w: 2, h: 2 }).ok).toBe(false); // overlaps
    expect(g2.moves).toBe(1);
  });

  it('moving and lifting are unlimited and never end the game', () => {
    let g = newGame(P, 'daily');
    g = must(placePiece(P, g, 2, { r: 3, c: 0, w: 2, h: 2 })); // wrong spot
    for (let k = 0; k < 20; k++) {
      g = must(liftPiece(P, g, 2));
      g = must(placePiece(P, g, 2, k % 2 ? { r: 3, c: 0, w: 2, h: 2 } : { r: 0, c: 0, w: 2, h: 2 }));
    }
    expect(g.status).toBe('playing');
    expect(isLocked(g, 2)).toBe(false);
    expect(g.moves).toBe(41);
    expect(g.lifts[2]).toBe(20);
  });

  it('a full but wrong board is impossible here, so play simply continues until solved', () => {
    let g = newGame(P, 'daily');
    g = must(placePiece(P, g, 0, { r: 2, c: 1, w: 3, h: 3 })); // legal but wrong
    expect(g.status).toBe('playing');
    g = must(placePiece(P, g, 0, sol[0]));
    for (let i = 1; i < sol.length; i++) g = must(placePiece(P, g, i, sol[i]));
    expect(g.status).toBe('won');
    expect(isSpotless(P, g)).toBe(false); // one extra move
  });

  it('rotating in the tray is free', () => {
    const g = rotateInTray(newGame(P, 'daily'), 1);
    expect(g.turned[1]).toBe(true);
    expect(g.moves).toBe(0);
  });

  it('a hint pins the next logical block, bumping blockers back to the tray', () => {
    let g = newGame(P, 'daily');
    g = must(placePiece(P, g, 2, { r: 3, c: 0, w: 2, h: 2 })); // sits where the 3×3 belongs
    const res = applyHint(P, g, [0, 1, 2, 3, 4])!;
    expect(res.piece).toBe(0);
    expect(res.state.at[0]).toEqual(sol[0]);
    expect(res.state.at[2]).toBeNull();
    expect(res.state.hinted[0]).toBe(true);
    expect(res.state.hintsUsed).toBe(1);
    expect(isLocked(res.state, 0)).toBe(true);
  });

  it('giving up ends the game but keeps the answer hidden until asked', () => {
    const g = giveUp(must(placePiece(P, newGame(P, 'daily'), 0, sol[0])));
    expect(g.status).toBe('lost');
    expect(answerShown(g)).toBe(false);
    const shown = revealAnswer(g);
    expect(answerShown(shown)).toBe(true);
    // can't reveal a game that's still being played
    expect(answerShown(revealAnswer(newGame(P, 'daily')))).toBe(false);
  });

  it('reset clears every block except hinted ones, without adding moves', () => {
    let g = newGame(P, 'daily');
    g = must(placePiece(P, g, 1, sol[1]));
    g = must(placePiece(P, g, 2, { r: 3, c: 0, w: 2, h: 2 }));
    g = applyHint(P, g, [0, 1, 2, 3, 4])!.state; // pins the 3×3, bumping the 2×2
    g = must(placePiece(P, g, 3, sol[3]));
    const moves = g.moves;
    const r = resetBoard(g)!;
    expect(r.at[0]).toEqual(sol[0]); // hinted block stays
    expect(r.at.filter(Boolean)).toHaveLength(1);
    expect(r.moves).toBe(moves);
    expect(r.status).toBe('playing');
    expect(resetBoard(r)).toBeNull(); // nothing left to clear
  });
});

describe('stats', () => {
  beforeEach(() => {
    const mem = new Map<string, string>();
    (globalThis as unknown as { localStorage: Storage }).localStorage = {
      getItem: (k: string) => mem.get(k) ?? null,
      setItem: (k: string, v: string) => void mem.set(k, v),
      removeItem: (k: string) => void mem.delete(k),
      clear: () => mem.clear(),
      key: () => null,
      length: 0,
    };
  });

  const won = (): GameState => ({ ...newGame(P, 'daily'), status: 'won', elapsed: 60_000 });

  it('records each game once, even if committed again (refresh exploit)', () => {
    const first = recordResult(won(), { mode: 'daily', dayNumber: 5 });
    recordResult(first.game, { mode: 'daily', dayNumber: 5 });
    expect(loadStats().daily.played).toBe(1);
  });

  it('builds streaks on consecutive days and breaks them on a gap or loss', () => {
    recordResult(won(), { mode: 'daily', dayNumber: 5 });
    recordResult(won(), { mode: 'daily', dayNumber: 6 });
    let s = loadStats().daily;
    expect(s.currentStreak).toBe(2);
    expect(liveStreak(s, 7)).toBe(2); // still alive the next day
    expect(liveStreak(s, 8)).toBe(0); // missed a day
    recordResult(won(), { mode: 'daily', dayNumber: 9 });
    s = loadStats().daily;
    expect(s.currentStreak).toBe(1);
    expect(s.maxStreak).toBe(2);
    recordResult({ ...won(), status: 'lost' }, { mode: 'daily', dayNumber: 10 });
    s = loadStats().daily;
    expect(s.currentStreak).toBe(0);
    expect(s.played).toBe(4);
    expect(s.won).toBe(3);
  });

  it('keeps daily, hard and unlimited separate, and ignores practice', () => {
    recordResult(won(), { mode: 'hard', dayNumber: 5 });
    recordResult(won(), { mode: 'unlimited', tier: 'tricky' });
    recordResult(won(), { mode: 'practice' });
    const s = loadStats();
    expect(s.daily.played).toBe(0);
    expect(s.hard.played).toBe(1);
    expect(s.unlimited.tricky.played).toBe(1);
  });
});

describe('share', () => {
  it('shows one square per piece and never the board', () => {
    let g = newGame(P, 'daily');
    for (let i = 0; i < sol.length; i++) g = must(placePiece(P, g, i, sol[i]));
    const text = shareText({ puzzle: P, game: g, mode: 'daily', dayNumber: 12, weekday: 3, url: 'https://example.test/' });
    expect(text).toContain('Blokdle #12 · Wed');
    expect(text).toContain('🟩🟩🟩🟩🟩');
    expect(text).toContain('Spotless');
    expect(text).not.toMatch(/\d+,\d+/);
  });
});
