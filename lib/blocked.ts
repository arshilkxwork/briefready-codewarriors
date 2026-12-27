// What the checks really stopped. A promise counts as blocked when the client's
// words don't support it. When only the AI's label failed to fit a real quote,
// the client may well have asked for it, so it is listed to check instead.

import { normalizeValue } from "./checker";
import type { AnalyzeResponse, DroppedProposal, Field } from "./contracts";

// The AI got the shape of the item wrong, or there is no project to attach it to yet.
const NOT_A_PROMISE = ["unsupported-limit", "no-deliverable"];

export function blockedPromises(result: AnalyzeResponse): { blocked: string[]; check: DroppedProposal[] } {
  const same = (field: string, value: string) => `${field}|${normalizeValue(field as Field, value)}`;
  const agreed = new Set(result.items.filter((i) => i.status === "Confirmed").map((i) => same(i.field, i.value)));
  const seen = new Set<string>();
  const fresh = (field: string, value: string) => {
    const id = same(field, value);
    if (!value.trim() || agreed.has(id) || seen.has(id)) return false;
    seen.add(id);
    return true;
  };
  const blocked = [
    ...result.items.filter((i) => i.proposedStatus === "Confirmed" && i.status === "Unclear"
      && (i.rulesApplied.length === 0 || i.rulesApplied.some((r) => !NOT_A_PROMISE.includes(r)))),
    ...result.dropped.filter((d) => d.proposedStatus === "Confirmed" && !d.mislabelled),
  ].filter((i) => fresh(i.field, i.value)).map((i) => i.value.trim());
  const check = result.dropped.filter((d) => d.proposedStatus === "Confirmed" && d.mislabelled && fresh(d.field, d.value));
  return { blocked, check };
}
