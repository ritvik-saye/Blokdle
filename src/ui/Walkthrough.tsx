import { useEffect, useMemo, useState } from 'react';
import type { LogicStep } from '../engine/logic';
import { shapeName, type Place, type Puzzle } from '../engine/types';
import { newGame } from '../game/rules';
import { Board } from './Board';
import { Icon } from './Icons';
import { Modal } from './Modal';

type Frame =
  | { kind: 'rule'; piece: number; place: Place; count: number; placed: number[] }
  | { kind: 'spot'; piece: number; placed: number[] }
  | { kind: 'fit'; piece: number; cell: number; placed: number[] }
  | { kind: 'done'; placed: number[] };

function framesFrom(steps: LogicStep[], total: number): Frame[] {
  const frames: Frame[] = [];
  const placed: number[] = [];
  let group: { piece: number; place: Place; count: number } | null = null;
  for (const st of steps) {
    if (st.kind === 'rule-out') {
      if (group) group.count++;
      else group = { piece: st.p, place: st.place, count: 1 };
      continue;
    }
    if (group) {
      frames.push({ kind: 'rule', ...group, placed: placed.slice() });
      group = null;
    }
    placed.push(st.p);
    frames.push(st.kind === 'fit' ? { kind: 'fit', piece: st.p, cell: st.cell, placed: placed.slice() } : { kind: 'spot', piece: st.p, placed: placed.slice() });
  }
  if (placed.length === total) frames.push({ kind: 'done', placed: placed.slice() });
  return frames;
}

/** Step-by-step replay of the reasoning that pins down every piece. */
export function Walkthrough({ puzzle, steps, onClose }: { puzzle: Puzzle; steps: LogicStep[]; onClose: () => void }) {
  const frames = useMemo(() => framesFrom(steps, puzzle.pieces.length), [steps, puzzle]);
  const [i, setI] = useState(0);
  const f = frames[i];
  const blank = useMemo(() => newGame(puzzle, 'daily'), [puzzle]);
  const cell = Math.max(20, Math.min(40, Math.floor((Math.min(window.innerWidth, 520) - 72) / puzzle.w)));

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'ArrowRight') setI((x) => Math.min(frames.length - 1, x + 1));
      if (e.key === 'ArrowLeft') setI((x) => Math.max(0, x - 1));
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [frames.length]);

  if (!f) return null;
  const name = (p: number) => shapeName(puzzle.pieces[p]);
  const caption =
    f.kind === 'rule'
      ? `Try the ${name(f.piece)} in the dashed spot: what's left can't be filled. ${f.count > 1 ? `${f.count - 1} more spots fail the same way, so they're ruled out.` : 'So that spot is ruled out.'}`
      : f.kind === 'spot'
        ? `The ${name(f.piece)} has only one place left where it fits.`
        : f.kind === 'fit'
          ? `Only the ${name(f.piece)} can cover the marked square.`
          : 'Every block in place, and there was only ever one way.';

  return (
    <Modal title="How it fits" onClose={onClose}>
      <div className="walk">
        <Board
          puzzle={puzzle}
          game={blank}
          cell={cell}
          override={{
            pieces: f.placed,
            focus: f.kind === 'spot' || f.kind === 'fit' ? f.piece : f.kind === 'done' ? undefined : null,
            ruledOut: f.kind === 'rule' ? { piece: f.piece, place: f.place } : null,
            mark: f.kind === 'fit' ? f.cell : null,
          }}
          celebrate={f.kind === 'done'}
        />
        <p className="walk-caption">{caption}</p>
        <div className="walk-nav">
          <button className="icon-btn" onClick={() => setI((x) => Math.max(0, x - 1))} disabled={i === 0} aria-label="Previous step">
            <Icon name="back" />
          </button>
          <span className="walk-count">
            Step {i + 1} of {frames.length}
          </span>
          <button
            className="icon-btn flip"
            onClick={() => setI((x) => Math.min(frames.length - 1, x + 1))}
            disabled={i === frames.length - 1}
            aria-label="Next step"
          >
            <Icon name="back" />
          </button>
        </div>
      </div>
    </Modal>
  );
}
