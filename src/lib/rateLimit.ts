/**
 * Tiny in-memory attempt limiter keyed e.g. by user id.
 * State is per process: acceptable for the single app container; move to a shared
 * store if the app is ever scaled horizontally.
 */
const WINDOW_MS = 15 * 60 * 1000;
const MAX_ATTEMPTS = 5;

const attempts = new Map<string, number[]>();

/**
 * Atomically (synchronously) count an attempt. Returns false when the window already
 * holds MAX_ATTEMPTS. Call BEFORE any await so concurrent requests cannot all pass.
 */
export function reserveAttempt(key: string, now = Date.now(), max = MAX_ATTEMPTS): boolean {
  const list = (attempts.get(key) ?? []).filter((t) => now - t < WINDOW_MS);
  if (list.length >= max) {
    attempts.set(key, list);
    return false;
  }
  list.push(now);
  attempts.set(key, list);
  return true;
}

/** Forget a key (call on success so successful attempts do not accumulate). */
export function clearAttempts(key: string): void {
  attempts.delete(key);
}
