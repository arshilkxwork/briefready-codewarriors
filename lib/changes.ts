// Compares a saved version of the brief with a later client message.
// The message goes through the same checker as a first request, so a change is
// listed as decided only when the client's own words decide it.

import { withoutReceipt } from "./approval";
import { normalizeValue, replacementIn } from "./checker";
import type { AnalyzeResponse, Field, ReviewItem } from "./contracts";
import { scopeCoverage } from "./coverage";
import { hinglish } from "./hindi";
import { swapsIn } from "./swaps";
import { FIELD_LABELS, formatValue } from "./templates";
import { defaultClient, parseThread } from "./threads";

export type ScopeItem = Pick<ReviewItem, "field" | "value" | "quote" | "qualifier" | "polarity">;
// What the freelancer asked for the changes in one version, as the client read it.
export type Terms = { price: string; time: string };
export type Baseline = { version: number; savedAt: string; items: ScopeItem[]; open: ScopeItem[]; extras?: (Terms & { version: number })[] };

export type Added = { item: ScopeItem; near: string | null };
export type Changed = { before: ScopeItem; after: ScopeItem };
export type Dropped = { before: ScopeItem; quote: string };
export type Open = { item: ScopeItem; why: string; from: "new message" | "saved version" };
export type ScopeDiff = { added: Added[]; changed: Changed[]; dropped: Dropped[]; open: Open[]; same: ScopeItem[] };

const SINGLE: Field[] = ["pages", "deadline", "budget", "contentOwner", "definitionOfDone"];
// The same thing can be read as a feature once and a deliverable the next time.
const THINGS: Field[] = ["deliverable", "feature", "platform"];

// For our own suggestion the client's words are the "ok", not the suggestion.
const pick = ({ field, value, quote, qualifier, polarity, history }: ReviewItem): ScopeItem => ({
  field, value, qualifier, polarity, quote: history.find((h) => h.reason === "accepted")?.quote ?? quote,
});

export function scopeText(item: ScopeItem): string {
  return formatValue(item as ReviewItem);
}
export function scopeLine(item: ScopeItem): string {
  return `${item.polarity === "exclude" ? "Not included" : FIELD_LABELS[item.field]} · ${scopeText(item)}`;
}

// Null until the client has confirmed what is being built: there is nothing to compare with.
export function saveVersion(items: ReviewItem[], version = 1, now = new Date()): Baseline | null {
  const confirmed = items.filter((i) => i.status === "Confirmed");
  if (!confirmed.some((i) => i.field === "deliverable" && i.polarity === "include")) return null;
  return { version, savedAt: now.toISOString(), items: confirmed.map(pick), open: items.filter((i) => i.status === "Unclear").map(pick) };
}

// "Add a blog" alone has no project in it. One line of context tells the
// checker what the message is about; anything found in that line is ignored.
export function laterMessage(baseline: Baseline, message: string): { text: string; start: number; clientName: string | null } {
  const project = baseline.items.find((i) => i.field === "deliverable" && i.polarity === "include");
  const thread = parseThread(message);
  const clientName = thread.isThread ? defaultClient(thread.speakers) : null;
  const need = `Need ${/^(?:\d|an?\b|the\b)/i.test(project?.value ?? "") ? "" : "a "}${(project?.value ?? "website").replace(/\s+/g, " ")}.`;
  const prefix = clientName ? `${clientName}: ${need}\n` : `${need}\n\n`;
  return { text: prefix + withoutReceipt(message).trim(), start: prefix.length, clientName };
}

const words = (s: string) => new Set((s.toLowerCase().match(/[\p{L}\p{M}\p{N}]{3,}/gu) ?? [])
  .map((w) => w.replace(/(?:ing|s)$/, "")).filter((w) => !["online", "page", "app", "with", "and", "the", "for"].includes(w)));
