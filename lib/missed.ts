// What the brief may be missing. The AI skips a request now and then, and local
// patterns don't know every kind of page or file. Nothing here changes an item: the
// screen lists these so the freelancer can ask before giving a price.

import { mislabelledQuotes } from "./blocked";
import type { AnalyzeResponse, ReviewItem } from "./contracts";
import { paymentTerms } from "./costly";
import { scopeCoverage } from "./coverage";
import { hinglish } from "./hindi";
import { asksForWork, localAnalysis, missedRequests } from "./local";
import { sameThing } from "./skipped";
import { parseThread } from "./threads";
import { BACKGROUND_PATTERNS, OTHER_PRICE_PATTERNS, firstMatch } from "./triggers";

const COUNTED = String.raw`\d+\s+(?:[a-z-]+\s+){0,2}?(?:options?|concepts?|rounds?|revisions?|variations?|products?|items?|photos?|images?|illustrations?|icons?|posts?|reels?|videos?|screens?|sections?|templates?|designs?|mockups?|languages?)`;
const NAMED = String.raw`(?:[a-z-]+\s+){0,2}(?!(?:a|an|the|per|each|every)\s)[a-z-]+\s+(?:page|form|section|button|calculator|slider|pop-?up|animation|integration|panel|portal|newsletter|mockups?|guidelines|files?|training|SEO|ads|captions?)`;
const WORK_RE = new RegExp(String.raw`\b(?:${COUNTED}|${NAMED})\b`, "i");
// "We have 40 products" and "see our Facebook page" describe the client.
const ABOUT_CLIENT_RE = /\b(?:(?:i|we)\s+(?:already\s+)?(?:have|has|had|sell|sold|run|own|make|got|saw|found|like|love)|(?:my|our|your|their|his|her)\s+(?:[\w-]+\s+){0,2}(?:page|site|profile|portal)|(?:see|check|visit|like|from|on)\s+(?:my|our|your|the|this)\b|followers|years?|ago|already|last|previous|old|existing|current)\b/i;
// "The gym across the road has a member app."
const THEIRS_RE = /\b(?:has|have|had|uses?)\s+(?:an?|their|its)\s+(?:[\w-]+\s+){0,2}$/i;
const ASKS_RE = /\b(?:need|want|should|must|chahiye|require)\b/i;

// "It should be fast" and "you must reply" name nothing to build.
const NAMES_WORK_RE = /^(?!\s*(?:(?:and|but|so|also)\s+)?(?:it|this|that|they|you|not|(?:please\s+)?(?:add|include)\s+(?:both|all)|please\s+(?:call|reply|send|let)|let|everything|sab|call|reply)\b)/i;

type Found = { start: number; text: string };

export function mayHaveMissed(text: string, result: AnalyzeResponse): string[] {
  const { items, thread: { clientName } } = result;
  const thread = parseThread(text);
  const byClient = (at: number) => !thread.isThread || !clientName
    || thread.messages.some((m) => m.name === clientName && m.start <= at && at < m.end);
  const found: Found[] = missedRequests(text, items, clientName).map((s) => ({ start: text.indexOf(s), text: s }));

  // The local patterns read it, and the AI didn't list it.
  const spans = items.flatMap((i) => [i, ...i.history]);
  const single = (i: ReviewItem) => !["deliverable", "feature", "platform"].includes(i.field);
  for (const i of localAnalysis(text, clientName).items) {
    if (i.rulesApplied.includes("background") || i.field === "style") continue;
    if (spans.some((s) => s.sourceStart < i.sourceEnd && s.sourceEnd > i.sourceStart)) continue;
    // "Portfolio site" is one thing, even if the AI quoted only "site".
    if (i.field === "deliverable" && spans.some((s) => /^[ -]*$/.test(text.slice(Math.min(s.sourceEnd, i.sourceEnd), Math.max(s.sourceStart, i.sourceStart))))) continue;
    const before = text.slice(0, i.sourceStart).split(/[.!?;\n]/).pop() ?? "";
    if (THEIRS_RE.test(before) && !ASKS_RE.test(before)) continue;
    if (items.some((o) => sameThing(i, o)) || (single(i) && items.some((o) => o.field === i.field))) continue;
    found.push({ start: i.sourceStart, text: i.polarity === "exclude" ? `no ${i.value}` : i.quote });
  }

  // "Free returns page." and "2 rounds of changes max" carry no "need" or "add".
  const gaps = scopeCoverage(text, items).gaps;
  const words = (s: string): string[] => hinglish(s).toLowerCase().match(/[\p{L}\p{N}]{3,}/gu) ?? [];
  const named = items.map((i) => words(i.value)).filter((w) => w.length > 0);
  const paid = paymentTerms(text, clientName);
  for (const m of text.matchAll(/[^.!?;,।\n]+/g)) {
    const line = text.slice(text.lastIndexOf("\n", m.index - 1) + 1, m.index);
    if (/^\s*[QA]:/.test(line + m[0]) || !byClient(m.index + m[0].length - 1)) continue;
    // "Donation page zaroori hai, 80G receipt milni chahiye": the first half is covered.
    const from = Math.max(m.index + m[0].search(/\S/), ...thread.messages.filter((x) => x.lineStart <= m.index + m[0].length - 1).map((x) => x.start).slice(-1));
    const said = text.slice(from, m.index + m[0].length).trim();
    const has = words(said);
    if (said.split(/\s+/).length >= 3 && !spans.some((s) => s.sourceStart < m.index + m[0].length && s.sourceEnd > from) && NAMES_WORK_RE.test(hinglish(said))
      && !named.some((w) => w.every((x) => has.includes(x)))
      && asksForWork(hinglish(said)) && !ABOUT_CLIENT_RE.test(hinglish(said)) && !paid.some((t) => t.includes(said))) {
      found.push({ start: from, text: said.replace(/^(?:and|aur|plus|but|lekin)\s+/i, "") });
      continue;
    }
    for (const part of m[0].matchAll(/(?:(?!\s(?:and|aur|plus|but|lekin)\s).)+/gi)) {
      const work = WORK_RE.exec(part[0]);
      if (!work || paid.some((t) => t.includes(part[0].trim()))) continue;
      const end = m.index + part.index + work.index + work[0].length;
      if (!gaps.some((g) => g.start < end && g.end >= end)) continue;
      // "Booking form" is covered once "booking" is in the brief.
      const [last] = /\S+\s+\S+$/.exec(text.slice(0, end)) ?? [""];
      if (spans.some((s) => s.sourceEnd > end - last.length && s.sourceStart < end && s.sourceEnd <= end)) continue;
      const read = hinglish(m[0]);
      if (ABOUT_CLIENT_RE.test(read) || firstMatch(BACKGROUND_PATTERNS, read) || firstMatch(OTHER_PRICE_PATTERNS, read)) continue;
      const start = m.index + part.index;
      found.push({ start: start + part[0].search(/\S/), text: part[0].replace(/^\s*(?:and|aur|plus|but|lekin)\s+/i, "").trim() });
    }
  }

  const told = mislabelledQuotes(result);
  const out: Found[] = [];
  for (const f of found.sort((a, b) => a.start - b.start || b.text.length - a.text.length)) {
    const same = (a: string, b: string) => a.toLowerCase().includes(b.toLowerCase());
    if (told.some((t) => same(f.text, t)) || out.some((o) => same(o.text, f.text))) continue;
    out.push(f);
  }
  return out.map((f) => f.text.replace(/\s+/g, " ").replace(/[.।]+$/, ""));
}
