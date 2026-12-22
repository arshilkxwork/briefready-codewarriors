import { TBC, type EditableBrief, type EditableChecklist } from "./templates";

export function proposalLines(brief: EditableBrief, checklist: EditableChecklist) {
  const fields = brief.filter(s => s.edited && s.value.trim() && s.value.trim() !== TBC)
    .map(s => s.label + " · " + s.value.trim());
  const lines = checklist.filter(c => c.edited && c.text.trim()).map(c => c.text.trim());
  return [...new Set([...fields, ...lines])];
}
