// Words that can cost more than the price shows. The client did ask for these, so
// their status doesn't change. The freelancer sees a warning before quoting.
import { BACKGROUND_PATTERNS, OTHER_PRICE_PATTERNS, firstMatch } from "./triggers";

export type CostlyTerm = { quote: string; kind: "open-ended" | "extra-cost"; advice: string };

const EXTRA = String.raw`(?:hosting|domain(?:\s+name)?|maintenance|SSL|stock\s+(?:photos?|images?))`;
const ROUNDS = String.raw`(?:revisions?|changes|edits|corrections|iterations|rounds)`;
const RULES: { kind: CostlyTerm["kind"]; re: RegExp; advice: string }[] = [
  { kind: "open-ended", re: new RegExp(String.raw`\b(?:unlimited|endless|as\s+many)\s+(?:free\s+)?(?:design\s+)?${ROUNDS}\b`, "gi"), advice: "Agree how many rounds the price covers." },
  { kind: "open-ended", re: /\b(?:unlimited|lifetime)\s+(?:free\s+)?(?:support|maintenance|updates|hosting|pages|designs|concepts)\b/gi, advice: "Agree an amount or an end date." },
  { kind: "extra-cost", re: new RegExp(String.raw`\b(?:including|includes?|incl\.?|included|with\s+free|free)\s+(?:the\s+)?(?:${EXTRA}\s*(?:,|and|&|\+)\s*)?${EXTRA}\b|\b${EXTRA}(?:\s+(?:and|&)\s+${EXTRA})?\s+(?:(?:is|are|should\s+be|must\s+be)\s+)?(?:included|free)\b`, "gi"), advice: "Add this cost to your price, or agree who pays." },
];
const REFUSED_RE = /\b(?:no|not|without|excluding|except|don['’]?t|doesn['’]?t|isn['’]?t|aren['’]?t)\s+(?:[\w'’]+\s+){0,3}$/i;
// "3 revisions" in a later message settles "unlimited revisions".
const ROUNDS_AGREED_RE = new RegExp(String.raw`\b(?:\d+|one|two|three|four|five)\s+(?:rounds?\s+of\s+)?${ROUNDS}\b`, "i");

export function costlyTerms(text: string): CostlyTerm[] {
  const found: (CostlyTerm & { at: number })[] = [];
  for (const { kind, re, advice } of RULES) {
    for (const m of text.matchAll(re)) {
      const start = Math.max(...[".", "!", "?", "\n", ";"].map((c) => text.lastIndexOf(c, m.index - 1))) + 1;
      const end = m.index + m[0].length;
      const sentence = text.slice(start, end + text.slice(end).search(/[.!?;\n]|$/));
      if (/^\s*Q:/.test(sentence) || REFUSED_RE.test(text.slice(start, m.index))) continue;
      if (firstMatch(BACKGROUND_PATTERNS, sentence) || firstMatch(OTHER_PRICE_PATTERNS, sentence)) continue;
      if (/revision|change|edit|correction|iteration|round/i.test(m[0]) && ROUNDS_AGREED_RE.test(text.slice(end))) continue;
      const quote = m[0].replace(/\s+/g, " ");
      if (!found.some((f) => f.quote.toLowerCase() === quote.toLowerCase())) found.push({ quote, kind, advice, at: m.index });
    }
  }
  return found.sort((a, b) => a.at - b.at).map(({ quote, kind, advice }) => ({ quote, kind, advice }));
}
