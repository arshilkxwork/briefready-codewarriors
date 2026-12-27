import { checkAudio, MAX_AUDIO_BYTES } from "@/lib/audio";
import { sameOrigin } from "@/lib/http";
import { clientKey, RateLimiter } from "@/lib/rateLimit";
import { transcribe, type SpeechCode } from "@/lib/transcribe";

export const maxDuration = 60;

// The free speech allowance is small (10 a minute, 100 a day), so this is stricter than text.
const limiter = new RateLimiter(3, 8, 60_000);

const STATUS: Record<SpeechCode, number> = {
  not_configured: 503, rate_limited: 429, timeout: 504, no_speech: 422, bad_audio: 422, provider_error: 502,
};

function fail(code: string, message: string, status: number, retryAfterSeconds: number | null = null) {
  const headers: Record<string, string> = { "Cache-Control": "no-store" };
  if (retryAfterSeconds) headers["Retry-After"] = String(retryAfterSeconds);
  return Response.json({ error: { code, message, retryAfterSeconds } }, { status, headers });
}
const tooBig = () => fail("too_long", `The limit is ${MAX_AUDIO_BYTES / 1e6} MB for one recording.`, 413);

// The request body is the audio file itself, with no form around it.
// Neither the recording nor the transcript is logged or stored.
export async function POST(request: Request) {
  if (!sameOrigin(request)) return fail("bad_request", "Requests from other sites aren't allowed.", 403);
  if (!/^(?:audio\/|application\/octet-stream)/i.test(request.headers.get("content-type") ?? "")) {
    return fail("bad_request", "Send one audio file.", 415);
  }
  if (Number(request.headers.get("content-length") ?? "0") > MAX_AUDIO_BYTES) return tooBig();

  // A sender can leave the length out, so stop reading at the limit too.
  const chunks: Uint8Array<ArrayBuffer>[] = [];
  let size = 0;
  try {
    const reader = request.body?.getReader();
    while (reader) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.length;
      if (size > MAX_AUDIO_BYTES) {
        await reader.cancel();
        return tooBig();
      }
      chunks.push(value as Uint8Array<ArrayBuffer>);
    }
  } catch {
    return fail("bad_request", "The upload was cut off. Try again.", 400);
  }
  const audio = new Blob(chunks);
  const checked = checkAudio(size, new Uint8Array(await audio.slice(0, 16).arrayBuffer()));
  if (!checked.ok) return fail("bad_audio", checked.message, 400);

  // Counted only for recordings that would reach the speech service.
  const limit = limiter.check(clientKey(request.headers));
  if (!limit.ok) return fail("rate_limited", `Too many recordings in the last minute. Try again in ${limit.retryAfterSeconds} seconds.`, 429, limit.retryAfterSeconds);

  const language = request.headers.get("x-speech-language");
  const result = await transcribe(audio, checked.kind, language === "hi" || language === "en" ? language : undefined);
  if (!result.ok) return fail(result.code, result.message, STATUS[result.code], result.retryAfterSeconds);
  return Response.json({ text: result.text, model: result.model, unsure: result.unsure, cues: result.cues }, { headers: { "Cache-Control": "no-store" } });
}
