import { describe, expect, it } from "vitest";
import { clientKey, RateLimiter } from "../lib/rateLimit";

describe("rate limiter", () => {
  it("allows 5 per IP per minute, then says when to retry", () => {
    let t = 1_000_000;
    const rl = new RateLimiter(5, 20, 60_000, () => t);
    for (let i = 0; i < 5; i++) expect(rl.check("1.1.1.1").ok).toBe(true);
    const sixth = rl.check("1.1.1.1");
    expect(sixth).toEqual({ ok: false, retryAfterSeconds: 60, scope: "ip" });
    // Another IP is unaffected.
    expect(rl.check("2.2.2.2").ok).toBe(true);
    // A minute later the first IP can go again.
    t += 60_001;
    expect(rl.check("1.1.1.1").ok).toBe(true);
  });

  it("caps total traffic through one instance", () => {
    const rl = new RateLimiter(5, 3, 60_000, () => 0);
    expect(rl.check("a").ok).toBe(true);
    expect(rl.check("b").ok).toBe(true);
    expect(rl.check("c").ok).toBe(true);
    expect(rl.check("d")).toEqual(expect.objectContaining({ ok: false, scope: "global" }));
  });

  it("reads the client IP from Vercel's headers", () => {
    expect(clientKey(new Headers({ "x-real-ip": "9.9.9.9", "x-forwarded-for": "1.2.3.4" }))).toBe("9.9.9.9");
    expect(clientKey(new Headers({ "x-forwarded-for": "1.2.3.4, 10.0.0.1" }))).toBe("1.2.3.4");
    expect(clientKey(new Headers())).toBe("unknown");
  });
});
