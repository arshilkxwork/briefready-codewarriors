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

// A clause can contain a price, page count and duration. Split the space
// between adjacent quantities so a prefix such as "within" follows its
// number and a suffix such as "minimum" stays with the previous quantity.
const quantity = /(?:[₹$£€]\s*|\b(?:INR|Rs\.?)\s*)?\d+(?:[.,]\d+)*(?:\s*-?\s*(?:pages?|weeks?|months?|days?|din|hafte|k|lakh|lac|crore|thousand|rupees|INR)\b)?/gi;
const suffix = /^\s*(?:(?:se\s+(?:[zj]yada|kam)(?:\s+nahi[n]?)?|tak|or so|ish)\b|(?:min(?:imum)?|max(?:imum)?)\b(?!\s*(?:[₹$£€]|\d|budget|cost|price|time)))/i;

export function precisionContext(pre: string, quote: string, post: string, number: number) {
  const text = pre + quote + post;
  const quantities = Array.from(text.matchAll(quantity));
  if (quantities.length < 2) return text;
  const idx = quantities.findIndex(m => m.index >= pre.length && m.index < pre.length + quote.length
    && Number(m[0].match(/\d+(?:[.,]\d+)*/)?.[0].replace(/,/g, "")) === number);
  if (idx < 0) return text;
  const boundary = (left: RegExpMatchArray) => {
    const end = left.index! + left[0].length;
    return end + (text.slice(end).match(suffix)?.[0].length ?? 0);
  };
  const start = idx === 0 ? 0 : boundary(quantities[idx - 1]);
  const end = idx === quantities.length - 1 ? text.length : boundary(quantities[idx]);
  return text.slice(start, end);
}
