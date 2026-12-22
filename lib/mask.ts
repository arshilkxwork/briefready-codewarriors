// Replaces names, emails, phone numbers and links with tokens before text is
// sent to the model, and keeps a span map so every quote the model returns can
// be mapped back to exact offsets in the original request.

export type MaskKind = "PERSON" | "EMAIL" | "PHONE" | "URL" | "ID" | "HANDLE" | "ADDRESS" | "ORG";

type Segment =
  | { type: "copy"; maskStart: number; maskEnd: number; origStart: number; origEnd: number }
  | { type: "token"; maskStart: number; maskEnd: number; origStart: number; origEnd: number; token: string };

export type Masked = {
  original: string;
  masked: string;
  segments: Segment[];
  tokens: Record<string, string>; // token -> original text
  tokenFor: Record<string, string>; // original text -> token
};

type RawSpan = { start: number; end: number; kind: MaskKind };

const EMAIL_RE = /[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g;
const URL_RE = /\b(?:https?:\/\/|www\.)[^\s<>()]+[^\s<>().,!?;:'"]/gi;
// 10+ digits, optionally with +, spaces, dashes, dots or brackets between them.
const PHONE_RE = /(?<![\w])\+?\(?[\d०-९](?:[ \t\u00a0\u202f().–-]{0,3}[\d०-९]){9,18}(?!\d)/g;
// "10-01-2026 15" starts with a date.
const DATE_START_RE = /^(?:\d{1,2}[.-]\d{1,2}[.-]\d{4}|\d{4}-\d{2}-\d{2})(?!\d)/;

// "50000-75000" has ten digits too, but it is a budget.
function isPhone(text: string): boolean {
  if (DATE_START_RE.test(text)) return false;
  const [from, to, ...rest] = text.split(/\s*[–-]\s*/);
  const range = !!to && rest.length === 0 && /^[1-9]\d*0$/.test(from) && /^[1-9]\d*0$/.test(to) && Number(from) < Number(to);
  return !range;
}
const SELF_NAME_RE =
  /\b(?:[Mm]y\s+name\s+is|[Tt]his\s+is|I\s+am|I'm|I’m|[Mm]era\s+naam(?:\s+hai)?)\s+([A-Z][a-z]{1,20}(?:\s+[A-Z][a-z]{1,20})?)\b/g;

const NOT_A_NAME = new Set([
  "Looking", "Planning", "Thinking", "Building", "Starting", "Opening", "Running", "Hoping",
  "Not", "Just", "Also", "Very", "So", "The", "A", "An", "From", "Here", "Interested", "Ready",
  "Urgent", "Important", "Regarding", "About", "For", "My", "Our",
  "Website", "App", "Logo", "Budget", "Need", "Deadline", "Pages",
]);
const NAME = String.raw`[A-Z][a-z]+(?: [A-Z][a-z]+){0,2}`;
// "Regards,\nRahul Verma" and "Contact person: Priya Sharma"
const SIGNED_NAME_RE = new RegExp(
  String.raw`(?:\b(?:[Rr]egards|[Tt]hanks|[Tt]hank you|[Cc]heers|[Ss]incerely|[Dd]hanyavaad)[ \t]{0,3}[,.!]?\s{0,6}(?:[-–][ \t]{0,3})?`
  + String.raw`|(?<!\b(?:[Bb]usiness|[Cc]ompany|[Bb]rand|[Ss]hop|[Ss]tore|[Dd]omain|[Pp]roject|[Ss]ite|[Aa]pp) )\b(?:[Nn]ame|[Cc]ontact person|[Oo]wner)[ \t]{0,3}:[ \t]{0,3})`
  + `(${NAME})` + String.raw`(?=[ \t]{0,20}(?:[,.\n]|$))`, "g");
// First words of a contact name that are ordinary words in a request.
const NOT_A_FIRST_NAME = /^(?:web|site|website|shop|store|studio|design|designer|digital|dev|app|client|the|new|my|team|clinic|salon|gym|cafe|bakery|logo|brand|smart|royal|green|blue|media|tech|creative|home|school|hotel|dr|mr|mrs|ms|shri|smt)$/i;

// "5 login block" and "1000 word blog post road map" are scope. No street has these names.
const NEVER_A_STREET_RE = /\b(?:log ?in|sign ?up|users?|words?|blogs?|checkout|dashboards?|homepage|navbar|faqs?|pricing|testimonials?|cta)\b/i;
// These can be part of a real name ("Church Gate Road"), so only typed in lower case.
const LAYOUT_BLOCK_RE = /\b(?:hero|text|image|video|content|feature|header|footer|card|code|form|contact|menu|booking|payment|info|quote) block$/;

const CITY = String.raw`(?:greater |new |navi )?(?:noida|delhi|mumbai|gurgaon|gurugram|faridabad|ghaziabad|chandigarh|mohali|panchkula|dwarka|rohini|vashi|nerul|kharghar|belapur|airoli|gandhinagar|jaipur|lucknow|bengaluru|bangalore|hyderabad|pune|kolkata|chennai|ahmedabad|indore|bhopal|bhilai|raipur|ranchi|patna)`;

function collectSpans(text: string, extraNames: string[]): RawSpan[] {
  const spans: RawSpan[] = [];
  const push = (start: number, end: number, kind: MaskKind) => spans.push({ start, end, kind });

  const patterns: [MaskKind, RegExp][] = [
    ["HANDLE", /(?<![\w.])@[\w.-]*\w/g],
    ["ID", /\b(?:\d{2}[A-Z]{5}\d{4}[A-Z][A-Z0-9]Z[A-Z0-9]|[A-Z]{5}\d{4}[A-Z])\b/gi],
    // "3 pages for login road map" is scope, not a street.
    ["ADDRESS", /\b\d{1,5}(?!k\b)[A-Z]?,?[ \t]+(?:(?!(?:pages?|items?|screens?|products?|photos?|images?|days?|weeks?|months?|years?|logos?|banners?|landing|websites?|sites?|apps?|for|the|in|my|our|an?|and|with|of|to|on|at|near|need|want|chahiye|ke|ka|ki|budget|lakh|thousand|hazaa?r)\b)[A-Z][\w.-]*[ \t]+){1,5}(?:street|st|road|rd|avenue|lane|nagar|marg|sector|block)\b/gi],
    ["ADDRESS", /\b(?:Flat|Plot|House|Door|Shop|H\.?)[ \t]{0,3}(?:[Nn]o\.?)?[ \t]{0,3}[A-Z]?-?\d+[A-Z]?\b(?:,[ \t]{0,3}[A-Z][\w.]*(?:[ \t]{1,3}[A-Z][\w.]*){0,3}(?=[ \t]{0,3}(?:[,.\n-]|$)))+(?:[ \t]{0,3}-?[ \t]{0,3}\d{6}\b)?/g],
    ["ADDRESS", /\b(?:pin ?code|pin)[ \t]{0,3}[:-]?[ \t]{0,3}\d{6}\b/gi],
    ["ADDRESS", new RegExp(String.raw`\bsector[ \t-]+\d{1,3}[a-z]?\b,?[ \t]*${CITY}\b`, "gi")],
    ["ADDRESS", /\b(?:Sector|sector|SECTOR)[ \t-]+\d{1,3}[a-zA-Z]?\b(?:,[ \t]*(?!(?:Need|Want|We|I|My|Our|Please|Website|Site|App|Logo|Budget|Deadline|Call|Contact)\b)[A-Z][a-z]+)?/g],
    ["ADDRESS", /\baddress\s*:\s*[^\n;]{3,100}/gi],
    ["ID", /(?<![\w.@-])[\w.-]{2,}@[a-z]{3,}(?![\w-]|\.\w)/gi], // UPI
    ["ID", /\b[A-Z]{4}0[A-Z0-9]{6}\b/g], // IFSC
    ["ID", /(?=\d{8})(?<=\b(?:a\/c|account|acc)(?:[ \t]{0,3}(?:no\.?|number))?[ \t]{0,3}[:.-]?[ \t]{0,3})\d{8,18}\b/gi],
    ["URL", /(?<![\w@.-])(?:[a-z\d-]+\.)+(?:com|in|org|net|co|io|me|shop|store|app)\/[^\s<>()]*[^\s<>().,!?;:'"]/gi],
    ["PERSON", /\b[A-Z][a-z]+(?: [A-Z][a-z]+)?(?= here\b)/g],
    ["ORG", /(?<=here from )[A-Z][\w-]*(?: [A-Z][\w-]*){0,4}/g],
  ];
  for (const [kind, pattern] of patterns) {
    for (const m of text.matchAll(pattern)) {
      if (kind === "ADDRESS" && /^\d/.test(m[0]) && (NEVER_A_STREET_RE.test(m[0]) || LAYOUT_BLOCK_RE.test(m[0]))) continue;
      push(m.index, m.index + m[0].length, kind);
    }
  }
  for (const m of text.matchAll(EMAIL_RE)) push(m.index!, m.index! + m[0].length, "EMAIL");
  for (const m of text.matchAll(URL_RE)) push(m.index!, m.index! + m[0].length, "URL");
  for (const m of text.matchAll(PHONE_RE)) if (isPhone(m[0])) push(m.index!, m.index! + m[0].length, "PHONE");
  for (const m of [...text.matchAll(SELF_NAME_RE), ...text.matchAll(SIGNED_NAME_RE)]) {
    const name = m[1];
    if (NOT_A_NAME.has(name.split(/\s+/)[0])) continue;
    const start = m.index! + m[0].lastIndexOf(name);
    push(start, start + name.length, "PERSON");
  }
  // "Priya Sharma" in a chat is often just "Priya" or "priya" later.
  const firstNames = extraNames.map((n) => n.split(/\s+/)).filter((w) => w.length > 1 && /^\p{L}{3,}$/u.test(w[0]) && !NOT_A_FIRST_NAME.test(w[0]))
    .flatMap(([first]) => [first, first.toLowerCase()]);
  for (const name of [...extraNames, ...new Set(firstNames)]) {
    if (name.length < 2) continue;
    const re = new RegExp(`(?<![\\p{L}\\p{N}])${escapeRegExp(name)}(?![\\p{L}\\p{N}])`, "gu");
    for (const m of text.matchAll(re)) push(m.index!, m.index! + m[0].length, "PERSON");
  }

  // Keep the earliest, longest span when two overlap.
  spans.sort((a, b) => a.start - b.start || b.end - a.end);
  const out: RawSpan[] = [];
  for (const s of spans) {
    const last = out[out.length - 1];
    if (last && s.start < last.end) continue;
    out.push(s);
  }
  return out;
}

export function escapeRegExp(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

// personNames: names to mask wherever they appear (thread speakers).
export function mask(original: string, personNames: string[] = []): Masked {
  const spans = collectSpans(original, personNames);
  const segments: Segment[] = [];
  const tokens: Record<string, string> = {};
  const tokenFor: Record<string, string> = {};
  const counters: Record<MaskKind, number> = { PERSON: 0, EMAIL: 0, PHONE: 0, URL: 0, ID: 0, HANDLE: 0, ADDRESS: 0, ORG: 0 };

  let masked = "";
  let cursor = 0;
  for (const s of spans) {
    if (s.start > cursor) {
      segments.push({
        type: "copy",
        maskStart: masked.length,
        maskEnd: masked.length + (s.start - cursor),
        origStart: cursor,
        origEnd: s.start,
      });
      masked += original.slice(cursor, s.start);
    }
    const value = original.slice(s.start, s.end);
    const key = `${s.kind}:${value.toLowerCase()}`;
    let token = tokenFor[key];
    if (!token) {
      counters[s.kind] += 1;
      token = `[${s.kind}_${counters[s.kind]}]`;
      tokenFor[key] = token;
      tokens[token] = value;
    }
    segments.push({
      type: "token",
      maskStart: masked.length,
      maskEnd: masked.length + token.length,
      origStart: s.start,
      origEnd: s.end,
      token,
    });
    masked += token;
    cursor = s.end;
  }
  if (cursor < original.length || original.length === 0) {
    segments.push({
      type: "copy",
      maskStart: masked.length,
      maskEnd: masked.length + (original.length - cursor),
      origStart: cursor,
      origEnd: original.length,
    });
    masked += original.slice(cursor);
  }
  return { original, masked, segments, tokens, tokenFor };
}

function segmentAt(m: Masked, maskOffset: number): Segment | null {
  for (const seg of m.segments) {
    if (maskOffset >= seg.maskStart && maskOffset < seg.maskEnd) return seg;
  }
  return null;
}

// Maps a [start, end) range in the masked text to the original text.
// A range that cuts through a token is widened to cover the whole original value.
export function toOriginalRange(m: Masked, maskStart: number, maskEnd: number): { start: number; end: number } | null {
  if (maskEnd <= maskStart) return null;
  const a = segmentAt(m, maskStart);
  const b = segmentAt(m, maskEnd - 1);
  if (!a || !b) return null;
  const start = a.type === "copy" ? a.origStart + (maskStart - a.maskStart) : a.origStart;
  const end = b.type === "copy" ? b.origStart + (maskEnd - b.maskStart) : b.origEnd;
  return { start, end };
}

// Maps an original-text offset to the masked text (used to find speakers).
export function toMaskedOffset(m: Masked, origOffset: number): number {
  for (const seg of m.segments) {
    if (origOffset >= seg.origStart && origOffset < seg.origEnd) {
      return seg.type === "copy" ? seg.maskStart + (origOffset - seg.origStart) : seg.maskStart;
    }
  }
  return m.masked.length;
}

// Puts the original values back into a string the model wrote (e.g. a value).
export function unmaskString(m: Masked, s: string): string {
  return s.replace(/\[(?:PERSON|EMAIL|PHONE|URL|HANDLE|ID|ADDRESS|ORG)_\d+\]/g, (t) => m.tokens[t] ?? t);
}

function normalizeForSearch(s: string): string {
  return s.replace(/[\u2018\u2019\u02bc]/g, "'").replace(/[\u201c\u201d]/g, '"');
}

// Finds a quote in the masked text. Exact match first; then a match that
// ignores case, curly quotes and runs of whitespace. Returns the masked range.
// Offsets already used by another item are skipped when there is another copy.
export function locateInMasked(
  m: Masked,
  quote: string,
  used: Set<number> = new Set(),
  // When the quote appears more than once, prefer a place this accepts.
  fits: (start: number, end: number) => boolean = () => true,
): { start: number; end: number } | null {
  const q = quote.trim().replace(/^["'“”‘’]+|["'“”‘’]+$/g, "").replace(/(?:\.\.\.|…)$/, "").trim();
  if (q.length === 0) return null;

  const hits: number[] = [];
  let i = m.masked.indexOf(q);
  while (i !== -1) {
    hits.push(i);
    i = m.masked.indexOf(q, i + 1);
  }
  if (hits.length > 0) {
    // "site" also sits inside "website", so whole words come first.
    const whole = hits.filter((h) => !/[\p{L}\p{N}]{2}/u.test(m.masked.slice(Math.max(0, h - 1), h + 1))
      && !/[\p{L}\p{N}]{2}/u.test(m.masked.slice(h + q.length - 1, h + q.length + 1)));
    const free = (whole.length ? whole : hits).filter((h) => !used.has(h));
    const start = free.find((h) => fits(h, h + q.length)) ?? free[0] ?? hits[0];
    return { start, end: start + q.length };
  }

  const pattern = normalizeForSearch(q)
    .split(/\s+/)
    .map((w) => escapeRegExp(w).replace(/'/g, "['\u2018\u2019\u02bc]").replace(/"/g, '["\u201c\u201d]'))
    .join("\\s+");
  const re = new RegExp(pattern, "gi");
  const fuzzyHits = [...m.masked.matchAll(re)];
  if (fuzzyHits.length === 0) return null;
  const free = fuzzyHits.filter((h) => !used.has(h.index!));
  const hit = free.find((h) => fits(h.index!, h.index! + h[0].length)) ?? free[0] ?? fuzzyHits[0];
  return { start: hit.index!, end: hit.index! + hit[0].length };
}
