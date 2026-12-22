// Words that match a field but describe something else: a website the client
// already has, follower counts, course fees, the date of a call.

import type { Field } from "./contracts";

type Aside = { text: string; reason: string };

const OTHER_COUNT_RE = /^\s*\+?\s*(?:se\s+(?:zyada|jyada)\s+)?(followers|subscribers|students|customers|clients|users|members|products?|items?|orders?|people|photos?|images?|videos?|reels|visitors|downloads)\b/i;
const OWN_PRICE_RE = /\b(?:fees?|membership|renewal|delivery|shipping|(?:we|hum)\s+sell|start(?:s|ing)?\s+(?:at|from)|orders?\s+(?:under|above|over|below)|(?:course|class|product)s?\s+(?:costs?|price)|products?\s+ki\s+price)\b/i;
const OTHER_DATE_RE = /\baaj\s*kal\b|\b(?:call|closed|open)\b|\b(?:bhej\s*(?:dung[ai]|denge)|(?:i|we)(?:['’]?ll|\s+will)\s+(?:send|share|visit|provide))\b/i;
const OTHER_SPAN_RE = /^\s*(?:ago|long|old|trial|a\s+week|free|(?:of\s+)?support|warranty|se(?!\s+(?:pehle|kam|zyada|jyada|upar)\b))\b/i;
const NOT_DUE_RE = /^\s*ke\s+baad\b/i;

const OWNED_BEFORE_RE = /\b(?:(?:i|we)\s+(?:already\s+)?(?:have|own)\s+(?:an?\s+|our\s+(?:own\s+)?)?|(?:mere|hamare|humare)\s+pa+s\s+(?:(?:ek|already)\s+)*)$/i;
const OWNED_AFTER_RE = /^\s+(?:(?:is|are)\s+(?:already\s+)?(?:ready|live|done)|we\s+(?:already\s+)?have|already\s+(?:hai|bana|bani)|toh?\s+(?:already\s+)?hai|hai\s+(?:mere|hamare|humare)\s+pa+s|(?:ban|bana)\s+(?:chuk[ai]|gay[ai]|hua|hui)|ready\s+hai|done)\b/i;
const YOURS_RE = /\b(?:your|aapk[ia]|tumhar[ia])\s+$/i;
const EVERYONE_RE = /\b(?:everyone|everybody|every\s+(?:business|shop|company|brand))\s+(?:needs|has|is\s+making|wants)\b/i;

export function describesSomethingElse(
  field: Field, pre: string, quote: string, post: string, context: string, otherDeliverable: boolean,
): Aside | null {
  const hit = (m: RegExpExecArray | null, reason: string) => (m ? { text: m[0].trim(), reason } : null);
  if (field === "budget") {
    const count = OTHER_COUNT_RE.exec(post);
    if (count) return { text: count[1], reason: "counts something else, not money" };
    return /\bbudget\b/i.test(context) ? null : hit(OWN_PRICE_RE.exec(context), "is a price in the client's business, not the budget");
  }
  if (field === "deadline") {
    return hit(OTHER_DATE_RE.exec(context), "gives a date for something else")
      ?? hit(OTHER_SPAN_RE.exec(post), "is a length of time, not a due date")
      ?? hit(NOT_DUE_RE.exec(post) ?? /\bnot\s+before\s+$/i.exec(pre), "says when it can start, not when it is due");
  }
  if (field === "platform") {
    return hit(/^\s+(?:pe|par)\s+(?:thi|tha|hai|h)\b/i.exec(post) ?? /\bknows\s+$/i.exec(pre), "describes what exists today");
  }
  if (field === "feature") {
    return hit(/\b(?:i|we)(?:['’]?ll|\s+will)\s+(?:make|do|send|transfer)\s+(?:the\s+|full\s+|advance\s+)?payment\b|\bpayment\b.{0,20}\bkar\s+(?:dung[ai]|denge)\b|\blet['’]?s\s+chat\b|\byour\s+reviews\b/i.exec(context), "is about working together, not a feature");
  }
  // With no other deliverable, "I have a website" is the site this job is about.
  if (field === "deliverable" && otherDeliverable && !/\b(?:redesign|redo|revamp|update|upgrade|improve|fix|change)\b/i.test(context)) {
    return hit(OWNED_BEFORE_RE.exec(pre) ?? OWNED_AFTER_RE.exec(post), "says it already exists")
      ?? (/\b(?:need|want)\b/i.test(pre) ? null : hit(YOURS_RE.exec(pre), "is yours, not the client's request"))
      ?? hit(EVERYONE_RE.exec(context), "describes other people");
  }
  return null;
}
