import { useCallback, useEffect, useMemo, useRef, useState, type PointerEvent as RPointerEvent } from 'react';
import { WEEKDAYS, type DayInfo } from '../engine/calendar';
import type { LogicStep } from '../engine/logic';
import { shapeName, type Place, type Puzzle, type Tier } from '../engine/types';
import {
  applyHint,
  dims,
  fits,
  answerShown,
  giveUp,
  resetBoard,
  revealAnswer,
  HINTS_ALLOWED,
  HINT_NEEDS_AD,
  isLocked,
  liftPiece,
  misplaced,
  placePiece,
  rotateInTray,
  samePlace,
  type GameState,
  type Mode,
} from '../game/rules';
import { canCoach } from '../game/coach';
import { formatTime } from '../game/stats';
import { useSession } from '../game/useSession';
import { Board, type Ghost } from './Board';
import { fitPhone } from './fit';
import { Icon } from './Icons';
import { Patch } from './Patch';
import { patchColor } from './palette';
import { ResultPanel } from './ResultPanel';
import { sfx, setSoundEnabled, soundEnabled } from './sound';
import { Tray } from './Tray';
import { HouseAd } from './HouseAd';
import { loadAds, showRewardedAd } from '../game/ads';
import { hasUnlimited } from '../game/billing';
import { Coach, COACH_ON } from './Coach';
import { Walkthrough } from './Walkthrough';
import { TierMark, unlimitedLabel } from './TierMark';

interface Drag {
  piece: number;
  from: 'tray' | 'board';
  turned: boolean;
  fx: number;
  fy: number;
  x: number;
  y: number;
  sx: number;
  sy: number;
  pointerId: number;
  touch: boolean;
  active: boolean;
  origin: DOMRect;
  /** Scale of the source element relative to a board cell (tray pieces are smaller). */
  fromScale: number;
}

interface Target {
  over: boolean;
  place: Place;
  valid: boolean;
  same: boolean;
}

const TOUCH_LIFT = 36;

export interface GameProps {
  mode: Mode;
  tier: Tier;
  day?: DayInfo;
  onExit: () => void;
  onHelp: () => void;
  onStats: () => void;
  onPlay: (mode: Mode, tier?: Tier) => void;
}

export function Game({ mode, tier, day: dayOverride, onExit, onHelp, onStats, onPlay }: GameProps) {
  const s = useSession(mode, tier, dayOverride);
  const { puzzle, game } = s;

  if (s.error)
    return (
      <div className="screen-msg">
        <p>Something tangled while loading this puzzle.</p>
        <button className="btn" onClick={onExit}>
          Back
        </button>
      </div>
    );
  if (s.loading || !puzzle || !game)
    return (
      <div className="screen-msg" aria-live="polite">
        <div className="loader" aria-hidden>
          <span />
          <span />
          <span />
        </div>
        <p>{mode === 'unlimited' ? 'Setting out a fresh board…' : 'Laying out today’s board…'}</p>
      </div>
    );
  return (
    <Play
      key={puzzle.id}
      puzzle={puzzle}
      game={game}
      steps={s.steps}
      mode={mode}
      tier={s.tier ?? tier}
      day={s.day}
      commit={s.commit}
      onNext={s.nextPuzzle}
      onRestart={s.restart}
      onExit={onExit}
      onHelp={onHelp}
      onStats={onStats}
      onPlay={onPlay}
    />
  );
}

interface PlayProps {
  puzzle: Puzzle;
  game: GameState;
  steps: LogicStep[] | null;
  mode: Mode;
  tier: Tier;
  day: DayInfo | null;
  commit: (g: GameState) => void;
  onNext: (t?: Tier) => void;
  onRestart: () => void;
  onExit: () => void;
  onHelp: () => void;
  onStats: () => void;
  onPlay: (mode: Mode, tier?: Tier) => void;
}

