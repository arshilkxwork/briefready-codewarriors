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
  String.raw`,\s*(?:(?:my|our|the)\s+)?budget\s+(?:is\s+)?[\w.₹$]+(?:\s+(?:lakhs?|hazaar|thousand))?\s+for\s+an?\b`,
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
    const next = REQUEST_RE.exec(sentence.slice(after));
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
