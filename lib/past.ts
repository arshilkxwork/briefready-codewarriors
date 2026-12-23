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
const REQUEST_RE = /\b(?:now|need\w*|want\w*|looking|require\w*|please|pls|this\s+time|should|must|would\s+like|instead|ab|chahiye|chaiye|banwan[ai]|banan[ai]|lekin|but)\b/i;
// "We made a site on Wix. Please redesign it" is about that site.
const REWORK_LATER_RE = /\b(?:redesign|revamp|rebuild|redo|improve|fix|update|upgrade|maintain)\w*\s+(?:it|this|that|the\s+(?:web)?(?:site|app))\b/i;
const ADVICE_RE = /\bi\s+(?:(?:told|advised)\s+(?:him|her|them|(?:the|my)\s+client)|suggested|recommended)\b/i;

function sentenceAround(text: string, at: number): [number, number] {
  const start = Math.max(...[".", "!", "?", "\n", ";"].map((c) => text.lastIndexOf(c, at - 1))) + 1;
  const end = text.slice(at).search(/[.!?;\n]/);
  return [start, end < 0 ? text.length : at + end];
}

// What the client had before, if the words from start to end are part of it.
export function pastProject(text: string, start: number, end: number): string | null {
  const [from, to] = sentenceAround(text, start);
  const sentence = text.slice(from, to);
  for (const m of sentence.matchAll(PAST_RE)) {
    if (REQUEST_RE.test(sentence.slice(0, m.index).split(",").pop() ?? "")) continue;
    if (REWORK_LATER_RE.test(text.slice(from + m.index, to + 80))) continue;
    const after = m.index + m[0].length;
    const next = REQUEST_RE.exec(sentence.slice(after));
    // A new request may start before its verb: "had an app made, website chahiye".
    const comma = next ? sentence.lastIndexOf(",", after + next.index) : -1;
    const stop = next ? (comma >= after ? comma : after + next.index) : sentence.length;
    if (start - from >= m.index && end - from <= stop) {
      return sentence.slice(m.index, stop).trim().split(/\s+/).slice(0, 8).join(" ");
    }
  }
  return null;
}

// "Client wants a website. I told him an app is better."
export function ownAdvice(text: string, start: number): string | null {
  const [from] = sentenceAround(text, start);
  return ADVICE_RE.exec(text.slice(from, start))?.[0] ?? null;
}
