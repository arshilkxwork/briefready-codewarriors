import { featureContext } from "./featureContext";
import { outdatedScope } from "./past";
import type { ReviewItem } from "./contracts";

// Match around the named item, even if a provider quoted the whole sentence.
// Restrict the object so "rejected login issues" doesn't remove login itself.
const LEAD = /\b(?:(?:we|i|(?:the|our|my) client|client)(?:['’]ve| (?:has|have|had))? (?:already |explicitly )?(?:rejected|opted out of|dropped the idea of|decided against))(?: (?:adding|including|building|having))?(?: (?:the|a|an))? $/i;
// Direct orders can govern a list, but stop at a new verb or subject.
const OMIT = /(?:^|[.!?;:\n]|\b(?:and|but|then)) *(?:please |pls |we should |we must |we will |we decided to |we need to |let[’']s )?(leave out|get rid of|drop|no need for|(?:don['’]?t|do not) (?:build|add|include))(?: (?:the|a|an|any))? $/i;
const ACTION = /\b(?:keep|leave|take)(?: (?:the|a|an))? $/i;
const NEGATED = /(?:\b(?:not|never|without|no need to)|n['’]?t)(?: \w+){0,2} $/i;
const NEGATED_META_RE = /(?:\b(?:not|never|no need to|don['’]?t|didn['’]?t|doesn['’]?t|won['’]?t|can['’]?t|shouldn['’]?t|wouldn['’]?t|couldn['’]?t|haven['’]?t|hasn['’]?t|hadn['’]?t)|n['’]?t)(?: (?:just|even|ever|really|actually|say|said|saying|tell|told|telling|think|thought|claim|claimed|claiming|mean|meant|write|wrote|assume|believe|suggest|imply|pretend|report|mention|hear|heard|read|state|true|that|me|us|them|him|her|you|anyone|everyone|clients?|the))* $/i;

// Catches negated statements about a rejection ("Do not say we rejected login")
// without swallowing run-on clauses ("Don't add chat we dropped login").
export function negatedMeta(before: string): boolean {
  return NEGATED_META_RE.test(before.slice(-160).replace(/\s+/g, " "));
}
const END = /^\s*(?:$|[.,;!?\n]|(?:and|or|but|please|if|unless|until|for now|from the (?:scope|build|quote))\b)/i;
const OUT = /^ out(?: of (?:this|the|our|my) (?:build|scope|project|quote|release|version|site|website|app|brief|plan))?/i;
const PASSIVE = /^ (?:(?:is|are|was|were|should be|must be|has been|have been) left out|(?:did not|didn['’]?t) make the cut)\b/i;

// Walk short noun lists in either direction. Stop at new instructions.
const JOIN = String.raw`(?:, *(?:(?:and|or) )?| (?:and|or) )`;
const WORD = String.raw`(?!(?:and|or|but|we|i|you|they|please|drop|leave|remove|also|only|just|if|unless|until|then|rejected|approved|requested|chose|of|for|idea|take|need|needs|want|wants|keep|add|include|build|is|was|are|should|out|must|make|now|do|did|didn|didnt|have|has|require|requires)\b)[\w-]+`;
const ENTRY = String.raw`${WORD}(?: ${WORD}){0,2}`;
const PREVIOUS = new RegExp(String.raw`\b${ENTRY}${JOIN}$`, "i");
const NEXT = new RegExp(String.raw`^${JOIN}${ENTRY}`, "i");

// "Leave out X and Y if ..." qualifies both removals.
export function listCondition(after: string): string | undefined {
  let rest = after.replace(/[ \t]+/g, " ");
  for (let n = 0; n < 8; n++) {
    const next = NEXT.exec(rest);
    if (!next) break;
    rest = rest.slice(next[0].length);
    const condition = /^,? ((?:if|unless|until)\b[^.!?;,\n]*)/i.exec(rest);
    if (condition) return condition[1].trim();
  }
}

export function explicitRejection(before:string, after:string):string | null {
  let left = before.slice(-160).replace(/[ \t]+/g," ");
  let right = after.slice(0,160).replace(/[ \t]+/g," ");
  const single = rejection(left,right);
  if (single) return single;
  for (let i=0; i<8; i++) {
    const prev = PREVIOUS.exec(left), next = NEXT.exec(right);
    if (!prev && !next) break;
    if (prev) left = left.slice(0,prev.index);
    if (next) right = right.slice(next[0].length);
    // A bare comma can also introduce an independent sentence.
    if (next && /^ (?:is|was)\b/i.test(right)) break;
    const cue = rejection(left,right);
    if (cue) return cue;
  }
  return null;
}

function rejection(pre:string,post:string):string | null {
  const omit = OMIT.exec(pre);
  if (omit && END.test(post)) return omit[1];
  const lead = LEAD.exec(pre);
  if (lead && !negatedMeta(pre.slice(0, lead.index)) && END.test(post)) return lead[0].trim();
  const action = ACTION.exec(pre);
  const out = OUT.exec(post);
  if (out && action && !NEGATED.test(pre.slice(0,action.index)) && END.test(post.slice(out[0].length))) {
    return action[0].trim()+" … "+out[0].trim();
  }
  const passive = PASSIVE.exec(post);
  if (passive && !NEGATED.test(pre) && END.test(post.slice(passive[0].length).replace(/^ of (?:this|the|our) (?:scope|build|project|release)\b/i,""))) return passive[0].trim();
  return null;
}

// Only suppress a duplicate missed-text question when the whole fragment
// describes the same rejection. An additional request must remain visible.
export function coveredRefusal(fragment:string, value:string):boolean {
  const text = fragment.trim().replace(/[.!?]+$/, "").replace(/\s+/g," ");
  const at = text.toLowerCase().indexOf(value.toLowerCase());
  if (at < 0 || !value.trim()) return false;
  const pre = text.slice(0,at), post = text.slice(at+value.length);
  if (!explicitRejection(pre,post)) return false;
  const lead = LEAD.exec(pre) ?? ACTION.exec(pre);
  const prefix = lead ? pre.slice(0,lead.index) : pre;
  return /^(?:please |make sure (?:that )?)?(?:the )?$/i.test(prefix)
    && !/\b(?:and|or|but|if|unless|until)\b/i.test(post);
}

// A draft can survive a deployment. Never quote or share opposing decisions
// for one feature, or an old inclusion whose own source explicitly rejects it.
export function conflictingScope(text:string, items:ReviewItem[]):string | null {
  const seen = new Map<string,string>();
  for (const i of items) {
    if (i.status !== "Confirmed" || !["feature","platform","deliverable"].includes(i.field)) continue;
    const name = i.value.trim().toLowerCase().replace(/^(?:an?|the)\s+/,"").replace(/\s+/g," ");
    if (seen.has(name) && seen.get(name)!==i.polarity) return i.value;
    seen.set(name,i.polarity);
    if (!name || text.slice(i.sourceStart,i.sourceEnd)!==i.quote) continue;
    const offset = i.quote.toLowerCase().indexOf(i.value.toLowerCase());
    if (offset<0) continue;
    const at=i.sourceStart+offset;
    const before = text.slice(0,at), after = text.slice(at+i.value.length);
    if (i.field === "feature" && featureContext(before, after)) return i.value;
    if (i.polarity !== "include") continue;
    if (explicitRejection(before,after) || outdatedScope("",after)) return i.value;
  }
  return null;
}
