// Keeps a voice note and its transcript in this tab, so a refresh doesn't lose them.
import { z } from "zod";

// Zod tests for "new Function" when a schema is made, which our security policy blocks and reports.
z.config({ jitless: true });

const PREFIX = "briefready:voice:";
// Characters for all recordings together: about 2.5 MB, or ten minutes of WhatsApp audio.
// A tab can store about 5 million, and the draft needs the rest.
const MAX_KEPT = 3_400_000;

const State = z.object({
  language: z.string(), isSample: z.boolean(), added: z.boolean(), used: z.string(),
  review: z.object({
    heard: z.string(), text: z.string(), unsure: z.boolean(), fromClient: z.boolean(),
    cues: z.array(z.object({ text: z.string(), start: z.number(), end: z.number() })),
  }).nullable(),
});
export type VoiceState = z.infer<typeof State>;
const Audio = z.object({ name: z.string(), type: z.string(), data: z.string() });

export function forgetVoice(id: string) {
  try {
    sessionStorage.removeItem(PREFIX + id);
    sessionStorage.removeItem(PREFIX + id + ":audio");
  } catch { /* Storage is off, so nothing was kept. */ }
}

// False when the recording won't survive a refresh. `wanted` turns false if it was discarded meanwhile.
export async function keepAudio(id: string, file: File, wanted: () => boolean): Promise<boolean> {
  const bytes = new Uint8Array(await file.arrayBuffer());
  if (!wanted() || bytes.length * 4 / 3 > MAX_KEPT) return false;
  let binary = "";
  for (let i = 0; i < bytes.length; i += 32_768) binary += String.fromCharCode(...bytes.subarray(i, i + 32_768));
  const value = JSON.stringify({ name: file.name, type: file.type, data: btoa(binary) });
  try {
    const others = Object.keys(sessionStorage).filter((k) => k.startsWith(PREFIX) && k !== PREFIX + id + ":audio");
    if (others.reduce((n, k) => n + (sessionStorage.getItem(k)?.length ?? 0), value.length) > MAX_KEPT) return false;
    sessionStorage.setItem(PREFIX + id + ":audio", value);
    return true;
  } catch {
    return false;
  }
}

export function keepState(id: string, state: VoiceState) {
  try { sessionStorage.setItem(PREFIX + id, JSON.stringify(state)); } catch { /* The page still has it. */ }
}

export function readVoice(id: string): { file: File; state: VoiceState } | null {
  try {
    const audio = Audio.parse(JSON.parse(sessionStorage.getItem(PREFIX + id + ":audio") ?? "null"));
    const state = State.parse(JSON.parse(sessionStorage.getItem(PREFIX + id) ?? "null"));
    return { file: new File([Uint8Array.from(atob(audio.data), (c) => c.charCodeAt(0))], audio.name, { type: audio.type }), state };
  } catch {
    // Nothing was kept, or it can't be read. Half a recording is no use.
    forgetVoice(id);
    return null;
  }
}