function Play({ puzzle, game, steps, mode, tier, day, commit, onNext, onRestart, onExit, onHelp, onStats, onPlay }: PlayProps) {
  const boardRef = useRef<HTMLDivElement>(null);
  const layerRef = useRef<HTMLDivElement>(null);
  const wrapRef = useRef<HTMLDivElement>(null);
  const [cell, setCell] = useState(40);
  const [unit, setUnit] = useState(22);
  const [drag, setDrag] = useState<Drag | null>(null);
  const dragRef = useRef<Drag | null>(null);
  const [justLanded, setJustLanded] = useState<{ piece: number; n: number } | null>(null);
  const [toast, setToast] = useState<{ text: string; n: number } | null>(null);
  const [kb, setKb] = useState<{ piece: number; r: number; c: number; turned: boolean } | null>(null);
  const [menu, setMenu] = useState(false);
  const [walk, setWalk] = useState(false);
  const [coach, setCoach] = useState(false);
  const closeCoach = useCallback(() => setCoach(false), []);
  const [celebrate, setCelebrate] = useState(false);
  const [showResult, setShowResult] = useState(game.status !== 'playing');
  const [sound, setSound] = useState(soundEnabled());
  const [clock, setClock] = useState(game.elapsed);
  const clockRef = useRef(game.elapsed);
  // The clock stops while an ad for a hint is on screen.
  const adPaused = useRef(false);
  const [ad, setAd] = useState<'loading' | 'house' | null>(null);
  const running = useRef(game.elapsed > 0 && game.status === 'playing');
  const landCount = useRef(0);
  const gameRef = useRef(game);
  gameRef.current = game;

  const playing = game.status === 'playing';
  const placedCount = game.at.filter(Boolean).length;
  const hintsLeft = HINTS_ALLOWED[mode] - game.hintsUsed;
  const order = useMemo(
    () => (steps ? steps.filter((st) => st.kind !== 'rule-out').map((st) => st.p) : null),
    [steps],
  );

  // ---------- layout ----------
  useEffect(() => {
    const measure = () => {
      const el = wrapRef.current;
      if (!el) return;
      const wide = window.innerWidth >= 900;
      const availW = el.clientWidth;
      if (wide) {
        // Desktop: board on the left, tray beside it.
        const byW = Math.floor(availW / puzzle.w);
        const byH = Math.floor(Math.max(window.innerHeight - 190, 240) / puzzle.h);
        const c = Math.max(26, Math.min(64, byW, byH));
        setCell(c);
        setUnit(Math.max(12, Math.min(26, Math.round(c * 0.62))));
        return;
      }
      // Phone/tablet portrait: board above tray. Size them so both fit on screen
      // together, using the real visible height (minus the browser's bars).
      const height = window.visualViewport?.height ?? window.innerHeight;
      const outer = (sel: string) => {
        const n = document.querySelector<HTMLElement>(sel);
        if (!n) return 0;
        const cs = getComputedStyle(n);
        return n.offsetHeight + parseFloat(cs.marginTop) + parseFloat(cs.marginBottom);
      };
      const chrome =
        outer('.play-head') + outer('.status-row') + outer('.tray-tip') + 8 /* body top */ + 10 /* above tray */ + 16; /* page bottom padding + breathing room */
      const g = gameRef.current;
      const turned = g.at.map((pl, i) => pl === null && g.turned[i]);
      const fit = fitPhone({ boardW: puzzle.w, boardH: puzzle.h, pieces: puzzle.pieces, turned, width: availW, height, chrome });
      setCell(fit.cell);
      setUnit(fit.unit);
    };
    measure();
    const ro = new ResizeObserver(measure);
    if (wrapRef.current) ro.observe(wrapRef.current);
    window.addEventListener('resize', measure);
    window.visualViewport?.addEventListener('resize', measure);
    return () => {
      ro.disconnect();
      window.removeEventListener('resize', measure);
      window.visualViewport?.removeEventListener('resize', measure);
    };
  }, [puzzle]);

  // ---------- clock ----------
  useEffect(() => {
    if (!playing) return;
    let last = performance.now();
    const t = window.setInterval(() => {
      const now = performance.now();
      const dt = now - last;
      last = now;
      if (!running.current || adPaused.current || document.hidden) return;
      clockRef.current += Math.min(dt, 2000);
      setClock(clockRef.current);
    }, 250);
    const save = () => {
      if (running.current && gameRef.current.status === 'playing') commit({ ...gameRef.current, elapsed: clockRef.current });
    };
    const persist = window.setInterval(save, 5000);
    document.addEventListener('visibilitychange', save);
    window.addEventListener('pagehide', save);
    return () => {
      window.clearInterval(t);
      window.clearInterval(persist);
      document.removeEventListener('visibilitychange', save);
      window.removeEventListener('pagehide', save);
    };
  }, [playing, commit]);

  const flash = useCallback((text: string) => setToast({ text, n: Date.now() }), []);
  useEffect(() => {
    if (!toast) return;
    const t = window.setTimeout(() => setToast(null), 2600);
    return () => window.clearTimeout(t);
  }, [toast]);

  // ---------- applying moves ----------
  const apply = useCallback(
    (next: GameState, landed: number | null, moved: boolean) => {
      const prev = gameRef.current;
      running.current = true;
      const withTime = { ...next, elapsed: clockRef.current };
      commit(withTime);
      if (landed !== null) setJustLanded({ piece: landed, n: ++landCount.current });
      if (landed !== null) sfx.place();
      else if (moved) sfx.pick();
      if (prev.status === 'playing' && next.status === 'won') {
        sfx.win();
        setCelebrate(true);
        window.setTimeout(() => setShowResult(true), 1100);
      } else if (prev.status === 'playing' && next.status === 'lost') {
        sfx.lose();
        window.setTimeout(() => setShowResult(true), 900);
      }
    },
    [commit, flash],
  );

  const turnedFor = (i: number, g: GameState) => {
    const at = g.at[i];
    return at ? at.w < at.h : g.turned[i];
  };

  // ---------- drag ----------
  const computeTarget = useCallback(
    (d: Drag): Target | null => {
      const b = boardRef.current;
      if (!b) return null;
      const rect = b.getBoundingClientRect();
      const { w, h } = dims(puzzle, d.piece, d.turned);
      const lift = d.touch ? TOUCH_LIFT : 0;
      const left = d.x - d.fx * w * cell;
      const top = d.y - d.fy * h * cell - lift;
      const gx = d.x;
      const gy = d.y - lift;
      const pad = cell * 0.6;
      const over = gx > rect.left - pad && gx < rect.right + pad && gy > rect.top - pad && gy < rect.bottom + pad;
      let c = Math.round((left - rect.left) / cell);
      let r = Math.round((top - rect.top) / cell);
      c = Math.max(0, Math.min(puzzle.w - w, c));
      r = Math.max(0, Math.min(puzzle.h - h, r));
      const place = { r, c, w, h };
      const g = gameRef.current;
      const same = d.from === 'board' && samePlace(g.at[d.piece], place);
      return { over, place, valid: fits(puzzle, g, d.piece, place), same };
    },
    [puzzle, cell],
  );

  /** Removes the window listeners of the drag in progress (set by startDrag). */
  const detachRef = useRef<(() => void) | null>(null);
  const endDragRef = useRef<(cancel: boolean) => void>(() => undefined);
  const rotateDragRef = useRef<() => void>(() => undefined);

  const startDrag = useCallback(
    (e: RPointerEvent<HTMLDivElement>, piece: number, from: 'tray' | 'board') => {
      const g = gameRef.current;
      if (g.status !== 'playing') return;
      if (e.button !== undefined && e.button > 0) return;
      // A finger can only be in one place: if an old drag never finished, drop it.
      if (dragRef.current) {
        detachRef.current?.();
        detachRef.current = null;
        dragRef.current = null;
        setDrag(null);
      }
      if (from === 'board' && isLocked(g, piece)) {
        flash('Hinted pieces are pinned in place.');
        sfx.nope();
        return;
      }
      e.preventDefault();
      const rect = e.currentTarget.getBoundingClientRect();
      const turned = turnedFor(piece, g);
      const { w } = dims(puzzle, piece, turned);
      const d: Drag = {
        piece,
        from,
        turned,
        fx: Math.min(0.98, Math.max(0.02, (e.clientX - rect.left) / rect.width)),
        fy: Math.min(0.98, Math.max(0.02, (e.clientY - rect.top) / rect.height)),
        x: e.clientX,
        y: e.clientY,
        sx: e.clientX,
        sy: e.clientY,
        pointerId: e.pointerId,
        touch: e.pointerType === 'touch' || e.pointerType === 'pen',
        active: false,
        origin: rect,
        fromScale: rect.width / (w * cell),
      };
      dragRef.current = d;

      // Listen for the finger lifting *right now*, not after the next render:
      // a quick tap on a phone can lift before React gets round to it.
      const id = e.pointerId;
      const move = (ev: PointerEvent) => {
        const cur = dragRef.current;
        if (!cur || ev.pointerId !== id) return;
        const moved = Math.hypot(ev.clientX - cur.sx, ev.clientY - cur.sy) > 6;
        const nd = { ...cur, x: ev.clientX, y: ev.clientY, active: cur.active || moved };
        if (!cur.active && nd.active) sfx.pick();
        dragRef.current = nd;
        setDrag(nd);
      };
      const up = (ev: PointerEvent) => ev.pointerId === id && endDragRef.current(false);
      const cancel = (ev: PointerEvent) => ev.pointerId === id && endDragRef.current(true);
      const second = (ev: PointerEvent) => {
        // A second finger while dragging turns the piece.
        if (ev.pointerId !== id && dragRef.current?.active) {
          ev.preventDefault();
          rotateDragRef.current();
        }
      };
      const ctx = (ev: MouseEvent) => {
        if (dragRef.current?.active) {
          ev.preventDefault();
          rotateDragRef.current();
        }
      };
      const abandon = () => endDragRef.current(true);
      const hidden = () => document.hidden && abandon();
      window.addEventListener('pointermove', move, { passive: true });
      window.addEventListener('pointerup', up);
      window.addEventListener('pointercancel', cancel);
      window.addEventListener('pointerdown', second);
      window.addEventListener('contextmenu', ctx);
      window.addEventListener('blur', abandon);
      document.addEventListener('visibilitychange', hidden);
      detachRef.current = () => {
        window.removeEventListener('pointermove', move);
        window.removeEventListener('pointerup', up);
        window.removeEventListener('pointercancel', cancel);
        window.removeEventListener('pointerdown', second);
        window.removeEventListener('contextmenu', ctx);
        window.removeEventListener('blur', abandon);
        document.removeEventListener('visibilitychange', hidden);
      };

      setDrag(d);
      setKb(null);
      running.current = true;
    },
    [puzzle, cell, flash],
  );

  const rotateDrag = useCallback(() => {
    const d = dragRef.current;
    if (!d || !d.active) return;
    const { a, b } = puzzle.pieces[d.piece];
    if (a === b) return;
    const nd = { ...d, turned: !d.turned, fx: d.fy, fy: d.fx };
    dragRef.current = nd;
    setDrag(nd);
    sfx.rotate();
  }, [puzzle]);

  const endDrag = useCallback(
    (cancel: boolean) => {
      const d = dragRef.current;
      detachRef.current?.();
      detachRef.current = null;
      if (!d) return;
      dragRef.current = null;
      const g = gameRef.current;
      const finish = () => setDrag(null);

      if (!d.active) {
        finish();
        if (cancel) return;
        if (d.from === 'tray') {
          const { a, b } = puzzle.pieces[d.piece];
          if (a !== b) {
            commit(rotateInTray(g, d.piece));
            sfx.rotate();
          }
        } else {
          flash('Drag a placed block to move it, or drag it off the board to take it back.');
        }
        return;
      }

      const t = cancel ? null : computeTarget(d);
      const bounce = () => {
        const el = layerRef.current;
        if (!el) return finish();
        const now = el.getBoundingClientRect();
        const anim = el.animate(
          [
            { transform: el.style.transform },
            {
              transform: `translate(${d.origin.left}px, ${d.origin.top}px) scale(${d.origin.width / now.width}, ${d.origin.height / now.height})`,
            },
          ],
          { duration: 170, easing: 'cubic-bezier(.3,.7,.3,1)' },
        );
        anim.onfinish = finish;
        // If the animation never reports back (tab hidden, element gone), clear anyway.
        window.setTimeout(finish, 400);
      };

      if (t && t.over) {
        if (t.same) return finish();
        if (!t.valid) {
          sfx.nope();
          return bounce();
        }
        const res = placePiece(puzzle, g, d.piece, t.place);
        if (!res.ok) {
          sfx.nope();
          return bounce();
        }
        finish();
        apply(res.state, d.piece, res.moved);
        return;
      }
      // Released away from the board.
      if (d.from === 'tray') return bounce();
      const res = liftPiece(puzzle, g, d.piece);
      if (!res.ok) {
        sfx.nope();
        return bounce();
      }
      const turned = d.turned;
      finish();
      apply({ ...res.state, turned: res.state.turned.map((v, i) => (i === d.piece ? turned : v)) }, null, true);
    },
    [puzzle, computeTarget, apply, commit, flash],
  );

  endDragRef.current = endDrag;
  rotateDragRef.current = rotateDrag;
  // Never leave listeners behind when the game screen closes.
  useEffect(() => () => detachRef.current?.(), []);

  // ---------- hint ----------
  const grantHint = useCallback(() => {
    const g = gameRef.current;
    if (!order || g.status !== 'playing' || HINTS_ALLOWED[mode] - g.hintsUsed <= 0) return;
    const res = applyHint(puzzle, g, order);
    if (!res) return;
    sfx.hint();
    running.current = true;
    const name = shapeName(puzzle.pieces[res.piece]);
    const ruled = steps?.some((st) => st.kind === 'rule-out' && st.p === res.piece);
    const how = steps?.find((st) => st.kind !== 'rule-out' && st.p === res.piece);
    flash(
      ruled
        ? `Pinned the ${name}: every other spot for it leads to a dead end.`
        : how?.kind === 'fit'
          ? `Pinned the ${name}: one of its squares can't be covered by any other piece.`
          : `Pinned the ${name}: it only had one place left.`,
    );
    apply(res.state, res.piece, false);
  }, [order, puzzle, mode, steps, apply, flash]);

  // Get the ad library ready early so a hint's ad can preload.
  useEffect(() => {
    if (HINT_NEEDS_AD[mode]) loadAds();
  }, [mode]);

  const adBusy = useRef(false);
  const endAd = useCallback(() => {
    adBusy.current = false;
    adPaused.current = false;
    setAd(null);
  }, []);

  /** A hint costs one short ad (except on the practice board). */
  const takeHint = useCallback(async () => {
    const g = gameRef.current;
    if (!order || g.status !== 'playing' || HINTS_ALLOWED[mode] - g.hintsUsed <= 0 || adBusy.current) return;
    if (!HINT_NEEDS_AD[mode]) return grantHint();
    adBusy.current = true;
    adPaused.current = true;
    setAd('loading');
    const r = await showRewardedAd();
    if (r === 'viewed') {
      endAd();
      grantHint();
    } else if (r === 'dismissed') {
      endAd();
      flash('Watch the whole ad to get your hint.');
    } else {
      // No network ad to show: our own short ad instead.
      setAd('house');
    }
  }, [order, mode, grantHint, endAd, flash]);

  // ---------- keyboard ----------
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      const target = e.target as HTMLElement;
      if (target.closest('input, textarea, [role="dialog"]')) return;
      if (dragRef.current) {
        if (e.key === 'r' || e.key === 'R' || e.key === ' ') {
          e.preventDefault();
          rotateDrag();
        }
        if (e.key === 'Escape') endDrag(true);
        return;
      }
      const g = gameRef.current;
      if (g.status !== 'playing') return;
      const digit = '1234567890'.indexOf(e.key);
      if (digit >= 0 && digit < puzzle.pieces.length) {
        e.preventDefault();
        const at = g.at[digit];
        if (at && isLocked(g, digit)) {
          flash('Hinted pieces are pinned in place.');
          return;
        }
        setKb((k) => {
          if (k?.piece === digit) return null;
          if (at) return { piece: digit, r: at.r, c: at.c, turned: at.w < at.h };
          const base = k ?? { r: 0, c: 0 };
          return { piece: digit, r: base.r, c: base.c, turned: g.turned[digit] };
        });
        running.current = true;
        return;
      }
      if (e.key === 'h' || e.key === 'H') {
        void takeHint();
        return;
      }
      if (!kb) return;
      const { w, h } = dims(puzzle, kb.piece, kb.turned);
      const clampR = (r: number) => Math.max(0, Math.min(puzzle.h - h, r));
      const clampC = (c: number) => Math.max(0, Math.min(puzzle.w - w, c));
      if (e.key.startsWith('Arrow')) {
        e.preventDefault();
        const dr = e.key === 'ArrowUp' ? -1 : e.key === 'ArrowDown' ? 1 : 0;
        const dc = e.key === 'ArrowLeft' ? -1 : e.key === 'ArrowRight' ? 1 : 0;
        setKb({ ...kb, r: clampR(kb.r + dr), c: clampC(kb.c + dc) });
      } else if (e.key === 'r' || e.key === 'R') {
        const { a, b } = puzzle.pieces[kb.piece];
        if (a === b) return;
        const nt = !kb.turned;
        const nd = dims(puzzle, kb.piece, nt);
        if (!g.at[kb.piece]) commit(rotateInTray(g, kb.piece));
        setKb({
          ...kb,
          turned: nt,
          r: Math.max(0, Math.min(puzzle.h - nd.h, kb.r)),
          c: Math.max(0, Math.min(puzzle.w - nd.w, kb.c)),
        });
        sfx.rotate();
      } else if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        const place = { r: kb.r, c: kb.c, w, h };
        if (samePlace(g.at[kb.piece], place)) return setKb(null);
        const res = placePiece(puzzle, g, kb.piece, place);
        if (!res.ok) {
          sfx.nope();
          flash('That spot is taken.');
          return;
        }
        apply(res.state, kb.piece, res.moved);
        setKb(null);
      } else if (e.key === 'Backspace' || e.key === 'Delete') {
        if (!g.at[kb.piece]) return;
        const res = liftPiece(puzzle, g, kb.piece);
        if (!res.ok) {
          sfx.nope();
          return;
        }
        apply(res.state, null, true);
        setKb(null);
      } else if (e.key === 'Escape') setKb(null);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [kb, puzzle, apply, commit, flash, takeHint, rotateDrag, endDrag]);

  // ---------- derived view state ----------
  const target = drag?.active ? computeTarget(drag) : null;
  let ghost: Ghost | null = null;
  if (drag?.active && target?.over) ghost = { piece: drag.piece, place: target.place, valid: target.valid || target.same };
  else if (kb && !drag) {
    const { w, h } = dims(puzzle, kb.piece, kb.turned);
    const place = { r: kb.r, c: kb.c, w, h };
    ghost = { piece: kb.piece, place, valid: fits(puzzle, game, kb.piece, place) };
  }

  const shown = answerShown(game);
  const wrong = shown ? misplaced(puzzle, game) : [];
  const canReset = playing && game.at.some((pl, i) => pl && !game.hinted[i]);
  const title =
    mode === 'daily'
      ? `No. ${day?.number} · ${WEEKDAYS[day?.weekday ?? 0]}`
      : mode === 'hard'
        ? `Hard No. ${day?.number}`
        : mode === 'practice'
          ? 'Practice board'
          : 'Unlimited';

  const layer = drag?.active
    ? (() => {
        const { w, h } = dims(puzzle, drag.piece, drag.turned);
        const lift = drag.touch ? TOUCH_LIFT : 0;
        const x = drag.x - drag.fx * w * cell;
        const y = drag.y - drag.fy * h * cell - lift;
        return { w, h, x, y };
      })()
    : null;

  const confirmGiveUp = () => {
    setMenu(false);
    if (!window.confirm('Give up on this board? It will count as not solved. The answer stays hidden unless you ask to see it.')) return;
    const next = giveUp(gameRef.current);
    sfx.lose();
    setKb(null);
    commit({ ...next, elapsed: clockRef.current });
    setShowResult(true);
  };
  const doReset = () => {
    const g = gameRef.current;
    const placedNow = g.at.filter((pl, i) => pl && !g.hinted[i]).length;
    if (placedNow >= 2 && !window.confirm('Clear the board? Every block goes back to the tray (hinted blocks stay).')) return;
    const next = resetBoard(g);
    if (!next) return;
    setKb(null);
    sfx.pick();
    commit({ ...next, elapsed: clockRef.current });
    flash('Board cleared.');
  };
  const showAnswer = () => {
    commit(revealAnswer(gameRef.current));
  };
  const doRestart = () => {
    setMenu(false);
    const g = gameRef.current;
    if (g.status === 'playing' && g.landed.length > 0) {
      if (!window.confirm('Start this board over? The current attempt counts as given up.')) return;
      commit({ ...giveUp(g), elapsed: clockRef.current });
    }
    clockRef.current = 0;
    setClock(0);
    running.current = false;
    setShowResult(false);
    setCelebrate(false);
    onRestart();
  };

  return (
    <div className={`play mode-${mode}`}>
      <header className="play-head">
        <button className="icon-btn" onClick={onExit} aria-label="Back to menu">
          <Icon name="back" />
        </button>
        <div className="play-title">
          <span className="play-title-main">{title}</span>
          <span className="play-title-sub">
            {mode === 'unlimited' ? <TierMark tier={tier} label={unlimitedLabel(tier)} /> : <TierMark tier={puzzle.rating.tier} />}
            <span>
              {puzzle.w}×{puzzle.h} · {puzzle.pieces.length} pieces
            </span>
          </span>
        </div>
        <span className="counters">
          <span className="moves" aria-label={`${game.moves ?? 0} moves`}>
            <b>{game.moves ?? 0}</b> {(game.moves ?? 0) === 1 ? 'move' : 'moves'}
          </span>
          <span className="clock" aria-label="Time">
            {formatTime(clock)}
          </span>
        </span>
        <div className="menu-wrap">
          <button className="icon-btn" onClick={() => setMenu((m) => !m)} aria-label="More" aria-expanded={menu}>
            <Icon name="more" />
          </button>
          {menu && (
            <div className="menu" role="menu" onMouseLeave={() => setMenu(false)}>
              <button role="menuitem" onClick={() => (setMenu(false), onHelp())}>
                How to play
              </button>
              <button role="menuitem" onClick={() => (setMenu(false), onStats())}>
                Statistics
              </button>
              <button
                role="menuitem"
                onClick={() => {
                  setSoundEnabled(!sound);
                  setSound(!sound);
                }}
              >
                Sound: {sound ? 'on' : 'off'}
              </button>
              {mode === 'unlimited' && (
                <button role="menuitem" onClick={doRestart}>
                  Restart this board
                </button>
              )}
            </div>
          )}
        </div>
      </header>

      <div className="play-body">
        <div className="board-col" ref={wrapRef}>
          <div className="status-row">
            <div className="placed" aria-label={`${placedCount} of ${puzzle.pieces.length} blocks placed`}>
              <span className="label">Placed</span>
              <b>{placedCount}</b>
              <span className="of">/ {puzzle.pieces.length}</span>
            </div>
            <div className="status-actions">
              <button className="hint-btn" onClick={doReset} disabled={!canReset} title="Put every block back in the tray">
                <Icon name="reset" />
                Reset
              </button>
              <button
                className="hint-btn"
                onClick={() => void takeHint()}
                disabled={!playing || hintsLeft <= 0 || !order || ad !== null}
                title={HINT_NEEDS_AD[mode] ? 'Watch a short ad to pin one block in place' : 'Pin one block in place'}
              >
                <Icon name="hint" />
                {ad === 'loading' ? 'Loading ad…' : 'Hint'}
                {HINT_NEEDS_AD[mode] ? <span className="ad-badge">Ad</span> : hintsLeft > 0 && hintsLeft < Infinity ? ` · ${hintsLeft}` : ''}
              </button>
              <button className="hint-btn give-up" onClick={confirmGiveUp} disabled={!playing}>
                <Icon name="flag" />
                Give up
              </button>
            </div>
          </div>
          <Board
            puzzle={puzzle}
            game={game}
            cell={cell}
            boardRef={boardRef}
            ghost={ghost}
            lifting={drag?.active && drag.from === 'board' ? drag.piece : null}
            justLanded={justLanded}
            celebrate={celebrate}
            reveal={shown}
            wrong={wrong}
            selected={kb?.piece ?? null}
            onPiecePointerDown={(e, i) => startDrag(e, i, 'board')}
          />
          <div className="toast-slot" aria-live="polite">
            {toast && (
              <div className="toast" key={toast.n}>
                {toast.text}
              </div>
            )}
          </div>
        </div>

        <div className="side-col">
          {showResult && game.status !== 'playing' ? (
            <ResultPanel
              puzzle={puzzle}
              game={game}
              mode={mode}
              tier={tier}
              day={day}
              onWalkthrough={steps && (game.status === 'won' || shown) ? () => setWalk(true) : undefined}
              onCoach={COACH_ON && steps && canCoach(mode, game) ? () => setCoach(true) : undefined}
              onReveal={showAnswer}
              onNext={() => {
                setShowResult(false);
                setCelebrate(false);
                onNext();
              }}
              onPlay={onPlay}
              onStats={onStats}
            />
          ) : (
            <>
              {playing && (
                <p className="tray-tip">
                  <b className="tip-rotate">
                    <svg viewBox="0 0 24 24" width="15" height="15" aria-hidden>
                      <path d="M20 12a8 8 0 1 1-2.4-5.7M20 4v4.3h-4.3" />
                    </svg>
                    Tap to rotate blocks
                  </b>
                  <span className="tip-more">
                    {game.landed.length === 0 ? ' · drag them onto the board' : ' · drag one off the board to take it back'}
                  </span>
                </p>
              )}
              <Tray
                puzzle={puzzle}
                game={game}
                unit={unit}
                lifting={drag?.active && drag.from === 'tray' ? drag.piece : null}
                selected={kb && !game.at[kb.piece] ? kb.piece : null}
                onPointerDown={(e, i) => startDrag(e, i, 'tray')}
              />
            </>
          )}
        </div>
      </div>

      {layer && drag && (
        <div
          ref={layerRef}
          className={`drag-layer${target?.over && !(target.valid || target.same) ? ' is-blocked' : ''}`}
          style={{ transform: `translate(${layer.x}px, ${layer.y}px)` }}
        >
          <Patch w={layer.w} h={layer.h} cell={cell} color={patchColor(drag.piece)} className="in-hand" />
        </div>
      )}

      {ad === 'house' && (
        <HouseAd
          onDone={() => {
            endAd();
            grantHint();
          }}
          onClose={() => {
            endAd();
            flash('Watch the whole ad to get your hint.');
          }}
          onSeePlans={() => {
            endAd();
            onPlay('unlimited', hasUnlimited() ? 'fiendish' : undefined);
          }}
        />
      )}
      {walk && steps && <Walkthrough puzzle={puzzle} steps={steps} onClose={() => setWalk(false)} />}
      {coach && steps && <Coach puzzle={puzzle} game={game} steps={steps} onClose={closeCoach} />}
    </div>
  );
}
