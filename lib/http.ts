import type { AnalyzeError, AnalyzeResponse } from "./contracts";

// Proxies often send an HTML error page. Never display its contents.
export async function readAnalysis(res: Response): Promise<AnalyzeResponse | AnalyzeError> {
  const data = await res.json().catch(() => null);
  if (res.status === 429 || data?.error?.code === "rate_limited") {
    const header = res.headers.get("retry-after");
    const wait = header && !Number.isFinite(Number(header))
      ? (Date.parse(header) - Date.now()) / 1000
      : Number(header || data?.error?.retryAfterSeconds);
    const seconds = Number.isFinite(wait) && wait > 0 ? Math.ceil(wait) : 60;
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
