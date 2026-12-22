// The client review page writes its reply in our own format, so code reads the
// verdicts itself. Each becomes one more proposal, quoted from the client's line,
// and goes through the same checks as the model's.

import { normalizeValue } from "./checker";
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

const LETTER = String.raw`[\p{L}\p{M}\p{N}]`;

// Whole words only: "app" isn't in "WhatsApp".
function wordsAt(text: string, value: string): number {
  const literal = value.trim().replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  return literal ? text.search(new RegExp(`(?<!${LETTER})${literal}(?!${LETTER})`, "iu")) : -1;
}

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
    const named = proposals
      .filter((p) => fields.includes(p.field) && p.polarity === polarity)
      .map((p) => ({ p, i: wordsAt(rest, p.value), length: p.value.trim().length }))
      .filter(({ i }) => i >= 0);
    for (const { p, i, length } of named) {
      // An open line names one item, so approving "app login" says nothing about "app".
      if (open && normalizeValue(p.field, p.value) !== normalizeValue(p.field, rest)) continue;
      const insideLonger = named.some((o) => o.length > length && o.i <= i && o.i + o.length >= i + length);
      if (!insideLonger) add(p.field, p.value.trim(), restAt + i);
    }
    if (seen.size === 0 && open) add(fields[0], rest.trim(), restAt);
  }
  return [...proposals, ...added];
}
