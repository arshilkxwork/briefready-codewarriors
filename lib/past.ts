// Finds the part of a sentence that describes work done before, so an old app and
// its price aren't read as this job. It ends where a new request starts:
// "I had an app made last year but now I need a website" covers only the app.

const PRODUCT = String.raw`(?:web\s?sites?|sites?|apps?|application|(?:web\s?|landing\s+)?pages?|stores?|shops?|portals?|logos?|(?:chat)?bots?|system|software|platform|portfolio|blog|tool|game)`;
// Up to three describing words. "An idea for an app" isn't an app.
const THING = String.raw`(?:an?|one|our|my|the|this|us\s+an?|me\s+an?)\s+(?:(?!(?:for|about|of|on|to|in|with|and|idea|plan)\b)[\w-]+\s+){0,3}?${PRODUCT}\b`;
const WHO = String.raw`\b(?:i|we|he|she|they)(?:\s+(?:have|had|already|once|also|previously|recently))*\s+`;
const PAST_RE = new RegExp([
  String.raw`${WHO}(?:had|got|bought|ordered|commissioned|launched)\s+${THING}`,
  String.raw`${WHO}(?:paid|spent|wasted|charged)\s+(?:[\w.,₹$]+\s+){1,4}?(?:for|on)\s+${THING}`,
  // "Get built a website" is still a request.
  String.raw`(?<!\b(?:get|getting|be|have)\s)\b(?:built|made|designed|developed|gave|sold)\s+${THING}`,
  String.raw`(?:\b(?:our|my|the|this|old)\s+)?(?:[\w-]+\s+)?\b${PRODUCT}\s+(?:was|were)\s+(?:\w+ly\s+)?(?:made|built|designed|developed|created|launched)\b`,
  String.raw`\b${PRODUCT}\s+(?:bhi\s+)?(?:ban(?:wa)?(?:ya|yi|aya|ayi)|kar?wa(?:ya|yi)|li(?:ya)?|ban(?:wa|a)i(?=\s+th[ai]\b))\b(?!\s+(?:ja|jae|jaye|jaaye)\w*)`,
].join("|"), "gi");
const REQUEST_RE = new RegExp([
  String.raw`\b(?:now|need\w*|want\w*|looking|require\w*|please|pls|this\s+time|should|must|would\s+like|instead|ab|chahiye|chaiye|banwan[ai]|banan[ai]|lekin|but)\b`,
  String.raw`\b(?:add\s+(?:karo|kro|kar\s+do|kar\s+dena)|(?:bana|laga|rakh)\s*(?:do|dena|dijiye))\b`,
  // These also describe old work ("an app to create lists"), so only as an order after a comma.
  String.raw`,\s*(?:(?:and|so|then|also|just)\s+)*(?:add|build|make|create|keep|code|move|design|develop)\b(?!\s+(?:was|were|is|are|had|got|quality|tha|thi|in\s+mind|sure)\b)`,
  // "Had an app made, budget 2 lakh" is the old price. "Budget 50k for a website" is new.
  String.raw`,\s*(?:(?:my|our|the)\s+)?budget\s+(?:is\s+)?(?:(?:of|rs\.?|inr|under|around|about|max)\s+){0,2}[\w.₹$]+(?:,\d+)*k?(?:\s+(?:lakhs?|hazaar|thousand|rupees))?\s+for\s+(?:an?|the)\s+(?:[\w-]+\s+){0,3}?${PRODUCT}\b`,
  String.raw`,\s*(?:an?\s+)?new\s+(?:[\w-]+\s+){1,3}?budget\b`,
].join("|"), "i");
// "We made a site on Wix. Please redesign it" is about that site.
const REWORK_LATER_RE = /\b(?:redesign|revamp|rebuild|redo|improve|fix|update|upgrade|maintain)\w*\s+(?:it|this|that|the\s+((?:web)?site|app))\b(?!\s+(?:later|baad)\b)/i;
const ADVICE_RE = /\b(?:i|we)\s+(?:(?:told|advised)\s+(?:him|her|them|(?:the|my|our)\s+client)|suggested|recommended)\b/i;
// The client's answer to that advice: "but he agreed to", ", she approved".
const DECIDED_RE = /\b(?:but|however|lekin)\b(?!\s+(?:he|she|they|(?:the\s+|my\s+|our\s+)?client)\s+(?:should|must|could|needs?)\b)|\b(?:he|she|they|client)\s+(?:wants?|wanted|agreed|approved|chose|decided|picked|confirmed|asked)\b/i;
const PRODUCT_RE = new RegExp(String.raw`\b${PRODUCT}\b`, "i");

function sentenceAround(text: string, at: number): [number, number] {
  const start = Math.max(...[".", "!", "?", "\n", ";"].map((c) => text.lastIndexOf(c, at - 1))) + 1;
  const end = text.slice(at).search(/[.!?;\n]/);
  return [start, end < 0 ? text.length : at + end];
}

