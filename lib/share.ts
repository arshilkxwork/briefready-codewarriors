// The URL carries the selected text. Never include the original message,
// session data or a server-side identifier.
export function reviewPath(lines: string[]) {
  if (!lines.length || lines.length > 30 || lines.some(s => !s.trim() || s.length > 600)) return null;
  const fragment = encodeURIComponent(JSON.stringify(lines));
  return fragment.length <= 6000 ? "/review#v1=" + fragment : null;
}

export function readReview(hash: string): string[] {
  if (!hash.startsWith("#v1=") || hash.length > 6004) return [];
  try {
    const lines = JSON.parse(decodeURIComponent(hash.slice(4)));
    // One item stays one line, so a link can't add answers to the copied reply.
    return Array.isArray(lines) && lines.every(s => typeof s === "string")
      && reviewPath(lines) ? lines.map(s => s.replace(/[\p{Cc}\p{Zl}\p{Zp}\u200e\u200f\u202a-\u202e\u2066-\u2069]+/gu, " ").trim()) : [];
  } catch {
    return [];
  }
}
