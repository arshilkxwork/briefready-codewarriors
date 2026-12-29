// "Swap the login for Google sign-in", "a blog instead of (in place of, rather than) the gallery" and
// "login ki jagah OTP": one thing the client gives up, and what takes its place.

type Span = { start: number; end: number; text: string };
// sure: a plain order. unsure: a question, a condition or a "maybe". refused: "don't swap ...".
export type Swap = { out: Span[]; into: Span; start: number; end: number; text: string; says: "sure" | "unsure" | "refused"; verb: string };

// Bounded gaps, so a long run of spaces stays quick to read.
const CUE = String.raw`(?:ok(?:ay)?|no|wait|now|then|just|also|actually|please|pls|sorry|hey|hi|let['’]?s|maybe|perhaps|kindly|(?:don['’]?t|do\s{1,3}not)\s{1,3}forget\s{1,3}to|(?:(?:i|we)(?:['’]m|['’]re|\s{1,3}(?:am|are))\s{1,3})?not\s{1,3}sure\s{1,3}(?:(?:if|whether)\s{1,3})?(?:we|i)\s{1,3}should|(?:can|could|would|will|should|shall|may|might)\s{1,3}(?:you|we|i)|(?:we|i)(?:['’]d|\s{1,3}would)?\s{1,3}(?:want|like|need|prefer|may|might|could|decided|have\s{1,3}decided)(?:\s{1,3}to)?|(?:we|i)(?:['’](?:re|m)|\s{1,3}are|\s{1,3}am)\s{1,3}(?:thinking|considering)(?:\s{1,3}(?:of|about))?|don['’]?t|do\s{1,3}not|never|no\s{1,3}need\s{1,3}to)`;
// "Users can change login to ..." describes the product, so the verb must open the request.
const ORDER_RE = new RegExp(String.raw`((?:^|[.!?;:,\n–—]|\s(?:but|and|so)(?=\s))\s{0,3})((?:${CUE}[\s,]{1,3})*)(swap(?:ping)?|replac(?:e|ing)|switch(?:ing)?(?:\s{1,3}from)?|chang(?:e|ing)(?:\s{1,3}from)?)(\s{1,3}(?:out\s{1,3})?)([^.!?;:,\n]{2,60}?)(\s{1,3}(?:for|with|by|to)\s{1,3})([^.!?;:,\n]{2,80})`, "giu");
const INSTEAD_OF = String.raw`(?:instead\s{1,3}of|in\s{1,3}place\s{1,3}of|in\s{1,3}lieu\s{1,3}of|rather\s{1,3}than)`;
const INSTEAD_RE = new RegExp(String.raw`([^.!?;:,\n]{2,120}?)(\s{1,3}${INSTEAD_OF}\s{1,3})([^.!?;:,\n]{2,60})`, "giu");
const INSTEAD_FIRST_RE = new RegExp(String.raw`((?:^|[.!?;:\n])\s{0,3}(?:(?:so|and|but|ok(?:ay)?|please|actually)[\s,]{1,3})*${INSTEAD_OF}\s{1,3})([^.!?;:,\n]{2,60})(,\s{0,3}(?:(?:please|we|i|want|need|use|add|do|have|include|put|give|us|me|let['’]?s|go|with)\s{1,3})*)([^.!?;:,\n]{2,80})`, "giu");
const JAGAH_RE = /([\p{L}\p{N}-]+(?:\s{1,3}[\p{L}\p{N}-]+)?)(\s{1,3}(?:(?:ki|ke)\s{1,3}(?:jag(?:ah|eh|ha)|badle)(?:\s{1,3}(?:pe|par|mein|me))?|(?:ko\s{1,3})?hata\s{0,3}(?:ke|kar))\s{1,3})([^.!?;:,\n]{2,60})/giu;

const LEAD_WORDS_RE = /^(?:(?:the|our|my|this|that|an?|existing|current|old|new|simple|normal|regular|basic|proper|use|add|have|include|put|do|want|need|we|i|please|just|only|ek)\s+)+/i;
const KIND_WORD_RE = /\s+(?:features?|pages?|sections?|options?|buttons?|system|module|wala|wali)$/i;
const NAME_ENDS_RE = /\s+(?:on|in|at|for|from|to|with|by|before|because|since|so|but|if|unless|then|please|pls|now|instead|completely|mat|mt|nahi|nhi|chahiye|chaiye|karo|kar|kr|laga|lagao|lagana|rakho|rakh|daal|dal|do|de|dena|hona|ho|add)\b.*$/iu;

function names(text: string, at: number): Span[] {
  const out: Span[] = [];
  for (const m of text.matchAll(/(?:(?!\s(?:and|aur|or|plus)\s|\s*&\s*)[^])+/giu)) {
    const joined = /^\s*(?:(?:and|aur|or|plus)\s+|&\s*)/i.exec(m[0])?.[0].length ?? 0;
    const lead = joined + (/^\s*/.exec(m[0].slice(joined))?.[0].length ?? 0);
    const skip = lead + (LEAD_WORDS_RE.exec(m[0].slice(lead))?.[0].length ?? 0);
    const name = m[0].slice(skip).replace(NAME_ENDS_RE, "").replace(KIND_WORD_RE, "").trimEnd();
    if (name && name.split(/\s+/).length <= 4) out.push({ start: at + m.index + skip, end: at + m.index + skip + name.length, text: name });
  }
  return out;
}

