import { Modal } from './Modal';
import { Blocker, Patch } from './Patch';
import { patchColor } from './palette';

function Demo() {
  // A 5×3 frame: a grey blocker, three placed blocks, and a 1×2 gliding into the last gap.
  const c = 30;
  return (
    <div className="demo" aria-hidden>
      <div className="board demo-board" style={{ width: 5 * c, height: 3 * c, ['--cell' as string]: `${c}px` }}>
        <Blocker w={1} h={1} cell={c} style={{ left: 4 * c, top: 0 }} />
        <Patch w={2} h={2} cell={c} color={patchColor(1)} className="on-board" style={{ left: 0, top: 0 }} />
        <Patch w={2} h={1} cell={c} color={patchColor(2)} className="on-board" style={{ left: 0, top: 2 * c }} />
        <Patch w={2} h={3} cell={c} color={patchColor(3)} className="on-board demo-slide" style={{ left: 2 * c, top: 0 }} />
        <Patch w={1} h={2} cell={c} color={patchColor(0)} className="on-board demo-drop" style={{ left: 4 * c, top: c }} />
      </div>
    </div>
  );
}

export function HelpModal({ onClose, onPractice }: { onClose: () => void; onPractice: () => void }) {
  return (
    <Modal title="How to play" onClose={onClose}>
      <div className="help">
        <Demo />
        <ol className="rules">
          <li>
            <div>
              <strong>Cover every empty square.</strong> Drag each block from the tray onto the board. The grey blockers <span className="inline-hard" aria-label="grey blocker" /> stay where they are. It’s always the same 8×8 board and the same eight blocks; only the three blockers move each day.
            </div>
          </li>
          <li>
            <div>
              <strong>Tap to rotate blocks</strong> before you drag. While dragging you can also press <kbd>R</kbd>, right-click, or tap with a second finger.
            </div>
          </li>
          <li>
            <div>
              <strong>There’s exactly one way it all fits.</strong> Every board is checked by a solver, so no guessing should be needed.
            </div>
          </li>
          <li>
            <div>
              <strong>No limits.</strong> Place, move and pick blocks back up as often as you like. Your score is your time and your total number of moves. <strong>Reset</strong> clears the board, and <strong>Give up</strong> ends the game without showing the answer unless you ask for it.
            </div>
          </li>
          <li>
            <div>
              <strong>Stuck? Watch an ad for a hint.</strong> Each short ad pins one more block in its right place, as many times as you need.
            </div>
          </li>
        </ol>

        <button className="btn btn-primary btn-wide" onClick={onPractice}>
          Try a 5×5 practice board
        </button>

        <h3>Three ways to play</h3>
        <dl className="mode-help">
          <dt>Daily</dt>
          <dd>One blocker layout for everyone, every day. Mondays are steady, the week gets trickier, Sundays are fiendish.</dd>
          <dt>Hard</dt>
          <dd>The daily hard one: the same blocks, blockers placed so it takes several steps of “what if this went here…?” reasoning.</dd>
          <dt>Unlimited</dt>
          <dd>Over 800 verified boards at Steady or Tricky ($9 once), or with Hard too ($16 once). Each one has exactly one solution.</dd>
        </dl>

        <h3>Your result</h3>
        <p className="muted">
          Sharing gives one square per block, largest first: <span className="glyph g-clean" /> never moved, <span className="glyph g-one" /> moved once,{' '}
          <span className="glyph g-two" /> twice, <span className="glyph g-three" /> three times, <span className="glyph g-hint" /> hinted. It doesn’t give the board away.
        </p>

        <h3>Keyboard</h3>
        <p className="muted keys">
          <kbd>1</kbd>–<kbd>8</kbd> pick a block · <kbd>←</kbd>
          <kbd>↑</kbd>
          <kbd>→</kbd>
          <kbd>↓</kbd> move it · <kbd>R</kbd> turn · <kbd>Enter</kbd> place · <kbd>⌫</kbd> lift · <kbd>H</kbd> hint · <kbd>Esc</kbd> cancel
        </p>
      </div>
    </Modal>
  );
}
