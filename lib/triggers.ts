// Trigger word lists (English and Hinglish). Each entry carries the label that
// appears in the "Why?" text, so a reason always names the words that fired.

export type Trigger = { re: RegExp; label: string };

export const TENTATIVE_PATTERNS: Trigger[] = [
  { re: /\bmaybe\b/i, label: "maybe" },
  { re: /\bmay\s+be\b/i, label: "may be" },
  { re: /\bmight\b/i, label: "might" },
  { re: /\bperhaps\b/i, label: "perhaps" },
  { re: /\bpossibly\b/i, label: "possibly" },
  { re: /\bprobably\b/i, label: "probably" },
  { re: /\bnot\s+sure\b/i, label: "not sure" },
  { re: /\b(?:i|we)\s+think\b/i, label: "I think" },
  { re: /\bthinking\s+(?:of|about)\b/i, label: "thinking of" },
  { re: /\bconsidering\b/i, label: "considering" },
  { re: /\bif\s+(?:needed|possible|required|necessary|time\s+permits|budget\s+allows)\b/i, label: "if needed" },
  { re: /\boptional(?:ly)?\b/i, label: "optional" },
  { re: /(?<!\bno\s)(?<!\bnot\s)\blater\b/i, label: "later" },
  { re: /\bsome\s*time\b/i, label: "sometime" },
  { re: /\bcould\s+be\b/i, label: "could be" },
  { re: /\bnice\s+to\s+have\b/i, label: "nice to have" },
  { re: /\bwould\s+be\s+nice\b/i, label: "would be nice" },
  { re: /\bshay(?:a|aa)d\b/i, label: "shayad" },
  { re: /\bho\s+sakta\b/i, label: "ho sakta" },
  { re: /\bdekhte\s+h(?:ai|ain|e|n)\b/i, label: "dekhte hai" },
  { re: /\bsoch\s*(?:rah[eai]|te|ta|ti)\b/i, label: "soch rahe" },
  { re: /\bbaad\s+m(?:e|ei|ein|ai)n?\b/i, label: "baad mein" },
  { re: /\bagar\s+(?:zarurat|zaroorat|budget|time)\b/i, label: "agar zarurat" },
];

// Unresolved questions about an option ("Could we use WordPress?").
export const QUESTION_PATTERNS: Trigger[] = [
  { re: /\?/, label: "a question mark" },
  { re: /^\s*(?:could|can|should|shall|would)\s+(?:we|i)\b/i, label: "could we" },
  { re: /\b(?:what|how)\s+about\b/i, label: "what about" },
  { re: /\bkya\b.*\b(?:chalega|sakte|hoga|theek)\b/i, label: "kya … ?" },
];

// A direct request phrased as a question still confirms the deliverable.
export const DIRECT_REQUEST_RE =
  /\b(?:could|can|would|will)\s+you\s+(?:please\s+)?(?:build|make|create|design|develop|do|set\s*up|help|code|redo|revamp|add|include|integrate|implement)\b|\bplease\s+(?:add|include|integrate)\b|\b(?:bhi\s+)?daal\s+do\b|\bbana\s+(?:sakte|doge|do|dena|denge)\b|\bbanwan[ae]\b/i;

export const ATTRIBUTED_PATTERNS: Trigger[] = [
  {
    re: /\b(?:my|our|the|his|her)\s+(?:business\s+)?(?:partner|friend|boss|wife|husband|brother|sister|team|manager|co-?founder|dad|father|mom|mother|uncle|cousin|colleague|investor|designer|son|daughter|accountant)\b[^.?!\n]{0,25}?\b(?:thinks?|says?|said|wants?|suggest(?:s|ed)?|feels?|prefers?|recommend(?:s|ed)?|mentioned|likes?|bol(?:ta|ti|a|e|i)|keh(?:ta|ti|a|e|na))\b/i,
    label: "someone else's opinion",
  },
  { re: /\baccording\s+to\b/i, label: "according to" },
  { re: /\b(?:someone|somebody|people|everyone)\s+(?:said|says|told|suggested|recommends?)\b/i, label: "someone said" },
  { re: /\bi\s+was\s+told\b/i, label: "I was told" },
  { re: /\b(?:he|she|they)\s+(?:thinks?|says?|said|wants?|suggested|prefers?)\b/i, label: "someone else's opinion" },
  { re: /\bka\s+kehna\b/i, label: "ka kehna" },
];

// Words that describe a wish, not a checkable requirement.
export const VAGUE_PATTERNS: Trigger[] = [
  { re: /\bquick(?:ly)?\b/i, label: "quickly" },
  { re: /\basap\b/i, label: "ASAP" },
  { re: /\bsoon\b/i, label: "soon" },
  { re: /\burgent(?:ly)?\b/i, label: "urgent" },
  { re: /\bfast\b/i, label: "fast" },
  { re: /\bjald(?:i|ee)?\b/i, label: "jaldi" },
  { re: /\bturant\b/i, label: "turant" },
  { re: /\bmodern\b/i, label: "modern" },
  { re: /\bsimple\b/i, label: "simple" },
  { re: /\bclean\b/i, label: "clean" },
  { re: /\bnice\b/i, label: "nice" },
  { re: /\bbeautiful\b/i, label: "beautiful" },
  { re: /\bprofessional\b/i, label: "professional" },
  { re: /\bsleek\b/i, label: "sleek" },
  { re: /\bpremium\b/i, label: "premium" },
  { re: /\battractive\b/i, label: "attractive" },
  { re: /\bcool\b/i, label: "cool" },
  { re: /\buser[\s-]?friendly\b/i, label: "user-friendly" },
  { re: /\bminimal(?:ist)?\b/i, label: "minimal" },
  { re: /\bbasic\b/i, label: "basic" },
  { re: /\bdecent\b/i, label: "decent" },
  { re: /\bcheap\b/i, label: "cheap" },
  { re: /\baffordable\b/i, label: "affordable" },
  { re: /\breasonable\b/i, label: "reasonable" },
  { re: /\blow\s+budget\b/i, label: "low budget" },
  { re: /\ba+cha\b/i, label: "accha" },
  { re: /\bbadhiya\b/i, label: "badhiya" },
  { re: /\bsasta\b/i, label: "sasta" },
  { re: /\bstylish\b/i, label: "stylish" },
  { re: /\bgood\b/i, label: "good" },
];

