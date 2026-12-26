// Server-side call to Groq's speech-to-text model. The recording is sent once
// and never logged or stored here.
import type { AudioKind } from "./audio";
import { retrySeconds } from "./http";

export const SPEECH_MODEL = "whisper-large-v3-turbo";
const TIMEOUT_MS = 40_000;
const TYPES: Record<AudioKind, string> = { ogg: "audio/ogg", mp3: "audio/mpeg", m4a: "audio/mp4", wav: "audio/wav" };

export type SpeechCode = "not_configured" | "rate_limited" | "timeout" | "no_speech" | "bad_audio" | "provider_error";
export type SpeechResult =
  | { ok: true; text: string; model: string; unsure: boolean }
  | { ok: false; code: SpeechCode; message: string; retryAfterSeconds: number | null };

const fail = (code: SpeechCode, message: string, retryAfterSeconds: number | null = null): SpeechResult => ({ ok: false, code, message, retryAfterSeconds });
const TYPE_INSTEAD = "You can still type or paste what the client said.";

type Segment = { text?: unknown; no_speech_prob?: unknown; avg_logprob?: unknown };
const num = (n: unknown, otherwise: number) => (typeof n === "number" ? n : otherwise);

// Whisper writes "Thank you." over silence. It also says when it heard no speech.
export function readTranscript(data: { text?: unknown; segments?: unknown }): { text: string; unsure: boolean } {
  const segments = (Array.isArray(data?.segments) ? data.segments : []) as Segment[];
  const silent = (s: Segment) => num(s?.no_speech_prob, 0) > 0.6 && num(s?.avg_logprob, 0) < -0.5;
  const heard = segments.filter((s) => !silent(s));
  const text = segments.length ? heard.map((s) => (typeof s?.text === "string" ? s.text.trim() : "")).filter(Boolean).join(" ")
    : typeof data?.text === "string" ? data.text : "";
  return {
    text: text.replace(/[\u0000-\u0008\u000b-\u001f\u007f\u202a-\u202e\u2066-\u2069]/g, "").trim(),
    unsure: heard.some((s) => num(s?.avg_logprob, 0) < -0.7),
  };
}

export async function transcribe(audio: Blob, kind: AudioKind): Promise<SpeechResult> {
  const key = process.env.GROQ_API_KEY?.trim();
  if (!key) return fail("not_configured", `Voice notes aren't set up on this server. ${TYPE_INSTEAD}`);
  const form = new FormData();
  // A fixed name: the original one can hold a person's name or a phone number.
  form.set("file", new File([audio], `voice-note.${kind}`, { type: TYPES[kind] }));
  form.set("model", SPEECH_MODEL);
  form.set("response_format", "verbose_json");
  form.set("temperature", "0");
  const signal = AbortSignal.timeout(TIMEOUT_MS);
  try {
    const response = await fetch("https://api.groq.com/openai/v1/audio/transcriptions", {
      method: "POST", headers: { Authorization: "Bearer " + key }, body: form, cache: "no-store", redirect: "error", signal,
    });
    if (response.status === 401 || response.status === 403) return fail("not_configured", `The speech service didn't accept this server's key. ${TYPE_INSTEAD}`);
    if (response.status === 429) return fail("rate_limited", `The speech service is at its limit. ${TYPE_INSTEAD}`, retrySeconds(response.headers.get("retry-after")));
    if (response.status === 400 || response.status === 413 || response.status === 422) return fail("bad_audio", `The speech service couldn't read that recording. ${TYPE_INSTEAD}`);
    if (!response.ok) return fail("provider_error", `The speech service returned an error (${response.status}). ${TYPE_INSTEAD}`);
    const { text, unsure } = readTranscript(await response.json());
    return text ? { ok: true, text, model: SPEECH_MODEL, unsure } : fail("no_speech", "No speech was heard in that recording.");
  } catch {
    return signal.aborted ? fail("timeout", `The recording took too long to read. ${TYPE_INSTEAD}`)
      : fail("provider_error", `Couldn't reach the speech service. ${TYPE_INSTEAD}`);
  }
}
