// A small, deterministic candidate generator. It never calls the API.
// The same checker, templates and source mapping run for both paths.
import type { Field } from "./contracts";
import { buildAnalysis, prepare, type Prepared } from "./pipeline";
import type { Proposal } from "./schema";

const fields: [Field, RegExp][] = [
  ["deliverable", /\b(?:landing page|(?:mobile |web |android |iOS )?app|website|site|online store|dashboard|logo|poster|portfolio|brochure|web design|chatbot|flyer|catalogue|e-?commerce store)\b/gi],
  ["feature", /\b(?:contact form|(?:online )?(?:booking|payments?|orders?|ordering)|login|log in|blog|checkout|search|dark mode|cart|chat|newsletter|gallery|registration|sign[ -]?up|delivery tracking|reviews|map|FAQ|analytics|authentication|admin panel|QR code|(?:WhatsApp|Telegram|call|share|download|contact|submit) button|(?:CSV|Excel|PDF|JSON) (?:export|import)|(?:Hindi|English|multilingual|Tamil|Marathi|Urdu) support)\b/gi],
  ["platform", /\b(?:WordPress|Shopify|Webflow|React|Next\.js|Wix|Flutter|Figma)\b/gi],
  ["pages", /\b(\d+(?:\s*[-–]\s*\d+)?)\s*[- ]?pages?\b/gi],
  ["deadline", /\b(?:\d+\s*(?:weeks?|days?|months?|din|hafte)|\d{1,2}(?:st|nd|rd|th)?\s+(?:Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)[a-z]*(?:\s+\d{4})?|\d{4}-\d\d-\d\d|(?:next )?(?:Monday|Tuesday|Wednesday|Thursday|Friday|Saturday|Sunday|week|month)|tomorrow|today|kal|parso|quickly|ASAP|jaldi|soon|urgent)\b/gi],
  ["budget", /(?:[₹$£€]\s*|\b(?:INR|Rs\.?)\s*)\d[\d,.]*\d(?:\s*(?:k|lakh|lac|crore|thousand))?\b|\b\d[\d,.]*\s*(?:k|lakh|lac|crore|thousand|rupees|INR)\b/gi],
  ["style", /\b(?:modern|simple|clean|premium|professional|stylish|sleek|minimal|accha|beautiful)\b/gi],
  ["contentOwner", /\b(?:logo|content|photos|text|images) (?:hum|main) (?:denge|dunga|dungi)\b/gi],
  ["contentOwner", /\b(?:I|we|you)(?:'ll| will| can)? (?:supply|provide|send|write) (?:the )?(?:copy|content|text|images|photos|logo)(?: and (?:text|images|photos|logo))?\b/gi],
  ["definitionOfDone", /\b(?:done when|finished when|complete when) [^.!?\n]{1,120}/gi],
];

export function localProposals(prep: Prepared) {
  const hits: { start: number; item: Proposal }[] = [];
  for (const [field, re] of fields) {
    const text = prep.masked.masked;
    for (const m of text.matchAll(re)) {
      const line = text.slice(text.lastIndexOf("\n", m.index - 1) + 1, m.index);
      if (/^\s*Q:|answering our questions:/i.test(line) ||
          /answering our questions:/i.test(text.slice(m.index, m.index + 140).split("\n")[0])) continue;
      const before = line.split(/[.!?;,]|\b(?:and|aur|but|lekin)\b/i).pop() ?? "";
      const after = text.slice(m.index + m[0].length, m.index + m[0].length + 28);
      if (field === "deliverable" && /^logo$/i.test(m[0]) &&
        (/^\s+(?:hum|main)\b/i.test(after) || /\b(?:supply|send|provide) (?:the )?$/i.test(before))) continue;
      const exclude = /\b(?:no|without|skip|exclude|don't want)\s+(?:a |an )?$/i.test(before)
        || /^\s+(?:nahi chahiye|not needed)\b/i.test(after);
      const uncertain = /\b(?:or|ya|for example|instead of|either)\b/i.test(before + after.split(/[.?!,;\n]/)[0]) ||
        /\b(?:if|could|can|potential|example|consider|possibly|optional|or|ya)\b/i.test(before)
        && !/\b(?:can|could) you\b/i.test(before);
      hits.push({ start: m.index, item: {
        field, value: m[1] ?? m[0], quote: m[0], qualifier: "none",
        polarity: exclude ? "exclude" : "include", supersedes: [],
        proposedStatus: uncertain && !/\bno problem if\b/i.test(before) ? "Unclear" : "Confirmed",
        note: "Check the surrounding condition or alternative.",
      } });
      if (hits.length >= 40) break;
    }
    if (hits.length >= 40) break;
  }
  // Include standalone numeric replies only when paired with our own field question.
  for (const m of prep.masked.masked.matchAll(/^Q: ([^\n]+)\nA: (\d[\d,]*)[ \t]*$/gm)) {
    if (hits.length >= 40) break;
    const field = /how many pages/i.test(m[1]) ? "pages" : /budget/i.test(m[1]) ? "budget" : null;
    if (!field) continue;
    hits.push({ start: m.index, item: {field, value: m[2], quote: "A: " + m[2], qualifier:"none",
      polarity:"include", proposedStatus:"Confirmed", supersedes:[], note:"Numeric answer to a field question."} });
  }
  return hits.sort((a,b) => a.start - b.start).map(h => h.item);
}

export function localAnalysis(text: string, clientName?: string | null) {
  const prep = prepare(text, clientName);
  return buildAnalysis(prep, localProposals(prep), {kind: "local", model: null});
}
