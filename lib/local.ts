// A small, deterministic candidate generator. It never calls the API.
// The same checker, templates and source mapping run for both paths.
import type { Field, ReviewItem } from "./contracts";
import { hasHindi, hinglish, readHindi } from "./hindi";
import { buildAnalysis, prepare, type Prepared } from "./pipeline";
import type { Proposal } from "./schema";
import { parseThread } from "./threads";
import { limitIn } from "./precision";
import { conditionalAmounts } from "./conditional";
import { CURRENCY_CODES, currencyIn } from "./currency";
import { listRuling } from "./lists";
import { BACKGROUND_PATTERNS, couldGoEitherWay, dropOrder, exclusionAround, firstMatch, OCCASION, quantityPrefix, quantitySuffix, surelyExcluded } from "./triggers";
import { lastFix, numberFixes } from "./numberFix";
import { pageCorrectionAfter } from "./past";
import { isPaymentSchedule, namesOccasion } from "./aside";
import { swapsIn } from "./swaps";
import { LANGUAGES, PAGE_PER_ITEM, spokenLanguages } from "./named";

const MONTH = "(?:Jan(?:uary)?|Feb(?:ruary)?|Mar(?:ch)?|Apr(?:il)?|May|June?|July?|Aug(?:ust)?|Sept?(?:ember)?|Oct(?:ober)?|Nov(?:ember)?|Dec(?:ember)?)";
const YEAR = String.raw`(?:,?\s+\d{4})?`;
// "End of January", "mid Feb" and "before Republic Day". A bare month needs "by",
// "before" or "tak", because "we opened in January" isn't a due date.
const NAMED_DATE = String.raw`\b(?:(?:end|middle|mid|start|beginning|(?:first|second|third|last)\s+week)\s+of\s+(?:(?:the|this|next)\s+(?:week|month|year)|${MONTH}${YEAR})`
  + String.raw`|(?:mid|early|late)[\s-]+${MONTH}${YEAR}|(?<=\b(?:by|before|until|till)\s{1,3})${MONTH}(?!\s+\d{1,2}(?:st|nd|rd|th)?\b)${YEAR}`
  + String.raw`|${MONTH}(?:\s+ke\s+(?:end|shuru))?(?=\s+(?:tak|se\s+pehle)\b)|${OCCASION})\b`;

// The budget pattern reads other currencies wherever it reads US dollars.
const withCodes = (re: RegExp) => new RegExp(re.source.replaceAll("|USD|", `|USD|${CURRENCY_CODES}|`), re.flags);

