import { describe, expect, it } from 'vitest';
import deckJson from '../data/deck.json';
import { unpack, type PackedPuzzle } from '../engine/codec';
import { explainSpot, explainSteps } from '../engine/explain';
import { solveLogically } from '../engine/logic';
import { countSolutions } from '../engine/solver';
import { shapeName, type Place } from '../engine/types';
import { canCoach, coachTools } from './coach';
import { giveUp, newGame, placePiece, revealAnswer, type GameState } from './rules';

const deck = (deckJson as unknown as { puzzles: PackedPuzzle[] }).puzzles;
const boards = deck.filter((_, i) => i % 80 === 0).map((x, i) => {
  const puzzle = unpack(`t${i}`, x);
  return { puzzle, steps: solveLogically(puzzle.w, puzzle.h, puzzle.blocks, puzzle.pieces).steps };
});
const { puzzle: P, steps } = boards[0];

function solved(): GameState {
  let g = newGame(P, 'daily');
  P.solution.forEach((pl, i) => {
    const r = placePiece(P, g, i, pl);
    if (r.ok) g = r.state;
  });
  return g;
}

describe('explanations', () => {
  it('end at the real solution on every board, with a concrete reason for each ruled-out group', () => {
    for (const b of boards) {
      const list = explainSteps(b.puzzle, b.steps);
      expect(list.length).toBe(b.puzzle.pieces.length);
      for (const { step, ruledOut, example } of list) {
        expect(step.place).toEqual(b.puzzle.solution[step.p]);
        expect(example !== null).toBe(ruledOut > 0);
        if (example) expect(example.reason.kind).not.toBe('deeper');
      }
    }
  });

  it('only call a spot wrong when the exact solver agrees', () => {
    for (const { puzzle: p } of boards.slice(0, 3)) {
      p.pieces.forEach(({ a, b }, i) => {
        for (let k = 0; k < p.w * p.h; k += 5) {
          const pl: Place = { r: Math.floor(k / p.w), c: k % p.w, w: a, h: b };
          const v = explainSpot(p, i, pl);
          if (v.kind !== 'pocket' && v.kind !== 'dead-end') continue;
          const cells = Array.from({ length: a * b }, (_, j) => (pl.r + Math.floor(j / a)) * p.w + pl.c + (j % a));
          const rest = p.pieces.filter((_, j) => j !== i);
          expect(countSolutions(p.w, p.h, [...p.blocks, ...cells], rest, 1).count).toBe(0);
        }
      });
    }
  });
});

describe('coach', () => {
  it('doesn’t claim a square is uncoverable when a block fits there but leaves a gap', async () => {
    // Daily No. 39: with the red 3×4 top right, the 2×2 still fits over the top left square.
    const blocks = [10, 11, 16, 24, 32, 45];
    const { first } = countSolutions(8, 8, blocks, P.pieces, 1);
    const p = { ...P, blocks, solution: first! };
    const board = { puzzle: p, game: newGame(p, 'daily'), steps: [] };
    const text = await coachTools(board).callTool('explain_spot', { block: '3×4', row: 1, column: 5, direction: 'wide' });
    expect(text).toContain('every way to cover row 1, column 1 leaves a gap the other blocks can’t fill');
  });

  it('stays away until the answer is out', () => {
    const g = newGame(P, 'daily');
    expect(canCoach('daily', g)).toBe(false);
    expect(canCoach('daily', giveUp(g))).toBe(false);
    expect(canCoach('daily', revealAnswer(giveUp(g)))).toBe(true);
    expect(canCoach('hard', solved())).toBe(true);
    expect(canCoach('practice', solved())).toBe(false);
  });

  it('offers three tools that only read', async () => {
    const tools = await coachTools({ puzzle: P, game: solved(), steps }).listTools();
    expect(tools.map((t) => t.name)).toEqual(['look_at_board', 'explain_solution', 'explain_spot']);
    expect(tools.every((t) => t.annotations.readOnlyHint)).toBe(true);
  });

  it('reports the player’s own game', async () => {
    const won = await coachTools({ puzzle: P, game: solved(), steps }).callTool('look_at_board', {});
    expect(won).toContain('solved it');
    expect(won).toContain('Moves: 8 (a perfect game is 8)');
    expect(won).not.toContain('?');

    const early = placePiece(P, newGame(P, 'daily'), 0, P.solution[0]);
    const lost = revealAnswer(giveUp(early.ok ? early.state : newGame(P, 'daily')));
    const text = await coachTools({ puzzle: P, game: lost, steps }).callTool('look_at_board', {});
    expect(text).toContain('gave up');
    expect(text).toContain('Never placed: teal 2×6');
  });

  it('answers about a spot, and says which blocks exist when asked for one that doesn’t', async () => {
    const { callTool } = coachTools({ puzzle: P, game: solved(), steps });
    const s = P.solution[0];
    const spot = { block: shapeName(P.pieces[0]), row: s.r + 1, column: s.c + 1, direction: s.h > s.w ? 'tall' : 'wide' };
    expect(await callTool('explain_spot', spot)).toContain('exactly where it goes');
    expect(await callTool('explain_spot', { ...spot, row: 8, column: 8 })).toContain('stick out of the board');
    await expect(callTool('explain_spot', { ...spot, block: '9×9' })).rejects.toThrow('The blocks are red 3×4');
    await expect(callTool('delete_everything', {})).rejects.toThrow('Unknown tool');
  });
});
