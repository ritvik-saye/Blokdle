import { explainSpot, explainSteps, type DeadEnd, type Placement, type Reason } from '../engine/explain';
import type { LogicStep } from '../engine/logic';
import { shapeName, type Place, type Puzzle } from '../engine/types';
import { PATCH_NAMES } from '../ui/palette';
import { misplaced, type GameState, type Mode } from './rules';
import { formatTime } from './stats';

/**
 * The coach: a chat about a finished board. The AI only does the talking. Every
 * fact about the puzzle comes from the tools below, which read the engine.
 */

/** The part of AI Connect's tool source the coach uses. See docs/COACH.md. */
export interface ToolSource {
  listTools(): Promise<ToolDefinition[]>;
  callTool(name: string, args: Record<string, unknown>): Promise<string>;
}

interface ToolDefinition {
  name: string;
  description: string;
  annotations: { readOnlyHint: boolean };
  inputSchema: Record<string, unknown>;
}

export interface CoachBoard {
  puzzle: Puzzle;
  game: GameState;
  steps: LogicStep[];
}

/** The answer has to be out already: the coach never spoils a board or replaces a hint. */
export const canCoach = (mode: Mode, g: GameState) =>
  mode !== 'practice' && (g.status === 'won' || (g.status === 'lost' && g.revealed === true));

export const TOOL_LABELS = {
  look_at_board: 'Looking at the board',
  explain_solution: 'Replaying the solution',
  explain_spot: 'Testing that spot',
};

export function coachInstructions(boardId: string): string {
  return [
    'You are the coach in Blokdle, a daily puzzle: fit eight rectangular blocks onto an 8×8 board around grey blockers.',
    'Every board has exactly one solution. The player has finished this board and has seen the answer, so talk about it freely.',
    'Never work out the puzzle yourself, since guesses about positions are usually wrong. Take every position and every reason from the tools.',
    'For how the board is solved, call explain_solution. For why a block could not go somewhere, call explain_spot. For the player’s own game, call look_at_board.',
    'If a tool says there is no short reason, tell the player that.',
    'Name blocks by colour and size, such as "the teal 2×6". Players may say orange for the red or the gold block: ask which size if it is unclear. Count rows from the top and columns from the left, starting at 1.',
    'Answer in two to five short, friendly sentences, or a short list for a walkthrough. Teach one idea they can use tomorrow.',
    'Only talk about this board and how to get better at Blokdle. You know nothing about other boards.',
    `Board: ${boardId}.`,
  ].join('\n');
}

export function coachSuggestions(p: Puzzle, g: GameState): string[] {
  if (g.status !== 'won') return ['Walk me through the solution', 'What should I have spotted first?', 'Which of my blocks were wrong?'];
  const perfect = (g.moves ?? 0) <= p.pieces.length;
  return ['Walk me through the solution', 'What was the hardest step?', perfect ? 'How could I be faster?' : 'Where did I waste moves?'];
}

/* ───────── words ───────── */

