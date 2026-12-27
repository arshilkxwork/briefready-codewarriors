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

// Words `from` to `to` of the text follow words `first` to `last` of the transcript.
type Stretch = { from: number; to: number; first: number; last: number; score: number };

// A shared word counts 2, and each word that was added, changed or left out costs 1.
function stretchesLike(words: string[], said: string[]): Stretch[] {
  const best = new Map<number, Stretch>();
  const row = () => ({ score: new Int32Array(said.length + 1), from: new Int32Array(said.length + 1), first: new Int32Array(said.length + 1) });
  let last = row();
  for (let i = 0; i < words.length; i++) {
    const now = row();
    for (let j = 1; j <= said.length; j++) {
      const same = words[i] === said[j - 1];
      const goesOn = last.score[j - 1] > 0;
      let score = last.score[j - 1] + (same ? 2 : -1), from = goesOn ? last.from[j - 1] : i, first = goesOn ? last.first[j - 1] : j - 1;
      if (last.score[j] - 1 > score) { score = last.score[j] - 1; from = last.from[j]; first = last.first[j]; }
      if (now.score[j - 1] - 1 > score) { score = now.score[j - 1] - 1; from = now.from[j - 1]; first = now.first[j - 1]; }
      if (score <= 0) continue;
      now.score[j] = score;
      now.from[j] = from;
      now.first[j] = first;
      if (same && score > (best.get(from)?.score ?? 0)) best.set(from, { from, to: i, first, last: j - 1, score });
    }
    last = now;
  }
  return [...best.values()];
}

const strongest = (list: Stretch[]) => list.reduce<Stretch | null>((a, b) => (!a || b.score > a.score ? b : a), null);

// Where the voice note is in a text that was edited afterwards. The client may have typed
// the same sentence too. A voice note is added below what is already there, so of the
// stretches that fit about equally well the last one was spoken.
function spokenStretch(all: Stretch[]): Stretch | null {
  const best = strongest(all);
  let place = best;
  // Another copy starts further down and says the same part of the recording again.
  const copies = (at: Stretch) => all.filter((s) => s.from > (at.from + at.to) / 2 && s.first < (at.first + at.last) / 2 && s.score >= best!.score * 0.7);
  for (let later = best; later; later = strongest(copies(later))) place = later;
  return place;
}

// Returns a lookup from a place in the text to a moment in the recording, or null for
// words that weren't spoken in it.
export function evidenceIn({ transcript, cues }: Recording, text: string): (start: number, end: number) => Moment | null {
  const words = wordsOf(text), said = wordsOf(transcript).map((w) => w.word);
  const heard = cues.flatMap((cue) => wordsOf(cue.text).map((w) => ({ word: w.word, start: cue.start })));
  const line = (w: Word, i: number) => i === 0 || text.slice(words[i - 1].end, w.start).includes("\n");
  const from = transcript.length > 0 ? text.lastIndexOf(transcript) : -1;
  // A sentence typed exactly like the transcript, with the edited voice note on a line below it.
  const after = from < 0 ? words.length : words.findIndex((w) => w.start >= from + transcript.length);
  const below = after > 0 && after < words.length && said.length >= 5 ? spokenStretch(stretchesLike(words.slice(after).map((w) => w.word), said)) : null;
  const edited = !!below && below.score >= said.length * 1.4 && line(words[after + below.from], after + below.from);
  const whole = from >= 0 && !edited;
  const spoken = whole ? words.filter((w) => w.start >= from && w.end <= from + transcript.length) : words;
  // Some recordings come back without timings, so all that's known is which recording it was.
  if (!heard.length) return (start, end) => (whole && spoken.some((w) => w.start < end && w.end > start) ? { start: 0, corrected: false } : null);
  const heardWords = heard.map((w) => w.word);
  let at = whole ? align(spoken.map((w) => w.word), heardWords) : [];
  if (!whole) {
    const all = words.map((w) => w.word);
    const stretches = edited ? [] : stretchesLike(all, said.length ? said : heardWords);
    const place = edited ? { ...below, from: after + below.from, to: after + below.to } : spokenStretch(stretches);
    if (!place) return () => null;
    // First the stretch itself, then what is left of the recording on either side of it.
    const middle = align(all.slice(place.from, place.to + 1), heardWords);
    const found = middle.filter((j) => j >= 0);
    const first = found.length ? Math.min(...found) : 0, last = found.length ? Math.max(...found) : -1;
    let top = place.from;
    while (top > 0 && !line(words[top], top)) top--;
    // Text typed in the middle can leave the start of the note further up.
    const above = strongest(stretches.filter((s) => s.to < top && s.last < place.first && s.score >= 8));
    if (above) top = above.from;
    at = [...all.slice(0, top).map(() => -1), ...align(all.slice(top, place.from), heardWords.slice(0, first)), ...middle,
      ...align(all.slice(place.to + 1), heardWords.slice(last + 1)).map((j) => (j < 0 ? -1 : j + last + 1))];
  }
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
