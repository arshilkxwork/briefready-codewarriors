// The client review page writes its reply in our own format, so code reads the
// verdicts itself. Each becomes one more proposal, quoted from the client's line,
// and goes through the same checks as the model's.

import type { Field } from "./contracts";
import type { Prepared } from "./pipeline";
import type { Proposal } from "./schema";

const LINE_RE = /^[ \t]*\d+\. (Approve|Change|Not sure) · (To confirm · )?([^·\n]+?) · ([^\n]+)$/gm;

const FIELDS: Record<string, Field[]> = {
  "Project": ["deliverable", "feature"],
  "Pages": ["pages"],
  "Features": ["feature", "deliverable"],
  "Not included": ["feature", "platform", "deliverable"],
  "Platform": ["platform", "feature"],
  "Look and feel": ["style"],
  "Content provided by": ["contentOwner"],
  "Deadline": ["deadline"],
  "Budget": ["budget"],
  "Done when": ["definitionOfDone"],
};

export function withReviewReply(prep: Prepared, proposals: Proposal[]): Proposal[] {
  const text = prep.masked.masked;
  const start = text.search(/My scope review$/m);
  if (start < 0) return proposals;
  const added: Proposal[] = [];
  for (const m of text.matchAll(LINE_RE)) {
    const [line, verdict, open, label, rest] = m;
    const fields = FIELDS[label];
    // Approving an item that was already Confirmed changes nothing.
    if (m.index < start || !fields || (verdict === "Approve" && !open)) continue;
    const polarity = label === "Not included" ? "exclude" : "include";
    const restAt = m.index + line.length - rest.length;
    const seen = new Set<string>();
    const add = (field: Field, value: string, at: number) => {
      if (seen.has(field + value.toLowerCase())) return;
      seen.add(field + value.toLowerCase());
      added.push({ field, value, quote: text.slice(at, at + value.length), at, qualifier: "none", polarity, proposedStatus: "Confirmed", supersedes: [], note: "" });
    };
    for (const p of proposals) {
      const i = p.value ? rest.toLowerCase().indexOf(p.value.toLowerCase()) : -1;
      if (i >= 0 && fields.includes(p.field) && p.polarity === polarity) add(p.field, p.value, restAt + i);
    }
    if (seen.size === 0 && open) add(fields[0], rest.trim(), restAt);
  }
  return [...proposals, ...added];
}
