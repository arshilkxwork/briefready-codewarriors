import { amount } from "./quote";

const MONEY = String.raw`(?:[₹$£€]\s*|\b(?:INR|USD|EUR|GBP|Rs\.?)\s*)?\d(?:[\d,]*\d)?(?:\.\d+)?\s*(?:k|thousand|haz+a+r|lakhs?|lacs?|l|crores?|cr)?(?![\p{L}\p{N}%])`;
const IF = String.raw`(?:only\s+)?(?:if|agar|provided|as\s+long\s+as|in\s+case)`;
// "40k to 50k if possible" is an ordinary range, so a comma or one of these has to separate the amounts.
const STEP = String.raw`(?:but|or|maybe|max|upto|up\s+to|can|could|will|would|might|may|stretch)`;
const FILLER = String.raw`(?:${STEP}|and|we|i|go|do|pay|spend|it|to|even|extend|increase)`;
const HIGHER_FIRST_RE = new RegExp(String.raw`(?<![\p{L}\p{N}.,])(${MONEY})(?:\s*[,;(]\s*(?:${FILLER}\s+)*|\s+(?=(?:${FILLER}\s+)*${STEP}\s)(?:${FILLER}\s+)+)(${MONEY})\s*,?\s*(${IF}\s+[^.!?;,\n)]{2,80})`, "giu");
const CONDITION_FIRST_RE = new RegExp(String.raw`(?<![\p{L}\p{N}.,])(${MONEY})\s*[,;(]\s*(?:(?:but|and|aur|lekin)\s+)?(${IF}\s+[^.!?;\n\d)]{2,80}?)[\s,]+(?:(?:to|toh|then|${FILLER})\s+)*(${MONEY})`, "giu");

type Part = { text: string; start: number; end: number };

// "2.5L, 3L if it's really good" agrees to 2.5L. The higher amount has a condition.
export function conditionalAmounts(text: string): { low: Part; high: Part; condition: string }[] {
  const read = (re: RegExp, high: number, condition: number) => Array.from(text.matchAll(re)).flatMap((m) => {
    const a = m[1].trim(), b = m[high].trim();
    const low = amount(a), top = amount(b);
    if (!low || !top || top.cents <= low.cents) return [];
    const at = m.index + (high === 2 ? m[0].indexOf(b, m[1].length) : m[0].lastIndexOf(b));
    return [{ low: { text: a, start: m.index, end: m.index + a.length }, high: { text: b, start: at, end: at + b.length }, condition: m[condition].trim() }];
  });
  return [...read(HIGHER_FIRST_RE, 2, 3), ...read(CONDITION_FIRST_RE, 3, 2)];
}
