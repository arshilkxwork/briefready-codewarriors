// Requests that carry no "need" or "add" of their own, so a reader or the AI can
// pass over them: "Hindi and English both", "a page for each of our 4 doctors".

const LANGUAGE = String.raw`(?:Hindi|English|Marathi|Gujarati|Punjabi|Bengali|Bangla|Tamil|Telugu|Kannada|Malayalam|Odia|Urdu|Arabic|French|German|Spanish)`;
export const LANGUAGES = String.raw`${LANGUAGE}(?:\s*(?:,|/|&|\+|\band\b|\baur\b)\s*(?:in\s+)?${LANGUAGE})+(?:\s+(?:versions?|languages?))?|(?:bi|tri|multi)lingual(?!\s+support)`;
const PER_ITEM = String.raw`(?:page\s+(?:for\s+(?:each|every)(?:\s+(?:one\s+)?of\s+(?:our|my|the))?|per)\s+(?:\d+\s+)?(?!(?:day|week|month|year|hour|visit|second)s?\b)[a-z]+|(?:har|every|each)\s+(?:ek\s+)?[a-z]+\s+(?:ka|ki|ke\s+liye)\s+(?:(?:ek|alag|apna|separate)\s+)*page)`;
export const PAGE_PER_ITEM = String.raw`(?:(?:separate|individual|dedicated|own)\s+)?${PER_ITEM}`;

const PER_ITEM_RE = new RegExp(String.raw`\b${PER_ITEM}\b`, "i");
// "A page for each of our 4 doctors" doesn't say how many pages the site has.
export const countsPerItem = (quote: string) => PER_ITEM_RE.test(quote) && !/\b\d+\s*[- ]?pages\b/i.test(quote);

// The AI may call "Hindi and English both" bilingual, or "a page for each of our 4
// doctors" 4 pages. Keep the client's words and the AI's status. The page total
// stays a separate question, because the client never gave one.
export function inClientWords<T extends { field: string; value: string; quote: string }>(p: T, all: T[]): T[] {
  const languages = new RegExp(String.raw`\b(?:${LANGUAGES})\b`, "i").exec(p.quote)?.[0];
  if (p.field === "feature" && languages && /^(?:(?:bi|tri|multi)lingual|(?:both|two|multiple|dual)[\s-]languages?|languages?)(?:\s+(?:support|website|site|content|versions?))?$/i.test(p.value.trim())) {
    return [{ ...p, value: languages }];
  }
  const each = p.field === "pages" && countsPerItem(p.quote) && !all.some((o) => o.field === "feature" && countsPerItem(o.quote))
    ? new RegExp(String.raw`\b${PAGE_PER_ITEM}\b`, "i").exec(p.quote)?.[0] : null;
  return each ? [p, { ...p, field: "feature", value: each, quote: each }] : [p];
}

const PEOPLE_RE = /\b(?:speaks?|speaking|talk|call|reply|write|chat|understand|know|knows|fluent|comfortable|explain|bolt[aei]|baat)\b/i;
// "We speak Hindi and English" is about the client.
export const spokenLanguages = (before: string, value: string, after: string) =>
  new RegExp(`^(?:${LANGUAGES})$`, "i").test(value) && PEOPLE_RE.test(before + after);
