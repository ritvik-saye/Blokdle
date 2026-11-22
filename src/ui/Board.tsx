import type { CSSProperties, PointerEvent as RPointerEvent, Ref } from 'react';
import type { Place, Puzzle } from '../engine/types';
import type { GameState } from '../game/rules';
import { isLocked, misplaced } from '../game/rules';
import { Blocker, Patch } from './Patch';
import { patchColor } from './palette';

export interface Ghost {
  piece: number;
  place: Place;
  valid: boolean;
}

interface BoardProps {
  puzzle: Puzzle;
  game: GameState;
  cell: number;
  boardRef?: Ref<HTMLDivElement>;
  ghost?: Ghost | null;
  /** Piece being dragged (hidden on the board while in hand). */
  lifting?: number | null;
  /** Most recently landed piece, for the landing bounce. */
  justLanded?: { piece: number; n: number } | null;
  celebrate?: boolean;
  /** Show the solution under the player's pieces (after a loss). */
  reveal?: boolean;
  wrong?: number[];
  /** Pieces to draw for a walkthrough instead of the player's own. */
  override?: { pieces: number[]; focus?: number | null; ruledOut?: { piece: number; place: Place } | null; mark?: number | null };
  selected?: number | null;
  onPiecePointerDown?: (e: RPointerEvent<HTMLDivElement>, piece: number) => void;
  dim?: boolean;
}

export function Board({
  puzzle,
  game,
  cell,
  boardRef,
  ghost,
  lifting,
  justLanded,
  celebrate,
  reveal,
  wrong: wrongIn,
  override,
  selected,
  onPiecePointerDown,
  dim,
}: BoardProps) {
  const W = puzzle.w * cell;
  const H = puzzle.h * cell;
  const cx = puzzle.w / 2;
  const cy = puzzle.h / 2;
  const style = { width: W, height: H, '--cell': `${cell}px` } as CSSProperties;
  // Wrong blocks are worked out here when not given, so every view of a revealed
  // board (game screen, home preview) hides them the same way.
  const wrong = wrongIn ?? (reveal ? misplaced(puzzle, game) : []);

  const drawn: { i: number; pl: Place }[] = override
    ? override.pieces.map((i) => ({ i, pl: puzzle.solution[i] }))
    : // When the answer is shown, wrong blocks are left out so the answer reads cleanly
      // (they'd otherwise overlap the faded solution).
      game.at.flatMap((pl, i) => (pl && !(reveal && wrong.includes(i)) ? [{ i, pl }] : []));

  return (
    <div
      className={`board${celebrate ? ' is-celebrating' : ''}${dim ? ' is-dim' : ''}`}
      style={style}
      ref={boardRef}
      role="grid"
      aria-label={`${puzzle.w} by ${puzzle.h} board`}
    >
      {(puzzle.bars ?? puzzle.blocks.map((b) => ({ r: Math.floor(b / puzzle.w), c: b % puzzle.w, w: 1, h: 1 }))).map((bar) => (
        <Blocker key={`b${bar.r}-${bar.c}`} w={bar.w} h={bar.h} cell={cell} style={{ left: bar.c * cell, top: bar.r * cell }} />
      ))}

      {reveal &&
        puzzle.solution.map((pl, i) =>
          game.at[i] && !wrong.includes(i) ? null : (
            <Patch
              key={`sol${i}`}
              className="is-solution"
              w={pl.w}
              h={pl.h}
              cell={cell}
              color={patchColor(i)}
              style={{ left: pl.c * cell, top: pl.r * cell, animationDelay: `${120 + i * 70}ms` }}
            />
          ),
        )}

      {drawn.map(({ i, pl }) => {
        const dist = Math.hypot(pl.c + pl.w / 2 - cx, pl.r + pl.h / 2 - cy);
        const classes = [
          'on-board',
          justLanded?.piece === i ? `landed landed-${justLanded.n % 2}` : '',
          isLocked(game, i) && !override ? 'is-locked' : '',
          game.hinted[i] && !override ? 'is-hinted' : '',
          wrong.includes(i) ? 'is-wrong' : '',
          override?.focus === i ? 'is-focus' : '',
          override && override.focus !== undefined && override.focus !== i ? 'is-settled' : '',
          selected === i ? 'is-selected' : '',
          // Kept in the page (just hidden) while dragged: iPhones keep sending the
          // finger's events to the element it started on, so it must not vanish.
          lifting === i && !override ? 'is-lifting' : '',
        ]
          .filter(Boolean)
          .join(' ');
        return (
          <Patch
            key={`p${i}`}
            className={classes}
            w={pl.w}
            h={pl.h}
            cell={cell}
            color={patchColor(i)}
            data-piece={i}
            style={{
              left: pl.c * cell,
              top: pl.r * cell,
              animationDelay: celebrate ? `${Math.round(dist * 55)}ms` : undefined,
            }}
            onPointerDown={onPiecePointerDown ? (e) => onPiecePointerDown(e, i) : undefined}
          />
        );
      })}

      {override?.ruledOut && (
        <div
          className="ruled-out"
          style={{
            left: override.ruledOut.place.c * cell,
            top: override.ruledOut.place.r * cell,
            width: override.ruledOut.place.w * cell,
            height: override.ruledOut.place.h * cell,
            ['--c' as string]: patchColor(override.ruledOut.piece),
          }}
        />
      )}
      {override?.mark != null && (
        <div
          className="cell-mark"
          style={{ left: (override.mark % puzzle.w) * cell, top: Math.floor(override.mark / puzzle.w) * cell, width: cell, height: cell }}
        />
      )}

      {ghost && (
        <div
          className={`ghost${ghost.valid ? '' : ' is-invalid'}`}
          style={{
            left: ghost.place.c * cell,
            top: ghost.place.r * cell,
            width: ghost.place.w * cell,
            height: ghost.place.h * cell,
            ['--c' as string]: patchColor(ghost.piece),
          }}
        />
      )}
    </div>
  );
}