// Where the new request starts. A budget "for the app" is the old price if the old project was the app.
function nextRequest(rest: string, old: string): RegExpExecArray | null {
  const m = REQUEST_RE.exec(rest);
  const thing = m && /\bfor\s+the\s+(?:[\w-]+\s+)*?([\w-]+)$/i.exec(m[0])?.[1];
  if (!m || !thing || !new RegExp(String.raw`\b${thing}\b`, "i").test(old)) return m;
  const later = REQUEST_RE.exec(rest.slice(m.index + m[0].length));
  if (later) later.index += m.index + m[0].length;
  return later;
}

// "Fix it" keeps the old project in this job, unless something new was named in between.
function reworked(rest: string, old: string): boolean {
  const m = REWORK_LATER_RE.exec(rest.slice(0, 120));
  if (!m) return false;
  return m[1] ? new RegExp(String.raw`${m[1].slice(-4)}\b`, "i").test(old) : !PRODUCT_RE.test(rest.slice(0, m.index));
}

// What the client had before, if the words from start to end are part of it.
export function pastProject(text: string, start: number, end: number, price = false): string | null {
  const [from, to] = sentenceAround(text, start);
  const sentence = text.slice(from, to);
  for (const m of sentence.matchAll(PAST_RE)) {
    if (REQUEST_RE.test(sentence.slice(0, m.index).split(",").pop() ?? "")) continue;
    const after = m.index + m[0].length;
    const next = nextRequest(sentence.slice(after), m[0]);
    // A new request may start before its verb: "had an app made, website chahiye".
    const comma = next ? sentence.lastIndexOf(",", after + next.index) : -1;
    const stop = next ? (comma >= after ? comma : after + next.index) : sentence.length;
    // The old price stays in the past even when the old project doesn't.
    if (!price && reworked(text.slice(from + stop), m[0])) continue;
    if (start - from >= m.index && end - from <= stop) {
      return sentence.slice(m.index, stop).trim().split(/\s+/).slice(0, 8).join(" ");
    }
  }
  return null;
}

// "Client wants a website. I told him an app is better."
export function ownAdvice(text: string, start: number): string | null {
  const [from] = sentenceAround(text, start);
  const before = text.slice(from, start);
  const advice = ADVICE_RE.exec(before);
  return advice && !DECIDED_RE.test(before.slice(advice.index + advice[0].length)) ? advice[0] : null;
}

