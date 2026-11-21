/**
 * Build the puzzle deck from harvested layouts.
 *  - every fair layout once (rotations/mirrors merged), sorted by difficulty
 *  - Hard: the hardest third, shuffled
 *  - Daily: the rest, split into 7 difficulty buckets, Monday easiest → Sunday hardest
 * When a schedule runs out it repeats, rotated/mirrored so the board looks new.
 */
import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import type { PackedPuzzle } from '../src/engine/codec';
import { Rng } from '../src/engine/rng';

const all = new Map<string, PackedPuzzle>();
for (const f of readdirSync('.bank').filter((f) => /^harvest\d+\.json$/.test(f)))
  for (const [k, v] of Object.entries<PackedPuzzle>(JSON.parse(readFileSync(`.bank/${f}`, 'utf8')))) if (!all.has(k)) all.set(k, v);

const rng = new Rng('deck-v1');
const puzzles = [...all.values()].sort((a, b) => a.sc - b.sc);
const n = puzzles.length;
const hardStart = Math.floor((n * 2) / 3);
const shuffle = (xs: number[]) => rng.shuffle(xs);
const hard = shuffle(Array.from({ length: n - hardStart }, (_, i) => hardStart + i));
const daily: number[][] = [];
const per = Math.floor(hardStart / 7);
for (let b = 0; b < 7; b++) daily.push(shuffle(Array.from({ length: per }, (_, i) => b * per + i)));
// leftovers (hardStart not divisible by 7) are the hardest daily ones: Sunday
for (let i = per * 7; i < hardStart; i++) daily[6].push(i);

writeFileSync('src/data/deck.json', JSON.stringify({ puzzles, daily, hard }));
const band = (ix: number[]) => `${puzzles[Math.min(...ix)].sc}–${puzzles[Math.max(...ix)].sc}`;
console.log(`${n} puzzles. Hard: ${hard.length} (scores ${band(hard)}).`);
['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].forEach((d, i) => console.log(`  ${d}: ${daily[i].length} puzzles, scores ${band(daily[i])}`));
const tiers: Record<string, number> = {};
puzzles.forEach((p) => (tiers[p.t] = (tiers[p.t] ?? 0) + 1));
console.log('tiers', tiers);
