// Strict and inclusive bounds differ at the quoted amount.
// Negated comparisons come first: "not more than 6" is a ceiling, never "over 6".
const limits = [
  ["at_most", /\b(?:zyada|jyada) se (?:zyada|jyada)\b|\b(?:is|us)?se (?:zyada|jyada|zada|upar)(?: [a-z]+){0,2} (?:nahi[n]?|nhi[n]?|nai|mat|na)\b|\bupto\b|से (?:ज़?्?यादा|ज्यादा|ऊपर)(?: [\u0900-\u097F]+)? नहीं/i],
  ["at_least", /\b(?:is|us)?se kam(?: [a-z]+){0,2} (?:nahi[n]?|nhi[n]?|nai|mat|na)\b/i],
  ["below", /\b(?:ke|k|se) n(?:ee|i)ch(?:e|ay)\b|से कम/i],
  ["at_least", /\bnothing\s+(?:less than|under|below)\b|\d\s*(?:k|lakhs?|lacs?|thousand)?\s*\+(?!\s*(?:\d|(?:GST|VAT|tax(?:es)?|hosting|domain)\b))/i],
  ["at_most", /\bnothing\s+(?:more than|over|above|beyond)\b|(?<!\d\s*(?:-|–|to|se)\s*\d+\s*k?[\s,]+)\bnot\s+(?:a\s+\w+\s+)?more\s*$|\bke\s+bh(?:ee|i)tar\b|\d\s*(?:k|lakhs?|lacs?|thousand)?\s+(?:tops|limit)\b|\b(?:budget|price)\s+(?:cap|limit)\b/i],
  ["at_most", /(?:\b(?:not|never|cannot|[a-z]+n['’]t))\s+(?:[a-z]+\s+){0,3}?(?:more than|over|above|beyond|exceed(?:ing)?|cross(?:ing)?|later than|longer than)\b/i],
  ["at_least", /(?:\b(?:not|never|cannot|[a-z]+n['’]t))\s+(?:[a-z]+\s+){0,3}?(?:less than|fewer than|under|below)\b/i],
  ["at_most", /\b(?:stretch(?:ed)? (?:it )?to|no more than|no later than|at most|max(?:imum)?|up to|within|se (?:zyada|jyada|upar) (?:nahi[n]?|na)|(?:ke|k) and(?:a|e)r|tak)\b|≤/i],
  ["at_least", /\b(?:no less than|no fewer than|at least|min(?:imum)?|kam se kam|se kam nahi[n]?)\b|≥/i],
  ["below", /\b(?:under|below|less than|fewer than|se kam)\b|</i],
  ["above", /\b(?:above|more than|over|se (?:zyada|jyada|upar))\b|>/i],
] as const;
// An inclusive tax phrase belongs to the quoted total, not the feature list.
export const TAX_INCLUDED_RE = /\b(?:(?:including|inclusive of|incl\.?)\s+(?:GST|VAT|tax(?:es)?)|(?:GST|VAT|tax(?:es)?)\s+(?:included|inclusive))\b(?!\s+(?:integration|invoices?|support|calculat\w*|reports?)\b)/i;
// "50k + GST": the tax is paid on top, so the amount itself is before tax.
export const TAX_ON_TOP_RE = /\s*(?:\+|\bplus\b)\s*(?:\d+(?:\.\d+)?\s*%\s*)?(GST|VAT|tax(?:es)?)\b/i;
export const limitLabels = {
  at_most: "at most", at_least: "at least", below: "under", above: "over",
} as const;
// A date reads "by 15 Jan" and a duration "within 3 weeks", not "at most".
export function withLimit(field: string, kind: keyof typeof limitLabels, value: string): string {
  if (field === "deadline" && (kind === "at_most" || kind === "below")) {
    if (/^(?:by|before|within|till|until)\b/i.test(value)) return value;
    if (/^\S+\s*-?\s*(?:weeks?|days?|months?|din|hafte|mahine)\b/i.test(value)) return (kind === "below" ? "under " : "within ") + value;
    return (kind === "below" ? "before " : "by ") + value;
  }
  return limitLabels[kind] + " " + value;
}
const COIN = String.raw`(?:rupees?|rupaya|rupay[ae]|rupiya|paisa|paise|penny|cent|dollar|euro|pound)`;
const NOT_A_COIN = String.raw`(?:not|never)\s+(?:even\s+)?(?:an?|one)\s+(?:single\s+)?${COIN}\s+(?:more|extra|over|above|higher)|(?:ek|1)\s+${COIN}\s+bhi\s+(?:zyada|jyada|extra|upar)\s+nah?i[n]?`;
const COIN_RE = new RegExp(String.raw`\b(?:${NOT_A_COIN})\b`, "gi");
// "Not a rupee more" is a limit. It doesn't say which currency the amount is in.
export const withoutCoin = (text: string) => text.replace(COIN_RE, "");
// Words after an amount that close it: "60k but not a rupee more", "60k, that's our limit".
const FIRM_RE = new RegExp(String.raw`^\s*(?:rupees?|rs\.?|INR|USD|EUR|GBP|dollars?|euros?|pounds?)?[\s,;.!–—-]{0,4}(?:(?:but|and|lekin|par|aur)\s+)?(${NOT_A_COIN}|(?:that|this|it)(?:['’]s|\s+is)\s+(?:(?:my|our|the)\s+)?(?:(?:absolute|hard|upper|final|very)\s+)?(?:max(?:imum)?|limit|ceiling|cap|most\s+(?:we|i)\s+can\s+(?:do|pay|spend))|(?:we|i)\s+(?:can['’]?t|cannot|won['’]?t)\s+(?:go|stretch|pay|do|spend)\s+(?:any\s+)?(?:(?:higher|further|more)(?=\s*(?:[.,!;\n]|$))|beyond\s+(?:that|this)|above\s+(?:that|this)|over\s+(?:that|this))|(?:is\s+)?(?:(?:my|our|the)\s+)?final(?:\s+(?:budget|price|figure|offer|amount|hai|h))?(?=\s*(?:[.,!;)\n]|$|(?:and|aur|but)\b))|(?:absolutely\s+)?(?:nothing|no)\s+(?:more|higher)(?=\s*(?:[.,!;\n]|$)))(?![\p{L}\p{N}])(?!\s+than\b)`, "iu");
export function firmAfter(text: string) {
  const hit = FIRM_RE.exec(text);
  return hit && { kind: "at_most" as const, word: hit[1], negated: true };
}

export function limitIn(text: string) {
  const normalized = text.replace(/\s+/g, " ").replace(/<=/g, "≤").replace(/>=/g, "≥");
  for (const [kind, pattern] of limits) {
    const hit = pattern.exec(normalized);
    if (hit) return { kind, word: hit[0], negated: /^(?:no|nothing|not|never|cannot|[a-z]+n['’]t)\b|\b(?:nahi[n]?|nhi[n]?|nai|mat|na)$/i.test(hit[0]) };
  }
  return null;
}

// A clause can contain a price, page count and duration. Split the space
// between adjacent quantities so a prefix such as "within" follows its
// number and a suffix such as "minimum" stays with the previous quantity.
const quantity = /(?:[₹$£€]\s*|\b(?:INR|Rs\.?)\s*)?\d+(?:[.,]\d+)*(?:\s*-?\s*(?:pages?|weeks?|months?|days?|din|hafte|k|lakh|lac|crore|thousand|haz+a+r|rupees|INR)\b)?/gi;
const suffix = /^\s*(?:(?:se\s+(?:[zj]yada|kam|upar)(?:\s+nahi[n]?)?|ke\s+andar|tak|or so|ish)\b|(?:min(?:imum)?|max(?:imum)?)\b(?!\s*(?:[₹$£€]|\d|budget|cost|price|time)))/i;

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
