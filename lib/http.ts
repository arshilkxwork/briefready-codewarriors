import type { AnalyzeError, AnalyzeResponse } from "./contracts";

// The first AI try gives way to local rules after this long. Trying the same
// message again waits for every fallback the server has.
export const FIRST_WAIT_MS = 8_000;
export const FULL_WAIT_MS = 55_000;

// Retry-After may be a delay or a UTC HTTP date. A zero delay still
// needs a one-second floor to avoid a tight retry loop.
export function retrySeconds(header?: string | null): number | null {
  const value = header?.trim();
  if (!value) return null;
  const seconds = /^\d+(?:\.\d+)?$/.test(value) ? Number(value)
    : /[a-z]/i.test(value) ? (Date.parse(value) - Date.now()) / 1000 : NaN;
  return Number.isFinite(seconds) ? Math.max(1, Math.ceil(seconds)) : null;
}

// Proxies often send an HTML error page. Never display its contents.
export async function readAnalysis(res: Response): Promise<AnalyzeResponse | AnalyzeError> {
  const data = await res.json().catch(() => null);
  if (res.status === 429 || data?.error?.code === "rate_limited") {
    const seconds = retrySeconds(res.headers.get("retry-after"))
      ?? retrySeconds(String(data?.error?.retryAfterSeconds ?? "")) ?? 60;
    return { error: { code: "rate_limited", message: "AI request limit reached.", retryAfterSeconds: seconds } };
  }
  if (typeof data?.error?.message === "string" && typeof data.error.code === "string") return data;
  if (res.ok && Array.isArray(data?.items) && data.source?.kind === "live"
    && Array.isArray(data.questions) && Array.isArray(data.missingFields) && Array.isArray(data.dropped)) return data;
  const timeout = [408, 504, 524].includes(res.status);
  return { error: {
    code: timeout ? "timeout" : "provider_error",
    message: timeout ? "The analysis server timed out. Try again or check locally."
      : "The server returned an unexpected response (HTTP " + res.status + "). Please retry or check locally.",
    retryAfterSeconds: null,
  } };
}

// Only this site's own pages may call the API from a browser. Requests with
// no Origin header (curl, server-to-server) are still rate limited.
export function sameOrigin(request: Request): boolean {
  const origin = request.headers.get("origin");
  if (!origin) return true;
  const host = request.headers.get("x-forwarded-host")?.split(",", 1)[0].trim() ?? request.headers.get("host");
  try {
    return new URL(origin).host === host?.toLowerCase();
  } catch {
    return false;
  }
}