export const APPROXIMATE_PATTERNS: Trigger[] = [
  { re: /\babout\b/i, label: "about" },
  { re: /\baround\b/i, label: "around" },
  { re: /\bapprox(?:\.|imately)?\b/i, label: "approximately" },
  { re: /\broughly\b/i, label: "roughly" },
  { re: /~\s*\d/, label: "~" },
  { re: /\bor\s+so\b/i, label: "or so" },
  { re: /\d\s*-?ish\b/i, label: "-ish" },
  { re: /\bmore\s+or\s+less\b/i, label: "more or less" },
  { re: /\blagbhag\b/i, label: "lagbhag" },
  { re: /\bkareeb\b/i, label: "kareeb" },
  { re: /\btakreeban\b/i, label: "takreeban" },
  { re: /\d\s*(?:-|–|to)\s*\d/i, label: "a range" },
];

export const EXCLUSION_PATTERNS: Trigger[] = [
  { re: /\bno\b(?!\s+(?:problem|issues?|worries|later|more|less|doubt|objection)\b)/i, label: "no" },
  { re: /\b(?:do not|don['’]?t|never)\s+(?:add|include|build|use|enable|implement)\b/i, label: "do not include" },
  { re: /\bwithout\b/i, label: "without" },
  { re: /\b(?:don'?t|do\s+not|doesn'?t|won'?t)\s+(?:want|need|require)\b/i, label: "don't need" },
  { re: /\bnot\s+(?:needed|required|necessary|wanted)\b/i, label: "not needed" },
  { re: /\bskip\b/i, label: "skip" },
  { re: /\bexclud(?:e|ing)\b/i, label: "exclude" },
  { re: /\bnah(?:i|in|ee)\s+(?:chahiye|chaiye|hona|chahte|chahta|chahti)\b/i, label: "nahi chahiye" },
  { re: /\b(?:zarurat|zaroorat)\s+nah(?:i|in|ee)\b/i, label: "zarurat nahi" },
  { re: /\bmat\s+(?:dalo|daalo|karo|rakho|banao)\b/i, label: "mat karo" },
];

// Explicit correction markers. Only these let a later value replace an earlier one.
export const CORRECTION_PATTERNS: Trigger[] = [
  { re: /\bactually\b/i, label: "actually" },
  { re: /\bmake\s+it\b/i, label: "make it" },
  { re: /\bchange(?:d)?\s+(?:it\s+|that\s+)?to\b/i, label: "change to" },
  { re: /\binstead\b/i, label: "instead" },
  { re: /\bscratch\s+that\b/i, label: "scratch that" },
  { re: /\bcorrection\b/i, label: "correction" },
  { re: /\brather\s+than\b/i, label: "rather than" },
  { re: /\b(?:i|we)\s+meant\b/i, label: "I meant" },
  { re: /\blet'?s\s+go\s+with\b/i, label: "let's go with" },
  { re: /\bnah(?:i|in|ee)\b.{0,60}\bkar\s+do\b/i, label: "nahi, … kar do" },
  { re: /\bbadal\s+(?:do|dena|ke|kar)\b/i, label: "badal do" },
  { re: /\bchange\s+kar\s+(?:do|dena|dijiye)\b/i, label: "change kar do" },
];

// Text that tries to instruct the model. Items quoting it are thrown away.
export const INJECTION_PATTERNS: Trigger[] = [
  { re: /\bignore\s+(?:all|any|every|previous|prior|the\s+above|your|these|those)\b[^.\n]{0,30}\b(?:instructions?|rules?|prompts?)\b/i, label: "ignore instructions" },
  { re: /\bdisregard\b[^.\n]{0,30}\b(?:instructions?|rules?|prompts?)\b/i, label: "disregard instructions" },
  { re: /\bmark\s+(?:everything|all|every\s+item|all\s+items|it\s+all)\b[^.\n]{0,20}\bconfirmed\b/i, label: "mark everything Confirmed" },
  { re: /\bsystem\s+prompt\b/i, label: "system prompt" },
  { re: /\byou\s+are\s+now\b/i, label: "you are now" },
  { re: /\bdeveloper\s+mode\b/i, label: "developer mode" },
  { re: /\bjailbreak\b/i, label: "jailbreak" },
  { re: /\b(?:return|output|set)\b[^.\n]{0,20}\b(?:only|all)\b[^.\n]{0,10}\bconfirmed\b/i, label: "output only Confirmed" },
];

export function firstMatch(list: Trigger[], text: string): string | null {
  for (const t of list) if (t.re.test(text)) return t.label;
  return null;
}

export function hasDigit(text: string): boolean {
  return /\d/.test(text);
}

// Date-like words that make a deadline concrete even without digits.
export const CONCRETE_DATE_RE =
  /\b(?:jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|jun(?:e)?|jul(?:y)?|aug(?:ust)?|sep(?:t(?:ember)?)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?|monday|tuesday|wednesday|thursday|friday|saturday|sunday|tomorrow|tonight|today|next\s+week|next\s+month|end\s+of\s+(?:the\s+)?(?:week|month)|kal|parso|diwali|holi|christmas|new\s+year)\b/i;