const fields: [Field, RegExp][] = [
  ["deliverable", /\b(?:landing page|(?:mobile |web |android |iOS )?app|website|site|online store|dashboard|(?:menu|business|visiting) cards?|banner|logo|poster|portfolio|brochure|web design|chatbot|flyer|\d+\s+(?:logos|posters|banners|flyers|brochures|dashboards|(?:mobile )?apps|websites|landing pages)|logos|posters|banners|flyers|brochures|websites|catalogue|e-?commerce store)\b/gi],
  ["feature", /\b(?:(?:Google|Facebook|Apple|social|phone|mobile|email|OTP|WhatsApp|Truecaller)[ -](?:sign[ -]?in|log[ -]?in)|sign[ -]?in with (?:Google|Facebook|Apple|OTP|phone|email)|(?:phone |mobile |email |SMS |WhatsApp )?OTP|menu(?! cards?\b)|table reservations?|reserve (?:a |the )?table|reservations?|today['’]s specials|screen reader (?:support|users)|wheelchair accessibility(?: details)?|COD|cash on delivery|\d+(?:\s*[-–]\s*\d+)?\s+products?|(?:contact|enquiry|inquiry|feedback) form|(?:Instagram|Facebook|Twitter) feed|results page|class schedule|wish ?list|testimonials|coupons?|(?:Razorpay|Stripe|PayPal|UPI|Paytm)(?: (?:integration|payments?|checkout))?|(?:inventory|order|user|stock|staff) management|(?:push|email|SMS|WhatsApp) (?:notifications?|reminders?|alerts?)|user (?:profiles?|accounts?)|order tracking|payment gateway|(?:online )?(?:booking|payments?|orders?|ordering)|(?:wallet|card|EMI|crypto) payments?|login|log in|blog(?: comments?)?|checkout|search|(?:light and dark|dark and light) (?:mode|theme)s?|(?:dark|light) (?:mode|theme)|cart|chat(?: button)?|newsletter|gallery|registration|sign[ -]?up|delivery tracking|reviews|(?:Google )?maps?|FAQ|analytics|authentication|admin panel|QR code|(?:WhatsApp|Telegram|call|share|download|contact|submit) button|(?:CSV|Excel|PDF|JSON) (?:export|import)|(?:export to|import from) (?:CSV|Excel|PDF|JSON)|(?:Hindi|English|multilingual|Tamil|Marathi|Urdu) support)\b/gi],
  ["feature", new RegExp(String.raw`\b(?:${LANGUAGES}|${PAGE_PER_ITEM})\b`, "gi")],
  ["platform", /\b(?:WordPress|Shopify|Webflow|React|Next\.js|Wix|Flutter|Figma)\b/gi],
  ["pages", /\b(\d+(?:\s*(?:[-–]|to|se)\s*\d+)?|(?:one|two|three|four|five|six|seven|eight|nine|ten|twelve|ek|do|teen|cha+r|pa+nch|chhe|saat|aath|nau|das)(?:\s*(?:[-–]|\bto\b|\bse\b)\s*(?:one|two|three|four|five|six|seven|eight|nine|ten|twelve|ek|do|teen|cha+r|pa+nch|chhe|saat|aath|nau|das))?)\s*[- ]?(?:(?:public|private)\s+)?pages?\b(?!\s+(?:for\s+(?:each|every)|per)\b)|\b(?:pages\s*[:=]|(?:page\s+count|number\s+of\s+pages|total\s+pages)\s*(?:[:=]|(?:(?:should|must|will|to|is|now|be|from\s+\d+\s+to)\s+){0,4}))\s*(\d+)\b/gi],
  ["deadline", new RegExp(NAMED_DATE + "|" + /\b(?:\d+\s*(?:weeks?|days?|months?|din|hafte)|\d{1,2}(?:st|nd|rd|th)?\s+(?:of\s+)?(?:Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)[a-z]*(?:\s+\d{4})?|(?:Jan(?:uary)?|Feb(?:ruary)?|Mar(?:ch)?|Apr(?:il)?|May|June?|July?|Aug(?:ust)?|Sept?(?:ember)?|Oct(?:ober)?|Nov(?:ember)?|Dec(?:ember)?)\s+\d{1,2}(?:st|nd|rd|th)?(?:,?\s+\d{4})?\b(?!\s*(?:-|–|to)?\s*\d*\s*(?:pages?|k|lakh)\b)|\d{4}-\d\d-\d\d|(?:next )?(?:Monday|Tuesday|Wednesday|Thursday|Friday|Saturday|Sunday|week|month)|tomorrow|today(?!['’]s\b)|kal|parso|quickly|ASAP|jaldi|soon|urgent)\b/.source, "gi")],
  ["budget", withCodes(/\bbetween\s+(?:[₹$£€]\s*|(?:INR|USD|EUR|GBP|Rs\.?)\s*)?\d[\d,.]*\s*(?:k|lakhs?|lacs?|l|crores?|cr|thousand|haz+a+r)?\s+and\s+(?:[₹$£€]\s*|(?:INR|USD|EUR|GBP|Rs\.?)\s*)?\d[\d,.]*(?:\s*(?:k|lakhs?|lacs?|l|crores?|cr|thousand|haz+a+r))?\b(?!\s*(?:pages?|days?|weeks?|months?))|(?:[₹$£€]\s*|\b(?:INR|USD|EUR|GBP|Rs\.?)\s*|\b)\d[\d,.]*\s*(?:k|lakhs?|lacs?|l|crores?|cr|thousand|haz+a+r)?\s*(?:[-–—]|to|se)\s*(?:[₹$£€]\s*|(?:INR|USD|EUR|GBP|Rs\.?)\s*)?\d[\d,.]*\s*(?:k|lakhs?|lacs?|l|crores?|cr|thousand|haz+a+r|rupees|INR|USD|EUR|GBP)\b|(?:[₹$£€]\s*|\b(?:INR|USD|EUR|GBP|Rs\.?)\s*)\d[\d,.]*(?:\s*(?:k|lakhs?|lacs?|l|crores?|cr|thousand))?\b|\b\d[\d,.]*\s*(?:k|lakhs?|lacs?|crores?|cr|thousand|haz+a+r|l(?=\s*(?:[.,;:!?\n)\]–—-]|$|(?:budget|max|min|limit|tak|ke|se|is|for|or|only|approx\w*|ish|rupees?|INR|USD|EUR|GBP|dollars?|euros?|pounds?|to|and|website|site|app|me|mein|main|plus|gst|tax|below|under|above|over|around|about)\b)))(?:\s+(?:rupees?|INR|USD|EUR|GBP|dollars?|euros?|pounds?))?\b|\b\d[\d,.]*\s*(?:rupees?|INR|USD|EUR|GBP|dollars?|euros?|pounds?)\b|(?<=\bbudget\b[^.!?\n\d]{0,25})\d[\d,]{2,}(?:\s*(?:[-–—]|to|se)\s*\d[\d,]{2,})?\b(?!\s*(?:pages?|days?|weeks?|months?))|(?<![\w.,+])\d{5,7}(?=\s+for\s+(?:(?:an? |the )?(?:website|app)|\d+ pages?)\b)|\b\d[\d,]{2,}(?=\s+(?:se\s+(?:upar|zyada|jyada|kam)|ke\s+andar)\b)/gi)],
  ["style", /\b(?:modern|simple|clean|premium|professional|stylish|sleek|minimal|accha|beautiful)\b/gi],
  ["contentOwner", /\b(?:logo|content|photos|text|images) (?:hum|main) (?:bhej )?(?:denge|dunga|dungi)\b/gi],
  ["contentOwner", /\b(?:I|we|you)(?:'ll| will| can)? (?:supply|provide|send|write|handle) (?:the )?(?:copy|content|text|images|photos|logo)(?: and (?:text|images|photos|logo))?\b/gi],
  // The closed choices in our own questions, once a lettered reply is expanded.
  ["contentOwner", /(?<=\bA:\s)(?:I will provide them|You create them|Some of each)\b/gi],
  ["definitionOfDone", /(?<=\bA:\s)(?:When it's live on my domain|When I approve a final review|After an agreed number of revisions)\b/gi],
  ["definitionOfDone", /\b(?:done when|finished when|complete when) [^.!?\n]{1,120}/giu],
];

// "Five pages" is stored as 5, so it matches a later "5 pages".
const PAGE_WORDS: Record<string, string> = {
  one: "1", two: "2", three: "3", four: "4", five: "5", six: "6", seven: "7", eight: "8", nine: "9",
  ten: "10", twelve: "12", ek: "1", teen: "3", char: "4", chaar: "4", paanch: "5", panch: "5", do: "2", chhe: "6", saat: "7", aath: "8", nau: "9", das: "10",
};

export function localProposals(prep: Prepared): Proposal[] {
  // Look for Hindi in its Hinglish reading, then quote the client's own script.
  if (hasHindi(prep.masked.masked)) {
    const read = readHindi(prep.masked.masked);
    return candidates(read.text).map(({ start, item }) => {
      const at = read.toSource(start, start + item.quote.length);
      const quote = prep.masked.masked.slice(at.start, at.end);
      return { ...item, quote, value: item.value === item.quote.replace(/\s+/g, " ") ? quote.replace(/\s+/g, " ") : item.value };
    });
  }
  return candidates(prep.masked.masked).map((h) => h.item);
}

// "Looking for someone who can build a website" sets no condition. "My friend is someone who can" asks for nothing.
const HIRES_RE = /(?<!\b(?:not|never|no|don['’]?t|doesn['’]?t|didn['’]?t)\s+(?:\w+\s+)?)\b(?:looking\s+for|need|(?:want\s+to\s+|need\s+to\s+)?hire|want|hiring|seeking|searching\s+for)\s+(?:someone|somebody|an?\s+(?:[\w-]+\s+){0,2}(?:freelancer|developer|designer|agency|person|team|expert|professional|programmer|coder|company|studio))\s+(?:who|that)\s+(?:can|could)\s+(?=(?:build|make|create|design|develop)\b)/gi;

function candidates(text: string) {
  const hits: { start: number; item: Proposal }[] = [];
  // Our question named it and the client answered no.
  const noAnswers = [...text.matchAll(/^Q: ([^\n]+)\nA: (?:No\b|Later, not in this project)/gm)].map((m) => m[1].toLowerCase());
  const refused = (field: Field, value: string) => ["deliverable", "feature", "platform"].includes(field)
    && noAnswers.some((question) => question.includes(value.toLowerCase()));
  const ruledOut = (field: Field, start: number, value: string) => {
    const ruling = field === "feature" || field === "platform" ? listRuling(text, start, start + value.length) : null;
    return ruling?.kind === "no" && ruling.sure;
  };
  // A bare L may be a volume. In a conditional pair, verify the base
  // amount and currency before treating it as an agreed price.
  const ambiguousLakh = new Set(/\d\s*l\b/i.test(text) ? conditionalAmounts(text)
    .filter(c => /^\d+(?:\.\d+)?\s*l$/i.test(c.low.text) && !currencyIn(c.high.text))
    .map(c => c.low.start) : []);
  const swaps = swapsIn(text).filter((s) => s.says === "sure");
  for (const [field, re] of fields) {
    for (const m of text.matchAll(re)) {
      const line = text.slice(text.lastIndexOf("\n", m.index - 1) + 1, m.index);
      if (/^\s*Q:|answering our questions:/i.test(line) ||
          /answering our questions:/i.test(text.slice(m.index, m.index + 140).split("\n")[0])) continue;
      const before = line.replace(HIRES_RE, "need to ").split(/[.!?;,]|(?<!\b(?:anything|everything|all)\s)\b(?:and|aur|but|lekin)\b/i).pop() ?? "";
      const after = text.slice(m.index + m[0].length, m.index + m[0].length + 40);
      if (field === "deliverable" && /^logo$/i.test(m[0]) &&
        (/^\s+(?:hum|main)\b/i.test(after) || /\b(?:supply|send|provide|handle) (?:the )?$/i.test(before))) continue;
      // "I saw your website" and "share your portfolio" are about the freelancer.
      if (field === "deliverable" && /\byour\s+(?:(?:past|previous|recent|own|other)\s+)?$/i.test(before) && !/\b(?:need|want|build|make)\b/i.test(before)) continue;
      const post = after.split(/[.!?;,\n]|\s(?:but|lekin|and|aur|or)\s/i)[0];
      if (field === "feature" && isPaymentSchedule(before, m[0], post)) continue;
      if (field === "feature" && spokenLanguages(before, m[0], post)) continue;
      if (field === "deadline" && namesOccasion(before, m[0], post)) continue;
      const numeric = ["pages", "budget", "deadline"].includes(field);
      const eitherWay = !numeric && couldGoEitherWay(post);
      // "5 pages nahi, 7 pages" replaces the 5. It doesn't rule out five pages.
      const replaced = numeric ? lastFix(numberFixes(field, text.slice(m.index, m.index + m[0].length + 80)), 0, m[0].length) : undefined;
      const exclude = !eitherWay && !replaced && !(numeric && limitIn(before + m[0] + post)?.negated) &&
        (exclusionAround(numeric ? quantityPrefix(before) : before, m[0], numeric ? quantitySuffix(post) : post) !== null || refused(field, m[0]) || !numeric && dropOrder(text.slice(0, m.index), text.slice(m.index + m[0].length)) !== null || ruledOut(field, m.index, m[0]) || (field === "feature" || field === "platform") && surelyExcluded(line, text.slice(m.index + m[0].length)));
      const inSwap = swaps.some((s) => m.index < s.end && m.index + m[0].length > s.start);
      const swapped = inSwap ? field === "feature" || field === "platform" : swaps.some((s) => s.verb === "instead" && s.start < m.index + m[0].length + 40 && s.end > m.index);
      const checkCurrency = field === "budget" && ambiguousLakh.has(m.index);
      const uncertain = checkCurrency || eitherWay || !swapped && ( !exclude && /\b(?:or|ya|for example|instead of|in (?:place|lieu) of|rather than|either)\b/i.test(before + after.split(/[.?!,;\n]/)[0]) ||
        /\b(?:if|could|can(?!['’]t|\s+(?:do|pay|spend|afford|go|stretch))|potential|example|consider|possibly|optional|ya)\b/i.test(before)
        && !/\b(?:can|could) you\b/i.test(before)
        && !(field === "feature" && /^cart$/i.test(m[0]) && /^\s*(?:customers|users|buyers) can add (?:items|products) to (?:their |the |a )?$/i.test(before)));
      hits.push({ start: m.index, item: {
        field, value: m[1]?.toLowerCase().split(/\s*(?:[-–]|\bto\b|\bse\b)\s*/).map((n) => PAGE_WORDS[n] ?? n).join("-") ?? m[2] ?? m[0].replace(/^between\s+(\S.*?)\s+and\s+/i, "$1-").replace(/\s+/g, " "), quote: m[0], qualifier: "none",
        polarity: exclude ? "exclude" : "include", supersedes: [],
        proposedStatus: uncertain && !/\bno problem if\b/i.test(before) ? "Unclear" : "Confirmed",
        note: checkCurrency ? "Confirm the currency and base amount for this conditional budget." : "Check the surrounding condition or alternative.",
      } });
      if (field === "pages" && !exclude && hits.length < 40) {
        // "5 pages, wait, 7" leaves out the second "pages".
        const fix = replaced?.sure && !/pages?$/i.test(replaced.after.text) ? replaced.after : null;
        const correction = pageCorrectionAfter(text.slice(m.index + m[0].length))
          ?? (fix && { quote: fix.text, value: PAGE_WORDS[fix.number.toLowerCase()] ?? fix.number, offset: fix.start - m[0].length });
        if (correction && !/\b(?:maybe|if|perhaps|might)\b/i.test(before)) {
          hits.push({ start: m.index + m[0].length + correction.offset, item: {
            field, value: correction.value, quote: correction.quote, qualifier: "none",
            polarity: "include", supersedes: [{value: hits[hits.length - 1].item.value, quote:m[0]}],
            proposedStatus: "Confirmed", note: "Explicit correction to the preceding page count.",
          } });
        }
      }
      if (hits.length >= 40) break;
    }
    if (hits.length >= 40) break;
  }
  // Include standalone numeric replies only when paired with our own field question.
  for (const m of text.matchAll(/^Q: ([^\n]+)\nA: (\d[\d,]*)[ \t]*$/gm)) {
    if (hits.length >= 40) break;
    const field = /how many pages/i.test(m[1]) ? "pages" : /budget/i.test(m[1]) ? "budget" : null;
    if (!field) continue;
    hits.push({ start: m.index + m[0].lastIndexOf("A: "), item: {field, value: m[2], quote: "A: " + m[2], qualifier:"none",
      polarity:"include", proposedStatus:"Confirmed", supersedes:[], note:"Numeric answer to a field question."} });
  }
  return hits.sort((a,b) => a.start - b.start);
}

export function localAnalysis(text: string, clientName?: string | null) {
  const prep = prepare(text, clientName);
  return buildAnalysis(prep, localProposals(prep), {kind: "local", model: null});
}

// Sentences that produced no item. Local patterns can miss things, so the
// screen lists these instead of leaving a gap the reader can't see.
// A short yes, no or "not now" to a suggestion that did produce an item has
// already been weighed with that suggestion.
const SHORT_ANSWER_RE =
  /^(?:ha+n?|ji|yes|yeah|yep|ok(?:ay)?|sure|fine|done|no|nope|na+h?i?n?|not|maybe|shayad|chalega|the+k|thi+k)(?![a-z])/i;
const ADDS_MORE_RE = /\b(?:aur|and|also|bhi|plus|add|with)\b|\d/i;

export const unreadSentences = (text: string, items: ReviewItem[]) => unread(text, items).map((s) => s.sentence);

const ASKS_RE = /\b(?:must|needs?|needed|wants?|should|requires?|required|mandatory|compulsory|essential|necessary|important|add|include|make\s+sure|has\s+to|have\s+to|don['’]?t\s+(?:add|use|include)|chahiye|chaiye|zar+oo?r(?:i|at)?|zaruri|zaruor|hona)\b/i;
// "I need to discuss this", "send me a quote" and "please add it" name no work.
const NOT_WORK_RE = /^\s*not\s+(?:needed|required|necessary|important)\b|\b(?:want|need|add|include)\s+(?:it|this|that|them)\b(?!\s+to\b)|\b(?:needs?|wants?|have|has|should|must)\s+(?:to\s+)?(?:talk|speak|discuss|know|think|decide|ask|confirm|meet|check|understand|hire|start|hurry|see)\b|\b(?:a|an|the|your)\s+(?:quote|quotation|estimate|call|meeting|reply|answer|freelancer|developer|designer)\b|\b(?:this|that|it)(?:\s+is|['’]s)\s+(?:very\s+|really\s+|so\s+)?(?:important|necessary)\b|\bimportant\s+(?:to|for)\s+(?:us|me)\b/i;

// Does this ask for work, or is it "I need to discuss this" or how things are today?
export const asksForWork = (read: string) => ASKS_RE.test(read) && !NOT_WORK_RE.test(read) && !firstMatch(BACKGROUND_PATTERNS, read);

// Requests that no item covers, such as "Donation page is a must". Neither the
// local patterns nor the AI knows every kind of page or feature.
export function missedRequests(text: string, items: ReviewItem[], clientName?: string | null): string[] {
  const thread = parseThread(text);
  const words = (s: string) => new Set(hinglish(s).toLowerCase().match(/[\p{L}\p{N}]{3,}/gu) ?? []);
  const named = items.map((i) => [...words(i.value)]).filter((w) => w.length > 0);
  return unread(text, items).flatMap(({ sentence, start, end }) => {
    const speaker = thread.isThread ? thread.messages.find((m) => m.start < end && m.end > start) : undefined;
    if (speaker && clientName && speaker.name !== clientName) return [];
    const said = speaker ? text.slice(Math.max(start, speaker.start), end).trim() : sentence;
    if (/^\s*A:/.test(said) && SHORT_ANSWER_RE.test(said.replace(/^\s*A:\s*/, ""))) return [];
    const read = hinglish(said);
    if (!asksForWork(read)) return [];
    // A later message or a client reply may have added it by name.
    const has = words(said);
    return named.some((w) => w.every((x) => has.has(x))) ? [] : [said];
  });
}

function unread(text: string, items: ReviewItem[]): { sentence: string; start: number; end: number }[] {
  const spans = items.flatMap((i) => [i, ...i.history]);
  const covers = (start: number, end: number) => spans.some((s) => s.sourceStart < end && s.sourceEnd > start);
  const thread = parseThread(text);
  const answers = !thread.isThread ? [] : thread.messages.filter((m, i) => {
    const asked = thread.messages[i - 1];
    return asked && asked.name !== m.name && covers(asked.start, asked.end)
      && SHORT_ANSWER_RE.test(m.text.trim()) && m.text.trim().split(/\s+/).length <= 6 && !ADDS_MORE_RE.test(m.text);
  });
  const out: { sentence: string; start: number; end: number }[] = [];
  for (const m of text.matchAll(/(?:[^.!?।\n]|[.](?=\S))+[.!?।]*/g)) {
    const end = m.index + m[0].length;
    const sentence = m[0].trim();
    if (sentence.split(/\s+/).length < 3 || /^(?:Q:|Client's reply)/i.test(sentence)) continue;
    if (answers.some((a) => a.start < end && a.end > m.index)) continue;
    if (!covers(m.index, end)) out.push({ sentence, start: m.index, end });
  }
  return out;
}
