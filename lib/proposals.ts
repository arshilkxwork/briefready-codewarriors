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
    && ["deliverable", "feature", "platform"].includes(i.field))
    .map(i => "To confirm · " + (i.field === "deliverable" ? "Project" : FIELD_LABELS[i.field]) + " · " + formatValue(i));
}
