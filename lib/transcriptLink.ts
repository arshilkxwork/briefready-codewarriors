// A page where the client corrects the transcript of their own voice note. The text
// travels in the part of the link that browsers never send to a server.

const HEADER = "My voice note, checked";
const START = "#t1=";
const MAX = 9000;
export const MAX_TRANSCRIPT = 10_000;

// Null when the text is too long for a link.
export function transcriptPath(text: string): string | null {
  const bytes = new TextEncoder().encode(text.trim());
  if (!bytes.length || bytes.length > MAX) return null;
  const code = btoa(Array.from(bytes, (b) => String.fromCharCode(b)).join("")).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
  return code.length <= MAX ? `/transcript${START}${code}` : null;
}

export function readTranscriptLink(hash: string): string {
  const code = hash.startsWith(START) ? hash.slice(START.length) : "";
  if (!/^[\w-]+$/.test(code) || code.length > MAX) return "";
  try {
    const bytes = Uint8Array.from(atob(code.replace(/-/g, "+").replace(/_/g, "/")), (c) => c.charCodeAt(0));
    return new TextDecoder("utf-8", { fatal: true }).decode(bytes).trim();
  } catch {
    return "";
  }
}

// Adds the transcript to a message. A corrected one takes the place of the text added before.
export function addTranscript(message: string, text: string, before = ""): string {
  const at = before ? message.lastIndexOf(before) : -1;
  if (at >= 0) return message.slice(0, at) + text + message.slice(at + before.length);
  return message.trim() ? `${message.trimEnd()}\n${text}` : text;
}

export const transcriptReply = (text: string) => `${HEADER}\n${text.trim()}`;

// The text from a reply copied on that page, or null for anything else. A copied chat can
// have a name and time before the reply and more messages after it.
export function takeTranscriptReply(pasted: string): string | null {
  const at = pasted.lastIndexOf(HEADER);
  if (at < 0) return null;
  const lines = pasted.slice(at + HEADER.length).split("\n").slice(1);
  const next = lines.findIndex((l) => /^\u200e?\[?\d{1,2}[/.-]\d{1,2}[/.-]\d{2,4},? /.test(l));
  return (next < 0 ? lines : lines.slice(0, next)).join("\n").trim() || null;
}