const EARLIER_WISH_RE = /\b(?:i|we)(?:\s+had|['’]d)\s+(?:\w+ly\s+|also\s+)?(?:said|asked|mentioned|requested|wanted|told|suggested|planned)\b/i;
// What drops or changes the earlier wish: "skip it", "not needed now", "changed my mind".
const LINK = String.raw`(?:(?:but|and|now|then|so|actually|please|sorry|lekin|par|ab|earlier|before|it|its|it['’]s|that|that['’]s|this|is|are|they|they['’]re|we['’]re|i['’]m|we|i|am|you|can|abhi|usko|isko|woh|wo)[\s,]+)*`;
// "No longer need cart" and "not sure about chat" are about something else.
const DROPPED = String.raw`(?:(?:skip|drop|leave|cancel|remove|forget|scrap|ignore|change)\s+(?:it|that|this|them|these|those|both|all)\b|(?:skip|cancel|drop|hata|rehne|chhod|chod)\s+(?:karo|kar\s+do|do|dena)\b|(?:not|no\s+longer|don['’]?t|do\s+not)\s+(?:really\s+)?(?:needed|required|necessary|anymore|any\s+more|now|sure\b(?!\s+(?:about|on|of)\s+(?!(?:it|that|this|them|these|those|both|all)\b))|(?:need|want)\s+(?:it|that|this|them|both))\b|no\s+longer\b(?!\s+(?:need|want|require)s?\s+(?!(?:it|that|this|them|these|those|both|all|any|to)\b)[\p{L}\p{N}])|chang(?:ed|ing)\s+(?:my|our)\s+minds?\b|(?:nahi|nhi)\s+(?:chahiye|chaiye)\b)`;
const DROPPED_RE = new RegExp(String.raw`(?:^|,|\b(?:but|lekin|par|however|and|earlier|before)\b)[\s,]*${LINK}${DROPPED}`, "iu");
const DROPPED_NEXT_RE = new RegExp(String.raw`^\W*${LINK}${DROPPED}`, "iu");
const REPLACED_RE = /\binstead\b(?!\s+of\b)|\b(?:but|lekin)\s+(?:now|ab)\b(?![^.?!\n]*\b(?:also|too|as\s+well)\b)/i;
// For a number, "but now" only counts when a new number follows: "50k but now 70k".
const NEW_NUMBER_RE = /\binstead\b(?!\s+of\b)|\b(?:but|lekin)\s+(?:now|ab)\b[^.?!\n\d]{0,20}\d/i;
const NEW_AMOUNT_RE = /\b(?:but|now|actually|make\s+it|lekin|ab)\s+(?:(?:now|it|is|it['’]s|budget|only|to|make)\s+)*(?:(?:₹|rs\.?|inr)\s*\d[\d,.]*|\d[\d,.]*\s*(?:k|lakhs?|hazaar|thousand)\b|\d[\d,]*(?=\s*(?:[.,;!?\n]|$)))/i;
const DROP_WORDS = String.raw`(?<!(?:don['’]?t|not|never)\s+)\b(?:skip|drop|leave|cancel|remove|forget|scrap|ignore|instead\s+of|in\s+(?:place|lieu)\s+of|rather\s+than|(?:don['’]?t|do\s+not|no\s+longer)\s+(?:need|want))\s+(?:the\s+|a\s+)?`;
const DROPPED_BEFORE_RE = new RegExp(`${DROP_WORDS}$`, "i");

// "Forget the blog", "no blog", but not "no blog comments".
function droppedByName(item: string, rest: string): RegExpExecArray | null {
  const words = item.replace(/[^\p{L}\p{N}\s]/gu, "").trim().replace(/\s+/g, String.raw`\s+`);
  if (!words) return null;
  const refused = new RegExp(String.raw`(?:${DROP_WORDS}|\b(?:no|not)\s+(?:(?:really\s+)?sure\s+(?:about|on|of)\s+)?(?:the\s+|a\s+)?)${words}\b(?=\s*(?:[.,;!?\n]|$|(?:now|any\s*more|please|and|but|for\s+now)\b))`, "iu");
  const unneeded = new RegExp(String.raw`\b${words}\s+(?:(?:is|are|ab)\s+)?(?:(?:not|no\s+longer)\s+(?:needed|required|necessary)|(?:nahi|nhi)\s+(?:chahiye|chaiye))\b`, "iu");
  return refused.exec(rest) ?? unneeded.exec(rest);
}
// An adjacent replacement of the page count, not "make that 9 products".
const NEW_PAGES_RE = /^\s*(?:pages?\s*)?(?:[,.;-]\s*)?((?:(?:actually|please|now|but)\s+)*make\s+(?:it|that)\s+(\d+)(?:\s*pages?\b)?)(?=\s*(?:[.,;!?\n]|$))/i;
export function pageCorrectionAfter(rest: string) {
  const hit = NEW_PAGES_RE.exec(rest);
  if (!hit) return null;
  const quote = hit[1].trimEnd();
  return { quote, value: hit[2], offset: hit[0].indexOf(hit[1]) };
}

// A pronoun can withdraw the immediately preceding decision. Stay in the
// same speaker turn and don't reach past another named requirement.
const WITHDRAWAL_RE = /^[ \t]*(?:[.!?;,][ \t]*)?(?:(?:but|actually|however)[, \t]+)?(?:that(?:['’]s| is) no longer the case|(?:we|i) no longer (?:need|want|require) (?:it|that|this)|(?:we|i)(?:['’]ve| have)? changed (?:our|my) minds?|(?:it|that)(?:['’]s| is) no longer (?:needed|required|wanted))\b(?=[ \t]*(?:[.!?;,]|$))/i;
export function withdrawalAfter(after: string): string | undefined {
  return WITHDRAWAL_RE.exec(after)?.[0].replace(/^[.!?;,\s]+/, "");
}

// "We had said 7 pages, make it 4": the 7 was replaced, so it can't be Confirmed.
export function revisedLater(text: string, start: number, end: number, field: string): string | null {
  const [from, to] = sentenceAround(text, start);
  const next = field === "pages" ? NEW_PAGES_RE.exec(text.slice(end)) : null;
  if (next) return next[0].replace(/^\W*(?:pages?\W*)?/i, "").trim();
  if (!EARLIER_WISH_RE.test(text.slice(from, start))) return null;
  const rest = text.slice(end, to);
  const [, until] = sentenceAround(text, Math.min(to + 1, text.length));
  const number = field === "budget" || field === "pages";
  const hit = DROPPED_BEFORE_RE.exec(text.slice(from, start))
    ?? DROPPED_RE.exec(rest)
    ?? droppedByName(text.slice(start, end), text.slice(end, until))
    ?? (number ? NEW_NUMBER_RE : REPLACED_RE).exec(rest)
    ?? (field === "budget" ? NEW_AMOUNT_RE.exec(rest) : null)
    // The change often comes in the next sentence: "I had asked for a blog. Skip it."
    ?? DROPPED_NEXT_RE.exec(text.slice(to, until));
  return hit ? hit[0].replace(/^\W+/, "").trim() : null;
}

// Limit these cues to the named item. A new instruction can follow the
// old list without punctuation ("postpone login and add a cart").
const OLD_DOCUMENT = String.raw`(?:old|earlier|prior|previous|original|outdated|superseded|last)\s+(?:quotes?|quotations?|proposals?|briefs?|scope|estimates?|contracts?|specs?|plans?|drafts?|versions?)\b`;
const OLD_LIST = new RegExp(String.raw`\b${OLD_DOCUMENT}\s+(?:had|included|listed|mentioned|contained|covered|specified|called for)\b|\b(?:in|on|from|under)\s+(?:(?:our|the|my|an?)\s+)?${OLD_DOCUMENT}`, "i");
const OLD_ITEM = new RegExp(String.raw`^\s+(?:(?:is|was|were|are|had been)\s+)?(?:(?:included|listed|mentioned|covered|specified)\s+)?(?:in|on|from|under)\s+(?:(?:our|the|my|an?)\s+)?${OLD_DOCUMENT}`, "i");
const DEFER = /\b(?:postpon(?:e[ds]?|ing)|deferr?(?:ed|ing)|defers?|put off|pushed back|push back|shelv(?:e[ds]?|ing))\b/i;
const OLD_PROJECT = /^\s+(?:was|were|had been)\s+(?:only\s+)?(?:for|part of|on|in)\s+(?:(?:our|my|the|an?)\s+)?(?:old|earlier|prior|previous|original|last)\s+(?:site|website|app|build|project|release|version|quote|brief|proposal)\b/i;
const HELD = /^\s+(?:(?:is|are|was|were|has been|have been|will be|should be|can be)\s+)?(?:postponed|deferred|on hold|shelved|pushed back|superseded|replaced)\b/i;

// A shared predicate can follow a list ("login, blog and gallery were
// postponed"). Stop at a verb or a new subject, and never cross sentences.
function listPredicate(after: string): string | undefined {
  let rest = after;
  for (let n = 0; n < 12; n++) {
    const hit = OLD_ITEM.exec(rest) ?? OLD_PROJECT.exec(rest) ?? HELD.exec(rest);
    if (hit) {
      if (n > 0 && /^\s+(?:is|was|has)\b/i.test(rest)) break;
      return hit[0].trim();
    }
    const next = /^[ \t]*(?:,[ \t]*(?:and[ \t]+)?|and[ \t]+)(?!(?:we|i|they|please|now|add|need|include|keep|build|the client)\b)[\w-]+(?:[ \t]+(?!and\b)[\w-]+)??(?=[ \t]*(?:,|\band\b|\b(?:was|were|is|are|has|have|will|should|can|in|on)\b))/i.exec(rest);
    if (!next) break;
    rest = rest.slice(next[0].length);
  }
}

export function outdatedScope(before: string, after: string): string | undefined {
  const predicate = listPredicate(after);
  if (predicate) return predicate;
  const lead = before.split(/[.!?;\n]|\b(?:but|however|instead)\b|(?:,|\band\b)\s*(?=(?:now\s+)?(?:(?:we|i)\s+)?(?:need|want|require|please|add|include|keep|build|approved|decided to|agreed to)\b)/i).pop() ?? "";
  const cue = OLD_LIST.exec(lead) ?? DEFER.exec(lead)
    ?? (/^\s+with\b/i.test(after) ? /\b(?:replaced?|swapped|swapping|replacing)\s+(?:(?:the|a)\s+)?$/i.exec(lead) : null);
  return cue?.[0].trim();
}

// Read only the clause containing the item, even when a provider quotes a
// whole sentence. "We discussed X and now we need Y" commits only to Y.
export function uncommittedScope(before: string, after: string): string | undefined {
  const lead = before.split(/[.!?;,\n]|\b(?:but|however|instead)\b|\band\s+(?=(?:now\s+)?(?:(?:we|i)\s+)?(?:need|want|require|decided to|agreed to|please)\b)/i).pop() ?? "";
  const past = /\b(?:we|i)(?:['’]ve|\s+have)?\s+(?:(?:originally|once|previously|initially|earlier|already)\s+)?(?:wanted|needed|required|discussed|considered|talked about|(?:were|was) going to|(?:are|am) (?:dropping|removing))\b/i.exec(lead);
  if (past) return past[0];
  const existing = /\b(?:we|i)\s+(?:have|own)\s+(?:(?:an?|the|our|my)\s+)?$/i.test(lead) && /^\s+already\b/i.exec(after);
  if (existing) return existing[0].trim();
  return /^(?:\s+was\s+(?:a must|needed|required|wanted)|[ \t]*[,;][ \t]*(?:but )?not now)\b/i.exec(after)?.[0].trim();
}
