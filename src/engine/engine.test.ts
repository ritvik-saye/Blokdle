import { describe, expect, it } from 'vitest';
import { PRACTICE } from '../game/sources';
import { dayInfoForNumber, dayNumberForDate, msUntilNextDay, today } from './calendar';
import { pack, signature, unpack } from './codec';
import { generatePuzzle, randomTiling } from './generator';
import { solveLogically } from './logic';
import { Rng } from './rng';
import { countSolutions } from './solver';
import { DECK_SPEC, KNOTS, PATCH_SET } from './specs';
import { canonicalKey, transformPuzzle } from './symmetry';
import { scheduleFor, type Deck } from '../game/sources';
import deckJson from '../data/deck.json';
import { TIERS } from './types';

describe('exact solver', () => {
  it('finds the single tiling of the practice board', () => {
    const p = unpack('practice', PRACTICE);
    const res = countSolutions(p.w, p.h, p.blocks, p.pieces, 5);
    expect(res.count).toBe(1);
    expect(res.first).toEqual(p.solution);
  });

  it('counts multiple solutions when they exist', () => {
    const res = countSolutions(3, 2, [], [{ a: 2, b: 2 }, { a: 2, b: 1 }], 5);
    // 2×2 left + vertical 1×2 right, or vertical 1×2 left + 2×2 right
    expect(res.count).toBe(2);
  });

  it('rejects boards whose areas do not add up', () => {
    expect(countSolutions(3, 3, [], [{ a: 2, b: 2 }], 5).count).toBe(0);
  });
});

describe('logic solver', () => {
  it('solves the practice board without guessing and grades it gentle', () => {
    const p = unpack('practice', PRACTICE);
    const res = solveLogically(p.w, p.h, p.blocks, p.pieces);
    expect(res.solved).toBe(true);
    expect(res.rating.tier).toBe('gentle');
    // Every placement step must agree with the unique solution.
    for (const st of res.steps) if (st.kind !== 'rule-out') expect(st.place).toEqual(p.solution[st.p]);
  });

  it('never rules out the true placement', () => {
    const rng = new Rng('logic-soundness');
    let checked = 0;
    while (checked < 25) {
      const c = randomTiling(rng, DECK_SPEC);
      if (!c) continue;
      if (countSolutions(8, 8, c.blocks, c.pieces, 2).count !== 1) continue;
      const res = solveLogically(8, 8, c.blocks, c.pieces);
      for (const st of res.steps) {
        const sol = c.solution[st.p];
        const same = st.place.r === sol.r && st.place.c === sol.c && st.place.w === sol.w && st.place.h === sol.h;
        if (st.kind === 'rule-out') expect(same).toBe(false);
        else expect(same).toBe(true);
      }
      checked++;
    }
  });
});

describe('generator', () => {
  it('only returns unique, logic-solvable puzzles with the fixed tray and three bars', () => {
    for (let i = 0; i < 6; i++) {
      const p = generatePuzzle(`test-${i}`, DECK_SPEC, 4000);
      expect(p).not.toBeNull();
      expect(countSolutions(p!.w, p!.h, p!.blocks, p!.pieces, 2).count).toBe(1);
      // Always the same board and the same tray; only the blockers move.
      expect([p!.w, p!.h]).toEqual([8, 8]);
      expect(p!.pieces).toEqual(PATCH_SET);
      expect(p!.blocks.length).toBe(KNOTS);
      expect(p!.bars!.map((b) => b.w * b.h).sort()).toEqual([1, 2, 3]);
    }
  });

  it('is deterministic for a seed', () => {
    const a = generatePuzzle('same-seed', DECK_SPEC);
    const b = generatePuzzle('same-seed', DECK_SPEC);
    expect(signature(a!)).toBe(signature(b!));
  });

  it('round-trips through the codec, bars included', () => {
    const p = generatePuzzle('codec', DECK_SPEC)!;
    const back = unpack(p.id, pack(p));
    expect(back.solution).toEqual(p.solution);
    expect(back.bars).toEqual(p.bars);
    expect(TIERS).toContain(back.rating.tier);
  });
});

describe('deck and schedule', () => {
  const deck = deckJson as unknown as Deck;

  it('rotating or mirroring a puzzle keeps it uniquely solvable with a matching solution', () => {
    const p = unpack('x', deck.puzzles[0]);
    for (let t = 0; t < 8; t++) {
      const r = transformPuzzle(p, t);
      const res = countSolutions(8, 8, r.blocks, r.pieces, 2);
      expect(res.count).toBe(1);
      expect(res.first).toEqual(r.solution);
      expect(canonicalKey(r.blocks, 8)).toBe(canonicalKey(p.blocks, 8));
    }
  });

  it('gives Monday the easiest board and Sunday the hardest, every week', () => {
    for (let week = 0; week < 20; week++) {
      const days = Array.from({ length: 7 }, (_, d) => week * 7 + d + 1);
      const byWeekday = days.map((n) => ({ wd: dayInfoForNumber(n).weekday, sc: deck.puzzles[scheduleFor(deck, 'daily', n).index].sc }));
      const order = [1, 2, 3, 4, 5, 6, 0].map((wd) => byWeekday.find((x) => x.wd === wd)!.sc);
      for (let i = 1; i < 7; i++) expect(order[i]).toBeGreaterThanOrEqual(order[i - 1]);
    }
  });

  it('never repeats a board within a cycle, and repeats come rotated', () => {
    const seen = new Set<number>();
    for (let n = 1; n <= deck.hard.length; n++) {
      const { index, turn } = scheduleFor(deck, 'hard', n);
      expect(seen.has(index)).toBe(false);
      seen.add(index);
      expect(turn).toBe(0);
    }
    expect(scheduleFor(deck, 'hard', deck.hard.length + 1).turn).not.toBe(0);
  });

  it('Hard boards are harder than any daily board', () => {
    const maxDaily = Math.max(...deck.daily.flat().map((i) => deck.puzzles[i].sc));
    const minHard = Math.min(...deck.hard.map((i) => deck.puzzles[i].sc));
    expect(minHard).toBeGreaterThan(maxDaily);
  });
});

describe('calendar', () => {
  it('numbers days from the epoch', () => {
    expect(dayNumberForDate(2026, 11, 21)).toBe(1);
    expect(dayNumberForDate(2026, 11, 22)).toBe(2);
    expect(dayNumberForDate(2027, 11, 21)).toBe(366);
    expect(dayInfoForNumber(1)).toMatchObject({ key: '2026-11-21', weekday: 6 });
    expect(dayInfoForNumber(3).weekday).toBe(1);
  });

  it('uses the local calendar date, so the late evening and early morning differ', () => {
    expect(today(new Date(2026, 11, 1, 23, 59, 59)).number).toBe(11);
    expect(today(new Date(2026, 11, 2, 0, 0, 1)).number).toBe(12);
  });

  it('never skips or repeats a day across a year (DST safe)', () => {
    let prev = today(new Date(2027, 0, 1, 12)).number;
    for (let d = 1; d < 366; d++) {
      const n = today(new Date(2027, 0, 1 + d, 0, 30)).number;
      expect(n).toBe(prev + 1);
      prev = n;
    }
  });

  it('counts down to local midnight', () => {
    expect(msUntilNextDay(new Date(2026, 10, 21, 23, 0, 0))).toBe(3_600_000);
  });

  it('clamps clocks set before launch to puzzle #1', () => {
    expect(today(new Date(2020, 0, 1)).number).toBe(1);
  });
});
