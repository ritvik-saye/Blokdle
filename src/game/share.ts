import { WEEKDAYS } from '../engine/calendar';
import type { Puzzle, Tier } from '../engine/types';
import { isSpotless, type GameState, type Mode } from './rules';
import { formatTime } from './stats';

/**
 * Spoiler-free result card. One square per piece, largest first, so friends
 * can compare exactly where they wobbled without seeing the board.
 *   🟩 placed once and never moved   🟨 moved once   🟧 twice   🟥 three or more times
 *   💡 placed by a hint         ⬛ never found its spot
 */
export function pieceGlyph(g: GameState, i: number): string {
  if (g.hinted[i]) return '💡';
  if (g.status === 'lost' && g.at[i] === null) return '⬛';
  const l = g.lifts[i];
  return l === 0 ? '🟩' : l === 1 ? '🟨' : l === 2 ? '🟧' : '🟥';
}

export function shareText(opts: {
  puzzle: Puzzle;
  game: GameState;
  mode: Mode;
  dayNumber?: number;
  weekday?: number;
  tier?: Tier;
  url: string;
}): string {
  const { puzzle, game, mode } = opts;
  const title =
    mode === 'daily'
      ? `Blokdle #${opts.dayNumber} · ${WEEKDAYS[opts.weekday ?? 0].slice(0, 3)}`
      : mode === 'hard'
        ? `Blokdle Hard #${opts.dayNumber} 🔥`
        : `Blokdle Unlimited · ${cap(opts.tier ?? 'steady')}`;
  const row = puzzle.pieces.map((_, i) => pieceGlyph(game, i)).join('');
  const outcome =
    game.status === 'won'
      ? `${isSpotless(puzzle, game) ? 'Spotless' : 'Solved'} in ${formatTime(game.elapsed)} · ${game.moves ?? 0} moves`
      : `Revealed · ${game.at.filter(Boolean).length}/${puzzle.pieces.length} blocks placed`;
  const rows = chunk(row, 8);
  return [title, outcome, ...rows, opts.url].join('\n');
}

const cap = (s: string) => s[0].toUpperCase() + s.slice(1);

function chunk(s: string, size: number): string[] {
  const glyphs = Array.from(s);
  const out: string[] = [];
  for (let i = 0; i < glyphs.length; i += size) out.push(glyphs.slice(i, i + size).join(''));
  return out;
}
