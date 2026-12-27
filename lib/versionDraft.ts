import type { Baseline } from "./changes";
import type { AnalyzeResponse, ReviewItem, Status } from "./contracts";
import { missingFields } from "./missing";
import { prepare } from "./pipeline";
import { buildQuestions } from "./templates";

// Rebuild all consumers from the same agreed snapshot. Re-parsing the two
// messages as one would turn a deliberate replacement back into a conflict.
export function versionDraft(next: Baseline, previous: AnalyzeResponse, original: string, message: string) {
  const text = original + "\n\n" + message.trim();
  const prep = prepare(text, previous.thread.clientName);
  const items = [...next.items, ...next.open].map((scope, index): ReviewItem => {
    const status: Status = index < next.items.length ? "Confirmed" : "Unclear";
    const existing = previous.items.find(i => i.field === scope.field && i.value === scope.value &&
      i.quote === scope.quote && i.status === status && i.polarity === scope.polarity && i.qualifier === scope.qualifier);
    if (existing) return existing;
    const start = text.lastIndexOf(scope.quote);
    // An earlier source might have been edited out. Never point at unrelated text.
    const quote = start < 0 ? "" : scope.quote;
    const sourceStart = Math.max(0, start);
    return {
      ...scope, id: `v${next.version}-${index}`, status, proposedStatus: status,
      speaker: "client", history: [], rulesApplied: [], quote, sourceStart, sourceEnd: sourceStart + quote.length,
      reason: status === "Confirmed" ? `Saved as agreed in version ${next.version}.` : "Still open after the change request.",
    };
  });
  const missing = missingFields(items, "project");
  const result: AnalyzeResponse = {
    items, missingFields: missing, questions: buildQuestions(items, missing), requestType: "project",
    dropped: [], maskedText: prep.masked.masked, source: {kind:"local", model:null},
    thread: {isThread:prep.thread.isThread, speakers:prep.thread.speakers, clientName:prep.clientName},
  };
  return { text, result };
}
