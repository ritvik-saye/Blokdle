/**
 * Harvest fair layouts for the fixed tray + blocker bars.
 *   vite-node scripts/harvest.ts <seed> <tries> <outFile>
 * Keeps every layout with exactly one solution that the human-style logic
 * solver can finish, one entry per layout up to rotation/mirroring.
 */
import { writeFileSync } from 'node:fs';
import { pack } from '../src/engine/codec';
import { randomTiling, verify, type GenSpec } from '../src/engine/generator';
import { Rng } from '../src/engine/rng';
import { DECK_SPEC } from '../src/engine/specs';
import { canonicalKey } from '../src/engine/symmetry';

const [seed, triesS, out] = process.argv.slice(2);
const spec: GenSpec = DECK_SPEC;
const rng = new Rng(`harvest-${seed}`);
const found: Record<string, unknown> = {};
const t0 = Date.now();
for (let i = 0; i < Number(triesS); i++) {
  const c = randomTiling(rng, spec);
  if (!c) continue;
  const key = canonicalKey(c.blocks, 8);
  if (key in found) continue;
  const v = verify(8, 8, c, 5);
  if (!v.unique) { found[key] = null; continue; }
  if (!v.logical) { found[key] = null; continue; }
  found[key] = pack({ id: '', w: 8, h: 8, blocks: c.blocks, pieces: c.pieces, solution: c.solution, bars: c.bars, rating: v.rating });
}
const kept = Object.fromEntries(Object.entries(found).filter(([, v]) => v));
writeFileSync(out, JSON.stringify(kept));
console.log(`seed ${seed}: ${Object.keys(kept).length} fair layouts in ${((Date.now() - t0) / 1000).toFixed(0)}s`);
