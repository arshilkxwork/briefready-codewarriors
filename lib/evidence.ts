// Finds the moment in a voice note where the client said something. The text may have
// been corrected since, so its words are lined up with the words the transcriber heard.
import type { Cue } from "./transcribe";

export type Recording = { transcript: string; cues: Cue[] };
export type Moment = { start: number; corrected: boolean };

export const clock = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, "0")}`;

type Word = { word: string; start: number; end: number };
// A currency sign counts as a word: "£40,000" and "₹40,000" aren't the same budget.
const wordsOf = (text: string): Word[] => [...text.matchAll(/\p{Sc}|[\p{L}\p{M}\p{N}]+/gu)]
  .map((m) => ({ word: m[0].toLowerCase(), start: m.index, end: m.index + m[0].length }));

// For each word of `a`, its place in `b` or -1. Takes the longest shared run first, then
// looks on either side of it, so one stray shared word can't pull the rest out of place.
export function align(a: string[], b: string[]): number[] {
  const at = a.map(() => -1);
  const places = new Map<string, number[]>();
  b.forEach((word, j) => places.set(word, [...(places.get(word) ?? []), j]));
  const parts = [[0, a.length, 0, b.length]];
  for (let part = parts.pop(); part; part = parts.pop()) {
    const [a0, a1, b0, b1] = part;
    let best = 0, from = 0, to = 0;
    let runs = new Map<number, number>();
    for (let i = a0; i < a1; i++) {
      const next = new Map<number, number>();
      for (const j of places.get(a[i]) ?? []) {
        if (j < b0 || j >= b1) continue;
        const length = (runs.get(j - 1) ?? 0) + 1;
        next.set(j, length);
        if (length > best) { best = length; from = i - length + 1; to = j - length + 1; }
      }
      runs = next;
    }
    if (!best) continue;
    for (let k = 0; k < best; k++) at[from + k] = to + k;
    parts.push([a0, from, b0, to], [from + best, a1, to + best, b1]);
  }
  return at;
}

// Returns a lookup from a place in the text to a moment in the recording, or null for
// words that weren't spoken in it.
export function evidenceIn({ transcript, cues }: Recording, text: string): (start: number, end: number) => Moment | null {
  const from = text.lastIndexOf(transcript);
  const whole = from >= 0 && transcript.length > 0;
  const spoken = wordsOf(text).filter((w) => !whole || (w.start >= from && w.end <= from + transcript.length));
  const heard = cues.flatMap((cue) => wordsOf(cue.text).map((w) => ({ word: w.word, start: cue.start })));
  // Some recordings come back without timings, so all that's known is which recording it was.
  if (!heard.length) return (start, end) => (whole && spoken.some((w) => w.start < end && w.end > start) ? { start: 0, corrected: false } : null);
  const at = align(spoken.map((w) => w.word), heard.map((w) => w.word));
  // Edited after it was added: typed and corrected words look the same, so only words
  // that were heard count, and only while most of the recording is still in the text.
  if (!whole && at.filter((j) => j >= 0).length * 2 < heard.length) return () => null;
  return (start, end) => {
    const inside = spoken.flatMap((w, i) => (w.start < end && w.end > start ? [i] : []));
    if (!inside.length) return null;
    const known = inside.filter((i) => at[i] >= 0);
    const corrected = known.length < inside.length;
    if (corrected && !whole) return null;
    // Corrected words were said right after the last word that was heard correctly.
    const near = known[0] ?? at.findLastIndex((j, i) => j >= 0 && i < inside[0]);
    const place = near >= 0 ? at[near] : at.find((j) => j >= 0) ?? -1;
    return { start: heard[place]?.start ?? 0, corrected };
  };
}

export type Correction = { heard: string; now: string };

// The words that differ between what was heard and the reviewed text, in order.
export function corrections(heard: string, text: string): Correction[] {
  const before = wordsOf(heard), after = wordsOf(text);
  const at = align(after.map((w) => w.word), before.map((w) => w.word));
  const part = (source: string, words: Word[], from: number, to: number) => (from < to ? source.slice(words[from].start, words[to - 1].end) : "");
  const out: Correction[] = [];
  for (let i = 0, j = 0; i < after.length || j < before.length;) {
    if (i < after.length && at[i] === j) { i++; j++; continue; }
    const from = i;
    while (i < after.length && at[i] < 0) i++;
    const to = i < after.length ? at[i] : before.length;
    out.push({ heard: part(heard, before, j, to), now: part(text, after, from, i) });
    j = to;
  }
  return out;
}
