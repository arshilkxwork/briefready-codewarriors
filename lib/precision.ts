// Strict and inclusive bounds differ at the quoted amount.
const limits = [
  ["at_most", /\b(?:no more than|no later than|at most|max(?:imum)?|up to|within|se (?:zya|jya)da nahi[n]?|tak)\b|≤/i],
  ["at_least", /\b(?:no less than|at least|min(?:imum)?|kam se kam|se kam nahi[n]?)\b|≥/i],
  ["below", /\b(?:under|below|less than|fewer than|se kam)\b|</i],
  ["above", /\b(?:above|more than|over|se (?:zyada|jyada))\b|>/i],
] as const;
export const limitLabels = {
  at_most: "at most", at_least: "at least", below: "under", above: "over",
} as const;
export function limitIn(text: string) {
  const normalized = text.replace(/\s+/g, " ").replace(/<=/g, "≤").replace(/>=/g, "≥");
  for (const [kind, pattern] of limits) {
    const hit = pattern.exec(normalized);
    if (hit) return { kind, word: hit[0] };
  }
  return null;
}
