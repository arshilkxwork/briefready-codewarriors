// Words that match a field but describe something else: a website the client
// already has, follower counts, course fees, the date of a call.

import type { Field } from "./contracts";
import { OCCASION } from "./triggers";

type Aside = { text: string; reason: string };

const OTHER_COUNT_RE = /^\s*\+?\s*(?:se\s+(?:zyada|jyada)\s+)?(followers|subscribers|students|customers|clients|users|members|products?|items?|orders?|people|photos?|images?|videos?|reels|visitors|downloads)\b/i;
const OWN_PRICE_RE = /\b(?:fees?|membership|renewal|delivery|shipping|(?:we|hum)\s+sell|start(?:s|ing)?\s+(?:at|from)|orders?\s+(?:under|above|over|below)|(?:course|class|product)s?\s+(?:costs?|price)|products?\s+ki\s+price)\b/i;
// "I am free on 5 March" and "we can meet on 5 March" are about a talk.
const OTHER_DATE_RE = /\baaj\s*kal\b|\b(?:i|we)(?:['’]?(?:m|re|ll\s+be)|\s+(?:am|are|will\s+be))\s+(?:only\s+|also\s+|not\s+)?(?:free|available|busy|away|travell?ing|out\s+of\s+(?:town|station|office)|on\s+(?:leave|holiday|vacation))\b|\b(?:meet|talk|speak)\s+(?:(?:me|us|you|up|again|in\s+person)\s+)?(?:on|at|by|before|after)\b|\b(?:call|closed|open)\b|\b(?:bhej\s*(?:dung[ai]|denge)|(?:i|we)(?:['’]?ll|\s+(?:will|can))\s+(?:send|share|visit|provide))\b/i;
// Words that describe the job, not a price or a call: "call booking", "open 24/7",
// "delivery tracking", "a website for my gym membership".
const JOB_CALL_RE = /\b(?:call\s+(?:booking|button|cent(?:er|re)|tracking|scheduling|recording|log|feature|option|management|reminder)s?|(?:click|tap)[\s-]+to[\s-]+call|open\s+(?:24|source\b))/gi;
const JOB_PRICE_RE = /\b(?:(?:delivery|shipping|membership|renewal)\s+(?:tracking|apps?|websites?|sites?|pages?|system|management|portal|form|platform|module|feature)|for\s+(?:my|our|the|an?)\s+(?:[\w-]+\s+){0,2}(?:delivery|shipping|membership))\b/gi;
const FREE_DELIVERY_RE = /\bfree\s+(?:home\s+)?(?:delivery|shipping)\b/gi;
const ASKS_RE = /\b(?:need|want|build|make|create|looking\s+for|chahiye|chaiye|banwan[ai]|bana(?:na|o)?)\b/i;
const DELIVERABLE_RE = /\b(?:websites?|sites?|apps?|landing\s+page|store|portal|dashboard|platform)\b/i;

// "Need a website for my shop open on weekends by 15 Jan": the date is for the
// website. "Shop will open by 15 Jan" and "call me by 15 Jan" are not.
function dueDate(pre: string, post: string): boolean {
  if (!ASKS_RE.test(pre + post) || !DELIVERABLE_RE.test(pre + post)) return false;
  if (/^\s*tak\b/i.test(post)) return !/^\s*tak\s+(?:call|open|closed)\b/i.test(post);
  const lead = /\s+(?:by|before|within)\s+$/i.exec(pre);
  if (!lead) return false;
  const before = pre.slice(0, lead.index);
  return !/\bcall\b/i.test(before) && !/\b(?:open|closed)(?:\s+(?:up|again|for\s+[\w-]+))?$/i.test(before);
}

// The amount follows the request itself: "a food delivery app for 2 lakh".
function jobPrice(pre: string, context: string, post: string): string {
  if (!ASKS_RE.test(context) || !DELIVERABLE_RE.test(context)) return context;
  const lead = /\b(for|in|within|under|below|upto|up\s+to|around|about)\s+$/i.exec(pre)?.[1] ?? /^\s*(?:mein|me|tak|ke\s+andar)\b/i.exec(post)?.[0];
  if (!lead) return context;
  const rest = context.replace(JOB_PRICE_RE, " ");
  return /^(?:for|in|within)$/i.test(lead) ? rest.replace(FREE_DELIVERY_RE, " ") : rest;
}

