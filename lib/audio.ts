// What a voice note may be. Used by the page before uploading and by the route.
// Vercel refuses request bodies over 4.5 MB, so the limit stays below that.
// A WhatsApp voice note of that size is over 15 minutes long.
export const MAX_AUDIO_BYTES = 4_000_000;
export const AUDIO_ACCEPT = ".ogg,.opus,.mp3,.m4a,.wav,audio/ogg,audio/mpeg,audio/mp4,audio/x-m4a,audio/wav";

export type AudioKind = "ogg" | "mp3" | "m4a" | "wav";

// Reads the first bytes. A renamed photo or document has the right name but not these.
export function audioKind(head: Uint8Array): AudioKind | null {
  const text = (from: number, to: number) => String.fromCharCode(...head.slice(from, to));
  if (head.length < 12) return null;
  if (text(0, 4) === "OggS") return "ogg";
  if (text(0, 4) === "RIFF" && text(8, 12) === "WAVE") return "wav";
  if (text(4, 8) === "ftyp" && /^(?:M4A |M4B |mp4|isom|iso\d|dash|3gp)/.test(text(8, 12))) return "m4a";
  if (text(0, 3) === "ID3") return "mp3";
  // An MPEG audio frame: 11 sync bits, then a layer that isn't reserved.
  if (head[0] === 0xff && (head[1] & 0xe0) === 0xe0 && (head[1] & 0x06) !== 0 && (head[1] & 0x18) !== 0x08) return "mp3";
  return null;
}

export function checkAudio(size: number, head: Uint8Array): { ok: true; kind: AudioKind } | { ok: false; message: string } {
  if (size === 0) return { ok: false, message: "That file is empty. Choose the voice note again." };
  if (size > MAX_AUDIO_BYTES) return { ok: false, message: `That recording is over the ${MAX_AUDIO_BYTES / 1e6} MB limit. Send a shorter one, or type the part that matters.` };
  const kind = audioKind(head);
  return kind ? { ok: true, kind } : { ok: false, message: "That isn't an audio file BriefReady can read. Use .ogg, .opus, .mp3, .m4a or .wav." };
}
