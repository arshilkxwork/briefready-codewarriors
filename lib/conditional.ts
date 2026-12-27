import { hinglish } from "./hindi";
import { limitIn } from "./precision";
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

// "App max 70k" limits the app. Only plain budget words around the amount make it the limit for the whole job.
const BUDGET_WORDS = new Set(("a absolute absolutely above all at be below beyond budget but can cannot cant cap cost cross do dont even exceed exceeding final fits for go going gst hard have i in incl including inclusive is it k limit "
  + "max maximum more most my never no not of on only our over overall pay please price rs inr usd eur gbp rupees spend stretch than that the this to total totally under up upper upto us we will within wont would everything project job whole "
  + "aur and lekin par se zyada jyada zada upar nahi nahin nhi nai na mat tak ke k andar hai hain h ja jaa sakte sakta sakti jayenge jaunga jana de denge dena dunga paunga payenge bhi isse usse hamara mera kul lakh lakhs lac lacs thousand hazaar hazar crore cr l").split(" "));
export const limitsWholeBudget = (clause: string) => (hinglish(clause).toLowerCase().replace(/['’]/g, "").match(/\p{L}+/gu) ?? []).every((w) => BUDGET_WORDS.has(w));

// "Around 60k, can't cross 70k" quoted as one budget: a target, then the limit.
export function targetAndLimit(text: string): { target: Part; limit: Part & { amount: string } } | null {
  const [a, b, more] = Array.from(text.matchAll(new RegExp(String.raw`(?<![\p{L}\p{N}.,])${MONEY}`, "giu")));
  if (!a || !b || more) return null;
  const [low, top] = [a, b].map((m) => amount(m[0].trim()));
  const end = a.index + a[0].trimEnd().length;
  const kind = limitIn(text.slice(end))?.kind;
  // "40k to 50k max" is a range with a limit on it.
  if (!low || !top || top.cents <= low.cents || low.cents * 2 < top.cents || (kind !== "at_most" && kind !== "below") || /^\s*(?:[-–—]|to\b|se\b)/i.test(text.slice(end))) return null;
  const start = end + /^[\s,;.(]*(?:(?:but|and|aur|lekin|par)\s+)?/i.exec(text.slice(end))![0].length;
  if (!limitsWholeBudget(text.slice(start))) return null;
  return { target: { text: a[0].trim(), start: a.index, end }, limit: { text: text.slice(start), start, end: text.length, amount: b[0].trim() } };
}
