// "Five pages, no, I mean seven": the client replaces one number with another. The AI may
// report that as "5-7", as 5, or as a conflict, so the words are read here as well.
import type { Field } from "./contracts";

const WORD = "one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|fifteen|twenty|ek|teen|cha+r|pa+nch|chhe|saat|aath|nau|das|bees|pachas";
const NUM = String.raw`(?:(?:₹|[$€£]|\b(?:rs\.?|inr)\s?)?\d(?:[\d,.]*\d)?(?:\s?(?:k|lakhs?|lacs?|thousand|haz+a+r|crores?|cr))?|\b(?:${WORD}))(?![\p{L}\p{N}])`;
const UNIT = String.raw`(?:pages?|screens?|days?|weeks?|months?|din|hafte|mahine|years?|saal|rupees?|rs|products?|items?|%)(?!\p{L})`;
// "Not" on its own rules out what follows it: "5 pages, not 7".
const FIX = String.raw`(?:no(?!\s+(?:more|less|later)\b)|nope|nahi|nahin|nhi|sorry|sori|oops|wait|actually|(?:i|we)\s+mean[t]?|(?:mera|hamara|mere)\s+mata?lab|mata?lab|balki|rather|correction|scratch\s+that|make\s+(?:it|that))(?!\p{L})`;
const DOUBT = String.raw`(?:maybe|may\s+be|perhaps|probably|possibly|shayad|might\s+be|could\s+be)`;
const LEAD = String.raw`(?:${DOUBT}|we|i|hume|humein|mujhe|it['’]?s|it|is|that['’]?s|need|want|only|sirf|now|ab|should|be|to|under|below|max|at\s+least|at\s+most|minimum|about|around|roughly|approx|the|budget|a)(?!\p{L})`;
const SOURCE = String.raw`(?<![\p{L}\p{N}])(${NUM})(\s*${UNIT})?((?:\s+(?:chahiye|hai|hain|please|max))?[\s,.।;:!…–—-]*(?:${FIX}[\s,.।;:!…–—-]*){1,4}(?:${LEAD}[\s,]+){0,4})(${NUM})(\s*${UNIT})?`;

// "No, 7 please" replaces the number. "Sorry, 2 logos too" is about something else.
const SETTLED_RE = /^\s*(?:$|[.,;:!?।…)\n]|(?:only|max(?:imum)?|please|pls|plz|hi|chahiye|chaiye|hai|hain|hoga|honge|rakh\p{L}*|kar(?:o|na|\s+d\p{L}+)|final|total|overall|in\s+(?:total|all)|now|instead|actually|sorry|ab|for\s+(?:now|sure)|enough|will\s+do|(?:is|are|(?:will|would|should)\s+be)\s+(?:enough|fine|ok(?:ay)?|good|better|best|right|correct|needed|required|perfect|final|sufficient))(?!\p{L}))/iu;
// "No, 6 or 7" and "no, 6 with the contact page" change it without settling it.
const UNSETTLED_RE = /^\s*(?:[-–—/]\s*\d|(?:or|ya|to|se|and|aur|plus|with|including|incl|would|could|might|may|if|is)(?!\p{L}))/iu;
const DOUBT_RE = new RegExp(String.raw`(?<!\p{L})${DOUBT}(?!\p{L})`, "iu");
const LABEL_RE: Partial<Record<Field, RegExp>> = {
  pages: /(?:\bpages?|\bpage\s+count)\s*(?:[:=]|is|are|-)?\s*$/i,
  budget: /\bbudget\b[^.!?\n\d]{0,20}$/i,
};

const PAGE = /^(?:pages?|screens?)$/i, TIME = /^(?:days?|weeks?|months?|din|hafte|mahine)$/i, MONEY = /^(?:rupees?|rs)$/i;
const SCALE = /[₹$€£]|(?:^|[^a-z])(?:rs|inr)|(?:k|lakhs?|lacs?|thousand|haz+a+r|crores?|cr)$/i;

function fits(field: Field, num: string, unit: string): boolean | null {
  if (unit) return (field === "pages" ? PAGE : field === "budget" ? MONEY : TIME).test(unit);
  return SCALE.test(num) ? field === "budget" : null;
}

type Part = { text: string; number: string; start: number; end: number };
export type NumberFix = { before: Part; after: Part; words: string; sure: boolean };

export function numberFixes(field: Field, text: string): NumberFix[] {
  if (!["pages", "budget", "deadline"].includes(field)) return [];
  const out: NumberFix[] = [];
  const re = new RegExp(SOURCE, "giu");
  for (let m = re.exec(text); m; m = re.exec(text)) {
    const [whole, a, aUnit = "", gap, b, bUnit = ""] = m;
    const start = m.index, bAt = start + a.length + aUnit.length + gap.length;
    // "5, no, 7, no, 8": the next correction can start at this number.
    re.lastIndex = Math.max(start + 1, bAt);
    const last = out.at(-1), known = last?.after.start === start || LABEL_RE[field]?.test(text.slice(Math.max(0, start - 30), start));
    const kinds = [fits(field, a, aUnit.trim()) ?? (known || null), fits(field, b, bUnit.trim())];
    if (kinds.includes(false) || !kinds.includes(true) || a.trim().toLowerCase() === b.trim().toLowerCase()) continue;
    const rest = text.slice(start + whole.length), settled = SETTLED_RE.test(rest), unsettled = UNSETTLED_RE.test(rest);
    // In "no two pages look the same", "no" belongs to the number.
    if (!settled && !unsettled && (kinds[1] === null || /(?<!\p{L})no\s+$/iu.test(gap))) continue;
    out.push({
      before: { text: (a + aUnit).trim(), number: a.trim(), start, end: start + a.length + aUnit.length },
      after: { text: (b + bUnit).trim(), number: b.trim(), start: bAt, end: start + whole.length },
      words: gap.replace(/^[\s,.।;:!…–—-]+|[\s,.।;:!…–—-]+$/g, "") + " " + (b + bUnit).trim(),
      sure: !DOUBT_RE.test(gap) && !(unsettled && kinds[1] === null),
    });
  }
  return out;
}

// "5 pages, no, 7, no, 8": the last correction in a row counts.
export function lastFix(fixes: NumberFix[], start: number, end: number): NumberFix | undefined {
  let fix = fixes.find((f) => f.before.start < end && f.before.end > start && f.after.start >= end);
  for (let next = fix; next; next = fixes.find((f) => f.before.start === fix!.after.start)) fix = next;
  return fix;
}

// The correction that ends at this item, or the one that replaces it.
export function fixAt(field: Field, text: string, bounds: { start: number; end: number }, item: { start: number; end: number }) {
  const from = Math.max(bounds.start, item.start - 120);
  const all = numberFixes(field, text.slice(from, Math.min(bounds.end, item.end + 120)))
    .map((f) => ({ ...f, before: { ...f.before, start: f.before.start + from, end: f.before.end + from }, after: { ...f.after, start: f.after.start + from, end: f.after.end + from } }));
  const over = (p: Part) => p.start < item.end && p.end > item.start;
  return {
    replaces: all.find((f) => f.sure && over(f.after) && !over(f.before)) ?? null,
    replaced: all.find((f) => over(f.before) && !over(f.after)) ?? null,
  };
}
