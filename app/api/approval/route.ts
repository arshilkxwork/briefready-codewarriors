import { z } from "zod";
import { sameOrigin } from "@/lib/http";
import { clientKey, RateLimiter } from "@/lib/rateLimit";
import { matches, newId, signingSecret, signLink, signReceipt } from "@/lib/signing";

// Signs and checks review links and receipts. Only hashes, dates and a version
// number arrive here, never the lines or the client's answers. Nothing is stored.
const limiter = new RateLimiter(40, 400, 60_000);
const MAX_BODY = 1_000;
const DAY = 86_400_000;

const hash = z.string().regex(/^[0-9a-f]{64}$/);
const id = z.string().regex(/^[0-9a-f]{12}$/);
const version = z.int().min(1).max(999_999);
const time = z.int().positive();
const link = { hash, id, version, issued: time, expires: time, sig: hash };
const Body = z.discriminatedUnion("action", [
  z.object({ action: z.literal("sign"), hash, version, days: z.union([z.literal(3), z.literal(7), z.literal(14), z.literal(30)]) }).strict(),
  z.object({ action: z.literal("check"), ...link }).strict(),
  z.object({ action: z.literal("receipt"), answers: hash, ...link }).strict(),
  z.object({ action: z.literal("check-receipt"), hash, answers: hash, id, version, at: time, sig: hash }).strict(),
]);

const send = (body: object, status = 200, headers: Record<string, string> = {}) =>
  Response.json(body, { status, headers: { "Cache-Control": "no-store", ...headers } });
const refuse = (reason: string, status: number, headers?: Record<string, string>) => send({ ok: false, reason }, status, headers);

export async function POST(request: Request) {
  if (!sameOrigin(request)) return refuse("bad_request", 403);
  if (!(request.headers.get("content-type") ?? "").toLowerCase().startsWith("application/json")) return refuse("bad_request", 415);
  if (Number(request.headers.get("content-length") ?? "0") > MAX_BODY) return refuse("bad_request", 413);
  let body: z.infer<typeof Body>;
  try {
    const raw = await request.text();
    if (raw.length > MAX_BODY) return refuse("bad_request", 413);
    body = Body.parse(JSON.parse(raw));
  } catch {
    return refuse("bad_request", 400);
  }
  const limit = limiter.check(clientKey(request.headers));
  if (!limit.ok) return refuse("rate_limited", 429, { "Retry-After": String(limit.retryAfterSeconds) });

  const secret = signingSecret();
  if (!secret) return refuse("not_configured", 503);
  const now = Date.now();

  if (body.action === "sign") {
    const claims = { id: newId(), version: body.version, hash: body.hash, issued: now, expires: now + body.days * DAY };
    return send({ ok: true, link: { id: claims.id, version: claims.version, issued: claims.issued, expires: claims.expires, sig: signLink(secret, claims) } });
  }
  if (body.action === "check-receipt") {
    return matches(body.sig, signReceipt(secret, body)) ? send({ ok: true }) : refuse("changed", 409);
  }
  // The signature comes first: an edited expiry date is a changed link, not an expired one.
  if (!matches(body.sig, signLink(secret, body))) return refuse("changed", 409);
  if (now >= body.expires) return refuse("expired", 410);
  if (body.action === "check") return send({ ok: true });
  const claims = { id: body.id, version: body.version, hash: body.hash, answers: body.answers, at: now };
  return send({ ok: true, receipt: { id: claims.id, version: claims.version, at: claims.at, sig: signReceipt(secret, claims) } });
}