// "Half the payment now, half later" is how the client pays. "Users can pay an
// advance payment" and "part payment option" are features.
const PAY_PART_RE = /\b(?:half|quarter|advance|upfront|remaining|balance|rest|first|second|final|full|initial|\d+\s*%)\s+(?:of\s+)?(?:(?:the|your|my|our)\s+)?$/i;
const PAY_WHEN_RE = /^\s+(?:up\s?front|in\s+advance|terms|in\s+(?:two|three|\d+)\s+(?:parts|instal?lments)|(?:is\s+|will\s+be\s+)?(?:half|\d+\s*%|after\s+(?:delivery|completion|launch|handover)))\b/i;
const PAY_FEATURE_RE = /^\s*(?:options?|features?|pages?|links?|buttons?|gateway|systems?|support|methods?|integration|reminders?|tracking)\b/i;
const END_USER_RE = /\b(?:customers?|users?|guests?|patients?|students?|buyers?|members?|visitors?|they)\b/i;
export function isPaymentSchedule(pre: string, value: string, post: string): boolean {
  if (!/^payments?$/i.test(value.trim()) || PAY_FEATURE_RE.test(post) || END_USER_RE.test(pre + post)) return false;
  return PAY_PART_RE.test(pre) || PAY_WHEN_RE.test(post);
}

