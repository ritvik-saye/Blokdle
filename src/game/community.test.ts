import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

type Mod = typeof import('./community');

/** Load the module with Supabase configured and a fake fetch + localStorage. */
async function load(fetchImpl: (url: string, init: RequestInit) => Promise<Response>): Promise<{ m: Mod; calls: { url: string; init: RequestInit }[] }> {
  vi.resetModules();
  vi.stubEnv('VITE_SUPABASE_URL', 'https://demo.supabase.co');
  vi.stubEnv('VITE_SUPABASE_ANON_KEY', 'anon-key');
  const calls: { url: string; init: RequestInit }[] = [];
  vi.stubGlobal('fetch', (url: string, init: RequestInit) => {
    calls.push({ url, init });
    return fetchImpl(url, init);
  });
  const m = await import('./community');
  return { m, calls };
}

beforeEach(() => {
  const mem = new Map<string, string>();
  vi.stubGlobal('localStorage', {
    getItem: (k: string) => mem.get(k) ?? null,
    setItem: (k: string, v: string) => void mem.set(k, v),
    removeItem: (k: string) => void mem.delete(k),
  });
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

describe('community stats', () => {
  it('percentile counts only the other players', async () => {
    const { m } = await load(async () => new Response('{}'));
    expect(m.betterThanPercent({ players: 1, avgMoves: 9, beaten: 0 })).toBeNull();
    expect(m.betterThanPercent({ players: 5, avgMoves: 9, beaten: 4 })).toBe(100);
    expect(m.betterThanPercent({ players: 5, avgMoves: 9, beaten: 0 })).toBe(0);
    expect(m.betterThanPercent({ players: 101, avgMoves: 9, beaten: 72 })).toBe(72);
  });

  it('compares Daily/Hard per day and Unlimited per board', async () => {
    const { m } = await load(async () => new Response('{}'));
    expect(m.levelKey('daily', 'daily-12', 12)).toBe('daily-12');
    expect(m.levelKey('hard', 'hard-12', 12)).toBe('hard-12');
    expect(m.levelKey('unlimited', 'u-417-3-abc', undefined)).toBe('deck-417');
    expect(m.levelKey('practice', 'practice', undefined)).toBeNull();
  });

  it('sends one row per player per level, with only moves, time and hints', async () => {
    const { m, calls } = await load(async () => new Response(null, { status: 201 }));
    expect(await m.submitResult({ level: 'daily-3', moves: 11, timeMs: 95_000, hints: 0 })).toBe(true);
    const { url, init } = calls[0];
    expect(url).toBe('https://demo.supabase.co/rest/v1/results?on_conflict=level_id,device_id');
    expect((init.headers as Record<string, string>).prefer).toContain('ignore-duplicates');
    const body = JSON.parse(init.body as string);
    expect(Object.keys(body).sort()).toEqual(['device_id', 'hints', 'level_id', 'moves', 'time_ms']);
    expect(body).toMatchObject({ level_id: 'daily-3', moves: 11, time_ms: 95_000, hints: 0 });
  });

  it('reads totals from the level_stats function', async () => {
    const { m, calls } = await load(async () => new Response(JSON.stringify({ players: 1284, avg_moves: 11.4, beaten: 924 })));
    const s = await m.fetchStats('daily-3', 9, 60_000);
    expect(calls[0].url).toBe('https://demo.supabase.co/rest/v1/rpc/level_stats');
    expect(JSON.parse(calls[0].init.body as string)).toEqual({ p_level: 'daily-3', p_moves: 9, p_time: 60_000 });
    expect(s).toEqual({ players: 1284, avgMoves: 11.4, beaten: 924 });
    expect(m.betterThanPercent(s!)).toBe(72);
  });

  it('queues results that fail to send and retries them later', async () => {
    let online = false;
    const { m, calls } = await load(async () => (online ? new Response(null, { status: 201 }) : Promise.reject(new Error('offline'))));
    expect(await m.submitResult({ level: 'daily-4', moves: 8, timeMs: 1000, hints: 0 })).toBe(false);
    online = true;
    await m.flushPending();
    expect(calls).toHaveLength(2);
    expect(JSON.parse(calls[1].init.body as string).level_id).toBe('daily-4');
  });

  it('is fully off when Supabase is not configured', async () => {
    vi.resetModules();
    vi.stubEnv('VITE_SUPABASE_URL', '');
    vi.stubEnv('VITE_SUPABASE_ANON_KEY', '');
    const m = await import('./community');
    expect(m.communityEnabled()).toBe(false);
    expect(await m.fetchStats('daily-1', 8, 1)).toBeNull();
  });
});
