// Words that can cost more than the price shows. The client did ask for these, so
// their status doesn't change. The freelancer sees a warning before quoting.
import { hinglish } from "./hindi";
import { parseThread } from "./threads";
import { BACKGROUND_PATTERNS, OTHER_PRICE_PATTERNS, firstMatch } from "./triggers";

export type CostlyTerm = { quote: string; kind: "open-ended" | "extra-cost"; advice: string };

const EXTRA = String.raw`(?:hosting|domain(?:\s+name)?|maintenance|SSL|stock\s+(?:photos?|images?))`;
const ROUNDS = String.raw`(?:revisions?|changes|edits|corrections|iterations|rounds)`;
const NOT_A_PRICE = "resorts?|hotels?|holidays?|tours?|trips?|travel|vacations?|stays?|packages|deals|weddings?|cruises?";
// The client decides when it ends: "whenever I ask", "until we're happy", "jitni baar bolu".
const OURS = String.raw`(?:i|we|the\s+client|client|my\s+(?:boss|partner|team)|our\s+team|main|hum)`;
const PLEASED = String.raw`(?:happy|satisfied|pleased|content|ok(?:ay)?|sure|like\s+it|love\s+it|approve|say\s+(?:so|stop|ok(?:ay)?)|it(?:['’]?s|\s+is)\s+(?:perfect|right|done))`;
const NO_END = String.raw`(?:when\s+(?:i|we)\s+(?:want|need|ask|request)\w*|(?:whenever|any\s?time|every\s?time|each\s+time|as\s+(?:often|many(?:\s+times)?|much|long)\s+as|as\s+and\s+when|however\s+(?:often|many(?:\s+times)?)|until|till)\s+${OURS}(?:['’]\w+)?\s+(?:\w+\s+){0,2}?(?:want|need|ask|request|like|wish|feel|say|demand|require|${PLEASED})\w*|(?:until|till)\s+(?:\w+\s+){0,2}?(?:satisfied|happy|satisfaction|perfect|approved)|(?:without|with\s+no)\s+(?:any\s+)?(?:limits?|cap|restrictions?)|on\s+demand|(?:jitni|jitne)\s+(?:baar|bar|marzi)|jab\s+tak\s+(?:[\w]+\s+){0,3}?(?:pasand|satisf\w+|khush|the+k|sahi|final|bol\w*))`;
const REDO = String.raw`(?:revis(?:e|ing)|redo(?:ing)?|rework(?:ing)?|(?:keep\s+)?(?:chang|edit|tweak|adjust|correct|updat)ing|(?:make|do|give|provide|expect|want|need|ask\s+for|request)\s+(?:\w+\s+){0,2}?${ROUNDS})`;
const ALL_OF_IT = "Agree how many rounds the price covers.";
const RULES: { kind: CostlyTerm["kind"]; re: RegExp; advice: string; needsPrice?: true; open?: true }[] = [
  { kind: "open-ended", re: new RegExp(String.raw`\b(?:unlimited|endless|as\s+many)\s+(?:free\s+)?(?:design\s+)?${ROUNDS}\b`, "gi"), advice: "Agree how many rounds the price covers." },
  { kind: "open-ended", re: new RegExp(String.raw`\b(?:any\s+number\s+of|an?\s+unlimited\s+(?:number|amount)\s+of|infinite|uncapped|unrestricted|no\s+(?:limits?|cap|restrictions?)\s+(?:on|to|for)\s+(?:the\s+)?(?:number\s+of\s+)?)\s*(?:free\s+)?(?:design\s+)?${ROUNDS}\b|\b(?:don['’]?t|do\s+not|never)\s+(?:limit|cap|restrict)\s+(?:the\s+|our\s+|my\s+)?(?:number\s+of\s+)?${ROUNDS}\b|\b${ROUNDS}\s+(?:(?:should|must|will|are|is|be|to)\s+){1,2}(?:not\s+(?:be\s+)?limited|unlimited|endless)\b`, "gi"), advice: ALL_OF_IT, open: true },
  { kind: "open-ended", re: new RegExp(String.raw`\b(?:${ROUNDS}|${REDO})\b(?:\s+(?!(?:but|and|or)\b)[\w'’]+){0,5}?\s*,?\s+${NO_END}\b|\b${NO_END}[\s,]+(?:[\w'’]+\s+){0,4}?(?:${ROUNDS}|${REDO})\b`, "gi"), advice: ALL_OF_IT, open: true },
  { kind: "open-ended", re: /\b(?:unlimited|lifetime)\s+(?:free\s+)?(?:support|maintenance|updates|hosting|pages|designs|concepts)\b/gi, advice: "Agree an amount or an end date." },
  { kind: "extra-cost", re: new RegExp(String.raw`\b(?:including|includes?|incl\.?|included|with\s+free|free)\s+(?:the\s+)?(?:${EXTRA}\s*(?:,|and|&|\+)\s*)?${EXTRA}\b|\b${EXTRA}(?:\s+(?:and|&)\s+${EXTRA})?\s+(?:(?:is|are|should\s+be|must\s+be)\s+)?(?:included|free)\b`, "gi"), advice: "Add this cost to your price, or agree who pays." },
  { kind: "extra-cost", re: new RegExp(String.raw`\ball[\s-]+inclusive\b(?!\s+(?:${NOT_A_PRICE})\b)|\ball[\s-]+in(?=\s*(?:[.,!?;)\n]|$))|\b(?:everything|sab(?:\s+kuch)?)\s+(?:is\s+)?includ(?:ed|e|ing)\b|\b(?:including|includes|inclusive\s+of)\s+everything\b`, "gi"), advice: "Ask what this covers, such as hosting, domain and tax.", needsPrice: true },
];
// "60k all inclusive" is about the price. "Our all-inclusive resort" isn't.
const PRICE_RE = /[₹$€£]\s*\d|\b\d{1,3}(?:,\d{2,3})+\b|\b\d{5,7}\b|\b\d[\d,.]*\s*(?:k|thousand|haz+a+r|lakhs?|lacs?|crores?|cr|rupees?|rs|inr|usd|eur|gbp|dollars?|euros?|pounds?)\b|\b(?:rs\.?|inr|usd|eur|gbp)\s*\d|\b(?:budget|price|cost|quote|rate|pay|paise)\b/i;
const PRODUCT_EDIT_RE = /\b(?:users?|customers?|visitors?|members?|patients?|students?|staff|admins?|they|people|system|app|site|website|page|dashboard|panel|cms|notif\w*|alerts?|able\s+to|where|(?:so\s+(?:that\s+)?|and\s+)(?:i|we)\s+can)\b[^.!?;\n]*$/i;
const REFUSED_RE = /\b(?:no|not|without|excluding|except|don['’]?t|doesn['’]?t|isn['’]?t|aren['’]?t)\s+(?:[\w'’]+\s+){0,3}$/i;
// "3 revisions" in a later message settles "unlimited revisions".
const ROUNDS_AGREED_RE = new RegExp(String.raw`\b(?:\d+|one|two|three|four|five)\s+(?:rounds?\s+of\s+)?${ROUNDS}\b`, "i");

export function costlyTerms(text: string): CostlyTerm[] {
  const found: (CostlyTerm & { at: number })[] = [];
  for (const { kind, re, advice, needsPrice, open } of RULES) {
    for (const m of text.matchAll(re)) {
      const start = Math.max(...[".", "!", "?", "\n", ";"].map((c) => text.lastIndexOf(c, m.index - 1))) + 1;
      const end = m.index + m[0].length;
      const sentence = text.slice(start, end + text.slice(end).search(/[.!?;\n]|$/));
      // "Budget 60k. All inclusive." puts the price in the sentence before.
      const alone = sentence.trim().split(/\s+/).length <= 3;
      if (needsPrice && !PRICE_RE.test(hinglish(alone ? text : sentence))) continue;
      if (/^\s*Q:/.test(sentence) || REFUSED_RE.test(text.slice(start, m.index))) continue;
      if (firstMatch(BACKGROUND_PATTERNS, sentence) || firstMatch(OTHER_PRICE_PATTERNS, sentence)) continue;
      if (/revision|change|edit|correction|iteration|round/i.test(m[0]) && ROUNDS_AGREED_RE.test(text.slice(end))) continue;
      // "Three revisions whenever we ask" has a limit. "They can edit it whenever they want" is the product.
      if (open && (/\b(?:\d+|one|two|three|four|five)\s+(?:\w+\s+){0,2}$/i.test(text.slice(start, m.index)) || ROUNDS_AGREED_RE.test(m[0]) || PRODUCT_EDIT_RE.test(text.slice(start, m.index)))) continue;
      if (open && found.some((f) => f.at < end && f.at + f.quote.length > m.index)) continue;
      const quote = m[0].replace(/\s+/g, " ");
      if (!found.some((f) => f.quote.toLowerCase() === quote.toLowerCase())) found.push({ quote, kind, advice, at: m.index });
    }
  }
  return found.sort((a, b) => a.at - b.at).map(({ quote, kind, advice }) => ({ quote, kind, advice }));
}

const FILLER = String.raw`(?:web|site|the|an?|and|with|for|is|are|free|incl\.?|includ(?:ing|es?|ed)|exclud(?:ing|es?|ed)|no|yearly|lifetime|unlimited|\d+|one|years?|months?|names?|certificate|[&,+])`;
const SERVICE_RE = new RegExp(String.raw`^(?:${FILLER}(?!\w)\s*)*\b(?:hosting|domain|SSL|maintenance)\b(?:\s*(?:${FILLER}|hosting|domain|SSL|maintenance)(?!\w))*$`, "i");
const ALLOWANCE_RE = new RegExp(String.raw`^(?:(?:unlimited|endless|free|as|many|up|to|with|includ(?:ing|es)|\d+|one|two|three|four|five|rounds?|of|design)\s+)+${ROUNDS}(?:\s+(?:included|free|allowed|as\s+(?:i|we)\s+(?:want|need|like)))?$`, "i");
// "Hosting included" or "3 revisions": what the price covers. It isn't a function
// of the product, and "WordPress hosting" still names a platform.
export const isServiceTerm = (value: string) => SERVICE_RE.test(value.trim()) || ALLOWANCE_RE.test(value.trim());

const FINISH_RE = /^\s*A:|\b(?:done|finish\w*|complet\w*|after|once|when|until|accept\w*|approv\w*|final)\b/i;
// The AI may file these under "Done when" or Platform. "Finished after 3 revisions" does belong there.
export function mislabelledService(field: string, value: string, quote: string, text: string): boolean {
  if (!isServiceTerm(value)) return false;
  if (field === "platform") return true;
  if (field !== "definitionOfDone" || FINISH_RE.test(quote)) return false;
  const at = text.indexOf(quote);
  return at < 0 || !FINISH_RE.test(text.slice(0, at).split(/[.!?;,\n]/).pop() + quote + text.slice(at + quote.length).split(/[.!?;,\n]/)[0]);
}

const PART = String.raw`(?:half|full|quarter|aadha|pura|\d+\s*%)`;
const PAID_RE = new RegExp(String.raw`\b(?:${PART}\s+(?:(?:of\s+)?(?:the\s+)?(?:payment|amount|money|paisa|paise)\s+)?(?:(?:is|in|as)\s+)?(?:up\s?front|advance|now|pehle)|(?:rest|balance|remaining|baaki|(?:the\s+)?other\s+half|half)\s+(?:(?:amount|payment)\s+)?(?:(?:on|after|upon|at)\s+(?:delivery|completion|launch|approval|handover)|later|baad\s+(?:mein|me))|(?:pay|payment)\s+(?:\w+\s+){0,3}(?:up\s?front|in\s+advance|after\s+(?:delivery|completion|launch|approval|handover)|in\s+(?:\d+|two|three)\s+(?:parts|instal?lments))|no\s+advance(?:\s+payment)?(?=\s*$))\b`, "i");
const NOT_TO_YOU_RE = /\b(?:customers?|users?|guests?|patients?|students?|buyers?|members?|visitors?|bookings?|orders?|options?|features?|last|previous|old|earlier)\b/i;
// "I'll pay 8k, half upfront." The brief has no line for this, so it goes beside the price.
export function paymentTerms(text: string, clientName?: string | null): string[] {
  const thread = parseThread(text);
  const said = thread.isThread ? thread.messages.filter((m) => !clientName || m.name === clientName).map((m) => m.text) : [text];
  const found = said.flatMap((part) => part.split(/[.!?;\n]/)).filter((s) => !/^\s*Q:/.test(s) && !NOT_TO_YOU_RE.test(s))
    .flatMap((s) => s.split(",")).map((s) => s.replace(/\s+/g, " ").trim()).filter((s) => PAID_RE.test(s));
  return [...new Set(found)];
}