const near = (a: string, b: string) => { const other = words(b); return [...words(a)].some((w) => other.has(w)); };
const key = (i: ScopeItem) => normalizeValue(i.field, i.value);
const LIMITS = ["below", "at_most", "above", "at_least", "approximate"];
const exact = (i: ScopeItem) => key(i) + (LIMITS.includes(i.qualifier) ? i.qualifier : "");
// "Keep login only for staff" keeps the login and still changes the work.
const NARROWED_RE = /\b(?:only|just|solely|exclusively)\s+(?:for|to|by|in|on|after|when|if)\b|\bfor\s+(?:[\w-]+\s+){1,4}only\b|\b(?:restrict|limit|confine)(?:ed|ing)?\b[^.!?\n]*\b(?:to|for)\b|\bonly\s+(?:the\s+|our\s+)?[\w-]+\s+(?:can|should|may|must|will|ko|ke\s+liye)\b|\b(?:sirf|bas|only)\s+(?:[\w-]+\s+){1,3}(?:ke\s+liye|ko|ke\s+paas)\b|\bnot\s+(?:for|to)\s+(?:the\s+|our\s+)?[\w-]+/i;
const comparable = (a: Field, b: Field) => a === b || (THINGS.includes(a) && THINGS.includes(b));

// The same bounded parser also explains the derived total after acceptance.
export function relativePageDelta(message: string): number | null {
  const words = ["zero","one","two","three","four","five","six","seven","eight","nine","ten"];
  const normalized = message.trim().toLowerCase().replace(/\b(?:one|two|three|four|five|six|seven|eight|nine|ten)\b/g, w => String(words.indexOf(w)));
  const m = /^(?:(?:please|we want|we need|i want|i need)\s+)?(?:(\d{1,3})\s+(more|extra|additional|fewer|less)\s+pages?|add\s+(\d{1,3})\s+(?:(?:more|extra|additional)\s+)?pages?|remove\s+(\d{1,3})\s+(?:(?:more|fewer|less)\s+)?pages?|(?:increase by|reduce by)\s+(\d{1,3})\s+pages?)\s*[.!]?$/i.exec(normalized);
  return m ? Number(m[1] ?? m[3] ?? m[4] ?? m[5]) * (/fewer|less|reduce by|remove/i.test(normalized) ? -1 : 1) : null;
}

