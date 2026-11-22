/**
 * Community stats for Blokdle, as a Vercel function: /api/community
 *
 *   POST { level, deviceId, moves, timeMs, hints }  → record a solve, return stats
 *   GET  ?level=…&moves=…&time=…                    → stats compared with you
 *
 * Stats are { players, avgMoves, beaten }: how many people completed the level,
 * their average moves, and how many of them you did better than (fewer moves;
 * with equal moves, the faster time).
 *
 * Storage is Upstash Redis via its REST API. Add it in the Vercel dashboard
 * (Storage → Upstash Redis → connect to this project); that sets
 * KV_REST_API_URL / KV_REST_API_TOKEN (or UPSTASH_REDIS_REST_URL / _TOKEN).
 * Without them this returns 503 and the game simply hides the stats.
 *
 * Per level we keep:
 *   blokdle:l:<level>      sorted set, member = device id, score = moves·10⁷ + seconds
 *   blokdle:sum:<level>    hash { moves: total moves of everyone }
 * Lower score = better. One entry per device per level (first solve counts).
 */

const URL_ = process.env.KV_REST_API_URL ?? process.env.UPSTASH_REDIS_REST_URL;
const TOKEN = process.env.KV_REST_API_TOKEN ?? process.env.UPSTASH_REDIS_REST_TOKEN;

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json', 'cache-control': 'no-store' },
  });

type Cmd = (string | number)[];

async function redis(cmds: Cmd[]): Promise<unknown[]> {
  const res = await fetch(`${URL_}/pipeline`, {
    method: 'POST',
    headers: { authorization: `Bearer ${TOKEN}`, 'content-type': 'application/json' },
    body: JSON.stringify(cmds),
  });
  if (!res.ok) throw new Error(`redis ${res.status}`);
  const out = (await res.json()) as { result?: unknown; error?: string }[];
  return out.map((r) => {
    if (r.error) throw new Error(r.error);
    return r.result;
  });
}

const LEVEL_RE = /^(daily|hard)-\d{1,6}$|^deck-\d{1,5}$/;
const DEVICE_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Moves first, then seconds: fewer moves always wins. */
export const scoreOf = (moves: number, timeMs: number) => moves * 1e7 + Math.min(9_999_999, Math.floor(timeMs / 1000));

async function stats(level: string, moves: number, timeMs: number) {
  const [players, sum, worse] = await redis([
    ['ZCARD', `blokdle:l:${level}`],
    ['HGET', `blokdle:sum:${level}`, 'moves'],
    ['ZCOUNT', `blokdle:l:${level}`, `(${scoreOf(moves, timeMs)}`, '+inf'],
  ]);
  const n = Number(players ?? 0);
  return { players: n, avgMoves: n ? Math.round((Number(sum ?? 0) / n) * 10) / 10 : 0, beaten: Number(worse ?? 0) };
}

const int = (v: unknown, lo: number, hi: number) => {
  const n = Math.round(Number(v));
  return Number.isFinite(n) && n >= lo && n <= hi ? n : null;
};

export async function GET(req: Request): Promise<Response> {
  if (!URL_ || !TOKEN) return json({ error: 'not configured' }, 503);
  const q = new URL(req.url).searchParams;
  const level = q.get('level') ?? '';
  const moves = int(q.get('moves'), 1, 100_000) ?? 100_000;
  const time = int(q.get('time'), 0, 86_400_000) ?? 86_400_000;
  if (!LEVEL_RE.test(level)) return json({ error: 'bad level' }, 400);
  try {
    return json(await stats(level, moves, time));
  } catch {
    return json({ error: 'storage error' }, 502);
  }
}

export async function POST(req: Request): Promise<Response> {
  if (!URL_ || !TOKEN) return json({ error: 'not configured' }, 503);
  let body: Record<string, unknown>;
  try {
    body = (await req.json()) as Record<string, unknown>;
  } catch {
    return json({ error: 'bad json' }, 400);
  }
  const level = String(body.level ?? '');
  const device = String(body.deviceId ?? '');
  const moves = int(body.moves, 1, 100_000);
  const time = int(body.timeMs, 0, 86_400_000);
  if (!LEVEL_RE.test(level) || !DEVICE_RE.test(device) || moves === null || time === null)
    return json({ error: 'bad result' }, 400);
  try {
    // NX: only a player's first solve of a level counts.
    const [added] = await redis([['ZADD', `blokdle:l:${level}`, 'NX', scoreOf(moves, time), device]]);
    if (Number(added) === 1) await redis([['HINCRBY', `blokdle:sum:${level}`, 'moves', moves]]);
    return json(await stats(level, moves, time));
  } catch {
    return json({ error: 'storage error' }, 502);
  }
}
