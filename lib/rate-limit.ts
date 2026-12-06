// Fixed-window in-memory limiter. Good for a single app instance (the default
// Railway setup). For several replicas, move this to Redis or Postgres.
type Bucket = { count: number; resetAt: number };

declare global {
  // eslint-disable-next-line no-var
  var __fixtrackRate: Map<string, Bucket> | undefined;
}

const buckets: Map<string, Bucket> = globalThis.__fixtrackRate ?? new Map();
globalThis.__fixtrackRate = buckets;

export function rateLimit(key: string, limit: number, windowMs: number): boolean {
  const now = Date.now();
  if (buckets.size > 50_000) {
    for (const [k, b] of buckets) if (b.resetAt < now) buckets.delete(k);
  }
  const b = buckets.get(key);
  if (!b || b.resetAt < now) {
    buckets.set(key, { count: 1, resetAt: now + windowMs });
    return true;
  }
  b.count += 1;
  return b.count <= limit;
}
