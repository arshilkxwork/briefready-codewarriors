import type { ReviewItem } from "./contracts";
import { parseThread } from "./threads";

// A long quote can contain several unrelated requirements. Count only
// source words also represented in the value, plus verified qualifiers.
const word = /[\p{L}\p{N}\p{M}]+/gu;
const filler = /^(?:a|an|the|for|to|i|we|my|our|with|and|or|of|on|in|please|need|want|build|add|make|create|should|must|is|be|it|client|aur|chahiye|hai|ek|मुझे|एक|चाहिए)$/i;
const limit = /^(?:under|over|max|maximum|min|minimum|within|at|least|most|below|above|tak)$/i;

export function scopeCoverage(text: string, items: ReviewItem[]) {
  // Times and names in a pasted chat aren't scope.
  const labels = parseThread(text).messages.map(m => [m.lineStart, m.start]);
  // Neither are our own words in a pasted client review.
  for (const m of text.matchAll(/(?:Client's reply\s*:?\s*)?My scope review$|^\d+\. (?:Approve|Change|Not sure) · .*$/gm)) labels.push([m.index, m.index + m[0].length]);
  const evidence = items.map(item => ({
    item, words: new Set(item.value.toLowerCase().match(word) ?? []),
  }));
  const gaps: { start: number; end: number }[] = [];
  let total = 0, matched = 0;
  for (const m of text.matchAll(word)) {
    const token = m[0].toLowerCase();
    if (filler.test(token) || labels.some(([from, to]) => m.index >= from && m.index < to)) continue;
    total++;
    const start = m.index, end = start + m[0].length;
    const covered = evidence.some(({item, words}) => {
      if (item.history.some(h => h.sourceStart <= start && h.sourceEnd >= end &&
        h.value.toLowerCase().includes(token))) return true;
      const before = text.slice(end,item.sourceStart);
      const after = text.slice(item.sourceEnd,start);
      const inside = item.sourceStart <= start && end <= item.sourceEnd;
      if (item.field === "budget" && /^(budget|बजट|inr|rs|rupees)$/.test(token) &&
          (inside || (end <= item.sourceStart && /^\s*[:=₹$]?\s*(?:(?:under|below|max|maximum|over|at most|around|up to|inr|rs)\s*){0,2}₹?\s*$/i.test(before)))) return true;
      if (inside && item.polarity === "exclude" && item.status === "Confirmed"
        && /^(?:no|not|don|t|dont|without|skip|bina|nahi|nhi|mat|want|चाहिए)$/.test(token)) return true;
      if (item.field === "pages" && inside && /^(?:पेज|one|two|three|four|five|six|seven|eight|nine|ten|twelve)$/.test(token)
        && /^\d+$/.test(item.value)) return true;
      if (item.field === "deadline" && /^(deadline|by|due)$/.test(token) && end <= item.sourceStart && /^\s*:?\s*(?:by\s+)?$/i.test(before)) return true;
      if (item.qualifier === "tentative" && /^(maybe|later|perhaps|shayad)$/.test(token)
        && (inside || (end <= item.sourceStart && /^\s*(?:(?:add|include|a|an|the)\s+)*$/i.test(before)))) return true;
      if (item.qualifier === "approximate" && /^(about|around|roughly|lagbhag)$/.test(token)
        && (inside || (end <= item.sourceStart && !before.trim()))) return true;
      if (limit.test(token) && ["below","above","at_least","at_most"].includes(item.qualifier)
        && end <= item.sourceStart && /^\s*(?:(?:least|most|inr|rs)\s*)?[₹$]?\s*$/i.test(before)) return true;
      if (item.field === "pages" && /^pages?$/.test(token) && start >= item.sourceEnd && !after.trim()) return true;
      const nearby = (end <= item.sourceStart && !text.slice(end,item.sourceStart).trim()) ||
        (start >= item.sourceEnd && !text.slice(item.sourceEnd,start).trim());
      if (nearby && ((limit.test(token) && ["below","above","at_least","at_most"].includes(item.qualifier))
        || (item.qualifier === "tentative" && /^(maybe|later|perhaps|shayad)$/.test(token))
        || (item.polarity === "exclude" && /^(no|without|skip)$/.test(token)))) return true;
      if (item.sourceStart > start || item.sourceEnd < end) return false;
      return words.has(token) || item.quote.trim().toLowerCase() === token ||
        (limit.test(token) && ["below","above","at_least","at_most"].includes(item.qualifier)) ||
        (item.field === "pages" && /^pages?$/.test(token));
    });
    if (covered) { matched++; continue; }
    const last = gaps.at(-1);
    if (last && /^[\s–-]*$/.test(text.slice(last.end, start))) last.end = end;
    else gaps.push({ start, end });
  }
  return { matched, total, gaps };
}
