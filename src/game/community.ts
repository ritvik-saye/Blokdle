import { store } from './storage';

/**
 * Community stats: how everyone else did on the same level.
 *
 * Talks to the Vercel function in `api/community.ts` on the same site, so the
 * app needs no keys. If storage isn't set up yet (or in local dev, where there
 * is no /api), requests fail and the game simply shows nothing.
 * See docs/COMMUNITY.md.
 */

const API: string = import.meta.env.VITE_COMMUNITY_API || '/api/community';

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

function parse(j: unknown): CommunityStats | null {
  const o = j as { players?: number; avgMoves?: number; beaten?: number };
  if (!o || typeof o.players !== 'number' || o.players < 1) return null;
  return { players: o.players, avgMoves: Number(o.avgMoves ?? 0), beaten: Number(o.beaten ?? 0) };
}

const PENDING = 'community-pending';

/**
 * Record a completed level and get the comparison back in one go.
 * If sending fails it's queued and retried on the next visit.
 */
export async function submitResult(sub: Submission): Promise<CommunityStats | null> {
  try {
    const res = await fetch(API, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        level: sub.level,
        deviceId: deviceId(),
        moves: Math.max(1, Math.round(sub.moves)),
        timeMs: Math.max(0, Math.min(86_400_000, Math.round(sub.timeMs))),
        hints: sub.hints,
      }),
    });
    // 503 = storage not set up yet; 404 = no API (local dev). Nothing to retry.
    if (res.status === 503 || res.status === 404) return null;
    if (!res.ok) throw new Error(String(res.status));
    return parse(await res.json());
  } catch {
    const queue = store.get<Submission[]>(PENDING) ?? [];
    if (!queue.some((q) => q.level === sub.level)) store.set(PENDING, [...queue, sub].slice(-50));
    return null;
  }
}

/** Retry any results that failed to send earlier (e.g. while offline). */
export async function flushPending(): Promise<void> {
  const queue = store.get<Submission[]>(PENDING) ?? [];
  if (!queue.length) return;
  store.set(PENDING, []);
  for (const sub of queue) await submitResult(sub);
}

/** Totals for a level, compared against the given moves and time (no submission). */
export async function fetchStats(level: string, moves: number, timeMs: number): Promise<CommunityStats | null> {
  try {
    const q = new URLSearchParams({ level, moves: String(Math.round(moves)), time: String(Math.round(timeMs)) });
    const res = await fetch(`${API}?${q}`);
    if (!res.ok) return null;
    return parse(await res.json());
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