export function compareScope(baseline: Baseline, result: AnalyzeResponse, text: string, start: number): ScopeDiff {
  const diff: ScopeDiff = { added: [], changed: [], dropped: [], open: [], same: [] };
  const settled = new Set<ScopeItem>();
  const add = (list: { item: ScopeItem }[], item: ScopeItem) => list.some((x) => key(x.item) === key(item) && comparable(x.item.field, item.field));

  const message = text.slice(start).trim();
  // Only combine a standalone page instruction with an independent
  // removal sentence. Keep hedges, competing counts and conditions open.
  const pair = /^([^.!?\n]+[.!])\s+((?:please )?(?:leave out|remove|drop) [a-z ,'-]+)[.!]?$/i.exec(message);
  const separate = pair && !/\b(?:pages?|if|until|unless|only|maybe|but|provided|when|assuming|subject|instead)\b/i.test(pair[2]);
  const instruction = separate ? pair[1] : message;
  const delta = relativePageDelta(instruction);
  if (delta !== null) {
    const before = baseline.items.filter(i => i.field === "pages" && i.polarity === "include");
    const base = before[0];
    const total = base && /^\d+$/.test(base.value) ? Number(base.value) + delta : 0;
    const exactBase = before.length === 1 && base.qualifier === "none" && !baseline.open.some(i => i.field === "pages");
    const item: ScopeItem = {field:"pages", value: String(total), quote:instruction, qualifier:"none", polarity:"include"};
    // Re-pasting the very message just used to calculate this count must
    // not apply the delta twice. A new request can specify the absolute total.
    if (exactBase && relativePageDelta(base.quote) === delta) {
      diff.open.push({item:{...item,value:"new total pages"},why:"This relative message already set the saved page total. For another change, confirm the new absolute count.",from:"new message"});
    } else if (exactBase && delta !== 0 && Number.isSafeInteger(total) && total > 0) diff.changed.push({before:base, after:item});
    else diff.open.push({item:{...item, value:message.replace(/[.!]$/, "")}, why:"Confirm the new total page count; the saved count is not an exact usable starting point.", from:"new message"});
    if (!separate) {
      for (const o of baseline.open) if (o.field !== "pages") diff.open.push({item:o, why:`not settled in version ${baseline.version}`, from:"saved version"});
      return diff;
    }
  }
  // A compound or hedged relative request is not an absolute page count.
  const relativePart = /\b(?:(?:\d{1,3}|one|two|three|four|five|six|seven|eight|nine|ten)\s+(?:more|extra|additional|fewer|less)\s+pages?|(?:add|increase by|reduce by|remove)\s+(?:\d{1,3}|one|two|three|four|five|six|seven|eight|nine|ten)\s+pages?)\b/i.exec(message);
  if (relativePart && delta === null) {
    diff.open.push({item:{field:"pages",value:"new total pages",quote:relativePart[0],qualifier:"none",polarity:"include"},why:"Confirm the total page count before changing the saved version.",from:"new message"});
  }
  // A relative date requires a calendar anchor; don't invent the new date.
  if (/\b(?:deadline|delivery date)\b[^.!?\n]{0,50}\b(?:moved|move|push|pushed|extend|extended)\b[^.!?\n]{0,45}\b(?:days?|weeks?|months?)\b/i.test(message)) {
    diff.open.push({item:{field:"deadline",value:"new delivery date",quote:message.slice(0,200),qualifier:"none",polarity:"include"},why:"Confirm the new calendar date; the message only gives a relative change.",from:"new message"});
  }
  const swaps = swapsIn(text).filter((s) => s.start >= start && s.says !== "refused");
  for (const found of result.items) {
    const item = pick(found);
    // One word proves little, so show the client's whole sentence.
    if (found.sourceStart >= start && item.quote === found.quote) {
      const whole = sentence(text, found, start);
      if (whole.length <= 200 && whole.includes(item.quote)) item.quote = whole;
    }
    if (found.sourceStart < start) {
      // The new message argues with the project itself: "No website, just an app".
      const known = baseline.items.find((b) => b.field === found.field && key(b) === key(item));
      if (known && known.field === "deliverable" && (found.status !== "Confirmed" || found.polarity === "exclude")) {
        diff.open.push({ item: known, why: "the new message may replace or drop this", from: "new message" });
      }
      continue;
    }
    if (item.field === "pages" && relativePart) continue;
    // "Add 2 more pages" is already listed as a page count to confirm.
    if (relativePart?.[0].toLowerCase().includes(item.value.toLowerCase())) continue;
    // "Swap the website for an app" changes the whole project, so it is always a question.
    if (item.field === "deliverable" && found.status === "Confirmed" && swaps.some((s) => found.sourceStart < s.end && found.sourceEnd > s.start)) {
      diff.open.push({ item, why: "it may replace the project in the saved version", from: "new message" });
      continue;
    }
    if (item.field === "deadline" && diff.open.some(o => o.item.field === "deadline" && o.item.value === "new delivery date")) continue;
    const match = baseline.items.find((b) => comparable(b.field, item.field) && key(b) === key(item));
    if (found.status === "Unclear") {
      diff.open.push({ item, why: found.reason.replace(/^Unclear:\s*/, ""), from: "new message" });
      continue;
    }
    for (const o of baseline.open) if (comparable(o.field, item.field) && (key(o) === key(item) || SINGLE.includes(item.field))) settled.add(o);

    if (item.polarity === "exclude") {
      // "Drop the pages to 3" isn't a refusal of three pages.
      if (SINGLE.includes(item.field)) {
        // "Not 5 pages, 8 pages": the 8 already says it.
        if (match && result.items.some((i) => i.field === item.field && i.polarity === "include" && i.status === "Confirmed")) continue;
        diff.open.push({ item: { ...item, polarity: "include", qualifier: "none" }, why: `check what this changes: “${item.quote}”`, from: "new message" });
        continue;
      }
      if (match?.polarity === "include") {
        // Several quotes can drop the same thing once.
        if (!diff.dropped.some((d) => d.before === match)) diff.dropped.push({ before: match, quote: item.quote });
      } else if (match) diff.same.push(item);
      else {
        const like = baseline.items.find((b) => b.polarity === "include" && comparable(b.field, item.field) && near(b.value, item.value));
        if (like) diff.open.push({ item, why: `is this the same as “${scopeText(like)}” in version ${baseline.version}?`, from: "new message" });
        else if (!add(diff.added, item)) diff.added.push({ item, near: null });
      }
      continue;
    }
    if (SINGLE.includes(item.field)) {
      const before = baseline.items.filter((b) => b.field === item.field && b.polarity === "include");
      if (before.some((b) => exact(b) === exact(item))) diff.same.push(item);
      // Two saved budgets (design and development) can't be matched to one new number.
      else if (before.length > 1) diff.open.push({ item, why: `version ${baseline.version} has more than one ${FIELD_LABELS[item.field].toLowerCase()}`, from: "new message" });
      else if (before.length === 1) diff.changed.push({ before: before[0], after: item });
      else diff.added.push({ item, near: null });
      continue;
    }
    // "Swap the login for Google sign-in": the checker kept login as this item's history.
    const given = found.history.filter((h) => h.reason === "superseded" && h.sourceStart >= start && THINGS.includes(item.field) && item.field !== "deliverable");
    const wanted = baseline.items.filter((b) => b !== match && b.polarity === "include" && b.field !== "deliverable" && comparable(b.field, item.field));
    const old = wanted.filter((b) => given.some((h) => normalizeValue(b.field, h.value) === key(b)) && !diff.dropped.some((d) => d.before === b));
    if (!old.length) for (const b of wanted.filter((w) => given.some((h) => near(w.value, h.value)))) {
      diff.open.push({ item: { ...b, quote: item.quote }, why: `“${item.quote}” may replace this`, from: "new message" });
    }
    if (old.length) {
      const [first, ...rest] = match ? [null, ...old] : old;
      for (const before of rest) if (before) diff.dropped.push({ before, quote: item.quote });
      if (first) { diff.changed.push({ before: first, after: item }); continue; }
    }
    if (match?.polarity === "exclude") diff.changed.push({ before: match, after: item });
    else if (match && NARROWED_RE.test(hinglish(item.quote))) diff.open.push({ item, why: `“${item.quote}” may limit who or what this is for. Confirm what changes`, from: "new message" });
    else if (match) diff.same.push(item);
    else if (item.field === "deliverable" && /\binstead\b/i.test(sentence(text, found, start))) {
      diff.open.push({ item, why: "it may replace the project in the saved version", from: "new message" });
    } else if (!add(diff.added, item)) {
      const like = baseline.items.find((b) => b.polarity === "include" && comparable(b.field, item.field) && near(b.value, item.value));
      diff.added.push({ item, near: like ? scopeText(like) : null });
    }
  }
  // An undecided replacement leaves the old item undecided too, even if only the new one was listed.
  for (const s of swaps) {
    const into = replacementIn(result.items, s);
    if (into?.status !== "Unclear" || into.speaker !== "client") continue;
    for (const b of baseline.items) {
      if (b.polarity !== "include" || b.field === "deliverable" || !THINGS.includes(b.field) || !s.out.some((o) => normalizeValue(b.field, o.text) === key(b))) continue;
      if (!diff.open.some((x) => comparable(x.item.field, b.field) && key(x.item) === key(b)) && !diff.dropped.some((d) => d.before === b) && !diff.same.some((x) => key(x) === key(b))) {
        diff.open.push({ item: { ...b, quote: s.text }, why: `“${s.text}” may replace this`, from: "new message" });
      }
    }
  }
  for (const o of baseline.open) {
    const again = diff.open.some((x) => comparable(x.item.field, o.field) && key(x.item) === key(o));
    if (!settled.has(o) && !again) diff.open.push({ item: o, why: `not settled in version ${baseline.version}`, from: "saved version" });
  }
  return diff;
}

function sentence(text: string, item: ReviewItem, start: number): string {
  const message = parseThread(text).messages.find((m) => m.start <= item.sourceStart && item.sourceStart < m.end);
  const from = Math.max(start, message?.start ?? 0, ...[..."\n.!?"].map((c) => text.lastIndexOf(c, item.sourceStart - 1) + 1));
  const to = text.slice(item.sourceEnd).search(/[.!?\n]/);
  return text.slice(from, to < 0 ? undefined : item.sourceEnd + to).trim();
}

// Words that only say what to do with an item, so on their own they can't hide a request.
const ACTIONS = new Set("add added also and actually but change swap replace switch from of jagah ki ke drop include instead it just keep make need now ok okay please remove skip so the then to too want we with karo kar do hata hatao aur bhi abhi ab".split(" "));

// Words in the new message that no item covers, so a missed request can be spotted.
export function unmatched(result: AnalyzeResponse, text: string, start: number): string[] {
  return scopeCoverage(text, result.items).gaps.filter((g) => g.start >= start).map((g) => text.slice(g.start, g.end).replace(/\s+/g, " "))
    .filter(g => relativePageDelta(g) === null && !/^(?:please )?leave out$/i.test(g))
    .filter((g) => (g.toLowerCase().match(/[\p{L}\p{M}\p{N}]+/gu) ?? []).some((w) => !ACTIONS.has(w)));
}

// A probable removal of an existing feature must be clarified before
// unrelated additions can commit both versions of that decision.
export function pendingRemoval(baseline: Baseline, diff: ScopeDiff): ScopeItem | undefined {
  return baseline.items.find(b => b.polarity === "include" && THINGS.includes(b.field)
    && !diff.dropped.some(d => d.before === b) && !diff.changed.some(c => c.before === b)
    && diff.open.some(o => o.from === "new message" && o.item.polarity === "exclude"
      && comparable(o.item.field, b.field) && (key(o.item) === key(b) || near(o.item.value, b.value))));
}

export function changeCount(diff: ScopeDiff): number {
  return diff.added.length + diff.changed.length + diff.dropped.length;
}

// What the freelancer pastes back. It asks; it never says the change is agreed.
// `spokenAt` gives the time a quote was said, if it came from a voice note.
export function changeOrderText(baseline: Baseline, diff: ScopeDiff, terms: Terms = { price: "", time: "" }, spokenAt?: (quote: string) => string | null): string {
  const out = [`Change request for version ${baseline.version} of the brief`, ""];
  let n = 0;
  const section = (title: string, lines: string[]) => {
    if (lines.length) out.push(title, ...lines.map((l) => `${++n}. ${l}`), "");
  };
  const said = (quote: string) => {
    const time = spokenAt?.(quote);
    return `(${time ? `your voice note, ${time}` : "you wrote"}: "${quote.replace(/\s+/g, " ").trim()}")`;
  };
  section("ADDED", diff.added.map((a) => `${scopeLine(a.item)} ${said(a.item.quote)}`));
  section("CHANGED", diff.changed.map((c) => `${scopeLine(c.before)} becomes ${scopeLine(c.after)} ${said(c.after.quote)}`));
  section("DROPPED", diff.dropped.map((d) => `${scopeLine(d.before)} ${said(d.quote)}`));
  section("STILL OPEN", diff.open.map((o) => `${scopeLine(o.item)}${o.from === "new message" ? ` ${said(o.item.quote)}` : ""}`));
  const asked = [terms.price && "price", terms.time && "time"].filter(Boolean).join(" and ");
  if (changeCount(diff) && asked) {
    out.push(...[terms.price && `Extra price for these changes: ${terms.price}`, terms.time && `Extra time: ${terms.time}`].filter(Boolean), "");
    out.push(`These changes aren't part of the agreed scope yet. Please confirm the numbered lines and the extra ${asked} before I start on them.`);
  } else out.push(changeCount(diff)
    ? "These changes aren't part of the agreed scope yet. Please confirm the numbered lines, and I'll tell you if the price or date changes."
    : "Nothing has changed in the agreed scope. Please settle the open lines above.");
  return out.join("\n");
}

// After the client agrees, the changes become the next version.
export function nextVersion(baseline: Baseline, diff: ScopeDiff, now = new Date(), terms: Terms = { price: "", time: "" }): Baseline {
  const gone = new Set([...diff.dropped.map((d) => d.before), ...diff.changed.map((c) => c.before)]);
  return {
    version: baseline.version + 1,
    savedAt: now.toISOString(),
    items: [
      ...baseline.items.filter((i) => !gone.has(i)),
      ...diff.dropped.map((d) => ({ ...d.before, polarity: "exclude" as const, qualifier: "excluded" as const, quote: d.quote })),
      ...diff.changed.map((c) => c.after),
      ...diff.added.map((a) => a.item),
    ],
    open: diff.open.map((o) => o.item),
    ...((terms.price || terms.time || baseline.extras) && {
      extras: [...(baseline.extras ?? []), ...(terms.price || terms.time ? [{ version: baseline.version + 1, ...terms }] : [])],
    }),
  };
}
