import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import deck from '../data/deck.json';
import type { PackedPuzzle } from '../engine/codec';
import { unlimitedTierOf } from './sources';
import { HINT_NEEDS_AD, HINTS_ALLOWED } from './rules';

beforeEach(() => {
  const mem = new Map<string, string>();
  vi.stubGlobal('localStorage', {
    getItem: (k: string) => mem.get(k) ?? null,
    setItem: (k: string, v: string) => void mem.set(k, v),
    removeItem: (k: string) => void mem.delete(k),
  });
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.resetModules();
});

describe('plans', () => {
  it('$9 unlocks Steady and Tricky; $16 also unlocks Hard', async () => {
    const b = await import('./billing');
    const { store } = await import('./storage');
    expect(b.PRICES.standard.price).toBe('$9');
    expect(b.PRICES.hard.price).toBe('$16');
    expect(b.canPlayTier('steady')).toBe(false);
    store.set('entitlement', { plan: 'standard', sessionId: null, verified: false, checkedAt: 0 });
    expect(b.canPlayTier('steady')).toBe(true);
    expect(b.canPlayTier('tricky')).toBe(true);
    expect(b.canPlayTier('fiendish')).toBe(false);
    store.set('entitlement', { plan: 'hard', sessionId: null, verified: false, checkedAt: 0 });
    expect(b.canPlayTier('fiendish')).toBe(true);
  });

  it('older purchases count as the $9 plan', async () => {
    const b = await import('./billing');
    const { store } = await import('./storage');
    store.set('entitlement', { plan: 'lifetime', expiresAt: null, sessionId: null, verified: false, checkedAt: 0 });
    expect(b.canPlayTier('tricky')).toBe(true);
    expect(b.canPlayTier('fiendish')).toBe(false);
  });
});

describe('Unlimited levels', () => {
  it('Hard is exactly the Hard pool; Steady and Tricky share the rest', () => {
    const hard = new Set(deck.hard);
    const count = { steady: 0, tricky: 0, fiendish: 0, gentle: 0 };
    (deck.puzzles as PackedPuzzle[]).forEach((p, i) => count[unlimitedTierOf(p, hard.has(i))]++);
    expect(count.fiendish).toBe(deck.hard.length);
    expect(count.gentle).toBe(0);
    expect(count.steady).toBeGreaterThan(150);
    expect(count.tricky).toBeGreaterThan(150);
  });
});

describe('hints', () => {
  it('cost an ad everywhere but practice, with no cap', () => {
    expect(HINT_NEEDS_AD).toEqual({ daily: true, hard: true, unlimited: true, practice: false });
    expect(HINTS_ALLOWED.hard).toBe(Infinity);
    expect(HINTS_ALLOWED.practice).toBe(1);
  });
});
