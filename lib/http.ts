import type { AnalyzeError, AnalyzeResponse } from "./contracts";

// Proxies often send an HTML error page. Never display its contents.
export async function readAnalysis(res: Response): Promise<AnalyzeResponse | AnalyzeError> {
  const data = await res.json().catch(() => null);
  if (typeof data?.error?.message === "string" && typeof data.error.code === "string") return data;
  if (res.ok && Array.isArray(data?.items) && data.source?.kind === "live"
    && Array.isArray(data.questions) && Array.isArray(data.missingFields) && Array.isArray(data.dropped)) return data;
  const timeout = [408, 504, 524].includes(res.status);
  const limited = res.status === 429;
  return { error: {
    code: timeout ? "timeout" : limited ? "rate_limited" : "provider_error",
    message: timeout ? "The analysis server timed out. Try again or check locally."
      : limited ? "Too many requests. Wait a minute or check locally."
      : "The server returned an unexpected response (HTTP " + res.status + "). Please retry or check locally.",
    retryAfterSeconds: null,
  } };
}
