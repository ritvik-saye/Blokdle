import type { Shape } from '../engine/types';

/** Gaps between tray blocks on phones (must match `.tray` in styles.css). */
export const PHONE_TRAY_GAP = { x: 12, y: 10 };

/** Height of the tray when its blocks wrap into rows of `width` (turned[i] = block i stands upright). */
export function trayHeight(pieces: Shape[], unit: number, width: number, turned: boolean[] = [], gap = PHONE_TRAY_GAP): number {
  let rows = 0;
  let total = 0;
  let rowW = 0;
  let rowH = 0;
  for (let i = 0; i < pieces.length; i++) {
    const p = pieces[i];
    const w = (turned[i] ? p.b : p.a) * unit;
    const h = (turned[i] ? p.a : p.b) * unit;
    if (rowW > 0 && rowW + gap.x + w > width) {
      total += rowH;
      rows++;
      rowW = 0;
      rowH = 0;
    }
    rowW += (rowW > 0 ? gap.x : 0) + w;
    rowH = Math.max(rowH, h);
  }
  if (rowW > 0) {
    total += rowH;
    rows++;
  }
  return total + Math.max(0, rows - 1) * gap.y;
}

/** The board's own size plus the frame drawn around it (see `.board` margin). */
export const boardOuter = (cells: number, cell: number) => cells * cell + 2 * (0.2 * cell + 2);

/** Tray block size for a given board cell size on a phone. */
export const phoneUnit = (cell: number) => Math.max(12, Math.min(20, Math.round(cell * 0.42)));

/**
 * Largest board cell size on a phone such that the header, board and the whole
 * tray all fit on screen at once, so nobody has to scroll between the tray and
 * the board. Never smaller than `minCell` (then the page may scroll a little).
 */
export function fitPhone(opts: {
  boardW: number;
  boardH: number;
  pieces: Shape[];
  /** Blocks currently standing upright in the tray. */
  turned?: boolean[];
  width: number;
  height: number;
  /** Everything above/between/below the board and tray that isn't them. */
  chrome: number;
  minCell?: number;
  maxCell?: number;
}): { cell: number; unit: number } {
  const { boardW, boardH, pieces, turned = [], width, height, chrome, minCell = 24, maxCell = 56 } = opts;
  const byWidth = Math.floor((width - 4) / (boardW + 0.4));
  for (let cell = Math.min(maxCell, byWidth); cell > minCell; cell--) {
    const unit = phoneUnit(cell);
    if (chrome + boardOuter(boardH, cell) + trayHeight(pieces, unit, width, turned) <= height) return { cell, unit };
  }
  return { cell: minCell, unit: phoneUnit(minCell) };
}
