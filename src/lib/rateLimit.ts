/**
 * Tiny in-memory attempt limiter keyed e.g. by user id.
 * State is per process: acceptable for the single app container; move to a shared
 * store if the app is ever scaled horizontally.
 * Memory is bounded: expired windows are evicted and the map is capped at MAX_KEYS
 * (least recently touched keys are dropped first) so attacker-chosen keys cannot grow it forever.
 */
const WINDOW_MS = 15 * 60 * 1000;
const MAX_ATTEMPTS = 5;
export const MAX_KEYS = 10_000;

const attempts = new Map<string, number[]>();

function evict(now: number): void {
  if (attempts.size <= MAX_KEYS) return;
  for (const [k, list] of attempts) {
    if (list.length === 0 || now - list[list.length - 1] >= WINDOW_MS) attempts.delete(k);
  }
  // still too many live keys: drop least recently touched (Map keeps insertion order)
  for (const k of attempts.keys()) {
    if (attempts.size <= MAX_KEYS) break;
    attempts.delete(k);
  }
}

/**
 * Atomically (synchronously) count an attempt. Returns false when the window already
 * holds `max` attempts. Call BEFORE any await so concurrent requests cannot all pass.
 */
export function reserveAttempt(key: string, now = Date.now(), max = MAX_ATTEMPTS): boolean {
  const list = (attempts.get(key) ?? []).filter((t) => now - t < WINDOW_MS);
  attempts.delete(key); // re-insert below so insertion order == recency
  if (list.length >= max) {
    attempts.set(key, list);
    evict(now);
    return false;
  }
  list.push(now);
  attempts.set(key, list);
  evict(now);
  return true;
}

/** Forget a key (call on success so successful attempts do not accumulate). */
export function clearAttempts(key: string): void {
  attempts.delete(key);
}

/** Number of tracked keys (for tests). */
export function trackedKeys(): number {
  return attempts.size;
}
