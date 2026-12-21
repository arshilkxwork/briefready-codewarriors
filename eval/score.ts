// Scoring, as defined in eval/LABELING_GUIDE.md section 4.

import { normalizeValue } from "../lib/checker";
import type { GoldItem, Prediction } from "./types";

export type Score = {
  predictedConfirmed: number;
  falseConfirmed: number;
  goldConfirmed: number;
  correctConfirmed: number;
  overFlagged: number;
};

export const emptyScore = (): Score => ({
  predictedConfirmed: 0,
  falseConfirmed: 0,
  goldConfirmed: 0,
  correctConfirmed: 0,
  overFlagged: 0,
});

function key(field: GoldItem["field"], value: string): string {
  return `${field}|${normalizeValue(field, value)}`;
}

// "none" and "excluded" carry the same commitment once polarity matches.
function sameCommitment(p: Prediction, g: GoldItem): boolean {
  if (p.polarity !== g.polarity) return false;
  const norm = (q: string) => (q === "excluded" ? "none" : q);
  return norm(p.qualifier) === norm(g.qualifier);
}

// Matches predictions to gold items one-to-one by field and normalized value.
export function scoreRequest(predictions: Prediction[], gold: GoldItem[]): Score {
  const s = emptyScore();
  const unmatchedGold = [...gold];
  const pairs: Array<{ p: Prediction; g: GoldItem | null }> = [];

  // Pass 1: exact field + value matches. Prefer a gold item with the same status.
  for (const p of predictions) {
    const k = key(p.field, p.value);
    const candidates = unmatchedGold.filter((g) => key(g.field, g.value) === k);
    const g = candidates.find((c) => c.status === p.status) ?? candidates[0] ?? null;
    if (g) unmatchedGold.splice(unmatchedGold.indexOf(g), 1);
    pairs.push({ p, g });
  }

  for (const { p, g } of pairs) {
    if (p.status !== "Confirmed") continue;
    s.predictedConfirmed += 1;
    const correct = g !== null && g.status === "Confirmed" && sameCommitment(p, g);
    if (correct) s.correctConfirmed += 1;
    else s.falseConfirmed += 1;
  }

  const goldConfirmed = gold.filter((g) => g.status === "Confirmed");
  s.goldConfirmed = goldConfirmed.length;
  // Over-flag: gold Confirmed items that were omitted or not output as a matching Confirmed.
  s.overFlagged = goldConfirmed.filter(
    (g) => !pairs.some(({ p, g: m }) => m === g && p.status === "Confirmed"),
  ).length;
  return s;
}

export function add(a: Score, b: Score): Score {
  return {
    predictedConfirmed: a.predictedConfirmed + b.predictedConfirmed,
    falseConfirmed: a.falseConfirmed + b.falseConfirmed,
    goldConfirmed: a.goldConfirmed + b.goldConfirmed,
    correctConfirmed: a.correctConfirmed + b.correctConfirmed,
    overFlagged: a.overFlagged + b.overFlagged,
  };
}

const pct = (n: number, d: number) => (d === 0 ? "N/A" : `${((100 * n) / d).toFixed(1)}%`);

export function formatRow(name: string, s: Score, requests: number): string {
  return `| ${name} | ${requests} | ${s.falseConfirmed} / ${s.predictedConfirmed} (${pct(s.falseConfirmed, s.predictedConfirmed)}) | ${pct(
    s.overFlagged,
    s.goldConfirmed,
  )} | ${pct(s.correctConfirmed, s.goldConfirmed)} |`;
}

export const TABLE_HEADER =
  "| Baseline | Requests | False confirmations | Over-flag rate | Confirmed coverage |\n|---|---|---|---|---|";
