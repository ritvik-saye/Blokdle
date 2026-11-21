import { store } from './storage';

/**
 * Community stats: how everyone else did on the same level.
 *
 * Backed by a Supabase table (see docs/COMMUNITY.md). Each finished game sends
 * one row: level, a random device id, moves, time and hints. Players can add
 * rows but never read them; the `level_stats` database function returns only
 * totals (players, average moves, how many you beat).
 *
 * Configure in `.env`:
 *   VITE_SUPABASE_URL       https://xxxx.supabase.co
 *   VITE_SUPABASE_ANON_KEY  the project's public "anon" key
 * Without them the feature is off and nothing is shown.
 */

const URL_BASE: string | undefined = import.meta.env.VITE_SUPABASE_URL;
const ANON_KEY: string | undefined = import.meta.env.VITE_SUPABASE_ANON_KEY;

export const communityEnabled = () => Boolean(URL_BASE && ANON_KEY);

export interface Submission {
  level: string;
  moves: number;
  timeMs: number;
  hints: number;
}

export interface CommunityStats {
  /** Everyone who completed this level, including you. */
  players: number;
  avgMoves: number;
  /** Players you did better than (fewer moves, or same moves and faster). */
  beaten: number;
}

/** Share of the *other* finishers you did better than, 0–100. Null if you're the only one. */
export function betterThanPercent(s: CommunityStats): number | null {
  const others = s.players - 1;
  if (others <= 0) return null;
  return Math.round((Math.min(s.beaten, others) / others) * 100);
}

/** Stable random id for this browser, so a level counts once per player. */
export function deviceId(): string {
  let id = store.get<string>('device-id');
  if (!id) {
    id = randomUuid();
    store.set('device-id', id);
  }
  return id;
}

/** RFC 4122 v4 id; falls back for browsers/runtimes without crypto.randomUUID. */
function randomUuid(): string {
  const c = (globalThis as { crypto?: Crypto }).crypto;
  if (c?.randomUUID) return c.randomUUID();
  const bytes = new Uint8Array(16);
  if (c?.getRandomValues) c.getRandomValues(bytes);
  else for (let i = 0; i < 16; i++) bytes[i] = Math.floor(Math.random() * 256);
  bytes[6] = (bytes[6] & 0x0f) | 0x40;
  bytes[8] = (bytes[8] & 0x3f) | 0x80;
  const hex = [...bytes].map((x) => x.toString(16).padStart(2, '0')).join('');
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}

const headers = () => ({
  apikey: ANON_KEY!,
  authorization: `Bearer ${ANON_KEY}`,
  'content-type': 'application/json',
});

const PENDING = 'community-pending';

/** Record a completed level. Failed sends are queued and retried later. */
export async function submitResult(sub: Submission): Promise<boolean> {
  if (!communityEnabled()) return false;
  try {
    const res = await fetch(`${URL_BASE}/rest/v1/results?on_conflict=level_id,device_id`, {
      method: 'POST',
      headers: { ...headers(), prefer: 'resolution=ignore-duplicates,return=minimal' },
      body: JSON.stringify({
        level_id: sub.level,
        device_id: deviceId(),
        moves: Math.max(1, Math.round(sub.moves)),
        time_ms: Math.max(0, Math.min(86_400_000, Math.round(sub.timeMs))),
        hints: sub.hints,
      }),
    });
    if (!res.ok) throw new Error(String(res.status));
    return true;
  } catch {
    const queue = store.get<Submission[]>(PENDING) ?? [];
    if (!queue.some((q) => q.level === sub.level)) store.set(PENDING, [...queue, sub].slice(-50));
    return false;
  }
}

/** Retry any results that failed to send earlier (e.g. while offline). */
export async function flushPending(): Promise<void> {
  if (!communityEnabled()) return;
  const queue = store.get<Submission[]>(PENDING) ?? [];
  if (!queue.length) return;
  store.set(PENDING, []);
  for (const sub of queue) await submitResult(sub);
}

/** Totals for a level, compared against your own moves and time. */
export async function fetchStats(level: string, moves: number, timeMs: number): Promise<CommunityStats | null> {
  if (!communityEnabled()) return null;
  try {
    const res = await fetch(`${URL_BASE}/rest/v1/rpc/level_stats`, {
      method: 'POST',
      headers: headers(),
      body: JSON.stringify({ p_level: level, p_moves: Math.round(moves), p_time: Math.round(timeMs) }),
    });
    if (!res.ok) return null;
    const j = (await res.json()) as { players: number; avg_moves: number | null; beaten: number };
    if (!j || !j.players) return null;
    return { players: Number(j.players), avgMoves: Number(j.avg_moves ?? 0), beaten: Number(j.beaten) };
  } catch {
    return null;
  }
}

/**
 * Which "level" a game belongs to for comparison. Daily and Hard compare
 * everyone who played that day; Unlimited compares everyone who played the
 * same deck board (any rotation). Practice isn't compared.
 */
export function levelKey(mode: string, puzzleId: string, dayNumber?: number): string | null {
  if (mode === 'daily' || mode === 'hard') return dayNumber ? `${mode}-${dayNumber}` : null;
  if (mode === 'unlimited') {
    const m = /^u-(\d+)-/.exec(puzzleId);
    return m ? `deck-${m[1]}` : null;
  }
  return null;
}
