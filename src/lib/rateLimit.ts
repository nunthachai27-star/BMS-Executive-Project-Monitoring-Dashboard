/**
 * Tiny in-memory sliding-window attempt counters.
 * State is per process: acceptable for the single app container; move to a shared
 * store if the app is ever scaled horizontally.
 *
 * Memory is bounded without ever dropping live entries: only EXPIRED keys are evicted. When a
 * store is full of live keys, recording a NEW key is refused (record() returns false) and the
 * caller decides how to fail (login: slowest delay; password change: 429).
 */
export interface Limiter {
  /** Live attempts for key within the window. */
  count(key: string, now?: number): number;
  /** Record an attempt. false = store full of live keys and key is new (nothing recorded). */
  record(key: string, now?: number): boolean;
  /** Record only if fewer than `max` attempts are live. Synchronous: call BEFORE any await. */
  reserve(key: string, now?: number): boolean;
  /** Undo the most recent recorded attempt for key. */
  release(key: string): void;
  clear(key: string): void;
  /** True when key is new and the store has no room (after dropping expired keys). */
  isFullFor(key: string, now?: number): boolean;
  size(): number;
}

export function createLimiter(opts: { max: number; windowMs: number; maxKeys: number }): Limiter {
  const map = new Map<string, number[]>();
  const live = (key: string, now: number): number[] => {
    const list = (map.get(key) ?? []).filter((t) => now - t < opts.windowMs);
    if (list.length === 0) map.delete(key);
    else map.set(key, list);
    return list;
  };
  const sweep = (now: number) => {
    for (const [k, list] of map) if (now - list[list.length - 1] >= opts.windowMs) map.delete(k);
  };
  const isFullFor = (key: string, now = Date.now()): boolean => {
    if (map.has(key) || map.size < opts.maxKeys) return false;
    sweep(now);
    return !map.has(key) && map.size >= opts.maxKeys;
  };
  const add = (key: string, list: number[], now: number) => {
    list.push(now);
    map.set(key, list);
  };
  return {
    count: (key, now = Date.now()) => live(key, now).length,
    record(key, now = Date.now()) {
      if (isFullFor(key, now)) return false;
      add(key, live(key, now), now);
      return true;
    },
    reserve(key, now = Date.now()) {
      if (isFullFor(key, now)) return false;
      const list = live(key, now);
      if (list.length >= opts.max) return false;
      add(key, list, now);
      return true;
    },
    release(key) {
      const list = map.get(key);
      if (!list) return;
      list.pop();
      if (list.length === 0) map.delete(key);
    },
    clear: (key) => void map.delete(key),
    isFullFor,
    size: () => map.size,
  };
}

/* Password-change (current-password check) limiter: 5 attempts / 15 min, reserve before check. */
export const passwordChangeLimiter = createLimiter({ max: 5, windowMs: 15 * 60 * 1000, maxKeys: 10_000 });

/** Count an attempt; false when the window is full (or the store is full of live keys -> 429). */
export const reserveAttempt = (key: string, now = Date.now()): boolean => passwordChangeLimiter.reserve(key, now);
/** Forget a key (call on success so successful attempts do not accumulate). */
export const clearAttempts = (key: string): void => passwordChangeLimiter.clear(key);
