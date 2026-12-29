import { possibleNegation } from "./speechReview";
// Paste -> masking -> (one model call) -> checker -> Missing -> templates.
// Everything here is plain code with no network access, so it runs the same
// on the server and in the browser (for the stored samples).

import type { AnalyzeResponse } from "./contracts";
import { checkProposals, type CheckResult } from "./checker";
import { hasHindi, hinglish, readHindi } from "./hindi";
import { escapeRegExp, mask, toOriginalRange, unmaskString, type Masked } from "./mask";
import { missingFields } from "./missing";
import type { Proposal } from "./schema";
import { buildQuestions } from "./templates";
import { BUILDER_NAMES, defaultClient, parseThread, withoutNotices, type ParsedThread } from "./threads";

export type Prepared = {
  original: string;
  masked: Masked;
  thread: ParsedThread;
  clientName: string | null;
};

export function prepare(text: string, requestedClient?: string | null): Prepared {
  // The chat is split first: a notice still stands between a question and a later "ok".
  const original = withoutNotices(text), thread = parseThread(text);
  if (original !== text) for (const m of thread.messages) m.text = original.slice(m.start, m.end);
  const clientName = thread.isThread
    ? requestedClient && thread.speakers.includes(requestedClient)
      ? requestedClient
      : defaultClient(thread.speakers)
    : null;
  const names = thread.speakers.filter((s) => !BUILDER_NAMES.has(s.toLowerCase()));
  return { original, masked: mask(original, names), thread, clientName };
}

// The checker reads Hindi script as Hinglish. Everything it returns is then put
// back on the client's own words.
function check(prep: Prepared, proposals: Proposal[]): CheckResult {
  if (!hasHindi(prep.original)) return checkProposals(proposals, prep);
  const { original, masked } = prep;
  const read = readHindi(original);
  // The AI's label and the client's words can differ: "website" for "वेब साइट".
  const labels = new Map<string, string>(), quotes = new Map<string, string>();
  const convert = (s: string, seen: Map<string, string>) => {
    const own = unmaskString(masked, s);
    const out = hinglish(own);
    if (out !== own) seen.set(out.trim(), own.trim());
    return out;
  };
  const inner = {
    ...prep,
    byEar: true,
    original: read.text,
    masked: mask(""),
    thread: {
      ...prep.thread,
      messages: prep.thread.messages.map((m) => {
        const [lineStart, start, end] = [m.lineStart, m.start, m.end].map(read.fromSource);
        return { ...m, lineStart, start, end, text: read.text.slice(start, end) };
      }),
    },
  };
  // Nothing leaves this function, so the private words need no second mask.
  inner.masked = { ...inner.masked, original: read.text, masked: read.text,
    segments: [{ type: "copy", maskStart: 0, maskEnd: read.text.length, origStart: 0, origEnd: read.text.length }] };
  const checked = checkProposals(proposals.map((p) => {
    const at = p.at === undefined ? null : toOriginalRange(masked, p.at, p.at + 1);
    return {
      ...p, value: convert(p.value, labels), quote: convert(p.quote, quotes), note: unmaskString(masked, p.note),
      supersedes: p.supersedes.map((s) => ({ value: convert(s.value, labels), quote: convert(s.quote, quotes) })),
      ...(at ? { at: read.fromSource(at.start) } : {}),
    };
  }), inner);

  const own = (s: string, seen: Map<string, string>) => seen.get(s.trim()) ?? s;
  const place = <T extends { value: string; quote: string; sourceStart: number; sourceEnd: number }>(x: T): T => {
    const at = read.toSource(x.sourceStart, x.sourceEnd);
    return { ...x, value: own(x.value, labels), sourceStart: at.start, sourceEnd: at.end, quote: original.slice(at.start, at.end) };
  };
  const cite = (reason: string, near = 0) => [...labels].reduce((out, [read, own]) =>
    /^\d+$/.test(read) ? out : out.replace(new RegExp(`(?<![“\\p{L}])${escapeRegExp(read)}(?![\\p{L}”])`, "gu"), () => own), reason).replace(/“([^”]+)”/g, (whole, said: string) => {
    const label = labels.get(said) ?? quotes.get(said);
    if (label) return `“${label}”`;
    const i = [read.text.indexOf(said, Math.max(0, near - said.length)), read.text.indexOf(said)].find((n) => n >= 0);
    if (i === undefined) return whole;
    const at = read.toSource(i, i + said.length);
    return `“${original.slice(at.start, at.end)}”`;
  });
  return {
    ...checked,
    items: checked.items.map((i) => ({ ...place(i), history: i.history.map(place), reason: cite(i.reason, i.sourceStart) })),
    dropped: checked.dropped.map((d) => ({ ...d, value: own(d.value, labels), quote: own(d.quote, quotes), reason: cite(d.reason) })),
  };
}

export function buildAnalysis(
  prep: Prepared,
  proposals: Proposal[],
  source: AnalyzeResponse["source"],
  rejected: Array<{ field: string; value: string; quote: string; proposedStatus: string }> = [],
): AnalyzeResponse {
  const checked = check(prep, proposals);
  const { items, requestType } = checked;
  for (const item of items) {
    if (item.status !== "Confirmed" || !["feature","platform","deliverable"].includes(item.field)) continue;
    const at = item.quote.toLowerCase().indexOf(item.value.toLowerCase());
    const end = at < 0 ? item.sourceEnd : item.sourceStart + at + item.value.length;
    const following = prep.original.slice(end, end+50);
    const word = possibleNegation(following);
    if (!word || !following.trimStart().startsWith(word)) continue;
    item.status = "Unclear";
    item.qualifier = "tentative";
    item.rulesApplied.push("possible-negation");
    item.reason = `Unclear: “${word}” may contain a negative. Check the client's wording.`;
  }
  const dropped = [
    ...checked.dropped,
    ...rejected.map((r) => ({
      field: r.field,
      value: unmaskString(prep.masked, r.value),
      quote: unmaskString(prep.masked, r.quote),
      proposedStatus: r.proposedStatus,
      reason: `The AI used a field BriefReady doesn't have (“${r.field}”), so it was thrown away.`,
      mislabelled: true,
    })),
  ];
  const missing = missingFields(items, requestType);
  const questions = requestType === "project" ? buildQuestions(items, missing) : [];
  return {
    items,
    missingFields: missing,
    questions,
    requestType,
    dropped,
    thread: {
      isThread: prep.thread.isThread,
      speakers: prep.thread.speakers,
      clientName: prep.clientName,
    },
    maskedText: prep.masked.masked,
    source,
  };
}

// The token the model sees for the client in a thread, e.g. "[PERSON_1]".
export function clientToken(prep: Prepared): string | null {
  if (!prep.clientName) return null;
  // An unsaved contact is a phone number, so look past PERSON tokens.
  const name = prep.clientName.toLowerCase();
  return Object.entries(prep.masked.tokens).find(([, value]) => value.toLowerCase() === name)?.[0] ?? prep.clientName;
}
