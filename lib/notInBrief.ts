import { conditionalAmounts } from "./conditional";
import { coveredRefusal } from "./rejection";
// "We need real-time inventory synchronisation" can match no known feature. It is still a
// request, so it becomes an Unclear item with its own question and never passes silently.
import { blockedPromises } from "./blocked";
import type { AnalyzeResponse, ReviewItem } from "./contracts";
import { isServiceTerm, paymentTerms } from "./costly";
import { leftOver } from "./leftover";
import { mayHaveMissed } from "./missed";
import { missingFields } from "./missing";
import { buildAnalysis, prepare } from "./pipeline";
import type { Proposal } from "./schema";
import { buildQuestions, coverQuestion, NOT_COVERED } from "./templates";

const LEAD_RE = /^(?:(?:and|also|plus|please|pls|kindly|so|but|then|finally|lastly|additionally|basically|one\s+more\s+thing)[\s,:]+)*(?:(?:(?:we|i|it|you|they|(?:the|our|my)\s+(?:web\s?site|site|app|store|customers?|clients?|users?|team|staff))\s+(?:(?:also|really|will|would|do|definitely|absolutely)\s+)*(?:needs?|wants?|requires?|must\s+have|should\s+have|(?:has|have)\s+to\s+have)(?:\s+to(?:\s+have)?)?|there\s+(?:should|must|has\s+to|needs\s+to)\s+(?:also\s+)?be|(?:can|could)\s+(?:you|it|we)\s+(?:also\s+)?(?:add|have|include|do|make)|(?:we|i)['’]d\s+(?:also\s+|really\s+)?(?:like|love)(?:\s+to\s+have)?|(?:we|i)(?:['’](?:m|re)|\s+(?:am|are))?\s+(?:also\s+)?expect(?:ing)?|(?:it\s+)?would\s+be\s+(?:great|nice|good|cool|helpful)\s+to\s+have|(?:the\s+)?(?:most\s+)?(?:main|important)\s+(?:thing|features?)\s*(?:is|:)|(?:please\s+)?(?:do\s+not|don['’]?t|never)\s+(?:add|use|include|forget)|(?:it|we|(?:the|our|my)\s+(?:web\s?site|site|app|store))\s+(?:must|should)(?:\s+not|n['’]?t)\s+(?:have|use|include|show)|(?:(?:we|i)\s+(?:may|might|could|should)|maybe|perhaps)\s+(?:also\s+)?(?:add|include|have)|(?:how|what)\s+about|something\s+like|is\s+it\s+possible\s+to|is|add|include|make\s+sure\s+(?:that\s+)?(?:there(?:['’]s|\s+is|\s+are)|(?:it|we|the\s+(?:site|app))\s+ha(?:s|ve)))\s+)?(?:(?:an?|the|some|any|ek)\s+)?/i;
const TAIL_RE = /[\s,]+(?:(?:is|are)\s+(?:also\s+)?(?:an?\s+)?(?:absolute\s+)?(?:must|needed|required|mandatory|compulsory|essential|necessary|important|requirement|non[\s-]negotiable)|should\s+(?:also\s+)?be\s+(?:there|included|added)|would\s+(?:help|be\s+(?:great|nice|good|cool|helpful))|(?:if\s+)?possible|if\s+you\s+(?:want|like|need|wish)|too|as\s+well|please|(?:bhi\s+)?(?:zar+oo?ri\s+hai|zaruri\s+hai|chahiye|chaiye|hona\s+chahiye|ho|daal\s+(?:do|dena))|bhi)$|\s+(?:भी\s+)?(?:(?:होना|होनी|होने)\s+)?(?:चाहिए|चाहिये)$/i;

// "Donation page is a must." asks for a donation page.
function thingIn(sentence: string): string {
  const whole = sentence.replace(/[.!?।\s]+$/, "").replace(/\s+/g, " ").trim();
  const thing = whole.replace(LEAD_RE, "").replace(TAIL_RE, "").trim();
  const text = thing.length >= 3 ? thing : whole;
  return text.length <= 120 ? text : text.slice(0, 120).replace(/\s+\S*$/, "");
}

type Found = { quote: string; value: string; at: number; offered: boolean };
// Past this, the verdict and the banner still name what is left over.
const MAX_ASKED = 6;

const same = (a: string, b: string) => a.toLowerCase().includes(b.toLowerCase()) || b.toLowerCase().includes(a.toLowerCase());
// "Half upfront" has its own line beside the price.
function unlisted(text: string, result: AnalyzeResponse) {
  const paid = paymentTerms(text, result.thread.clientName);
  // The lower budget may be confirmed while the higher offer is conditional. Only suppress
  // fragments tied to that exact amount, never work inside a condition.
  const pending = conditionalAmounts(text).filter(c => result.items.some(i =>
    i.field === "budget" && i.sourceStart === c.low.start && i.sourceEnd === c.low.end
    && i.reason.includes(c.high.text) && i.reason.includes(c.condition)));
  const coveredCondition = (condition: string, end: number) => {
    if (/^if (?:it['’]?s |it is |the (?:work|design) is )?(?:really |very )?(?:good|great|excellent|possible)$/i.test(condition)) return true;
    const feature = /^if (?:you |we )?(?:add|include|build) (?:an? |the )?(.+)$/i.exec(condition)?.[1];
    return feature && result.items.some(i => i.field === "feature" && i.status === "Unclear"
      && i.sourceStart === end - feature.length && i.sourceEnd === end && i.value.toLowerCase() === feature.toLowerCase());
  };
  return leftOver(text, result.items, result.thread.clientName).filter(l =>
    !pending.some(c =>
      (/^(?:(?:we|i) )?can (?:spend|pay)$/i.test(l.quote) && l.at < c.low.start
        && /^\s*$/.test(text.slice(l.at + l.quote.length, c.low.start))) ||
      (l.at === c.high.start && l.quote === c.high.text + " " + c.condition
        && coveredCondition(c.condition, l.at + l.quote.length))) &&
    !paid.some(p => same(p, l.quote.replace(/\s+/g, " "))) &&
    !result.items.some(i => i.sourceStart < l.at+l.quote.length && i.sourceEnd > l.at &&
      (i.polarity === "exclude" || i.status === "Unclear") && coveredRefusal(l.quote,i.value)));
}

// What the client asked for that no item covers, settled by an answer or not.
function uncovered(text: string, result: AnalyzeResponse, left = unlisted(text, result)): Found[] {
  const found = left.filter((l) => l.asks && !isServiceTerm(l.quote)).slice(0, MAX_ASKED).map(({ quote, at, offered }): Found => ({ quote, value: thingIn(quote), at, offered }));
  // The AI found a request but gave it a label that doesn't fit.
  for (const d of blockedPromises(result).check) {
    const quote = d.quote.trim(), at = quote ? text.indexOf(quote) : -1;
    if (at < 0 || ["pages", "budget", "deadline", "platform", "style", "contentOwner", "definitionOfDone"].includes(d.field)
      || isServiceTerm(d.value) || isServiceTerm(quote) || /when the client pays|names an occasion/.test(d.reason)
      || result.items.some((i) => i.sourceStart < at + quote.length && i.sourceEnd > at)
      || found.some((f) => f.at < at + quote.length && f.at + f.quote.length > at)) continue;
    found.push({ quote, value: thingIn(quote), at, offered: false });
  }
  return found;
}

const PLAIN: Pick<Proposal, "qualifier" | "polarity" | "supersedes" | "proposedStatus" | "note"> = { qualifier: "none", polarity: "include", supersedes: [], proposedStatus: "Confirmed", note: "" };
// The client's last yes or no to our question about this request.
function answerTo(text: string, { value, quote, offered }: Found): { at: number; line: string; yes: boolean } | null {
  const asked = `Q: ${coverQuestion(value, quote, offered).text}\n`;
  const from = text.lastIndexOf(asked);
  if (from < 0) return null;
  const at = from + asked.length, line = text.slice(at).split("\n")[0].trimEnd();
  const said = /^A:\s*(yes|no|later)\b/i.exec(line);
  return said && { at, line, yes: /yes/i.test(said[1]) };
}

// What the brief leaves out: requests the client hasn't answered about, and other words that may matter.
export function notInBrief(text: string, result: AnalyzeResponse): { requests: string[]; words: string[] } {
  if (result.requestType !== "project") return { requests: [], words: [] };
  const left = unlisted(text, result), asked = uncovered(text, result, left);
  const open = asked.filter((f) => !answerTo(text, f));
  const rest = left.filter((l) => !asked.some((f) => f.at < l.at + l.quote.length && f.at + f.quote.length > l.at));
  return { requests: open.map((f) => f.quote), words: rest.map((l) => l.quote) };
}

// The list above the price, and what keeps the verdict from saying "Safe".
export function leftOut(text: string, result: AnalyzeResponse): { requests: string[]; words: string[] } {
  if (result.requestType !== "project") return { requests: [], words: [] };
  const { requests, words } = notInBrief(text, result);
  const more = mayHaveMissed(text, result).filter((m) => ![...requests, ...words].some((w) => same(w, m)));
  return { requests, words: [...words, ...more] };
}

export function withMissed(text: string, result: AnalyzeResponse): AnalyzeResponse {
  if (result.requestType !== "project") return result;
  const found = uncovered(text, result);
  if (!found.length) return result;
  const prep = prepare(text, result.thread.clientName);
  // Nothing here leaves the browser, so positions are read from the unmasked text.
  prep.masked = { ...prep.masked, original: text, masked: text, segments: [{ type: "copy", maskStart: 0, maskEnd: text.length, origStart: 0, origEnd: text.length }] };
  const project = result.items.filter((i) => i.field === "deliverable" && i.status === "Confirmed" && i.polarity === "include")
    .map(({ field, value, quote, sourceStart }): Proposal => ({ field, value, quote, at: sourceStart, ...PLAIN }));
  const added = found.flatMap((request, n): ReviewItem[] => {
    const id = `missed-${n + 1}`;
    const { quote, value, at: start, offered } = request, answer = answerTo(text, request);
    if (answer) {
      const proposal: Proposal = { field: "feature", value, quote: answer.line, at: answer.at, ...PLAIN, polarity: answer.yes ? "include" : "exclude" };
      // The usual checks decide whether the answer settles it.
      const item = buildAnalysis(prep, [...project, proposal], { kind: "local", model: null }).items.find((i) => i.field === "feature");
      if (item) return [{ ...item, id }];
    }
    return [{ id, field: "feature", value, quote, qualifier: "none", polarity: "include", speaker: offered ? "builder" : "client", sourceStart: start, sourceEnd: start + quote.length,
      proposedStatus: "Unclear", status: "Unclear", history: [], rulesApplied: [NOT_COVERED], reason: `Unclear: ${offered ? "you talked about this with the client" : "the client asks for this"}, and nothing else in the brief covers it. Confirm it before you quote` }];
  });
  const items = [...result.items];
  for (const i of added) {
    const next = items.findIndex((o) => o.sourceStart > i.sourceStart);
    items.splice(next < 0 ? items.length : next, 0, i);
  }
  const missing = missingFields(items, result.requestType);
  return { ...result, items, missingFields: missing, questions: buildQuestions(items, missing) };
}