const SIGN_IN_RE = /\b(?:log[ -]?in|sign[ -]?(?:in|up)|OTP|passwords?|registration|authentication)\b/i;
const PAY_RE = /\b(?:payments?|COD|cash on delivery|UPI|Razorpay|Stripe|PayPal|Paytm)\b/i;
const UNSURE_RE = /\b(?:maybe|perhaps|if|agar|unless|possibly|thinking|considering|might|may|shayad|unsure|not\s+(?:sure|certain|decided|now|yet|today|right\s+now|this\s+(?:week|month))|(?:can|could|should|shall|would)\s+(?:we|i))\b/i;
const NEGATION_RE = /\b(?:don['’]?t|do\s+not|never|no\s+need\s+to|no\s+thanks|not|mat|mt)\b/i;
const REMINDER_BEFORE_RE = /\b(?:don['’]?t|do\s+not|never)\s+(?:forget|miss|skip)(?:\s+to)?\s*$/i;
const SAFE_BEFORE_UNSURE_RE = /\bnot\s+(?:sure|certain|decided)\b/gi;
const SAFE_AFTER_RE = /(?:,\s*(?:(?:don['’]?t|do\s+not)\s+(?:forget|miss|skip)(?:\s+(?:it|that|this))?|not\s+(?:later|tomorrow|next\s+(?:week|month|year)|after\s+launch|in\s+phase\s+\d|sure|certain|decided|now|yet|today|right\s+now|this\s+(?:week|month))|mat\s+(?:bh?(?:oo|u)l\w*|chh?od\w*))|^\s+(?:mat|mt)\s+(?:bh?(?:oo|u)l\w*|chh?od\w*))(?=\s*(?:[.!?;,]|$))/gi;

export function swapsIn(text: string): Swap[] {
  const swaps: Swap[] = [];
  const push = (from: number, to: number, out: Span[], into: Span | undefined, verb: string) => {
    if (!out.length || !into || swaps.some((s) => s.start < to && from < s.end)) return;
    const lineStart = Math.max(...[..."\n.!?;"].map((c) => text.lastIndexOf(c, from - 1) + 1), 0);
    if (/^\s*Q:/i.test(text.slice(text.lastIndexOf("\n", from - 1) + 1))) return;
    const rest = /^[^.!?;\n]*[.!?;]?/.exec(text.slice(to))?.[0] ?? "";
    const sentence = text.slice(lineStart, to) + rest;
    // Fail-closed: any negation refuses the swap unless it is only a known reminder, timing contrast or uncertainty.
    const beforeSwap = text.slice(lineStart, from).split(/[,;]/).pop() ?? "";
    const beforeCleaned = beforeSwap.replace(REMINDER_BEFORE_RE, "").replace(SAFE_BEFORE_UNSURE_RE, "");
    const restCleaned = rest.replace(SAFE_AFTER_RE, "");
    const refused = NEGATION_RE.test(beforeCleaned) || NEGATION_RE.test(text.slice(from, to)) || NEGATION_RE.test(restCleaned);
    // "I had asked for a blog instead of a cart" is an earlier wish.
    const earlier = /\bhad\s+(?:asked|wanted|said|planned)\b/i.test(sentence) && !/\b(?:now|ab)\b/i.test(sentence);
    const says = refused ? "refused"
      : earlier || UNSURE_RE.test(sentence) || /\?$/.test(sentence) && !/\b(?:can|could|would|will)\s+you\b/i.test(sentence)
        || /\s(?:or|ya)\s/i.test(sentence) ? "unsure" : "sure";
    swaps.push({ out, into, start: from, end: to, text: text.slice(from, to).trim(), says, verb });
  };
  for (const m of text.matchAll(ORDER_RE)) {
    const verbAt = m.index + m[1].length + m[2].length;
    const outAt = verbAt + m[3].length + m[4].length;
    const intoAt = outAt + m[5].length + m[6].length;
    const out = names(m[5], outAt), into = names(m[7], intoAt)[0];
    let verb = m[3].toLowerCase().replace(/\s+/g, " ");
    // "Change the checkout to Razorpay" can mean a detail of the checkout.
    if (/^(?:change|changing|switch|switching)$/.test(verb) && into && out[0]
      && [SIGN_IN_RE, PAY_RE].some((kind) => kind.test(out[0].text) && kind.test(into.text))) verb = "replace";
    push(verbAt, into?.end ?? intoAt, out, into, verb);
  }
  for (const m of text.matchAll(INSTEAD_FIRST_RE)) {
    const outAt = m.index + m[1].length, intoAt = outAt + m[2].length + m[3].length;
    const into = names(m[4], intoAt)[0];
    push(m.index + (/^[.!?;:\s]*/.exec(m[1])?.[0].length ?? 0), into?.end ?? intoAt, names(m[2], outAt), into, "instead");
  }
  for (const m of text.matchAll(INSTEAD_RE)) {
    const outAt = m.index + m[1].length + m[2].length;
    const out = names(m[3], outAt);
    // Only what stands right before "instead of" takes its place.
    const from = Math.max(0, ...[...m[1].matchAll(/\b(?:with|and|aur|want|need|use|add|include|have|put|like|prefer|see|get)\s+/gi)].map((x) => x.index + x[0].length));
    const into = names(m[1].slice(from), m.index + from)[0];
    push(into?.start ?? outAt, out.at(-1)?.end ?? outAt, out, into, "instead");
  }
  for (const m of text.matchAll(JAGAH_RE)) {
    const intoAt = m.index + m[1].length + m[2].length;
    const into = names(m[3], intoAt)[0];
    push(m.index, into?.end ?? intoAt, names(m[1], m.index), into, "ki jagah");
  }
  return swaps.sort((a, b) => a.start - b.start);
}
