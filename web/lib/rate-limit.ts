const WINDOW_MS = 15 * 60_000;

/** Slows down guessing: after `max` wrong tries, an address waits up to 15 minutes. */
export function createLimiter(max: number) {
  const tries = new Map<string, { count: number; resetAt: number }>();
  return {
    blocked(key: string, now = Date.now()): boolean {
      const entry = tries.get(key);
      return !!entry && entry.resetAt > now && entry.count >= max;
    },
    fail(key: string, now = Date.now()): void {
      for (const [k, entry] of tries) if (entry.resetAt <= now) tries.delete(k);
      const entry = tries.get(key);
      if (entry) entry.count++;
      else tries.set(key, { count: 1, resetAt: now + WINDOW_MS });
    },
    clear(key: string): void { tries.delete(key); },
  };
}

/** Railway sets x-real-ip itself. At home there is no proxy, so everyone shares one count. */
export const clientAddress = (request: Request) => request.headers.get("x-real-ip") ?? "local";
