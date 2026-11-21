import { useLayoutEffect, useRef, type PointerEvent as RPointerEvent } from 'react';
import type { Puzzle } from '../engine/types';
import { dims, type GameState } from '../game/rules';
import { Patch } from './Patch';
import { patchColor } from './palette';

interface TrayProps {
  puzzle: Puzzle;
  game: GameState;
  unit: number;
  lifting: number | null;
  selected: number | null;
  onPointerDown: (e: RPointerEvent<HTMLDivElement>, piece: number) => void;
}

/**
 * The tray. Every patch has a fixed slot; a placed patch leaves its outline. When
 * a patch turns, its neighbours glide to their new spots (FLIP) instead of jumping.
 */
export function Tray({ puzzle, game, unit, lifting, selected, onPointerDown }: TrayProps) {
  const refs = useRef(new Map<number, HTMLDivElement>());
  const last = useRef(new Map<number, DOMRect>());

  // Every patch keeps its own slot, so placing one never reshuffles the tray.
  const all = puzzle.pieces.map((_, i) => i);
  const layoutKey = all.map((i) => `${i}${game.turned[i] ? 't' : ''}`).join(',');

  useLayoutEffect(() => {
    const next = new Map<number, DOMRect>();
    refs.current.forEach((el, i) => {
      const now = el.getBoundingClientRect();
      next.set(i, now);
      const prev = last.current.get(i);
      if (prev && (Math.abs(prev.left - now.left) > 1 || Math.abs(prev.top - now.top) > 1)) {
        el.animate(
          [{ transform: `translate(${prev.left - now.left}px, ${prev.top - now.top}px)` }, { transform: 'none' }],
          { duration: 220, easing: 'cubic-bezier(.2,.8,.2,1)' },
        );
      }
    });
    last.current = next;
  }, [layoutKey]);

  return (
    <div className="tray" role="list" aria-label="Pieces to place">
      {all.map((i) => {
        const home = game.at[i] !== null;
        const d = dims(puzzle, i, game.turned[i]);
        const label = `${puzzle.pieces[i].b} by ${puzzle.pieces[i].a} piece${game.turned[i] ? ', turned' : ''}`;
        return (
          <div
            key={i}
            role="listitem"
            className={`tray-slot${lifting === i ? ' is-lifting' : ''}${selected === i ? ' is-selected' : ''}${home ? ' is-placed' : ''}`}
            aria-hidden={home || undefined}
            ref={(el) => {
              if (el) refs.current.set(i, el);
              else refs.current.delete(i);
            }}
          >
            <Patch
              w={d.w}
              h={d.h}
              cell={unit}
              color={patchColor(i)}
              className="in-tray"
              data-piece={i}
              aria-label={label}
              onPointerDown={home ? undefined : (e) => onPointerDown(e, i)}
            />
            <span className="tray-key" aria-hidden>
              {i < 9 ? i + 1 : i === 9 ? 0 : ''}
            </span>
          </div>
        );
      })}
    </div>
  );
}
