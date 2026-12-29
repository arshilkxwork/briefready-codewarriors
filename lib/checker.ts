import { featureContext } from "./featureContext";
import { listCondition } from "./rejection";
import { codeBeside, currencyIn, isForeign } from "./currency";
// The checker. The model proposes items; this code verifies each one against
// the original request and may LOWER a status (Confirmed -> Unclear) or throw
// an item away. It never raises a status.

import type { DroppedProposal, Field, HistoryEntry, Qualifier, ReviewItem, Speaker, Status } from "./contracts";
import { conditionalAmounts } from "./conditional";
import { firmAfter, limitIn, limitLabels, precisionContext, TAX_INCLUDED_RE, TAX_ON_TOP_RE, withLimit, withoutCoin } from "./precision";
import { describesSomethingElse, isPaymentSchedule, namesOccasion } from "./aside";
import { isServiceTerm, mislabelledService } from "./costly";
import { countsPerItem, inClientWords } from "./named";
import { listRuling } from "./lists";
import { outdatedScope, ownAdvice, pastProject, revisedLater, uncommittedScope, withdrawalAfter } from "./past";
import { clientWording } from "./sameWords";
import { swapsIn, type Swap } from "./swaps";
import { disputed, undecided } from "./undecided";
import { fixAt, numberFixes } from "./numberFix";
import { hinglish, soundsAlike } from "./hindi";
import type { Proposal } from "./schema";
import { locateInMasked, toOriginalRange, unmaskString, type Masked } from "./mask";
import { findAcceptance, messageAt, speakerRole, type ParsedThread, type ThreadMessage } from "./threads";
import {
  APPROXIMATE_PATTERNS,
  ATTRIBUTED_PATTERNS,
  BACKGROUND_PATTERNS,
  CONCRETE_DATE_RE,
  CONDITION_BEFORE_RE,
  CORRECTION_PATTERNS,
  DIRECT_REQUEST_RE,
  EARLIER_ONE_RE,
  INJECTION_PATTERNS,
  OTHER_PRICE_PATTERNS,
  QUESTION_PATTERNS,
  START_DATE_RE,
  TENTATIVE_PATTERNS,
  VAGUE_PATTERNS,
  BARE_ORDER_RE,
  couldGoEitherWay,
  dropOrder,
  exclusionAround,
  followsExcludedList,
  surelyExcluded,
  quantityPrefix,
  quantitySuffix,
  quantityAfterList,
  requestAfterList,
  hasDigit,
  type Trigger,
} from "./triggers";

export type CheckContext = {
  original: string;
  masked: Masked;
  thread: ParsedThread;
  clientName: string | null;
  // The text is a reading of Hindi script, so English words in it are spelled by ear.
  byEar?: boolean;
};

export type CheckResult = {
  items: ReviewItem[];
  dropped: DroppedProposal[];
  requestType: "project" | "no-clear-deliverable";
};

// "Redesign our existing website" is the job itself, not background.
const ASKS_FOR_RE = /\b(?:need|want|build|make|create|design|looking for|chahiye|banan[ai]|banwan[ai])\b/i;
const REWORK_RE = /\b(?:re-?(?:design|build|do|make|vamp|write|fresh)|update|upgrade|improve|fix|replace|convert|migrate)\b/i;

// "At most 50k" for "under 50k" has the right direction but the wrong edge.
// The client's own word settles it, so code corrects the edge.
const UPPER = ["at_most", "below"];
const LOWER = ["at_least", "above"];
const sameDirection = (a: string, b: string) =>
  (UPPER.includes(a) && UPPER.includes(b)) || (LOWER.includes(a) && LOWER.includes(b));

const YES_RE = /\b(?:yes|yeah|yep|yup|ha+n|ji|sure|ok(?:ay)?|please|include|want|need|both|chahiye|chalega|the+k|(?:kar|bana|daal)\s+do|go\s+ahead|of\s+course|definitely)\b/i;

const SINGLE_VALUE_FIELDS: Field[] = ["pages", "deadline", "budget"];

// ---------------------------------------------------------------- helpers

type Hit = { label: string; text: string };

function match(list: Trigger[], text: string): Hit | null {
  for (const t of list) {
    const m = t.re.exec(text);
    if (m) return { label: t.label, text: m[0] };
  }
  return null;
}

function q(s: string): string {
  return `“${s.trim()}”`;
}

const NUMBER_WORDS: Record<string, number> = {
  one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10,
  eleven: 11, twelve: 12, fifteen: 15, twenty: 20, ek: 1, teen: 3, char: 4, chaar: 4,
  paanch: 5, panch: 5, chhe: 6, saat: 7, aath: 8, nau: 9, das: 10, single: 1,
};

// Every number a piece of text mentions, including "20k", "1.5 lakh", "five".
export function numbersIn(text: string): number[] {
  const out: number[] = [];
  const t = hinglish(text).toLowerCase();
  for (const m of t.matchAll(/(\d+(?:[.,]\d+)*)\s*(k|thousand|haz+a+r|lakh|lac|l|cr|crore|st|nd|rd|th)?\b/g)) {
    const raw = m[1];
    const n = Number(raw.replace(/,(?=\d{2,3}\b)/g, "").replace(/,/g, ""));
    if (!Number.isFinite(n)) continue;
    out.push(n);
    const unit = m[2];
    if (unit === "k" || unit === "thousand" || unit?.startsWith("haz")) out.push(n * 1000);
    if (unit === "lakh" || unit === "lac" || unit === "l") out.push(n * 100000);
    if (unit === "cr" || unit === "crore") out.push(n * 10000000);
  }
  for (const m of t.matchAll(/\b([a-z]+)\b/g)) {
    if (Object.hasOwn(NUMBER_WORDS, m[1])) out.push(NUMBER_WORDS[m[1]]);
  }
  // "do pages" (Hinglish two) only counts next to a page word, since "do" is also a verb.
  if (/\bdo\s+(?:page|pages|screen|screens|section|sections)\b/.test(t)) out.push(2);
  return out;
}

function valueNumbers(value: string): number[] {
  const out: number[] = [];
  for (const m of value.matchAll(/\d+(?:[.,]\d+)*/g)) {
    const n = Number(m[0].replace(/,/g, ""));
    if (Number.isFinite(n)) out.push(n);
  }
  return out;
}

const RANGE_RE = /\d[\d,.]*\s*\p{L}{0,8}\s*(?:[-–—]|\b(?:to|se|or|ya|and|aur|till|tak|through)\b)\s*\D{0,4}\d|\b(?:one|two|three|four|five|six|seven|eight|nine|ten|ek|do|teen|cha+r|pa+nch|chhe|saat|aath|nau|das)\s*(?:pages?\s*)?(?:[-–—]|\b(?:to|se|or|ya|and|aur)\b|\s)\s*(?:one|two|three|four|five|six|seven|eight|nine|ten|ek|do|teen|cha+r|pa+nch|chhe|saat|aath|nau|das)\b/iu;

// The AI can turn "five pages, no, I mean seven" into 5, or into "5-7". The last number counts.
function withLastNumber(p: Proposal): Proposal {
  const fix = numberFixes(p.field, p.quote).at(-1);
  if (!fix?.sure || p.polarity === "exclude") return p;
  const [last, first] = [numbersIn(fix.after.number), numbersIn(fix.before.number)];
  const has = valueNumbers(p.value).concat(numbersIn(p.value));
  if (![...first, ...last].some((n) => has.includes(n))) return p;
  return { ...p, value: p.field === "pages" ? String(last[0]) : fix.after.text, quote: fix.after.text,
    qualifier: p.qualifier === "tentative" ? "tentative" : "none",
    ...(p.at === undefined ? {} : { at: p.at + fix.after.start }),
    supersedes: [{ value: p.field === "pages" ? String(first[0]) : fix.before.text, quote: fix.before.text }] };
}

const STOP = new Set([
  "the", "and", "for", "with", "our", "your", "their", "that", "this", "from", "into", "need",
  "needs", "want", "wants", "chahiye", "hai", "hain", "mein", "liye", "ke", "ki", "ka", "bhi",
]);

function words(s: string): string[] {
  return s
    .toLowerCase()
    .split(/[^\p{L}\p{M}\p{N}]+/u)
    .filter((w) => w.length >= 3 && !STOP.has(w));
}

// Does the quote contain the value's words (allowing simple variants)?
function valueInQuote(value: string, quote: string): boolean {
  const vs = words(value);
  if (vs.length === 0) return true;
  const qs = words(quote);
  return vs.some((v) =>
    qs.some((w) => v.includes(w) || w.includes(v) || (v.length >= 4 && w.length >= 4 && v.slice(0, 4) === w.slice(0, 4))),
  );
}

// Every word is the client's, in the client's order, within one sentence.
function isStitched(text: string, quote: string): boolean {
  const parts = quote.toLowerCase().match(/[\p{L}\p{M}\p{N}]+/gu) ?? [];
  return parts.length >= 2 && text.toLowerCase().split(/[.!?\n]/).some((sentence) => {
    const all = sentence.match(/[\p{L}\p{M}\p{N}]+/gu) ?? [];
    let next = 0;
    for (const w of all) if (w === parts[next]) next++;
    return next === parts.length;
  });
}

export function normalizeValue(field: Field, value: string): string {
  const v = hinglish(value).toLowerCase().replace(/\s+/g, " ").trim();
  if (field === "pages") {
    const nums = valueNumbers(v);
    if (nums.length > 0) return nums.join("-");
  }
  if (field === "budget") {
    const nums = numbersIn(v).filter((n) => n >= 100);
    if (nums.length > 0) return String(Math.max(...nums));
  }
  return v.replace(/^(?:a|an|the)\s+/, "").replace(/[.!?]+$/, "");
}

// The clause around a quote: what the trigger words are checked against.
// It runs from the clause start to the quote, and a few words past the quote,
// stopping at the next "and"/"or" so a later item's "maybe" doesn't leak back.
function clauseAround(text: string, start: number, end: number, bounds: { start: number; end: number }) {
  const BREAK = /[.!?\n;,]|(?<!\b(?:anything|everything|all))\s(?:but|lekin|par|magar)\s/gi;
  let clauseStart = bounds.start;
  const before = text.slice(bounds.start, start);
  for (const m of before.matchAll(BREAK)) clauseStart = bounds.start + m.index! + m[0].length;

  // A quote that already ends its sentence ("No login.") has no words after it.
  if (/[.!?;\n]\s*$/.test(text.slice(start, end))) {
    return { pre: text.slice(clauseStart, start), post: "", full: text.slice(clauseStart, end) };
  }

  const afterText = text.slice(end, bounds.end);
  // "A blog but later" and "a blog would also be nice" are still about the blog.
  const stop = afterText.search(/[.!;,\n]|\s(?:(?:but|lekin|par)(?!\s+(?:later|not\s+now|baad\s+m\w+)\b)|magar|and|aur|or|also(?!\s+be\b)|plus)\s/i);
  const qmark = afterText.indexOf("?");
  let postEnd = stop === -1 ? afterText.length : stop;
  // Keep a question mark that closes this clause so the question rule can see it.
  if (qmark !== -1 && qmark <= postEnd + 1 && (stop === -1 || afterText[stop] !== "\n" || qmark < stop)) {
    postEnd = Math.max(postEnd, qmark + 1);
  }
  postEnd = Math.min(postEnd, 40);
  return {
    pre: text.slice(clauseStart, start),
    post: afterText.slice(0, postEnd),
    full: text.slice(clauseStart, end + postEnd),
  };
}

