import type { ReviewItem } from "./contracts";

// A long quote can contain several unrelated requirements. Count only
// source words also represented in the value, plus verified qualifiers.
const word = /[\p{L}\p{N}\p{M}]+/gu;
const filler = /^(?:a|an|the|for|to|i|we|my|our|with|and|or|of|on|in|please|need|want|build|add|make|create|should|must|is|be|it|client|aur|chahiye|hai|ek|मुझे|एक|चाहिए)$/i;
const limit = /^(?:under|over|max|maximum|min|minimum|within|at|least|most|below|above|tak)$/i;

export function scopeCoverage(text: string, items: ReviewItem[]) {
  const evidence = items.map(item => ({
    item, words: new Set(item.value.toLowerCase().match(word) ?? []),
  }));
  const gaps: { start: number; end: number }[] = [];
  let total = 0, matched = 0;
  for (const m of text.matchAll(word)) {
    const token = m[0].toLowerCase();
    if (filler.test(token)) continue;
    total++;
    const start = m.index, end = start + m[0].length;
    const covered = evidence.some(({item, words}) => {
      if (item.history.some(h => h.sourceStart <= start && h.sourceEnd >= end &&
        h.value.toLowerCase().includes(token))) return true;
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
