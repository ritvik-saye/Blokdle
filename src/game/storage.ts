/**
 * Thin persistence layer. Everything goes through `store` so a server-backed
 * implementation (accounts, leaderboards) can replace localStorage later
 * without touching game code.
 */
export interface KeyValueStore {
  get<T>(key: string): T | null;
  set<T>(key: string, value: T): void;
  remove(key: string): void;
}

const PREFIX = 'blokdle:v1:';

class LocalStore implements KeyValueStore {
  /** Fallback used only when localStorage is unavailable (private mode, blocked, full). */
  private memory = new Map<string, string>();
  private degraded = false;
  get<T>(key: string): T | null {
    try {
      const raw = localStorage.getItem(PREFIX + key);
      if (raw !== null) return JSON.parse(raw) as T;
      if (!this.degraded) return null;
    } catch {
      this.degraded = true;
    }
    const m = this.memory.get(key);
    return m ? (JSON.parse(m) as T) : null;
  }
  set<T>(key: string, value: T) {
    const raw = JSON.stringify(value);
    this.memory.set(key, raw);
    try {
      localStorage.setItem(PREFIX + key, raw);
    } catch {
      this.degraded = true; // private mode / quota: keep the in-memory copy
    }
  }
  remove(key: string) {
    this.memory.delete(key);
    try {
      localStorage.removeItem(PREFIX + key);
    } catch {
      /* ignore */
    }
  }
}

export const store: KeyValueStore = new LocalStore();
export const storageKeyPrefix = PREFIX;