// --------------------------------------------------------------- checker

type Working = {
  item: ReviewItem;
  order: number;
  hasCorrectionMarker: Hit | null;
  context: string;
  component?: string;
};

export function checkProposals(proposed: Proposal[], ctx: CheckContext): CheckResult {
  const { original, masked, thread, clientName } = ctx;
  // Hosting and revisions belong with the scope. The status stays as proposed.
  const services = new Set<Proposal>();
  const proposals = proposed.flatMap((p): Proposal[] => {
    if (!mislabelledService(p.field, p.value, p.quote, masked.masked)) return inClientWords(p, proposed);
    const service: Proposal = { ...p, field: "feature" };
    services.add(service);
    return [service];
  });
  const dropped: DroppedProposal[] = [];
  const working: Working[] = [];
  const usedStarts = new Set<number>();

  proposals.map(withLastNumber).forEach((p, k) => {
    let value = unmaskString(masked, p.value).trim();
    const drop = (reason: string, mislabelled = false) =>
      dropped.push({
        field: p.field,
        value,
        quote: unmaskString(masked, p.quote),
        proposedStatus: p.proposedStatus,
        reason,
        ...(mislabelled ? { mislabelled } : {}),
      });

    if (!value) return drop("No value was given.");

    const injected = match(INJECTION_PATTERNS, p.quote) ?? match(INJECTION_PATTERNS, p.value);
    if (injected) return drop(`The quote is an instruction to the AI (${q(injected.text)}), not a requirement.`);

    // "Our current website has a chatbot. Build a new website without a chatbot":
    // a quote of just "website" means the new one, and "not wanted" means the second chatbot.
    const fits = (start: number, end: number) => {
      const r = toOriginalRange(masked, start, end);
      // Several proposals with the same quote already cover the mentions in order.
      if (!r || !["deliverable", "feature"].includes(p.field) || proposals.some((o) => o !== p && o.quote === p.quote)) return true;
      const m = thread.isThread ? messageAt(thread, r.start) : null;
      const c = clauseAround(original, r.start, r.end, m ? { start: m.start, end: m.end } : { start: 0, end: original.length });
      return p.polarity === "exclude"
        ? !!exclusionAround(c.pre.split(/\s(?:and|aur|or|plus|also|&)\s/i).pop() ?? "", original.slice(r.start, r.end), c.post)
          || !!dropOrder(original.slice(m?.start ?? 0, r.start), original.slice(r.end, m?.end ?? original.length))
        : !match(BACKGROUND_PATTERNS, c.full) && !EARLIER_ONE_RE.test(c.pre)
          // Next to hearsay, only the client's own "I need a website" counts.
          && (p.field !== "deliverable" || !match(ATTRIBUTED_PATTERNS, original)
            || (!match(ATTRIBUTED_PATTERNS, c.full) && ASKS_FOR_RE.test(c.full)));
    };
    let located = p.at === undefined ? locateInMasked(masked, p.quote, usedStarts, fits) : { start: p.at, end: p.at + p.quote.length };
    // "ऑनलाइन ऑर्डर चाहिए" can leave out words from the middle. The item keeps the
    // part the client did write, and the usual checks read the words around it.
    if (!located && isStitched(masked.masked, p.quote)) {
      located = locateInMasked(masked, p.value, usedStarts, fits);
      if (!located) return drop("The quote joins words from different places in the request.", true);
      const cut = /[\p{L}\p{M}\p{N}]/u;
      if (cut.test(masked.masked[located.start - 1] ?? "") || cut.test(masked.masked[located.end] ?? "")) return drop("The quote joins words from different places in the request.", true);
    }
    if (!located) return drop("The quote isn't in the request.");
    let range = toOriginalRange(masked, located.start, located.end);
    if (!range) return drop("The quote couldn't be mapped back to the request.");
    let quote = original.slice(range.start, range.end);

    // A narrow model quote can turn "no blog comments" into "no blog".
    if (p.field === "feature" && /^blog$/i.test(value)) {
      const compound = /^blog\s+comments?\b/i.exec(original.slice(range.start));
      if (compound && /^blog$/i.test(quote)) {
        value = quote = compound[0];
        range = { start: range.start, end: range.start + quote.length };
      } else if (/\bblog\s+comments?\b/i.test(quote) && !/\bblog\b(?!\s+comments?\b)/i.test(quote)) {
        value = "blog comments";
      }
    }

    // The text around the quote must not be an injection attempt either.
    const lineStart = original.lastIndexOf("\n", range.start - 1) + 1;
    const lineEndRaw = original.indexOf("\n", range.end);
    const line = original.slice(lineStart, lineEndRaw === -1 ? original.length : lineEndRaw);
    const lineInjection = match(INJECTION_PATTERNS, line);
    if (lineInjection) {
      const sentence = sentenceAround(original, range.start, range.end);
      if (match(INJECTION_PATTERNS, sentence)) {
        return drop(`The quote sits inside an instruction to the AI (${q(lineInjection.text)}).`);
      }
    }

    // A settled item quoted from the question we asked ("online ordering")
    // is checked against the client's answer to that question instead.
    if (p.proposedStatus === "Confirmed" && !questionForAnswer(original, range.start)) {
      const answer = answerToQuestionMentioning(original, quote);
      if (answer) {
        range = answer;
        quote = original.slice(answer.start, answer.end);
        located = null;
      }
    }

    // Threads: who said it?
    let msg: ThreadMessage | null = thread.isThread ? messageAt(thread, range.start) : null;

    // The model sometimes quotes the client's "haan chalega" instead of the
    // suggestion it accepts. Re-anchor the quote to the suggestion.
    if (
      thread.isThread &&
      msg &&
      msg.name === clientName &&
      !valueInQuote(value, quote) &&
      msg.index > 0
    ) {
      const prev = thread.messages[msg.index - 1];
      if (prev.name !== clientName && findAcceptance(thread, prev, clientName)?.index === msg.index) {
        const prevText = original.slice(prev.start, prev.end);
        const pos = findValueIn(prevText, value);
        if (pos) {
          range = { start: prev.start + pos.start, end: prev.start + pos.end };
          quote = original.slice(range.start, range.end);
          msg = prev;
          located = null;
        }
      }
    }

    // A launch exclusion and a future possibility can share the same AI
    // quote. Anchor a verified exclusion to the present launch, not phase two.
    const phaseLine = sentenceAround(original, range.start, range.end);
    const phaseStart = original.lastIndexOf(phaseLine, range.start);
    const escapedValue = value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    const phase = p.field === "feature" && escapedValue
      ? new RegExp(String.raw`\b(?:do not|don['’]t)\s+(?:include|add)\s+(?:the\s+)?${escapedValue}\s+(?:at launch|in phase (?:one|1))\s*,\s*(?:though|although|but)\s+(?:we|i)\s+(?:might|may|could)\s+add\s+(?:it|them)\s+in phase (?:two|2)\b`, "i").exec(phaseLine) : null;
    const phaseExclusion = phase && phaseStart >= 0 && range.start < phaseStart + phase.index + phase[0].length
      && range.end > phaseStart + phase.index;
    if (phaseExclusion && p.polarity === "exclude") {
      const primary = phase[0].split(",")[0].trimEnd();
      range = { start: phaseStart + phase.index, end: phaseStart + phase.index + primary.length };
      quote = original.slice(range.start, range.end);
    }
    // A shared quote can contain opposite decisions. Anchor each deliverable
    // to its own words before applying polarity and the ordinary status rules.
    const contrast = p.field === "deliverable" ? hinglishContrast(quote, value) : null;
    if (contrast) {
      const start = range.start + contrast.offset;
      quote = contrast.quote;
      range = { start, end: start + quote.length };
    }

    // "$500" out of "CAD $500" would read as US dollars.
    if (p.field === "budget") {
      const code = codeBeside(original, range.start, range.end);
      range = { start: range.start - code.before.length, end: range.end + code.after.length };
      quote = original.slice(range.start, range.end);
      const named = currencyIn(quote), valued = currencyIn(value);
      if (isForeign(named) && valued !== named && (!valued || valued === "$" || valued === "₹")) value = named + value;
    }

    // Local and AI readers may both quote just "booking". Only expand the
    // label when the original explicitly names a form at that exact span.
    if (p.field === "feature" && /^(?:online )?booking$/i.test(value)) {
      const index = quote.toLowerCase().indexOf(value.toLowerCase());
      if (index >= 0) {
        const end = range.start + index + value.length;
        const suffix = /^[ \t]+form\b/i.exec(original.slice(end));
        if (suffix) {
          value += " form";
          range = {start:range.start, end:Math.max(range.end, end + suffix[0].length)};
          quote = original.slice(range.start, range.end);
        }
      }
    }

    // Numbers in the value must appear in the quote.
    let vNums = valueNumbers(value);
    if (vNums.length > 0) {
      const qNums = numbersIn(quote);
      const missing = vNums.filter((n) => !qNums.includes(n));
      if (missing.length > 0) return drop(`The number ${missing.join(", ")} isn't in the quote ${q(quote)}.`);
    }

    // "5-7" has to be a range in the client's words, not two numbers from one sentence.
    const spread = ["pages", "budget", "deadline"].includes(p.field) && /^\D{0,4}(\d[\d,.]*)\s*\p{L}{0,8}\s*[-–—]\s*\D{0,4}(\d[\d,.]*)/u.exec(value);
    const looseRange = spread && !RANGE_RE.test(hinglish(quote));

    // An answer line ("A: No") is read together with the question above it.
    const answeredQuestion = questionForAnswer(original, range.start);

    if (["deliverable", "feature"].includes(p.field) && !valueInQuote(value, quote)) value = clientWording(value, quote) ?? value;

    // Words in the value must appear in the quote (or the question it answers) for these fields.
    if (
      ["deliverable", "feature", "platform", "style"].includes(p.field) &&
      !valueInQuote(value, quote) && !(ctx.byEar && soundsAlike(value, quote)) &&
      !(answeredQuestion && valueInQuote(value, answeredQuestion))
    ) {
      return drop(`${q(value)} isn't in the quoted words ${q(quote)}.`, true);
    }

    // "2.5L, 3L if it's really good": only the lower amount is agreed.
    const stepUp = p.field === "budget" && p.polarity === "include"
      ? conditionalAmounts(original).find((c) => c.low.start < range!.end && c.high.end > range!.start) : undefined;
    const holds = (part: { text: string }, numbers = vNums) => numbersIn(part.text).some((n) => numbers.includes(n));
    const narrowed = !!stepUp && holds(stepUp.high) && holds(stepUp.low);
    if (stepUp && narrowed) {
      value = stepUp.low.text;
      range = { start: stepUp.low.start, end: stepUp.low.end };
      quote = original.slice(range.start, range.end);
      vNums = valueNumbers(value);
      located = null;
    } else if (stepUp && holds(stepUp.high) && proposals.some((o) => o !== p && o.field === "budget" && holds(stepUp.low, valueNumbers(o.value)))) {
      return drop(`The client offers ${q(stepUp.high.text)} only ${q(stepUp.condition)}.`);
    }

    if (located) usedStarts.add(located.start);

    const bounds = msg ? { start: msg.start, end: msg.end } : { start: 0, end: original.length };
    const clause = clauseAround(original, range.start, range.end, bounds);
    const context = clause.full;
    // The quote may hold more than the item: "scrap login" for login.
    const named = Math.max(0, quote.toLowerCase().indexOf(value.toLowerCase()));
    const namedEnd = quote.toLowerCase().includes(value.toLowerCase()) ? range.start + named + value.length : range.end;
    const namedStart = namedEnd === range.end ? range.start : range.start + named;
    if (p.field === "feature" && isPaymentSchedule(original.slice(range.start - clause.pre.length, range.start + named), value, original.slice(namedEnd, range.end) + clause.post)) {
      return drop(`${q(quote)} says when the client pays, not what to build.`, true);
    }
    if (p.field === "deadline" && namesOccasion(original.slice(range.start - clause.pre.length, range.start + named), original.slice(range.start + named, namedEnd), original.slice(namedEnd, range.end) + clause.post)) {
      return drop(`${q(quote)} names an occasion, not when the work is due.`, true);
    }

    const speaker: Speaker = thread.isThread ? speakerRole(thread, msg?.name, clientName) : "client";

    const item: ReviewItem = {
      id: `${p.field}-${k + 1}`,
      field: p.field,
      value,
      quote,
      sourceStart: range.start,
      sourceEnd: range.end,
      qualifier: p.qualifier,
      polarity: p.polarity,
      speaker,
      history: [],
      proposedStatus: p.proposedStatus,
      status: p.proposedStatus,
      reason: "",
      rulesApplied: [],
    };

    const reasons: string[] = [];
    if (narrowed) item.qualifier = "none";
    if (stepUp) reasons.push(`${q(stepUp.high.text)} only ${q(stepUp.condition)}`);
    if (services.has(p)) {
      item.rulesApplied.push("service-term");
      reasons.push(`${q(value)} is something the price covers, so it is listed with the scope`);
    }
    const lower = (rule: string, reason: string, qualifier?: Qualifier) => {
      item.status = "Unclear";
      item.rulesApplied.push(rule);
      reasons.push(reason);
      if (qualifier) item.qualifier = qualifier;
    };

    // "2 20 Jan" can land on "Do you want an app?" when a client miscounts.
    if (answeredQuestion && ["deliverable", "feature", "platform"].includes(p.field) && p.polarity === "include"
      && !valueInQuote(value, quote) && !YES_RE.test(quote)) {
      lower("answer", `the answer ${q(quote)} doesn't say yes to this`);
    }

    if (stepUp && holds(stepUp.high)) {
      item.status = "Unclear";
      item.qualifier = "tentative";
      item.rulesApplied.push("tentative");
    }

    // Builder suggestions need the client's explicit "yes".
    let accepted: ThreadMessage | null = null;
    if (thread.isThread && speaker !== "client") {
      const subject = p.polarity === "include" && (p.field === "platform" || p.field === "feature")
        ? value : undefined;
      accepted = msg ? findAcceptance(thread, msg, clientName, subject) : null;
      if (accepted) {
        item.history.push({
          value: accepted.text,
          quote: accepted.text,
          sourceStart: accepted.start,
          sourceEnd: accepted.end,
          reason: "accepted",
        });
        reasons.push(`suggested by ${msg?.name ?? "someone else"}; the client replied ${q(accepted.text)}`);
      } else {
        lower(
          "speaker",
          `suggested by ${msg?.name ?? "someone other than the client"}; the client hasn't agreed`,
        );
      }
    }

    if (!accepted) {
      // A qualifier just after a comma still limits the preceding feature.
      // Do not apply "without login except for staff" to the site itself.
      const after = original.slice(range.end, bounds.end);
      const beforeComma = after.split(/[.!?;,\n]|\s(?:but|lekin)\s|\s(?:and|aur|or)\s+(?=(?:add|include|remove|delete|drop|keep|skip|avoid|need|want|build|create)\b)/i)[0];
      const conditionContext = clause.pre + quote + after
        .split(/[.!?;,\n]|\s(?:but|lekin|and|aur|or|plus)\s/i)[0];
      const commaException = /^,\s*((?:unless|until|except(?:\s+for)?)\s+[^.!?;,\n]{1,80})/i.exec(after.slice(beforeComma.length));
      const exception = /\b(?:unless|until|except(?:\s+for)?)\s+[^.!?;,\n]{1,80}/i.exec(conditionContext)
        ?? commaException;
      const exceptionText = exception ? (exception[1] ?? exception[0]).trim() : "";
      const timeBound = exception && /^until/i.test(exceptionText);
      const subjectAt = conditionContext.toLowerCase().lastIndexOf(value.toLowerCase());
      const namedException = exception && !exception[1] && /^except/i.test(exception[0]) && subjectAt > exception.index;
      const exceptionStart = exception
        ? (exception[1] ? range.end + beforeComma.length : range.start - clause.pre.length + exception.index)
        : 0;
      const exceptionEnd = exception ? exceptionStart + exception[0].trimEnd().length : 0;
      const trailingCondition = exception
        ? /^(?:\s*,\s*|\s+)((?:unless|until|except\s+if|if\b)\s+[^.!?;,\n]{1,80})/i.exec(original.slice(exceptionEnd, bounds.end))
        : null;
      const featureException = p.field === "deliverable"
        && !/\b(?:if|when|unless|until|where|phase\s*\d+)\b/i.test(exceptionText)
        && proposals.some((other) => {
          const name = other.value.trim();
          if (other.field !== "feature" || !name) return false;
          const escaped = name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
          return new RegExp(`^except(?:\\s+for)?\\s+(?:(?:the|an?)\\s+)?${escaped}(?![\\p{L}\\p{N}])`, "iu").test(exceptionText);
        });
      if (exception && (!timeBound || p.polarity === "exclude") && !namedException
        && !(p.field === "deliverable" && /\bwithout\b/i.test(context))) {
        if (featureException) {
          if (trailingCondition) {
            lower("tentative", "Check the condition " + q(trailingCondition[1].trim()), "tentative");
          }
        } else {
          // Keep the exception visible in the linked quote and client question.
          if (p.field === "feature" && exceptionStart >= range.end) {
            item.sourceEnd = exceptionEnd;
            item.quote = original.slice(item.sourceStart, item.sourceEnd);
          }
          lower("tentative", "Check the condition " + q(exceptionText), "tentative");
        }
      }
      const tentative = match(TENTATIVE_PATTERNS, context);
      if (tentative) lower("tentative", `${q(tentative.text)} (tentative)`, "tentative");
      const condition = tentative ? null
        : CONDITION_BEFORE_RE.exec(original.slice(bounds.start, range.start - clause.pre.length));
      // "If possible, I need a website" is politeness. "If we get funding" isn't.
      const conditional = condition && (p.field !== "deliverable" || /\b(?:budget|funding|funds|money)\b/i.test(condition[1]));
      if (conditional) lower("tentative", `${q(condition[1])} (a condition)`, "tentative");
      const open = tentative || conditional || p.polarity === "exclude" || !["deliverable", "feature", "platform", "pages", "budget", "deadline"].includes(p.field) ? null
        : undecided(original, namedStart, namedEnd, bounds, p.field === "deliverable" ? "project" : ["feature", "platform"].includes(p.field) && !/^\d/.test(value) ? "thing" : "quantity");
      const split = !open && ["feature", "platform"].includes(p.field) ? disputed(original, namedStart, namedEnd, bounds) : null;
      if (open || split) lower("tentative", `${q((open ?? split)!)} leaves this open`, "tentative");

      // A comma can continue the speaker's list. A new direct request resets it.
      const sentence = original.slice(bounds.start, range.start)
        .split(/[.!?;\n…]|\b(?:but|however|lekin)\b|,\s*(?=(?:i|we)\s+(?:want|need|approve|require)\b)/i).pop() ?? "";
      // "App chahiye, mera bhai bolta hai." names the speaker at the end.
      const saidBy = /^[^,.!?;\n]*,\s*([^,.!?;\n]*\b(?:hai|hain|h|says?|said|thinks?|bol[aei]|kaha))\s*(?:[.!?\n]|$)/i
        .exec(original.slice(range.end, bounds.end))?.[1];
      const attributed = match(ATTRIBUTED_PATTERNS, context)
        ?? (sentence.includes(",") ? match(ATTRIBUTED_PATTERNS, sentence) : null)
        ?? (saidBy ? match(ATTRIBUTED_PATTERNS, saidBy) : null);
      if (attributed) {
        lower("attributed", `${q(attributed.text)}: someone else's opinion, not the client's decision`, "attributed");
      }

      const question = match(QUESTION_PATTERNS, context);
      if (question) {
        if (["deliverable", "feature"].includes(p.field) && DIRECT_REQUEST_RE.test(context) && !/\b(?:or|ya|instead of|in (?:place|lieu) of|rather than)\b/i.test(context)) {
          item.rulesApplied.push("direct-request");
        } else {
          lower("question", "a question, not a decision", "question");
        }
      }
    }

    if (looseRange && valueNumbers(value).length > 1) lower("unsupported-range", `the client didn't give a range in ${q(quote)}`, "conflict");
    const numberFix = p.polarity === "include" ? fixAt(p.field, original, bounds, range) : { replaces: null, replaced: null };
    const revised = p.polarity === "include" ? withdrawalAfter(original.slice(namedEnd, bounds.end)) ?? revisedLater(original, range.start, range.end, p.field) ?? numberFix.replaced?.words ?? null : null;
    if (revised) lower("revised", `the client changed this afterwards (${q(revised)})`);
    if (!accepted && item.polarity === "include") {
      const before = original.slice(bounds.start, range.start + named);
      const after = original.slice(namedEnd, bounds.end);
      const cue = outdatedScope(before, p.field === "pages" ? after.replace(/^\s+pages?\b/i, "") : after)
        ?? (["feature", "deliverable", "platform"].includes(p.field) ? uncommittedScope(before, after) : undefined);
      if (cue) lower("uncommitted", `${q(cue)} does not confirm this work for the current brief`, "tentative");
    }
    const advice = ownAdvice(original, range.start);
    if (advice) lower("attributed", `${q(advice)}: your advice, not the client's decision`, "attributed");

    if (p.polarity !== "exclude" && /\b(?:either|or|ya)\b/i.test(context.replace(/\bor so\b/gi,"")) && !accepted) {
      lower("alternative", "Several options remain open", "question");
    }
    if (p.field === "deliverable" || p.field === "feature") {
      const reference = /\b(?:(?<!would )(?<!I )(?<!we )(?<!['’]d )like|similar to|same as)\s+[\w-]+|\b[\w-]+\s+(?:jaisa|jaisi)\b/i.exec(context);
      // "Features like login" lists scope. "Features like Swiggy" names a reference.
      const listed = /\b(?:features|things|pages)\s+$/i.test(context.slice(0, reference?.index)) && reference
        && proposals.some((o) => o.field === "feature" && o.quote.toLowerCase().startsWith(reference[0].replace(/^like\s+/i, "").toLowerCase()));
      if (reference && !listed) lower("scope-reference", q(reference[0]) + " names a reference but leaves the features open");
    }

    // Facts about an existing product, a competitor or someone else's price.
    if (item.polarity === "include" && !REWORK_RE.test(context)) {
      const past = pastProject(original, range.start, range.end, p.field === "budget");
      const background = match(BACKGROUND_PATTERNS, context)
        ?? (past ? { label: "past work", text: past } : null)
        ?? (p.field === "budget" ? match(OTHER_PRICE_PATTERNS, context) : null)
        ?? (p.field === "deliverable" ? match([{ re: EARLIER_ONE_RE, label: "the earlier one" }], clause.pre) : null);
      // Resolve only an adjacent, explicit replacement of the same object.
      const replacement = background && p.field === "deliverable" && /^(?:website|site|app)$/i.test(value)
        && /\b(?:my|our) (?:current|old|existing) (?:website|site|app)\b/i.test(context)
        && /^[ \t]+is on [\w.-]+[. …,;]+(?:i |we )?(?:need|want) a new one(?=[.!?,;]|$)/i.exec(original.slice(range.end,bounds.end));
      if (replacement) {
        item.sourceEnd += replacement[0].length;
        item.quote = original.slice(item.sourceStart, item.sourceEnd);
        reasons.push("The client explicitly asks for a new one");
      } else if (background) lower("background", `${q(background.text)} describes something else, not what this job needs`);
      const other = background ? null : describesSomethingElse(p.field, clause.pre, quote, clause.post, context,
        proposals.some((o) => o.field === "deliverable" && normalizeValue("deliverable", o.value) !== normalizeValue("deliverable", p.value)));
      if (other) lower("background", `${q(other.text)} ${other.reason}`);
    }
    // "Blog can wait, right?" "Yes": the client agreed to wait.
    if (accepted && msg && /\b(?:can\s+wait|later|hold\s+off|baad\s+m\w+)\b/i.test(context)) lower("tentative", "both sides agreed to leave this for later", "tentative");
    // "2. Change · Pages · 5" in a pasted client review isn't an approval.
    const verdict = /^\s*\d+\.\s*(Change|Not sure) · /.exec(line);
    if (/^\s*\d+\.\s*Approve · /.test(line) && original.includes("My scope review")) {
      item.rulesApplied.push("client-review");
      reasons.push("the client approved this in their review");
    }
    if (verdict) lower("client-change", `the client answered ${q(verdict[1])}`);

    // "Maximum 40 products" shown as just "products" would lose the client's limit.
    const counted = p.field === "feature" && !hasDigit(value) && limitIn(quote)
      ? new RegExp("\\d[\\d,]*\\s+" + value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "i").exec(quote) : null;
    if (counted) lower("lost-number", `Check the exact limit in ${q(quote)}`);

    // "30 products" is not a page count.
    const otherUnit = p.field === "pages"
      ? /\d\s+((?:products?|items?|images?|photos?|pictures?|users?|people|members?|days?|weeks?|months?|posts?|videos?|copies|orders?)\b)/i.exec(quote + clause.post) : null;
    if (otherUnit && !/\bpages?\b/i.test(quote)) lower("other-unit", `it counts ${otherUnit[1].toLowerCase()}, not pages`);

    if (p.field === "pages" && countsPerItem(quote)) lower("other-unit", "it asks for a page for each one, not a total");

    // "2000 each" is a rate, not the budget.
    const afterAmount = quote.replace(/^.*\d[\d,.]*\s*(?:k|thousand|haz+a+r|lakh|lac|l|cr|crore)?\b/i, "") + clause.post;
    const rate = p.field === "budget" ? /^\s*(?:each|per\s+\w+|\/\s*\w+|a\s+(?:month|page|day)|monthly)\b/i.exec(afterAmount) : null;
    if (rate) lower("rate", `${q(rate[0])} makes this a rate, not a total`);

    // The quote may hold the whole phrase, so look at everything before the date.
    const untilDate = clause.pre + quote.slice(0, Math.max(0, quote.search(/\d/)));
    if (p.field === "deadline" && START_DATE_RE.test(untilDate)) {
      lower("start-date", "it says when work starts, not when it is due");
    }

    // "before 10 Jan" is not "10 Jan": keep the word with the date.
    const dateWord = p.field === "deadline"
      ? /\b(before|after)\s+$/i.exec(clause.pre) ?? /\b(before|after)\s+(?=\d|(?:Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec))/i.exec(quote) ?? /^(before|after)\b/i.exec(quote) : null;
    if (dateWord && !/\b(?:before|after)\b/i.test(value)) {
      item.value = `${dateWord[1].toLowerCase()} ${value}`;
    }

    // Vague wording.
    if (BARE_ORDER_RE.test(value)) {
      lower("vague", `${q(value)} doesn't say what is needed`);
    } else if (p.field === "deadline" && !hasDigit(value) && !CONCRETE_DATE_RE.test(value)) {
      const vague = match(VAGUE_PATTERNS, value) ?? match(VAGUE_PATTERNS, quote);
      lower("vague", vague ? `${q(vague.text)} is not a date` : "no date given");
    } else if (p.field === "budget" && !hasDigit(value) && numbersIn(value).length === 0) {
      lower("vague", "no amount given");
    } else if (p.field === "pages" && !hasDigit(value)) {
      lower("vague", "no page count given");
    } else if (p.field === "style") {
      const vague = match(VAGUE_PATTERNS, value) ?? match(VAGUE_PATTERNS, quote);
      lower("vague", `${q(vague?.text ?? value)} can mean different things`);
    } else if (p.field === "definitionOfDone") {
      const vague = match(VAGUE_PATTERNS, value);
      if (vague) lower("vague", `${q(vague.text)} can't be checked`);
    } else if (words(value).length > 0 && words(value).every((w) => match(VAGUE_PATTERNS, w))) {
      lower("vague", `${q(value)} can mean different things`);
    }

    // Polarity must match the words. For polarity and precision the words
    // before the quote are cut at the last "and"/"or", so "No login and a
    // contact form" doesn't make the contact form look excluded.
    const nearPre = clause.pre.split(/\s(?:and|aur|or|plus|also|&)\s/i).pop() ?? "";
    const exclusionText = nearPre + quote + clause.post;
    const numeric = ["pages", "budget", "deadline"].includes(p.field)
      || (p.field === "feature" && /^\d/.test(value));
    const evidence = numeric && vNums.length === 1
      ? precisionContext(nearPre, quote, clause.post, vNums[0])
      : exclusionText;
    // The words that close a budget can follow "but" or a full stop.
    const amountEnd = range.start + Math.max(0, quote.toLowerCase().indexOf(value.toLowerCase())) + value.length;
    const firm = p.field === "budget" && item.polarity === "include" && vNums.length === 1 ? firmAfter(original.slice(Math.min(amountEnd, range.end), bounds.end)) : null;
    // In "20k advance, 10k final" the last word names a payment, not a limit.
    const instalment = firm && /\bfinal\b/i.test(firm.word) && /\b(?:advance|upfront|deposit|token|now|first|start(?:ing)?|half|milestone)\b/i.test(original.slice(bounds.start, range.start).split(/[.!?\n]/).pop() ?? "");
    const limit = (numeric ? limitIn(evidence) : null) ?? (instalment ? null : firm);
    // "We don't need more than 5 pages" sets a ceiling. It doesn't rule pages out.
    if (contrast?.excluded) {
      item.polarity = "exclude";
      item.rulesApplied.push("explicit-contrast");
      reasons.push("“nahi” rules out " + q(value));
    }
    // "COD abhi nahi" quoted whole says the same as "COD" followed by "abhi nahi".
    const valueAt = !numeric && item.polarity === "exclude" ? quote.toLowerCase().indexOf(value.toLowerCase()) : -1;
    const ownWords = valueAt < 0 ? null : exclusionAround(nearPre + quote.slice(0, valueAt), value, quote.slice(valueAt + value.length) + clause.post);
    const ruling = p.field === "feature" || p.field === "platform" || (p.field === "deliverable" && /:\s|\n/.test(original.slice(bounds.start, range.start)))
      ? listRuling(original.slice(bounds.start, bounds.end), range.start - bounds.start, range.end - bounds.start) : null;
    const list = item.polarity === "exclude" && followsExcludedList(original.slice(bounds.start, range.start))
      && !requestAfterList(original.slice(bounds.start, range.start), original.slice(range.end, bounds.end));
    const ordered = numeric ? null : dropOrder(original.slice(bounds.start, range.start + named), original.slice(namedEnd, bounds.end));
    // "Scrap login if it costs extra" leaves login open.
    const onlyIf = ordered && /^\s*(?:(?:is left )?out(?: of (?:this|the|our|my) [\w-]+)?\s*)?,?\s*((?:if|unless|until)\b[^.!?;,\n]*)/i.exec(original.slice(namedEnd, bounds.end));
    const condition = onlyIf?.[1] ?? (ordered ? listCondition(original.slice(namedEnd, bounds.end)) : undefined);
    const timeBoundRemoval = condition && /^until\b/i.test(condition) && item.polarity === "exclude";
    if (condition) {
      if (!timeBoundRemoval) item.polarity = "include";
      lower("tentative", `Check the condition ${q(condition.trim())}`, "tentative");
    }
    const exclusion = condition && !timeBoundRemoval ? null : list ? { text: "excluded list" } : contrast?.excluded ? { text: "nahi" } : limit?.negated ? null : ruling?.kind === "no" ? { text: ruling.text }
      : exclusionAround(numeric ? quantityPrefix(nearPre) : nearPre, quote, numeric ? quantitySuffix(clause.post) : clause.post) ?? ownWords ?? (ordered ? { text: ordered } : null);
    if (ruling?.kind === "later") lower("tentative", `listed under ${q(ruling.text)}`, "tentative");
    const before = original.slice(bounds.start, range.start).split(/[.!?\n]/).pop() ?? "";
    // "No COD, only UPI payments" stops the list at "only".
    if (item.polarity === "include" && !exclusion && !/^(?:only|just|sirf)\b/i.test(quote) && followsExcludedList(before)
      && !(numeric && quantityAfterList(before)) && !requestAfterList(before, original.slice(range.end, bounds.end))) {
      lower("excluded-list", "it follows a list of things the client doesn't want");
    }
    if (!numeric && couldGoEitherWay(clause.post)) {
      item.polarity = "include";
      lower("polarity", `${q(clause.post.trim())} can mean keep it or leave it out`);
    } else if (item.polarity === "include" && exclusion) {
      lower("polarity", `says ${q(exclusion.text)}, but was proposed as wanted`);
    } else if (item.polarity === "exclude" && !exclusion) {
      // "Maybe add login later" isn't a refusal. Ask about login, don't show "No login".
      item.polarity = "include";
      lower("polarity", "the client didn't clearly rule this out");
    } else if (item.polarity === "exclude" && !phaseExclusion && /^[^\n]{0,40}?[.!,]?\s*(?:please\s+)?add\s+(?:it|one|them)\b/i.test(original.slice(range.end, bounds.end))) {
      // "Our site has no contact form. Please add it."
      item.polarity = "include";
      lower("polarity", "it says this is missing today, then asks to add it");
    } else if (item.polarity === "exclude" && exclusion && item.qualifier === "none") {
      item.qualifier = "excluded";
    }

    // A delta is not the replacement budget. Ask for the new total, even
    // when the currency is explicit and the model confidently proposes it.
    if (p.field === "budget" && /\b(?:(?:increase|raise|reduce|lower|decrease|cut|bump|adjust)\s+(?:(?:the|our|my)\s+)?budget\s+by|budget\s+(?:increased|reduced|raised|lowered|decreased|went up|went down|up|down)\s+by)\s*(?:[₹$€£]|(?:INR|USD|EUR|GBP|Rs\.?)\s*)?\d/i.test(evidence)) {
      lower("relative-budget", "This is a change by an amount, not the agreed new total. Confirm the new budget.");
    }

    // Precision: keep "about 5" approximate.
    const approx = numeric ? match(APPROXIMATE_PATTERNS, evidence) : null;
    // "At least 4 but no more than 7": one item can't hold both limits.
    const second = limit && /^\s*(?:pages?\s*)?(?:but|and)\s+(?:(?:no|not)\s+(?:more|less)\s+than|at\s+(?:most|least)|max|under)\s+\S*\d/i
      .exec(original.slice(range.end, bounds.end));
    if (second) lower("mixed-limit", `${q(second[0])} adds a second limit`);
    if (limit && item.status === "Confirmed") {
      if (approx || (limitIn(value) && limitIn(value)?.kind !== limit.kind) || !(item.qualifier === "none" || item.qualifier === limit.kind || sameDirection(item.qualifier, limit.kind))) {
        lower("mixed-limit", "Check the exact limit in " + q(evidence));
      } else {
        if (item.qualifier !== limit.kind) item.rulesApplied.push("limit");
        item.qualifier = limit.kind;
        reasons.push(limitIn(value) ? "Keep the limit as written in " + q(value)
          : q(limit.word) + " means " + withLimit(p.field, limit.kind, value));
        if (p.field === "budget" && limit.kind === "below") reasons.push(`a price of exactly ${value.replace(/^(?:under|below|less than)\s+|\s+se\s+kam$/i, "")} would be over it`);
      }
    } else if (!limit && p.field === "deadline" && sameDirection(item.qualifier, "below") && /\b(?:by|before|till|until|tak|se\s+pehle)\b/i.test(evidence)) {
      // "Before 1 Feb" already says it.
      item.qualifier = "none";
    } else if (!limit && item.qualifier in limitLabels) {
      lower("unsupported-limit", "The proposed limit has no supporting words");
      item.qualifier = "none";
    }
    // The label has to match the client's words, even on an Unclear item:
    // never "at most" beside "At least 10 pages".
    if (limit && item.qualifier in limitLabels && !sameDirection(item.qualifier, limit.kind)) {
      reasons.push(`the AI read ${limitLabels[item.qualifier as keyof typeof limitLabels]}, the client wrote ${q(limit.word)}`);
      item.qualifier = limit.kind;
    }
    const wrong = limit && limitIn(item.value);
    if (limit && wrong && !sameDirection(wrong.kind, limit.kind)) {
      item.value = item.value.replace(wrong.word, "").replace(/\s+/g, " ").trim() || item.value;
      if (item.qualifier === "none") item.qualifier = limit.kind;
    }
    if (p.field === "deadline" && vNums.length &&
      /\b(?:days?|weeks?|months?|din|hafte)\b/i.test(evidence) &&
      !/\b(?:days?|weeks?|months?|din|hafte)\b/i.test(value)) {
      lower("duration-unit", "The duration needs its unit");
    }
    if (p.field === "budget" && item.status === "Confirmed" && vNums.length) {
      const currency = currencyIn(withoutCoin(evidence));
      if (Math.max(...numbersIn(evidence)) !== Math.max(...numbersIn(value)) ||
          currency === "mixed" || currency !== currencyIn(value)) {
        lower("amount-unit", "Check the currency and scale in " + q(evidence));
      }
    }
    if (p.field === "budget" && item.polarity === "include" && !TAX_INCLUDED_RE.test(item.value)) {
      const tail = original.slice(namedEnd, bounds.end);
      const included = TAX_INCLUDED_RE.exec(tail);
      if (included && /^[ \t,]*$/.test(tail.slice(0, included.index))) {
        item.value += " " + included[0];
        item.sourceEnd = Math.max(item.sourceEnd, namedEnd + included.index + included[0].length);
        item.quote = original.slice(item.sourceStart, item.sourceEnd);
        reasons.push("Tax is already included in this amount");
      }
    }
    // Keep "+ GST" with the amount, so the brief and price check don't read it as the full price.
    if (p.field === "budget" && item.polarity === "include" && !TAX_ON_TOP_RE.test(item.value)) {
      const tax = TAX_ON_TOP_RE.exec(original.slice(namedEnd, bounds.end));
      if (tax && /^[\s,]*$/.test(original.slice(namedEnd, namedEnd + tax.index))) {
        item.value = `${item.value} ${tax[0].trim()}`;
        item.sourceEnd = Math.max(item.sourceEnd, namedEnd + tax.index + tax[0].length);
        item.quote = original.slice(item.sourceStart, item.sourceEnd);
        reasons.push(`${tax[1]} is on top of this amount`);
      }
    }
    if (approx && item.qualifier === "none") {
      item.qualifier = "approximate";
      item.rulesApplied.push("approximate");
    }

    // A qualifier that admits doubt can't sit on a Confirmed item.
    if (
      item.status === "Confirmed" &&
      ["tentative", "question", "attributed", "conflict"].includes(item.qualifier)
    ) {
      lower("qualifier", `marked as ${item.qualifier}`);
    }

    // Corrections the model claimed: verify the marker.
    const wait = /\bno\s+wait\s*[,–—-]?\s*(?:(?:an?|the)\s+)?$/i.exec(original.slice(bounds.start, range.start));
    const correction = (wait ? { text: "no wait", label: "correction" } : null) ?? match(CORRECTION_PATTERNS, context)
      ?? (numberFix.replaces ? { text: numberFix.replaces.words, label: "correction" } : null)
      ?? (msg && /^\s*(?:\S+\s+)?nahi[n]?,/i.test(msg.text) ? match(CORRECTION_PATTERNS, msg.text) : null);
    // A model may return only the final date. Recover the preceding
    // date from this same message without inventing a new commitment.
    if (wait && p.field === "deadline" && !p.supersedes.length) {
      const prior = /\b(\d{1,2}\s+(?:Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)[a-z]*(?:\s+\d{4})?)\s*,?\s*$/i
        .exec(original.slice(bounds.start, bounds.start + wait.index));
      if (prior && !working.some(w => w.item.field === "deadline" && w.item.sourceStart <= bounds.start + prior.index && w.item.sourceEnd >= bounds.start + prior.index + prior[1].length)) {
        const sourceStart = bounds.start + prior.index;
        item.history.push({ value:prior[1], quote:prior[1], sourceStart, sourceEnd:sourceStart + prior[1].length, reason:"superseded" });
        item.rulesApplied.push("correction-verified");
        reasons.push(`“no wait” replaces ${q(prior[1])} with ${q(quote)}`);
      }
    }
    if (p.supersedes.length > 0) {
      const hist: HistoryEntry[] = [];
      for (const s of p.supersedes) {
        const loc = locateInMasked(masked, s.quote);
        if (!loc) continue;
        const r = toOriginalRange(masked, loc.start, loc.end);
        if (!r || (r.start === range.start && r.end === range.end)) continue;
        hist.push({
          value: unmaskString(masked, s.value),
          quote: original.slice(r.start, r.end),
          sourceStart: r.start,
          sourceEnd: r.end,
          reason: "superseded",
        });
      }
      if (hist.length > 0) {
        const earlier = hist.every((h) => h.sourceStart < range.start);
        if (correction && earlier) {
          item.history.push(...hist);
          item.rulesApplied.push("correction-verified");
          reasons.push(`corrected with ${q(correction.text)}; earlier ${hist.map((h) => q(h.quote)).join(", ")} replaced`);
        } else {
          for (const h of hist) h.reason = "conflict";
          item.history.push(...hist);
          lower(
            "correction-unverified",
            `${[...hist.map((h) => q(h.quote)), q(quote)].join(" and ")} disagree, with no correction word like “actually”`,
            "conflict",
          );
        }
      }
    }

    if (answeredQuestion && item.status === "Confirmed") {
      reasons.push(`the client answered ${q(quote)} to ${q(answeredQuestion)}`);
    }

    if (phaseExclusion && item.polarity === "exclude" && item.status === "Confirmed") {
      item.rulesApplied.push("launch-exclusion");
      reasons.push("Excluded at launch; the later phase is not committed");
    }
    if (phaseExclusion && item.polarity === "include") lower("future-phase", "A later phase is only a possibility", "tentative");
    if (p.field === "feature" && quote.toLowerCase().includes(value.toLowerCase())) {
      const start = range.start + named;
      const guard = featureContext(original.slice(bounds.start, start), original.slice(namedEnd, bounds.end));
      if (guard) {
        if (guard.rule === "issue-object") item.rulesApplied.push("background");
        if (guard.rule === "audience" || guard.rule === "issue-object") {
          item.sourceStart = start - (guard.prefix?.length ?? 0);
          item.sourceEnd = namedEnd + (guard.suffix?.length ?? 0);
          item.quote = original.slice(item.sourceStart, item.sourceEnd);
        }
        if (guard.rule === "audience" && item.rulesApplied.includes("client-review")
          && line.trimEnd().endsWith(" · " + item.quote)) {
          item.rulesApplied.push("audience");
        } else lower(guard.rule, guard.reason);
      }
    }
    item.reason = composeReason(item, reasons, p.note, masked, context);
    working.push({ item, order: range.start, hasCorrectionMarker: correction, context });
  });

  // Neither local proposals nor every model answer says what "no wait" replaces.
  // It is the project named just before it.
  for (const w of working) {
    if (w.item.field !== "deliverable" || w.item.polarity !== "include" ||
        w.item.history.length || w.item.status !== "Confirmed") continue;
    // The quote itself may start at "No wait".
    const at = w.order + Math.max(0, w.item.quote.toLowerCase().indexOf(w.item.value.toLowerCase()));
    const old = working.filter(o => o !== w && o.item.field === "deliverable" && o.item.polarity === "include" &&
      o.item.status === "Confirmed" && o.item.sourceEnd <= at).sort((a, b) => b.item.sourceEnd - a.item.sourceEnd)[0];
    if (!old || normalizeValue("deliverable", old.item.value) === normalizeValue("deliverable", w.item.value)) continue;
    const gap = NO_WAIT_GAP_RE.exec(original.slice(old.item.sourceEnd, at));
    if (!gap || /^[^.!?\n,]{0,20}\b(?:too|also|bhi|as\s+well)\b/i.test(original.slice(at + w.item.value.length))) continue;
    const between = working.some(o => o !== w && o !== old && o.item.sourceStart >= old.item.sourceEnd && o.item.sourceEnd <= at);
    if (between || gap[1].length > 60) {
      old.item.status = "Unclear";
      old.item.rulesApplied.push("correction-unverified");
      old.item.reason = `Unclear: ${q(waited(gap[0]))} may replace ${q(old.item.value)} with ${q(w.item.value)}`;
      continue;
    }
    const {value, quote, sourceStart, sourceEnd} = old.item;
    w.item.history.push({value, quote, sourceStart, sourceEnd, reason:"superseded"});
    w.item.rulesApplied.push("correction-verified");
    w.item.reason = q(waited(gap[0])) + " replaces " + q(quote) + " with " + q(w.item.quote);
  }
  // "Dark mode please. No wait, light theme only": a site has both only if the client says so.
  for (const w of working) {
    const side = themeOf(w.item);
    if (!side || w.item.status !== "Confirmed") continue;
    const earlier = working.filter(o => o.item.status === "Confirmed" && o.item.sourceEnd <= w.item.sourceStart &&
      ![null, side].includes(themeOf(o.item))).sort((a, b) => b.item.sourceEnd - a.item.sourceEnd);
    if (!earlier.length) continue;
    const old = earlier[0];
    const gap = original.slice(old.item.sourceEnd, w.item.sourceStart);
    const after = original.slice(w.item.sourceEnd);
    if (gap.length > 160 || BOTH_RE.test(gap) || BOTH_RE.test(/^[^.!?\n]{0,25}/.exec(after)![0])) continue;
    const { value, quote, sourceStart, sourceEnd } = old.item;
    if (CHANGED_MIND_RE.test(gap) || /^\s+instead\b(?!\s+of\b)/i.test(after)) {
      w.item.history.push({ value, quote, sourceStart, sourceEnd, reason: "superseded" });
      w.item.rulesApplied.push("correction-verified");
      w.item.reason = `The client changed ${q(quote)} to ${q(w.item.quote)}`;
      for (const { item } of earlier) {
        item.status = "Unclear";
        item.rulesApplied.push("replaced");
      }
    } else if (/^\s+only\b/i.test(after) || /\bonly\s+(?:an?\s+|the\s+)?$/i.test(gap)) {
      for (const { item } of [...earlier, w]) {
        item.status = "Unclear";
        item.qualifier = "conflict";
        item.reason = `Unclear: ${q(quote)} and ${q(w.item.quote)} disagree, with no correction word like “actually”`;
      }
    }
  }
  // "Gallery please. No wait, blog only" and "Login. No wait, remove it" leave the first one in doubt.
  for (const { item } of working) {
    if (!["feature", "platform", "style"].includes(item.field) || item.polarity !== "include" || item.status !== "Confirmed") continue;
    const next = NO_WAIT_NEXT_RE.exec(original.slice(item.sourceEnd));
    if (!next || BOTH_RE.test(next[2]) || /\b(?:add|plus|keep|same)\b/i.test(next[2])) continue;
    const end = item.sourceEnd + next[0].length;
    const from = end - next[2].length;
    const later = working.filter(o => o.item !== item && o.item.field === item.field && o.item.polarity === "include" &&
      o.item.sourceStart >= item.sourceEnd && o.item.sourceEnd > from && o.item.sourceEnd <= end);
    const same = (o: ReviewItem) => normalizeValue(o.field, o.value) === normalizeValue(item.field, item.value);
    if (later.some(o => same(o.item))) continue;
    const nearest = !working.some(o => o.item !== item && o.item.sourceStart >= item.sourceEnd && o.item.sourceEnd <= from);
    if (!later.some(o => o.item.status === "Confirmed") && !(nearest && UNDO_RE.test(next[2]))) continue;
    item.status = "Unclear";
    item.rulesApplied.push("correction-unverified");
    item.reason = `Unclear: the client then said ${q(`${waited(next[0])}, ${next[2].trim()}`)}`;
  }
  // A deliverable can coexist with others. Remove only the earlier source
  // explicitly replaced by a verified correction, before duplicate merging.
  const replaced = working.filter(w => w.item.field === "deliverable" &&
    w.item.status === "Confirmed" && w.item.rulesApplied.includes("correction-verified"))
    .flatMap(w => w.item.history.filter(h => h.reason === "superseded"));
  // Keep a single present-scope decision when an AI returned both
  // polarities from the same launch/phase-two sentence.
  for (let i = working.length - 1; i >= 0; i--) {
    const candidate = working[i].item;
    if (candidate.rulesApplied.includes("future-phase") && working.some(({item}) =>
      item.rulesApplied.includes("launch-exclusion") && normalizeValue(item.field, item.value) === normalizeValue(candidate.field, candidate.value)
      && Math.abs(item.sourceStart - candidate.sourceStart) < 80)) {
      const [removed] = working.splice(i, 1);
      dropped.push({ field: candidate.field, value: candidate.value, quote: removed.item.quote,
        proposedStatus: candidate.proposedStatus, reason: "A later possibility is not a second launch commitment; see the present-scope exclusion." });
    }
  }
  // "You: 12k" then "Client: 10k final": the client answered that price with their own.
  for (let i = working.length - 1; i >= 0; i--) {
    const { item } = working[i];
    if (item.field !== "budget" || !item.rulesApplied.includes("speaker")) continue;
    const answer = working.find((w) => w.item.field === "budget" && w.item.polarity === "include" && w.item.speaker === "client" && w.item.sourceStart > item.sourceEnd);
    if (!answer) continue;
    working.splice(i, 1);
    dropped.push({ field: item.field, value: item.value, quote: item.quote, proposedStatus: item.proposedStatus,
      reason: `The client answered this price with ${q(answer.item.value)}.` });
  }
  labelComponents(working, original);
  let items = mergeDuplicates(working.filter(({ item }) => item.field !== "deliverable" ||
    !replaced.some(h => h.sourceStart === item.sourceStart && h.sourceEnd === item.sourceEnd &&
      h.value.toLowerCase() === item.value.toLowerCase())));
  items = resolveConflicts(items);
  // "Website with blog. Actually no blog.": both can't stand. The later words count only if they are the refusal.
  for (const a of items) for (const b of items) {
    if (a === b || a.order > b.order || a.item.field !== b.item.field || a.item.polarity === b.item.polarity) continue;
    if (["pages", "budget", "deadline"].includes(a.item.field)) continue;
    if (normalizeValue(a.item.field, a.item.value) !== normalizeValue(b.item.field, b.item.value)) continue;
    if (a.item.status !== "Confirmed" || b.item.status !== "Confirmed") {
      if ([a, b].some(w => w.item.rulesApplied.some(r => r === "audience" || r === "check-audience"))) {
        for (const w of [a, b]) {
          w.item.status = "Unclear";
          w.item.qualifier = "conflict";
          w.item.reason = "Unclear: check which users need access and which are excluded";
        }
      }
      // "Nobody wants a login. Need a website with login."
      const [wanted, refused] = a.item.polarity === "include" ? [a, b] : [b, a];
      if (wanted.item.status === "Confirmed" && /“(?:nobody|no[\s-]?one|none)\b/i.test(refused.item.reason)) {
        wanted.item.status = "Unclear"; wanted.item.qualifier = "conflict"; wanted.item.reason = "Unclear: wanted in one place and ruled out in another";
      }
      continue;
    }
    // "Scrap login. Actually keep login.": merging kept only the first request, so look for a later one.
    const again = b.item.polarity === "exclude" ? working.find((w) => w.order > b.order && w.item.polarity === "include" && w.item.status === "Confirmed"
      && w.item.field === b.item.field && normalizeValue(w.item.field, w.item.value) === normalizeValue(b.item.field, b.item.value)) : null;
    if (again?.hasCorrectionMarker) {
      again.item.history.push({ value: b.item.value, quote: b.item.quote, sourceStart: b.item.sourceStart, sourceEnd: b.item.sourceEnd, reason: "superseded" });
      items[items.indexOf(a)] = again;
      b.item.status = "Unclear";
      b.item.rulesApplied.push("replaced");
      continue;
    }
    const loser = !again && b.item.polarity === "exclude" || b.hasCorrectionMarker && b.item.polarity === "include" ? a : null;
    if (loser) { b.item.history.push({ value: a.item.value, quote: a.item.quote, sourceStart: a.item.sourceStart, sourceEnd: a.item.sourceEnd, reason: "superseded" }); a.item.status = "Unclear"; a.item.rulesApplied.push("replaced"); }
    else for (const w of [a, b]) { w.item.status = "Unclear"; w.item.qualifier = "conflict"; w.item.reason = "Unclear: wanted in one place and ruled out in another"; }
  }
  items = items.filter((w) => !w.item.rulesApplied.includes("replaced"));
  // The model may return only the first mention of something the client dropped later.
  for (const { item } of items) {
    if (item.field !== "feature" || item.polarity !== "include" || item.status !== "Confirmed") continue;
    const order = droppedLater(original, item.sourceEnd, item.value);
    if (!order) continue;
    item.status = "Unclear";
    item.rulesApplied.push("revised");
    item.reason = `Unclear: the client changed this afterwards (${q(order)})`;
  }

  items = applySwaps(items, working, original, (at) => {
    const m = thread.isThread ? messageAt(thread, at) : null;
    return !m || m.name === clientName;
  });

  // No clear deliverable: nothing may be Confirmed. A page count also counts
  // as a deliverable ("3 pages chahiye" is a request for a site with pages).
  const hasDeliverable = items.some(
    (w) => ["deliverable", "feature", "pages"].includes(w.item.field) && w.item.polarity === "include" && !w.item.rulesApplied.includes("background")
      && !(w.item.field === "feature" && isServiceTerm(w.item.value)),
  );
  const requestType = hasDeliverable ? "project" : "no-clear-deliverable";
  if (!hasDeliverable) {
    for (const w of items) {
      if (w.item.status === "Confirmed") {
        w.item.status = "Unclear";
        w.item.rulesApplied.push("no-deliverable");
        w.item.reason = w.hasCorrectionMarker && w.item.rulesApplied.includes("correction-verified")
          ? `Unclear: ${q(w.hasCorrectionMarker.text)} changes the answer to ${q(w.item.value)}. Which project is this for?`
          : "Unclear: no clear project deliverable in this request";
      }
    }
  }

  const final = items.sort((a, b) => a.order - b.order).map((w) => w.item);
  for (const it of final) {
    if (it.status === "Confirmed" && it.rulesApplied.includes("audience")) it.value = it.quote;
    assertNotRaised(it);
  }
  return { items: final, dropped, requestType };
}

// "Swap the login for Google sign-in": the new item stands and keeps the old one as
// its history. Without a clear replacement the old item becomes a question.
function applySwaps(items: Working[], working: Working[], text: string, byClient: (at: number) => boolean): Working[] {
  const things = (w: Working) => (w.item.field === "feature" || w.item.field === "platform") && w.item.polarity === "include";
  const gone = new Set<Working>();
  for (const swap of swapsIn(text)) {
    const taking = replacementIn(items.map((w) => w.item), swap);
    const into = items.find((w) => w.item === taking);
    if (into?.item.status !== "Confirmed" && !byClient(swap.start)) continue;
    const again = (name: string) => working.some((w) => things(w) && w.item.sourceStart >= swap.end && isNamed(w.item, name));
    const names = swap.out.filter((o) => !(into && isNamed(into.item, o.text)) && !again(o.text));
    const old = items.filter((w) => w !== into && ["feature", "platform"].includes(w.item.field) && w.item.sourceStart < swap.end
      && names.some((o) => isNamed(w.item, o.text)));
    const ask = (w: Working, reason: string) => {
      if (w.item.status !== "Confirmed") return;
      w.item.status = "Unclear";
      w.item.rulesApplied.push("swap");
      w.item.reason = `Unclear: ${reason}`;
    };
    if (swap.says === "refused") {
      if (into) ask(into, `the client says not to make this change (${q(swap.text)})`);
      continue;
    }
    // "Change login to blue" says how login should look.
    if (!into && /^(?:chang|switch(?:ing)?$)/.test(swap.verb)) continue;
    const detail = /^(?:chang|switch(?:ing)?$)/.test(swap.verb) && into?.item.field !== "platform";
    if (!into || into.item.status !== "Confirmed" || swap.says === "unsure" || detail) {
      for (const w of old) {
        if (w.item.polarity === "exclude") { w.item.polarity = "include"; w.item.qualifier = "none"; }
        ask(w, `${q(swap.text)} may replace this`);
      }
      if (into && names.length) ask(into, `${q(swap.text)} may not be decided yet`);
      continue;
    }
    if (!names.length) continue;
    for (const w of old) gone.add(w);
    for (const o of names) into.item.history.push({ value: o.text, quote: o.text, sourceStart: o.start, sourceEnd: o.end, reason: "superseded" });
    into.item.rulesApplied.push("correction-verified");
    into.item.reason = `Confirmed: takes the place of ${names.map((o) => q(o.text)).join(" and ")} (${q(swap.text)})`;
  }
  return items.filter((w) => !gone.has(w));
}
// The AI can quote the whole sentence for both, so the old item is never its own replacement.
export function replacementIn(items: ReviewItem[], swap: Swap): ReviewItem | undefined {
  const near = items.filter((i) => (i.field === "feature" || i.field === "platform") && i.polarity === "include"
    && i.sourceStart < swap.into.end && i.sourceEnd > swap.into.start);
  return near.find((i) => isNamed(i, swap.into.text)) ?? near.find((i) => !swap.out.some((o) => isNamed(i, o.text)));
}
function isNamed(item: ReviewItem, name: string): boolean {
  const [value, said] = [item.value, name].map((v) => normalizeValue(item.field, v).replace(/\blog[ -]in\b/g, "login"));
  return said === value || said.endsWith(` ${value}`);
}

function droppedLater(text: string, from: number, value: string): string | null {
  const name = value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&").replace(/\s+/g, "\\s+");
  // "Scrap blog comments" isn't about the blog.
  const again = new RegExp(`(?<![\\p{L}\\p{N}])${name}(?=\\s*(?:[.,;!?\\n]|$|(?:now|and|but|please|out|is|was|has|must|should|did|didn['’]?t)\\b))`, "giu");
  let order: string | null = null;
  // The last mention decides, so "scrap login. Actually keep login" keeps it.
  for (const m of text.slice(from).matchAll(again)) {
    const at = from + m.index;
    const before = text.slice(0, at), after = text.slice(at + m[0].length);
    const verb = dropOrder(before, after) ?? (surelyExcluded(before, after) ? "excluded list" : null);
    order = verb && `${verb} ${m[0]}`;
  }
  return order;
}

const NO_WAIT_GAP_RE = /^([\s\S]{0,160}?)[\s,.;!…–—-]*\b(?:no,?\s+wait|wait,?\s+no(?=\s*[,.…–—-]))\s*[,.…–—-]*\s*(?:(?:make\s+it|(?:(?:i|we)\s+)?(?:want|need))\s+)?(?:(?:an?|the)\s+)?$/i;

const waited = (said: string) => /\bwait,?\s+no\b/i.test(said) ? "wait, no" : "no wait";
// What follows "no wait" in the next breath. "No wait time" isn't a change of mind, and
// "Wait, no blog" without a second comma rules the blog out.
const NO_WAIT_NEXT_RE = /^([^.!?\n]{0,60})[\s,.;!…–—-]*\b(?:no,?\s+wait\b(?!\s*(?:times?|lists?|periods?)\b)|wait,?\s+no(?=\s*[,.…–—-]))[\s,.…–—-]*([^.!?\n]*)/i;
const UNDO_RE = /^(?:please\s+)?(?:(?:remove|drop|skip|leave|cancel|scrap|forget|delete)\s+(?:it|that|this)\b|(?:(?:we|i)\s+)?don['’]?t\s+(?:need|want|add)\s+(?:it|that|this)\b)/i;
const CHANGED_MIND_RE = /\b(?:no,?\s+wait|wait,?\s+no|nahin?,?\s+nahin?|actually|scratch\s+that|make\s+it|change\s+(?:it\s+)?to|let['’]?s\s+go\s+with)\b[\s,.…–—-]*[^.!?\n\d]{0,30}$/i;
const BOTH_RE = /\b(?:both|also|too|bhi|dono|as\s+well|toggle|switch|option)\b/i;

function themeOf(item: ReviewItem): string | null {
  if (!["feature", "style"].includes(item.field) || item.polarity !== "include") return null;
  return /^(dark|light)\s+(?:mode|theme)\b/i.exec(item.value)?.[1].toLowerCase() ?? null;
}

// If the offset is on an "A: …" line, the text of the "Q: …" line just above it.
function questionForAnswer(text: string, offset: number): string | null {
  const lineStart = text.lastIndexOf("\n", offset - 1) + 1;
  const line = text.slice(lineStart, text.indexOf("\n", lineStart) === -1 ? text.length : text.indexOf("\n", lineStart));
  if (!/^\s*A:\s/.test(line) || lineStart === 0) return null;
  const prevStart = text.lastIndexOf("\n", lineStart - 2) + 1;
  const prev = text.slice(prevStart, lineStart - 1);
  const m = /^\s*Q:\s*(.+)$/.exec(prev);
  return m ? m[1].trim() : null;
}

// The client's answer (offsets of the text after "A:") to the last of our
// "Q:" lines that mentions the phrase, if there is one.
function answerToQuestionMentioning(text: string, phrase: string): { start: number; end: number } | null {
  const needle = phrase.trim().toLowerCase();
  if (needle.length < 3) return null;
  const re = /^[ \t]*Q:[^\n]*\n[ \t]*A:[ \t]*([^\n]+)/gm;
  let found: { start: number; end: number } | null = null;
  for (const m of text.matchAll(re)) {
    const qLine = m[0].split("\n")[0].toLowerCase();
    if (!qLine.includes(needle)) continue;
    const answer = m[1].trimEnd();
    const start = m.index! + m[0].lastIndexOf(answer);
    found = { start, end: start + answer.length };
  }
  return found;
}

function sentenceAround(text: string, start: number, end: number): string {
  let s = start;
  while (s > 0 && !/[.!?\n]/.test(text[s - 1])) s--;
  let e = end;
  while (e < text.length && !/[.!?\n]/.test(text[e])) e++;
  return text.slice(s, e);
}

// Only an explicit "X nahi Y chahiye" contrast settles both sides.
// "App nahi chal raha" describes a fault, not an exclusion.
function hinglishContrast(quote: string, value: string) {
  const match = /\b((mobile app|web app|app|website|site)\s+nah(?:i|in|ee))\s*,?\s+((mobile app|web app|app|website|site)\s+(?:chahiye|chaiye))\b/i.exec(quote);
  if (!match || match[2].toLowerCase() === match[4].toLowerCase()) return null;
  const excluded = value.toLowerCase() === match[2].toLowerCase();
  if (!excluded && value.toLowerCase() !== match[4].toLowerCase()) return null;
  const part = excluded ? match[1] : match[3];
  return { excluded, quote: part, offset: match.index + match[0].indexOf(part) };
}

function findValueIn(text: string, value: string): { start: number; end: number } | null {
  const lower = text.toLowerCase();
  const full = lower.indexOf(value.toLowerCase());
  if (full !== -1) return { start: full, end: full + value.length };
  for (const w of words(value)) {
    const i = lower.indexOf(w);
    if (i !== -1) return { start: i, end: i + w.length };
  }
  return null;
}

function composeReason(item: ReviewItem, reasons: string[], note: string, masked: Masked, context: string): string {
  if (item.status === "Unclear") {
    if (reasons.length > 0) return `Unclear: ${reasons.join("; ")}`;
    const n = unmaskString(masked, note).trim();
    return `Unclear: ${n || "the AI marked this as unclear"}`;
  }
  const parts: string[] = [];
  if (item.qualifier === "approximate") parts.push("approximate, as the client wrote it");
  if (item.polarity === "exclude") parts.push("excluded");
  if (item.rulesApplied.includes("direct-request")) parts.push("a direct request, even though it's phrased as a question");
  parts.push(...reasons);
  if (parts.length === 0) {
    const cue = /\b(?:need|want|build|add|please|chahiye|zaroor|no problem|make|create)\b/i.exec(context);
    parts.push(cue ? "The client used " + q(cue[0]) + " to ask for " + q(item.value)
      : "The client specified " + q(item.value));
  }
  return `Confirmed: ${parts.join("; ")}`;
}

const RANK: Record<Status, number> = { Unclear: 0, Confirmed: 1 };

function minStatus(a: Status, b: Status): Status {
  return RANK[a] <= RANK[b] ? a : b;
}

// Preserve the client's exact labels. Only a positive join between distinct
// components can bypass conflict resolution. Never infer a project total.
function labelComponents(rows: Working[], text: string) {
  for (const field of ["pages", "budget"]) {
    const parts = rows.filter(w => w.item.field === field && w.item.polarity === "include")
      .sort((a, b) => a.order - b.order);
    if (!parts.length || (field === "budget" && parts.length < 2) || parts.some(w => w.hasCorrectionMarker)) continue;
    const labels = parts.map(({item}) => {
      if (field === "pages") {
        const match = /\b(public|private)\s+pages?$/i.exec(item.quote);
        return match && {name: match[1].toLowerCase(), end: item.sourceEnd};
      }
      const match = /\s+for\s+(design|development|hosting|maintenance|content|marketing|testing)\b/i
        .exec(text.slice(item.sourceStart, item.sourceEnd + 24));
      if (!match || item.sourceStart + match.index > item.sourceEnd) return null;
      const end = item.sourceStart + match.index + match[0].length;
      return end < item.sourceEnd ? null : {name: match[1].toLowerCase(), end};
    });
    if (labels.some(l => !l) || new Set(labels.map(l => l?.name)).size !== parts.length) continue;
    if (parts.some((w, i) => i > 0 && !/^\s*(?:and|plus|&|\+)\s*$/i.test(
      text.slice(labels[i-1]!.end, w.item.sourceStart)))) continue;
    parts.forEach((w, i) => {
      const label = labels[i]!;
      w.component = label.name;
      w.item.sourceEnd = label.end;
      w.item.quote = w.item.value = text.slice(w.item.sourceStart, label.end);
    });
  }
}

function mergeDuplicates(list: Working[]): Working[] {
  const out: Working[] = [];
  for (const w of list) {
    const key = (x: ReviewItem) => `${x.field}|${normalizeValue(x.field, x.value)}|${x.qualifier in limitLabels ? x.qualifier : ""}|${x.polarity}`;
    // "Change · Pages · at least 5" is about the same decision, whatever its limit.
    const twin = out.find((o) => (o.component === w.component && key(o.item) === key(w.item)) || (w.item.rulesApplied.includes("client-change")
      && o.item.field === w.item.field && normalizeValue(o.item.field, o.item.value) === normalizeValue(w.item.field, w.item.value)));
    if (!twin) {
      out.push(w);
      continue;
    }
    // "4 pages. No, 3. Actually 4 pages": the last time the client says it counts.
    const [first, last] = twin.order <= w.order ? [twin, w] : [w, twin];
    if (SINGLE_VALUE_FIELDS.includes(w.item.field) && !w.component && last.item.polarity === "include" && list.some((o) => o.order > first.order && o.order < last.order
      && o.item.field === w.item.field && o.item.polarity === "include" && !o.item.rulesApplied.some((r) => r === "background" || r === "start-date")
      && normalizeValue(o.item.field, o.item.value) !== normalizeValue(w.item.field, w.item.value))) {
      out[out.indexOf(twin)] = last;
      continue;
    }
    // Only prefer an independently confirmed, later request for the same
    // item. A later withdrawal or another tentative mention still wins doubt.
    if (first.item.rulesApplied.includes("uncommitted") && last.item.status === "Confirmed"
      && last.item.speaker === "client" && last.item.sourceStart > first.item.sourceStart
      && /\b(?:(?:we|i) (?:now )?(?:need|want|require)|(?:please )?(?:add|build|include))\b/i.test(last.context)) {
      out[out.indexOf(twin)] = last;
      continue;
    }
    const a = twin.item;
    const b = w.item;
    // "A competitor has a blog. We want a blog." The client's own request counts.
    const [aBack, bBack] = [a, b].map((x) => x.rulesApplied.includes("background"));
    if (aBack !== bBack) {
      if (aBack) out[out.indexOf(twin)] = w;
      continue;
    }
    // The client settled an open item on the review page.
    const settled = [a, b].findIndex((x) => x.rulesApplied.includes("client-review") && x.status === "Confirmed");
    // A later "Change" reopens it.
    const reopened = [a, b].some((x) => x.rulesApplied.includes("client-change") && settled >= 0 && x.sourceStart > [a, b][settled].sourceStart);
    if ([a, b].every(x => x.rulesApplied.includes("audience")) && a.quote.toLowerCase() !== b.quote.toLowerCase()) {
      a.history.push({value:b.quote, quote:b.quote, sourceStart:b.sourceStart, sourceEnd:b.sourceEnd, reason:"conflict"});
      a.status = "Unclear";
      a.qualifier = "conflict";
      a.reason = "Unclear: the messages name different groups for this feature";
      a.rulesApplied.push("audience-conflict");
      continue;
    }
    const limited = [a, b].find(x => x.rulesApplied.includes("audience"));
    const sameAudience = !limited || (!limited.rulesApplied.includes("audience-conflict") && [a, b][settled]?.quote.toLowerCase() === limited.quote.toLowerCase());
    if (settled >= 0 && sameAudience && !reopened && a.status !== b.status) {
      const [now, before] = settled === 0 ? [twin, w] : [w, twin];
      now.item.history.push({ value: before.item.value, quote: before.item.quote, sourceStart: before.item.sourceStart, sourceEnd: before.item.sourceEnd, reason: "superseded" });
      out[out.indexOf(twin)] = now;
      continue;
    }
    // "Someone told me a website costs 1 lakh. I need a website." Same idea.
    const asked = [twin, w].map((x) => x.item.field === "deliverable" && x.item.status === "Confirmed"
      && ASKS_FOR_RE.test(x.context));
    const hearsay = [a, b].map((x) => x.rulesApplied.includes("attributed"));
    if ((asked[0] && hearsay[1]) || (asked[1] && hearsay[0])) {
      if (asked[1]) out[out.indexOf(twin)] = w;
      continue;
    }
    if (b.rulesApplied.includes("audience") && !a.rulesApplied.includes("audience")) {
      a.quote = b.quote;
      a.sourceStart = b.sourceStart;
      a.sourceEnd = b.sourceEnd;
    }
    const status = minStatus(a.status, b.status);
    if (status !== a.status) {
      a.status = status;
      a.reason = b.reason;
      if (!b.rulesApplied.includes("client-change")) a.qualifier = b.qualifier;
    }
    a.proposedStatus = minStatus(a.proposedStatus, b.proposedStatus);
    if (a.qualifier === "none" && b.qualifier !== "none") a.qualifier = b.qualifier;
    a.rulesApplied = [...new Set([...a.rulesApplied, ...b.rulesApplied, "duplicate-merged"])];
    for (const h of b.history) {
      if (!a.history.some((x) => x.sourceStart === h.sourceStart)) a.history.push(h);
    }
  }
  return out;
}

// Two different values for a single-value field (pages, deadline, budget):
// a later explicit correction wins; otherwise both become one Unclear conflict.
function resolveConflicts(list: Working[]): Working[] {
  let out = [...list];
  for (const field of SINGLE_VALUE_FIELDS) {
    const has = (w: Working, rule: string) => w.item.rulesApplied.includes(rule);
    // "ASAP, by 9 April": the date says more than "ASAP", so they don't disagree.
    const stated = (w: Working) => w.item.field === field && w.item.polarity === "include"
      && !has(w, "vague") && !has(w, "background") && !has(w, "start-date");
    if ((field === "deadline" || field === "budget") && out.some(stated)) {
      out = out.filter((w) => w.item.field !== field || !has(w, "vague"));
    }
    const group = out
      .filter((w) => w.item.field === field && w.item.polarity === "include" && !has(w, "background") && !has(w, "start-date"))
      .sort((a, b) => a.order - b.order);
    const values = new Set(group.map((w) => normalizeValue(field, w.item.value) + (w.item.qualifier in limitLabels ? w.item.qualifier : "")));
    if (group.length < 2 || values.size < 2 || group.every(w => w.component)) continue;

    const last = group[group.length - 1];
    const earlier = group.slice(0, -1);
    const keep = last.item;

    if (last.hasCorrectionMarker && !keep.rulesApplied.includes("correction-unverified")) {
      for (const e of earlier) {
        keep.history.push({
          value: e.item.value,
          quote: e.item.quote,
          sourceStart: e.item.sourceStart,
          sourceEnd: e.item.sourceEnd,
          reason: "superseded",
        });
      }
      keep.status = minStatus(keep.status, keep.proposedStatus);
      if (!keep.rulesApplied.includes("correction-verified")) {
        keep.rulesApplied.push("correction-verified");
        if (keep.status === "Confirmed") {
          keep.reason = `Confirmed: corrected with ${q(last.hasCorrectionMarker.text)}; earlier ${earlier
            .map((e) => q(e.item.quote))
            .join(", ")} replaced`;
        }
      }
    } else {
      for (const e of earlier) {
        keep.history.push({
          value: e.item.value,
          quote: e.item.quote,
          sourceStart: e.item.sourceStart,
          sourceEnd: e.item.sourceEnd,
          reason: "conflict",
        });
        keep.proposedStatus = minStatus(keep.proposedStatus, e.item.proposedStatus);
      }
      const describe = (w: Working) =>
        w.item.qualifier === "tentative" ? `tentative ${q(w.item.quote)}` : q(w.item.quote);
      const described = group.map(describe).join(" and ");
      keep.status = "Unclear";
      keep.qualifier = "conflict";
      keep.rulesApplied.push("conflict");
      keep.reason = `Unclear: ${described} disagree, with no correction word like “actually”`;
    }
    out = out.filter((w) => !earlier.includes(w));
  }
  return out;
}

// The rule the whole product rests on. Throws in tests and during development.
export function assertNotRaised(item: ReviewItem): void {
  if (RANK[item.status] > RANK[item.proposedStatus]) {
    throw new Error(`Checker raised ${item.id} from ${item.proposedStatus} to ${item.status}`);
  }
}
