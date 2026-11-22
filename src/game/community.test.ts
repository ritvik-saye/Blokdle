import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

/* ───────── a tiny in-memory stand-in for Upstash Redis's REST /pipeline ───────── */
function fakeRedis() {
  const zsets = new Map<string, Map<string, number>>();
  const hashes = new Map<string, Map<string, number>>();
  const run = (cmd: (string | number)[]): unknown => {
    const [op, key] = cmd as [string, string];
    if (op === 'ZADD') {
      const [, , nx, score, member] = cmd as [string, string, string, number, string];
      const z = zsets.get(key) ?? new Map();
      zsets.set(key, z);
      if (nx === 'NX' && z.has(member)) return 0;
      z.set(member, Number(score));
      return 1;
    }
    if (op === 'ZCARD') return zsets.get(key)?.size ?? 0;
    if (op === 'ZCOUNT') {
      const min = String(cmd[2]);
      const lo = Number(min.replace('(', ''));
      return [...(zsets.get(key)?.values() ?? [])].filter((v) => (min.startsWith('(') ? v > lo : v >= lo)).length;
    }
    if (op === 'HINCRBY') {
      const h = hashes.get(key) ?? new Map();
      hashes.set(key, h);
      h.set(String(cmd[2]), (h.get(String(cmd[2])) ?? 0) + Number(cmd[3]));
      return h.get(String(cmd[2]));
    }
    if (op === 'HGET') return hashes.get(key)?.get(String(cmd[2])) ?? null;
    throw new Error(`unsupported ${op}`);
  };
  return async (url: string, init: RequestInit) => {
    expect(url).toBe('https://redis.example/pipeline');
    const cmds = JSON.parse(init.body as string) as (string | number)[][];
    return new Response(JSON.stringify(cmds.map((c) => ({ result: run(c) }))));
  };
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
  vi.resetModules();
});

const uuid = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;

describe('Vercel function api/community', () => {
  async function api() {
    vi.resetModules();
    vi.stubEnv('KV_REST_API_URL', 'https://redis.example');
    vi.stubEnv('KV_REST_API_TOKEN', 'token');
    vi.stubGlobal('fetch', fakeRedis());
    return import('../../api/community');
  }
  const post = (m: Awaited<ReturnType<typeof api>>, body: object) =>
    m.POST(new Request('https://x/api/community', { method: 'POST', body: JSON.stringify(body) })).then((r) => r.json());

  it('averages moves over everyone and counts who you beat', async () => {
    const m = await api();
    // Five players finish daily-7 with 30, 20, 40, 20 (slower), 50 moves.
    await post(m, { level: 'daily-7', deviceId: uuid(1), moves: 30, timeMs: 100_000 });
    await post(m, { level: 'daily-7', deviceId: uuid(2), moves: 20, timeMs: 60_000 });
    await post(m, { level: 'daily-7', deviceId: uuid(3), moves: 40, timeMs: 50_000 });
    await post(m, { level: 'daily-7', deviceId: uuid(4), moves: 20, timeMs: 90_000 });
    const last = await post(m, { level: 'daily-7', deviceId: uuid(5), moves: 50, timeMs: 10_000 });
    expect(last).toEqual({ players: 5, avgMoves: 32, beaten: 0 }); // most moves: beat nobody
    // Player 2 (20 moves, fastest of the 20s) beat everyone else.
    const best = await (await m.GET(new Request('https://x/api/community?level=daily-7&moves=20&time=60000'))).json();
    expect(best.beaten).toBe(4);
  });

  it('counts only a player’s first solve of a level', async () => {
    const m = await api();
    await post(m, { level: 'hard-2', deviceId: uuid(9), moves: 40, timeMs: 1000 });
    const again = await post(m, { level: 'hard-2', deviceId: uuid(9), moves: 12, timeMs: 1000 });
    expect(again.players).toBe(1);
    expect(again.avgMoves).toBe(40);
  });

  it('rejects malformed results', async () => {
    const m = await api();
    const bad = await m.POST(new Request('https://x/api/community', { method: 'POST', body: JSON.stringify({ level: 'x; DROP', deviceId: 'nope', moves: -3 }) }));
    expect(bad.status).toBe(400);
  });

  it('answers 503 when storage has not been added yet', async () => {
    vi.resetModules();
    vi.stubEnv('KV_REST_API_URL', '');
    vi.stubEnv('KV_REST_API_TOKEN', '');
    vi.stubEnv('UPSTASH_REDIS_REST_URL', '');
    vi.stubEnv('UPSTASH_REDIS_REST_TOKEN', '');
    const m = await import('../../api/community');
    expect((await m.GET(new Request('https://x/api/community?level=daily-1'))).status).toBe(503);
  });
});

describe('game side', () => {
  it('percentile counts only the other players', async () => {
    const m = await import('./community');
    expect(m.betterThanPercent({ players: 1, avgMoves: 9, beaten: 0 })).toBeNull();
    expect(m.betterThanPercent({ players: 5, avgMoves: 9, beaten: 4 })).toBe(100);
    expect(m.betterThanPercent({ players: 101, avgMoves: 9, beaten: 72 })).toBe(72);
  });

  it('compares Daily/Hard per day and Unlimited per board', async () => {
    const m = await import('./community');
    expect(m.levelKey('daily', 'daily-12', 12)).toBe('daily-12');
    expect(m.levelKey('hard', 'hard-12', 12)).toBe('hard-12');
    expect(m.levelKey('unlimited', 'u-417-3-abc', undefined)).toBe('deck-417');
    expect(m.levelKey('practice', 'practice', undefined)).toBeNull();
  });

  it('sends only level, device id, moves, time and hints, and reads the stats back', async () => {
    const calls: { url: string; init: RequestInit }[] = [];
    vi.stubGlobal('fetch', async (url: string, init: RequestInit) => {
      calls.push({ url, init });
      return new Response(JSON.stringify({ players: 1284, avgMoves: 27.4, beaten: 924 }));
    });
    const m = await import('./community');
    const s = await m.submitResult({ level: 'daily-3', moves: 19, timeMs: 95_000, hints: 0 });
    expect(calls[0].url).toBe('/api/community');
    expect(Object.keys(JSON.parse(calls[0].init.body as string)).sort()).toEqual(['deviceId', 'hints', 'level', 'moves', 'timeMs']);
    expect(s).toEqual({ players: 1284, avgMoves: 27.4, beaten: 924 });
    expect(m.betterThanPercent(s!)).toBe(72);
  });

  it('shows nothing when storage is not set up (503), and does not queue a retry', async () => {
    vi.stubGlobal('fetch', async () => new Response('{}', { status: 503 }));
    const m = await import('./community');
    expect(await m.submitResult({ level: 'daily-1', moves: 9, timeMs: 1, hints: 0 })).toBeNull();
    expect(localStorage.getItem('blokdle:v1:community-pending')).toBeNull();
  });

  it('queues results that fail to send (offline) and retries them later', async () => {
    let online = false;
    const calls: string[] = [];
    vi.stubGlobal('fetch', async (_u: string, init: RequestInit) => {
      calls.push(init.body as string);
      if (!online) throw new Error('offline');
      return new Response(JSON.stringify({ players: 2, avgMoves: 10, beaten: 1 }));
    });
    const m = await import('./community');
    expect(await m.submitResult({ level: 'daily-4', moves: 8, timeMs: 1000, hints: 0 })).toBeNull();
    online = true;
    await m.flushPending();
    expect(calls).toHaveLength(2);
    expect(JSON.parse(calls[1]).level).toBe('daily-4');
  });
});