// "A website for our Diwali sale" says what the site is for. "Before the Diwali sale" is a due date.
const OCCASION_RE = new RegExp(`^${OCCASION}$`, "i");
const OCCASION_FOR_RE = /^(?:['’]s)?\s+(?:sales?|offers?|discounts?|collections?|festivals?|season|gifts?|gifting|hampers?|campaigns?|specials?|themes?|themed|part(?:y|ies)|events?|greetings?|wishes|cards?|posters?|banners?|flyers?|invit\w+|celebrations?|decorations?|sweets|website|site|app|landing\s+page|page|menu|posts?|logo)\b/i;
export function namesOccasion(pre: string, value: string, post: string): boolean {
  return OCCASION_RE.test(value.trim()) && OCCASION_FOR_RE.test(post)
    && !/\b(?:by|before|until|till|in\s+time\s+for|ready\s+for)\s+(?:(?:the|our|my|this)\s+)?$/i.test(pre);
}

// "My boss will decide the budget next week" dates the decision, not the work.
const WILL = String.raw`(?:will|['’]ll|shall|let['’]?s|let\s+us|going\s+to|(?:have|has|need|needs)\s+to)\s+(?:(?!not\b)[\w]+\s+){0,2}?`;
const DECIDES = String.raw`(?:decide|discuss|talk|meet|get\s+back|let\s+you\s+know|revert|confirm|pay)`;
const DECISION_BEFORE_RE = new RegExp(String.raw`(?:\b|(?<=\w))${WILL}${DECIDES}\b(?![^.!?\n]*\b(?:need|want|deliver\w*|launch\w*|live|ready|finish\w*|done|complete\w*)\b)`, "i");
const DECISION_AFTER_RE = new RegExp(String.raw`^\s*,?\s*(?:(?:my|our|the)\s+)?\w+(?:\s+|(?=['’]))${WILL}${DECIDES}\b`, "i");

const OTHER_SPAN_RE = /^\s*(?:ago|long|old|trial|a\s+week|free|(?:of\s+)?support|warranty|se(?!\s+(?:pehle|kam|zyada|jyada|upar)\b))\b/i;
const NOT_DUE_RE = /^\s*ke\s+baad\b/i;

const OWNED_BEFORE_RE = /\b(?:(?:i|we)\s+(?:already\s+)?(?:have|own)\s+(?:an?\s+|our\s+(?:own\s+)?)?|(?:mere|hamare|humare)\s+pa+s\s+(?:(?:ek|already)\s+)*)$/i;
const OWNED_AFTER_RE = /^\s+(?:(?:is|are)\s+(?:already\s+)?(?:ready|live|done)|we\s+(?:already\s+)?have|already(?:\s+(?:hai|bana|bani)|\s*$)|toh?\s+(?:already\s+)?hai|hai\s+(?:mere|hamare|humare)\s+pa+s|(?:ban|bana)\s+(?:chuk[ai]|gay[ai]|hua|hui)|ready\s+hai|done)\b/i;
// "Logo ready." says it exists. "Need the logo ready by Friday" is a request.
const READY_RE = /^\s+(?:is\s+)?(?:already\s+)?ready\s*$/i;
// "Swiggy handles our orders": another service does this today.
const DONE_ELSEWHERE_RE = /\b(?:Swiggy|Zomato|Dunzo|Blinkit|Zepto|Amazon|Flipkart|Meesho|Practo|BookMyShow|Dineout|EazyDiner|Instagram|WhatsApp)\s+(?:already\s+)?(?:handles?|takes?|manages?|does)\s+(?:all\s+)?(?:our|my|the)\s+(?:online\s+)?$/i;
const YOURS_RE = /\b(?:your|aapk[ia]|tumhar[ia])\s+$/i;
// "The gym across the road has a member app": theirs, not the one to build.
const THEIRS_RE = /(?:^|[.!?\n]\s*)(?:(?:the|a|an|another|one|my|our)\s+(?!(?:plan|project|work|job|brief|scope|idea|requirement|package|site|website|app)\b)(?:[\w'’-]+\s+){1,6}?|(?:they|he|she|competitors?|others?|(?:most|many|some|all|other)\s+(?:[\w'’-]+\s+){1,3}?)\s*)(?:already\s+)?(?:has|have|had|uses?|runs?|launched|built|made|got)\s+(?:an?|their\s+own|its\s+own|his\s+own|her\s+own)\s+(?:[\w-]+\s+){0,2}$/i;
const EVERYONE_RE = /\b(?:everyone|everybody|every\s+(?:business|shop|company|brand))\s+(?:needs|has|is\s+making|wants)\b/i;

export function describesSomethingElse(
  field: Field, pre: string, quote: string, post: string, context: string, otherDeliverable: boolean,
): Aside | null {
  const hit = (m: RegExpExecArray | null, reason: string) => (m ? { text: m[0].trim(), reason } : null);
  if (field === "budget") {
    const part = /^\s*(?:is\s+)?(?:the\s+|an?\s+)?(?:advance|deposit|down payment)\b/i.exec(post)
      ?? /\b(?:advance|deposit|down payment)\s*(?:is|of|:)?\s*$/i.exec(pre)
      ?? (/\bhosting\s+(?:is|costs?)\s*$/i.test(pre) ? /^\s*(?:yearly|annually|monthly|per\s+year)\b/i.exec(post) : null);
    if (part) return {text: part[0], reason:"is a separate payment or cost, not the total project budget"};
    const count = OTHER_COUNT_RE.exec(post);
    if (count) return { text: count[1], reason: "counts something else, not money" };
    return /\bbudget\b/i.test(context) ? null : hit(OWN_PRICE_RE.exec(jobPrice(pre, context, post)), "is a price in the client's business, not the budget");
  }
  if (field === "deadline") {
    const job = [pre, post].map((s) => s.replace(JOB_CALL_RE, " ")) as [string, string];
    const other = OTHER_DATE_RE.exec(job[0] + quote + job[1])
      ?? /\b(?:emailed|sent|called|spoke|visited)\b/i.exec(pre)
      ?? (/^(?:today|tomorrow)$/i.test(quote) ? /^['’]s\b/i.exec(post) : null);
    return hit(other && /^(?:call|open|closed)$/i.test(other[0]) && dueDate(...job) ? null : other, "gives a date for something else")
      ?? hit(DECISION_BEFORE_RE.exec(pre) ?? DECISION_AFTER_RE.exec(post), "gives a date for a decision, not for the work")
      ?? hit(OTHER_SPAN_RE.exec(post), "is a length of time, not a due date")
      ?? hit(NOT_DUE_RE.exec(post) ?? /\bnot\s+before\s+$/i.exec(pre), "says when it can start, not when it is due");
  }
  if (field === "platform") {
    return hit(/^\s+(?:pe|par)\s+(?:thi|tha|hai|h)\b/i.exec(post) ?? /\bknows\s+$/i.exec(pre), "describes what exists today");
  }
  if (field === "feature") {
    return hit(DONE_ELSEWHERE_RE.exec(pre), "is how it works today, not a request") ?? hit(/\b(?:i|we)(?:['’]?ll|\s+will)\s+(?:make|do|send|transfer)\s+(?:the\s+|full\s+|advance\s+)?payment\b|\bpayment\b.{0,20}\bkar\s+(?:dung[ai]|denge)\b|\blet['’]?s\s+chat\b|\byour\s+reviews\b/i.exec(context), "is about working together, not a feature");
  }
  if (field === "deliverable" && /\b(?:i|we)\s+(?:love|like|enjoy)\s+(?:seeing|browsing|looking at)\b/i.test(pre)
    && !ASKS_RE.test(pre)) return {text: pre.trim(), reason:"describes an interest, not a request for work"};
  if (field === "deliverable" && !ASKS_RE.test(pre) && READY_RE.test(post)) return {text: post.trim(), reason:"says it already exists"};
  // With no other deliverable, "I have a website" is the site this job is about.
  if (field === "deliverable" && otherDeliverable && !/\b(?:redesign|redo|revamp|update|upgrade|improve|fix|change)\b/i.test(context)) {
    return hit(OWNED_BEFORE_RE.exec(pre) ?? OWNED_AFTER_RE.exec(post), "says it already exists")
      ?? (/\b(?:need|want)\b/i.test(pre) ? null : hit(YOURS_RE.exec(pre), "is yours, not the client's request"))
      ?? hit(EVERYONE_RE.exec(context), "describes other people")
      ?? (ASKS_RE.test(pre) ? null : hit(THEIRS_RE.exec(pre), "belongs to someone else"));
  }
  return null;
}
