import type { ReviewItem } from "./contracts";
import { FIELD_LABELS, formatValue, TBC, type EditableBrief, type EditableChecklist } from "./templates";

export function proposalLines(brief: EditableBrief, checklist: EditableChecklist) {
  const fields = brief.filter(s => s.edited && s.value.trim() && s.value.trim() !== TBC)
    .map(s => s.label + " · " + s.value.trim());
  const lines = checklist.filter(c => c.edited && c.text.trim()).map(c => c.text.trim());
  return [...new Set([...fields, ...lines])];
}

// Unclear items a client can settle with one tap. "Modern" or "ASAP" needs
// words, so those stay in the questions.
export function openLines(items: ReviewItem[]) {
  return items.filter(i => i.status === "Unclear" && i.polarity === "include" && i.qualifier !== "conflict"
    && !(i.rulesApplied.includes("not-covered") && /^(?:only for |sirf |for .+ only$)/i.test(i.value))
    && !i.rulesApplied.some(r => ["issue-object", "background", "check-audience", "removal-negated"].includes(r))
    && ["deliverable", "feature", "platform"].includes(i.field))
    .map(i => "To confirm · " + (i.field === "deliverable" ? "Project" : FIELD_LABELS[i.field]) + " · " + formatValue(i));
}

// Use source IDs, never commas. A single feature can itself contain punctuation.
// Manual edits remain a single proposal because their original IDs may be stale.
export function decisionLines(brief: EditableBrief, items: ReviewItem[]): string[] {
  const byId = new Map(items.map(item => [item.id,item]));
  return brief.flatMap(section => {
    if (section.edited || !section.itemIds.length) return [];
    if (section.key !== "features" && section.key !== "notIncluded") return [section.label + " · " + section.value];
    const polarity = section.key === "features" ? "include" : "exclude";
    return section.itemIds.flatMap(id => {
      const item = byId.get(id);
      return item?.status === "Confirmed" && item.polarity === polarity ? [section.label + " · " + formatValue(item)] : [];
    });
  });
}