const span = (word: string, from: number, len: number) => (len === 1 ? `${word} ${from + 1}` : `${word}s ${from + 1}–${from + len}`);
const placeName = (pl: Place) => `${span('row', pl.r, pl.h)}, ${span('column', pl.c, pl.w)}`;
const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? '' : 's'}`;

function words({ puzzle }: { puzzle: Puzzle }) {
  const block = (p: number) => `${PATCH_NAMES[p] ?? ''} ${shapeName(puzzle.pieces[p])}`.trim();
  const square = (i: number) => `row ${Math.floor(i / puzzle.w) + 1}, column ${(i % puzzle.w) + 1}`;
  const placed = (s: Placement) => `the ${block(s.p)} is forced into ${placeName(s.place)}`;
  const ending = (e: DeadEnd) => {
    const orEarlier = e.because === 'gap-or-ruled-out' ? ', or was already ruled out' : '';
    if (e.kind === 'piece')
      return e.because === 'no-room'
        ? `there is no room left for the ${block(e.p)}`
        : `every spot left for the ${block(e.p)} leaves a gap the other blocks can’t fill${orEarlier}`;
    return e.because === 'no-room'
      ? `no remaining block fits over ${square(e.cell)}`
      : `every way to cover ${square(e.cell)} leaves a gap the other blocks can’t fill${orEarlier}`;
  };

  const reason = (r: Reason): string => {
    switch (r.kind) {
      case 'no-room':
        return r.cell === null ? 'it would stick out of the board' : `${square(r.cell)} is already taken`;
      case 'pocket':
        return `it cuts off a pocket of ${plural(r.cells.length, 'square')} around ${square(r.cells[0])}, and no mix of the remaining blocks adds up to that`;
      case 'dead-end':
        return r.forced.length ? `${r.forced.map(placed).join(', then ')}, and then ${ending(r.end)}` : ending(r.end);
      case 'deeper':
        return `there is no short reason${r.forced.length ? `: ${r.forced.map(placed).join(', then ')}, and there are still choices after that` : ', since there are still choices left afterwards'}. Every one of them fails, because the board has been checked to have exactly one solution`;
    }
  };
  return { block, square, reason };
}

/* ───────── tools ───────── */

function lookAtBoard({ puzzle: p, game: g }: CoachBoard): string {
  const { block } = words({ puzzle: p });
  const grid = Array.from({ length: p.h }, () => new Array<string>(p.w).fill('?'));
  p.blocks.forEach((i) => (grid[Math.floor(i / p.w)][i % p.w] = '#'));
  p.solution.forEach((s, i) => {
    for (let r = 0; r < s.h; r++) for (let c = 0; c < s.w; c++) grid[s.r + r][s.c + c] = String.fromCharCode(65 + i);
  });
  const names = (list: number[]) => list.map(block).join(', ') || 'none';
  const all = p.pieces.map((_, i) => i);
  const moved = all.filter((i) => g.lifts[i] > 0).sort((a, b) => g.lifts[b] - g.lifts[a]);
  return [
    'The solution, row 1 at the top (# is a grey blocker):',
    ...grid.map((row, r) => `row ${r + 1}: ${row.join(' ')}`),
    ...p.solution.map((s, i) => `${String.fromCharCode(65 + i)} = ${block(i)}: ${placeName(s)}`),
    '',
    `The player ${g.status === 'won' ? 'solved it' : 'gave up and then looked at the answer'}.`,
    `Time: ${formatTime(g.elapsed)}. Moves: ${g.moves ?? 0} (a perfect game is ${p.pieces.length}). Hints: ${g.hintsUsed}.`,
    `Blocks in the order they first reached the board: ${names(g.landed)}.`,
    `Blocks picked up again or moved, most first: ${moved.map((i) => `${block(i)} (${plural(g.lifts[i], 'time')})`).join(', ') || 'none'}.`,
    `Blocks placed by a hint: ${names(all.filter((i) => g.hinted[i]))}.`,
    ...(g.status === 'lost'
      ? [
          `In the wrong place when they gave up: ${misplaced(p, g).map((i) => `${block(i)} at ${placeName(g.at[i]!)}`).join('; ') || 'none'}.`,
          `Never placed: ${names(all.filter((i) => !g.at[i]))}.`,
        ]
      : []),
  ].join('\n');
}

function explainSolution({ puzzle, steps }: CoachBoard): string {
  const { block, square, reason } = words({ puzzle });
  const list = explainSteps(puzzle, steps);
  const most = Math.max(...list.map((x) => x.ruledOut));
  const lines = list.map(({ step, ruledOut, example }, i) => {
    const why = step.kind === 'spot' ? 'it is the only place left where it fits' : `it is the only block that can still cover ${square(step.cell)}`;
    let before = '';
    if (example) {
      const rivals = step.kind === 'spot' ? `The ${block(step.p)} seems to fit elsewhere too` : `Other blocks seem able to cover ${square(step.cell)} too`;
      const lead = example.rival ? `${rivals}, but those spots fail.` : 'Some other spots have to be ruled out first.';
      before = `${lead} For example, with the ${block(example.p)} at ${placeName(example.place)}, ${reason(example.reason)}. So: `;
    }
    const hardest = most > 0 && ruledOut === most ? ' (hardest step: the most spots to rule out)' : '';
    return `${i + 1}${hardest}. ${before}${before ? 'the' : 'The'} ${block(step.p)} goes at ${placeName(step.place)}, since ${why}.`;
  });
  return ['One way to reason it out, in order. Each step uses the ones before it.', ...lines].join('\n');
}

function explainSpotTool({ puzzle: p }: CoachBoard, args: Record<string, unknown>): string {
  const { block, reason } = words({ puzzle: p });
  const size = String(args.block).toLowerCase().replace(/x/g, '×');
  const i = p.pieces.findIndex((s) => size.includes(shapeName(s)) || size.includes(`${s.a}×${s.b}`));
  if (i < 0) throw new Error(`No block "${args.block}". The blocks are ${p.pieces.map((_, k) => block(k)).join(', ')}.`);
  const [row, column] = [Number(args.row), Number(args.column)];
  if (!Number.isInteger(row) || !Number.isInteger(column)) throw new Error('row and column must be whole numbers, starting at 1.');
  const { a, b } = p.pieces[i];
  const tall = args.direction === 'tall';
  const place = { r: row - 1, c: column - 1, w: tall ? b : a, h: tall ? a : b };
  const at = `The ${block(i)} at ${placeName(place)}`;
  const home = `In the solution it goes at ${placeName(p.solution[i])}.`;

  const verdict = explainSpot(p, i, place);
  if (verdict.kind === 'solution') return `${at} is exactly where it goes in the solution.`;
  if (verdict.kind === 'no-room') return `${at} doesn’t fit: ${verdict.cell === null ? reason(verdict) : 'a grey blocker is in the way'}. ${home}`;
  return `${at} fits on the empty board, but it can’t be right: ${reason(verdict)}. ${home}`;
}

export function coachTools(board: CoachBoard): ToolSource {
  const none = { type: 'object', properties: {}, additionalProperties: false };
  const annotations = { readOnlyHint: true };
  const tools: ToolDefinition[] = [
    {
      name: 'look_at_board',
      description: 'The solved board as a grid, each block’s place, and how the player’s own game went: time, moves, hints and the blocks they moved most.',
      annotations,
      inputSchema: none,
    },
    {
      name: 'explain_solution',
      description: 'The whole solution as numbered steps, each with the reason that forces it. Marks the hardest step.',
      annotations,
      inputSchema: none,
    },
    {
      name: 'explain_spot',
      description: 'Why one block can or can’t go at one spot on the empty board.',
      annotations,
      inputSchema: {
        type: 'object',
        properties: {
          block: { type: 'string', enum: board.puzzle.pieces.map(shapeName), description: 'The block’s size' },
          row: { type: 'integer', minimum: 1, maximum: board.puzzle.h, description: 'Row of its top left square, from the top' },
          column: { type: 'integer', minimum: 1, maximum: board.puzzle.w, description: 'Column of its top left square, from the left' },
          direction: { type: 'string', enum: ['wide', 'tall'], description: 'Whether the long side runs across or down' },
        },
        required: ['block', 'row', 'column', 'direction'],
        additionalProperties: false,
      },
    },
  ];
  return {
    listTools: async () => tools,
    callTool: async (name, args) => {
      if (name === 'look_at_board') return lookAtBoard(board);
      if (name === 'explain_solution') return explainSolution(board);
      if (name === 'explain_spot') return explainSpotTool(board, args);
      throw new Error(`Unknown tool ${name}`);
    },
  };
}
