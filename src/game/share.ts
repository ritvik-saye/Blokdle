import { WEEKDAYS } from '../engine/calendar';
import type { Puzzle, Tier } from '../engine/types';
import type { GameState, Mode } from './rules';
import { formatTime } from './stats';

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
        : `Blokdle Unlimited · ${opts.tier === 'fiendish' ? 'Hard' : cap(opts.tier ?? 'steady')}`;
  const outcome =
    game.status === 'won'
      ? `Solved in ${formatTime(game.elapsed)} · ${game.moves ?? 0} moves`
      : `Gave up · ${game.at.filter(Boolean).length}/${puzzle.pieces.length} blocks placed`;
  // Spoiler-free: the title, how it went and the link, never the board.
  return [title, outcome, opts.url].join('\n');
}

const cap = (s: string) => s[0].toUpperCase() + s.slice(1);

