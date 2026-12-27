// The model sometimes leaves out an opinion ("My trainer thinks we need an app")
// or a "maybe", or lists the login from "swap the login for Google sign-in" without
// the sign-in. The local patterns look for those and add them back. An added item
// is always Unclear, even a plain request such as "Hindi and English both", and the model's own items are never changed.

import { normalizeValue, replacementIn } from "./checker";
import type { AnalyzeResponse, ReviewItem } from "./contracts";
import { localProposals } from "./local";
import { missingFields } from "./missing";
import { LANGUAGES, PAGE_PER_ITEM } from "./named";
import { buildAnalysis, type Prepared } from "./pipeline";
import { swapsIn } from "./swaps";
import { buildQuestions } from "./templates";

export const SKIPPED_RULE = "model-skipped";

const EASY_TO_MISS_RE = new RegExp(`^(?:${LANGUAGES}|${PAGE_PER_ITEM})$`, "i");
const SCOPE = ["deliverable", "feature"];

export function sameThing(a: ReviewItem, b: ReviewItem): boolean {
  if (a.field !== b.field && !(SCOPE.includes(a.field) && SCOPE.includes(b.field))) return false;
  // A second page count, budget or date could look like a conflict the client never wrote.
  if (!SCOPE.includes(a.field)) return true;
  const [x, y] = [a, b].map((i) => ` ${normalizeValue(i.field, i.value)} `);
  return x.includes(y) || y.includes(x);
}

export function addSkipped(prep: Prepared, analysis: AnalyzeResponse): AnalyzeResponse {
  const spans = analysis.items.flatMap((i) => [i, ...i.history]);
  // Something we already asked about is settled by the client's answer.
  const asked = [...prep.original.matchAll(/^[ \t]*Q:[^\n]*/gm)].map((m) => m[0].toLowerCase());
  const local = buildAnalysis(prep, localProposals(prep), { kind: "local", model: null }).items;
  const replacements = swapsIn(prep.original).filter((s) => s.says !== "refused" && !replacementIn(analysis.items, s)).flatMap((s): ReviewItem[] => {
    const item = replacementIn(local, s);
    if (!item || item.speaker !== "client" || analysis.items.some((o) => normalizeValue(o.field, o.value) === normalizeValue(item.field, item.value))) return [];
    return [{ ...item, id: `skipped-${item.id}`, status: "Unclear", proposedStatus: "Unclear", history: [], rulesApplied: ["swap", SKIPPED_RULE],
      reason: `Unclear: named as the replacement in “${s.text}”; the AI left this out, so our rules added it` }];
  });
  const added = local
    .filter((i) => (i.status === "Unclear" && ["attributed", "tentative"].includes(i.qualifier) && !i.rulesApplied.includes("background"))
      || (i.status === "Confirmed" && i.polarity === "include" && i.speaker === "client" && EASY_TO_MISS_RE.test(i.value)))
    // "Ho jaye to accha hai" is politeness, not a look-and-feel request.
    .filter((i) => i.field !== "style")
    .filter((i) => !spans.some((s) => s.sourceStart < i.sourceEnd && s.sourceEnd > i.sourceStart))
    .filter((i) => !analysis.items.some((o) => sameThing(i, o)))
    .filter((i) => !asked.some((q) => q.includes(i.value.toLowerCase())))
    .map((i): ReviewItem => ({
      ...i,
      id: `skipped-${i.id}`,
      status: "Unclear",
      proposedStatus: "Unclear",
      reason: `${i.reason.replace(/^Confirmed\b/, "Unclear")}; the AI left this out, so our rules added it`,
      rulesApplied: [...i.rulesApplied, SKIPPED_RULE],
    }))
    .filter((i) => !replacements.some((r) => r.id === i.id))
    .concat(replacements);
  if (added.length === 0) return analysis;

  const items = [...analysis.items];
  for (const i of added) {
    const next = items.findIndex((o) => o.sourceStart > i.sourceStart);
    items.splice(next === -1 ? items.length : next, 0, i);
  }
  const requestType = added.some((i) => SCOPE.includes(i.field) && i.polarity === "include") ? "project" : analysis.requestType;
  const missing = missingFields(items, requestType);
  return { ...analysis, items, requestType, missingFields: missing, questions: requestType === "project" ? buildQuestions(items, missing) : [] };
}
