// Paste -> masking -> (one model call) -> checker -> Missing -> templates.
// Everything here is plain code with no network access, so it runs the same
// on the server and in the browser (for the stored samples).

import type { AnalyzeResponse } from "./contracts";
import { checkProposals } from "./checker";
import { mask, unmaskString, type Masked } from "./mask";
import { missingFields } from "./missing";
import type { Proposal } from "./schema";
import { buildQuestions } from "./templates";
import { BUILDER_NAMES, defaultClient, parseThread, type ParsedThread } from "./threads";

export type Prepared = {
  original: string;
  masked: Masked;
  thread: ParsedThread;
  clientName: string | null;
};

export function prepare(original: string, requestedClient?: string | null): Prepared {
  const thread = parseThread(original);
  const clientName = thread.isThread
    ? requestedClient && thread.speakers.includes(requestedClient)
      ? requestedClient
      : defaultClient(thread.speakers)
    : null;
  const names = thread.speakers.filter((s) => !BUILDER_NAMES.has(s.toLowerCase()));
  return { original, masked: mask(original, names), thread, clientName };
}

export function buildAnalysis(
  prep: Prepared,
  proposals: Proposal[],
  source: AnalyzeResponse["source"],
  rejected: Array<{ field: string; value: string; quote: string; proposedStatus: string }> = [],
): AnalyzeResponse {
  const checked = checkProposals(proposals, prep);
  const { items, requestType } = checked;
  const dropped = [
    ...checked.dropped,
    ...rejected.map((r) => ({
      field: r.field,
      value: unmaskString(prep.masked, r.value),
      quote: unmaskString(prep.masked, r.quote),
      proposedStatus: r.proposedStatus,
      reason: `The AI used a field BriefReady doesn't have (“${r.field}”), so it was thrown away.`,
    })),
  ];
  const missing = missingFields(items, requestType);
  const questions = requestType === "project" ? buildQuestions(items, missing) : [];
  return {
    items,
    missingFields: missing,
    questions,
    requestType,
    dropped,
    thread: {
      isThread: prep.thread.isThread,
      speakers: prep.thread.speakers,
      clientName: prep.clientName,
    },
    maskedText: prep.masked.masked,
    source,
  };
}

// The token the model sees for the client in a thread, e.g. "[PERSON_1]".
export function clientToken(prep: Prepared): string | null {
  if (!prep.clientName) return null;
  // An unsaved contact is a phone number, so look past PERSON tokens.
  const name = prep.clientName.toLowerCase();
  return Object.entries(prep.masked.tokens).find(([, value]) => value.toLowerCase() === name)?.[0] ?? prep.clientName;
}
