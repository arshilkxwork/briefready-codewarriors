import type { AnalyzeError, AnalyzeResponse } from "@/lib/contracts";
import { MAX_INPUT_CHARS } from "@/lib/contracts";
import { unmaskString } from "@/lib/mask";
import { FIELD_LABELS } from "@/lib/templates";
import { callModel } from "@/lib/model";
import { buildAnalysis, clientToken, prepare } from "@/lib/pipeline";
import { notInMessage } from "@/lib/quote";
import { clientKey, RateLimiter } from "@/lib/rateLimit";
import { withReviewReply } from "@/lib/reviewReply";
import { addSkipped } from "@/lib/skipped";
import { validateInput } from "@/lib/validate";

export const maxDuration = 60;

// 5 requests per IP per minute (matches the published Vercel Firewall rule),
// and at most 20 a minute through one server instance, to protect the API budget.
const limiter = new RateLimiter(5, 20, 60_000);

// The request text is at most 10,000 characters; UTF-8 can take up to 4 bytes
// each, plus JSON overhead. Anything larger is refused before it is parsed.
const MAX_BODY_BYTES = MAX_INPUT_CHARS * 4 + 2_000;
const MAX_CLIENT_NAME = 60;

const STATUS: Record<string, number> = {
  empty: 400,
  bad_request: 400,
  too_long: 413,
  rate_limited: 429,
  timeout: 504,
  not_configured: 503,
  provider_error: 502,
  invalid_model_output: 502,
};

function fail(
  code: AnalyzeError["error"]["code"],
  message: string,
  retryAfterSeconds: number | null = null,
  status?: number,
) {
  const body: AnalyzeError = { error: { code, message, retryAfterSeconds } };
  const headers: Record<string, string> = { "Cache-Control": "no-store" };
  if (retryAfterSeconds) headers["Retry-After"] = String(retryAfterSeconds);
  return Response.json(body, { status: status ?? STATUS[code] ?? 500, headers });
}

// Only this site's own pages may call the API from a browser. Requests with
// no Origin header (curl, server-to-server) are still rate limited.
function sameOrigin(request: Request): boolean {
  const origin = request.headers.get("origin");
  if (!origin) return true;
  const host = request.headers.get("x-forwarded-host")?.split(",", 1)[0].trim() ?? request.headers.get("host");
  try {
    return new URL(origin).host === host?.toLowerCase();
  } catch {
    return false;
  }
}

// Request text is never logged or stored.
export async function POST(request: Request) {
  if (!sameOrigin(request)) {
    return fail("bad_request", "Requests from other sites aren't allowed.", null, 403);
  }
  if (!(request.headers.get("content-type") ?? "").toLowerCase().startsWith("application/json")) {
    return fail("bad_request", "Send JSON with a text field.", null, 415);
  }
  const declared = Number(request.headers.get("content-length") ?? "0");
  if (declared > MAX_BODY_BYTES) {
    return fail("too_long", `The limit is ${MAX_INPUT_CHARS.toLocaleString("en-IN")} characters; trim it and try again.`);
  }

  let raw: string;
  try {
    raw = await request.text();
  } catch {
    return fail("bad_request", "Send JSON with a text field.");
  }
  if (new TextEncoder().encode(raw).length > MAX_BODY_BYTES) {
    return fail("too_long", `The limit is ${MAX_INPUT_CHARS.toLocaleString("en-IN")} characters; trim it and try again.`);
  }

  let payload: { text?: unknown; clientName?: unknown; mode?: unknown };
  try {
    const parsed: unknown = JSON.parse(raw);
    if (typeof parsed !== "object" || parsed === null || Array.isArray(parsed)) throw new Error("not an object");
    payload = parsed as { text?: unknown; clientName?: unknown; mode?: unknown };
  } catch {
    return fail("bad_request", "Send JSON with a text field.");
  }

  const input = validateInput(payload.text);
  if (!input.ok) return fail(input.code, input.message);

  // Counted only for requests that would reach the model.
  const limit = limiter.check(clientKey(request.headers));
  if (!limit.ok) {
    return fail(
      "rate_limited",
      limit.scope === "ip"
        ? `You've checked a lot of requests in the last minute. Try again in ${limit.retryAfterSeconds} seconds.`
        : `BriefReady is busy right now. Try again in ${limit.retryAfterSeconds} seconds, or try a saved sample.`,
      limit.retryAfterSeconds,
    );
  }


  const requestedClient =
    typeof payload.clientName === "string" && payload.clientName.length <= MAX_CLIENT_NAME ? payload.clientName : null;
  const prep = prepare(input.text, requestedClient);

  const plain = payload.mode === "baseline";
  const result = await callModel(prep.masked.masked, {
    mode: plain ? "baseline" : "briefready",
    isThread: prep.thread.isThread,
    clientToken: clientToken(prep),
  });
  if (!result.ok) return fail(result.code, result.message, result.retryAfterSeconds);

  if (plain) {
    const lines = result.output.items.map(p => [
      FIELD_LABELS[p.field], p.proposedStatus, p.polarity === "exclude" ? "Exclude" : "",
      p.qualifier === "none" ? "" : p.qualifier.replaceAll("_", " "), unmaskString(prep.masked, p.value),
    ].filter(Boolean).join(" · "));
    const invented = result.output.items.flatMap((p, i) => notInMessage(unmaskString(prep.masked, p.value), input.text) ? [i] : []);
    return Response.json({ model: result.model, lines, invented }, { headers: { "Cache-Control": "no-store" } });
  }

  const analysis: AnalyzeResponse = addSkipped(prep, buildAnalysis(
    prep,
    withReviewReply(prep, result.output.items),
    { kind: "live", model: result.model },
    result.rejected,
  ));
  return Response.json(analysis, { headers: { "Cache-Control": "no-store" } });
}
