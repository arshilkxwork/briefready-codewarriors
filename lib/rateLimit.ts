// In-memory sliding-window rate limits for POST /api/analyze.
//
// Each server instance keeps its own counts, so on Vercel (many instances)
// this is a first line of defence only. The Vercel Firewall rule on the same
// route is the real per-IP limit across all instances.

export type LimitResult = { ok: true } | { ok: false; retryAfterSeconds: number; scope: "ip" | "global" };

type Window = number[];

export class RateLimiter {
  private perKey = new Map<string, Window>();
  private global: Window = [];

  constructor(
    private readonly perKeyLimit: number,
    private readonly globalLimit: number,
    private readonly windowMs: number,
    private readonly now: () => number = Date.now,
  ) {}

  check(key: string): LimitResult {
    const t = this.now();
    const cutoff = t - this.windowMs;

    this.global = this.global.filter((x) => x > cutoff);
    const hits = (this.perKey.get(key) ?? []).filter((x) => x > cutoff);

    if (hits.length >= this.perKeyLimit) {
      this.perKey.set(key, hits);
      return { ok: false, retryAfterSeconds: Math.max(1, Math.ceil((hits[0] + this.windowMs - t) / 1000)), scope: "ip" };
    }
    if (this.global.length >= this.globalLimit) {
      return {
        ok: false,
        retryAfterSeconds: Math.max(1, Math.ceil((this.global[0] + this.windowMs - t) / 1000)),
        scope: "global",
      };
    }

    hits.push(t);
    this.perKey.set(key, hits);
    this.global.push(t);

    // Keep memory bounded: forget idle keys now and then.
    if (this.perKey.size > 5000) {
      for (const [k, w] of this.perKey) if (w.every((x) => x <= cutoff)) this.perKey.delete(k);
    }
    return { ok: true };
  }
}

// The client's IP as Vercel reports it. Outside Vercel these headers can be
// set by anyone, which only lets a caller pick their own bucket.
export function clientKey(headers: Headers): string {
  const real = headers.get("x-real-ip");
  if (real) return real.trim();
  const fwd = headers.get("x-forwarded-for");
  if (fwd) return fwd.split(",")[0].trim();
  return "unknown";
}
