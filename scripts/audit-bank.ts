/**
 * Independent audit of the puzzle deck (src/data/deck.json).
 * For every puzzle:
 *   1. the exhaustive solver finds exactly one solution, and it is the stored one
 *   2. the human-style logic solver finishes it without guessing; tier/score match
 *   3. the tray is the fixed set; blockers are one 1×1, one 1×2, one 1×3 bar
 * For the schedule:
 *   4. Daily buckets ramp in difficulty Monday → Sunday, Hard is the hardest
 *   5. no puzzle appears twice; every scheduled day (incl. rotated repeats) is still unique
 *   vite-node scripts/audit-bank.ts [from-index] [to-index]
 */
import { readFileSync } from 'node:fs';
import { canonicalKey, transformPuzzle } from '../src/engine/symmetry';
import { unpack, type PackedPuzzle } from '../src/engine/codec';
import { solveLogically } from '../src/engine/logic';
import { countSolutions } from '../src/engine/solver';
import { PATCH_SET } from '../src/engine/specs';

const deck: { puzzles: PackedPuzzle[]; daily: number[][]; hard: number[] } = JSON.parse(readFileSync('src/data/deck.json', 'utf8'));
const from = Number(process.argv[2] ?? 0);
const to = Math.min(deck.puzzles.length, Number(process.argv[3] ?? deck.puzzles.length));
let failures = 0;
const fail = (m: string) => (failures++, console.log('FAIL', m));
const t0 = Date.now();

for (let i = from; i < to; i++) {
  const p = unpack(`#${i}`, deck.puzzles[i]);
  const id = `puzzle #${i}`;
  if (p.w !== 8 || p.h !== 8) fail(`${id} not 8×8`);
  if (p.pieces.map((x) => `${x.b}x${x.a}`).join() !== PATCH_SET.map((x) => `${x.b}x${x.a}`).join()) fail(`${id} tray differs`);
  const bars = (p.bars ?? []).map((b) => Math.max(b.w, b.h)).sort().join();
  if (bars !== '1,2,3' || p.bars!.some((b) => Math.min(b.w, b.h) !== 1)) fail(`${id} bars are ${bars}`);
  const cover = new Int8Array(64);
  p.bars?.forEach((b) => { for (let r = 0; r < b.h; r++) for (let c = 0; c < b.w; c++) cover[(b.r + r) * 8 + b.c + c]++; });
  const barCells = [...cover.keys()].filter((k) => cover[k]).join();
  if (barCells !== p.blocks.slice().sort((a, b) => a - b).join()) fail(`${id} bars ≠ blocked cells`);
  p.solution.forEach((s) => { for (let r = 0; r < s.h; r++) for (let c = 0; c < s.w; c++) cover[(s.r + r) * 8 + s.c + c]++; });
  if (cover.some((v) => v !== 1)) fail(`${id} stored solution does not tile the board`);
  const cnt = countSolutions(8, 8, p.blocks, p.pieces, 2, 50_000_000);
  if (cnt.aborted || cnt.count !== 1) fail(`${id} has ${cnt.count} solutions${cnt.aborted ? ' (aborted)' : ''}`);
  else if (!cnt.first!.every((s, k) => JSON.stringify(s) === JSON.stringify(p.solution[k]))) fail(`${id} solver solution differs`);
  const logic = solveLogically(8, 8, p.blocks, p.pieces);
  if (!logic.solved) fail(`${id} not solvable by logic`);
  if (logic.rating.tier !== p.rating.tier || Math.abs(logic.rating.score - p.rating.score) > 0.05)
    fail(`${id} rating ${p.rating.tier}/${p.rating.score} recomputed as ${logic.rating.tier}/${logic.rating.score}`);
  // A rotated/mirrored copy must still be unique (sanity check on the transform).
  if (i % 50 === 0) {
    const r = transformPuzzle(p, 5);
    if (countSolutions(8, 8, r.blocks, r.pieces, 2).count !== 1) fail(`${id} rotated copy not unique`);
  }
}
console.log(`Checked puzzles ${from}–${to - 1} in ${((Date.now() - t0) / 1000).toFixed(0)}s`);

if (from === 0) {
  const used = [...deck.daily.flat(), ...deck.hard];
  if (new Set(used).size !== used.length) fail('a puzzle is scheduled twice');
  if (used.length !== deck.puzzles.length) fail(`${deck.puzzles.length - used.length} puzzles unscheduled`);
  const keys = new Set(deck.puzzles.map((x) => canonicalKey(x.k, 8)));
  if (keys.size !== deck.puzzles.length) fail('two deck puzzles are rotations/mirrors of each other');
  const range = (ix: number[]) => [Math.min(...ix.map((k) => deck.puzzles[k].sc)), Math.max(...ix.map((k) => deck.puzzles[k].sc))];
  const days = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
  let prevMax = -1;
  deck.daily.forEach((b, d) => {
    const [lo, hi] = range(b);
    if (lo < prevMax) fail(`${days[d]} overlaps the previous day's difficulty`);
    prevMax = hi;
    console.log(`  ${days[d]}: ${b.length} boards, scores ${lo}–${hi}`);
  });
  const [hlo, hhi] = range(deck.hard);
  if (hlo < prevMax) fail('Hard is not harder than Sunday');
  console.log(`  Hard: ${deck.hard.length} boards, scores ${hlo}–${hhi}`);
}
console.log(failures ? `${failures} FAILURES` : 'All checks passed.');
process.exit(failures ? 1 : 0);
