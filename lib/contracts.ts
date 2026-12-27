// Shared API-to-screen contract. The model proposes items; code decides the
// final status, the reason, the source offsets and the Missing list.
//
// Offsets (sourceStart, sourceEnd) are zero-based, end-exclusive JavaScript
// string offsets into the ORIGINAL, unmasked request text.

export const FIELDS = [
  "deliverable",
  "feature",
  "pages",
  "deadline",
  "contentOwner",
  "definitionOfDone",
  "budget",
  "platform",
  "style",
] as const;
export type Field = (typeof FIELDS)[number];

export const QUALIFIERS = [
  "none",
  "approximate",
  "at_most", "at_least", "below", "above",
  "excluded",
  "tentative",
  "question",
  "attributed",
  "conflict",
] as const;
export type Qualifier = (typeof QUALIFIERS)[number];

export type Polarity = "include" | "exclude";
export type Speaker = "client" | "builder" | "other" | "unknown";
export type Status = "Confirmed" | "Unclear";

export type Span = { sourceStart: number; sourceEnd: number };

export type HistoryEntry = Span & {
  value: string;
  quote: string;
  // superseded: replaced by an explicit correction ("actually 5 pages")
  // conflict:   another value for the same field with no correction marker
  // accepted:   the client's reply that accepted a builder's suggestion
  reason: "superseded" | "conflict" | "accepted";
};

export type ReviewItem = Span & {
  id: string;
  field: Field;
  value: string;
  quote: string;
  qualifier: Qualifier;
  polarity: Polarity;
  speaker: Speaker;
  history: HistoryEntry[];
  proposedStatus: Status;
  // Always equal to or lower than proposedStatus.
  status: Status;
  // Short "Why?" text shown next to the label.
  reason: string;
  // Which code rules lowered or changed this item (empty when none did).
  rulesApplied: string[];
};

// A model proposal that code threw away (for the "Same AI, without checks" view).
export type DroppedProposal = {
  // A field the model invented (outside the list) is kept as text so it can be shown.
  field: Field | string;
  value: string;
  quote: string;
  proposedStatus: Status | string;
  reason: string;
  // The quote is real, but the name or field the AI gave it doesn't fit.
  mislabelled?: boolean;
};

export type Question = {
  id: string;
  field: Field;
  // The review item this question asks about, if any.
  itemId: string | null;
  // Open-ended wording (core version).
  text: string;
  // Closed choices for the one-reply version. The last one is always "Not sure".
  options: string[];
  // Whether a reply can also be a free value such as a date ("2 20 Jan").
  allowsFreeText: boolean;
};

export type ThreadInfo = {
  isThread: boolean;
  speakers: string[];
  clientName: string | null;
};

export type AnalyzeResponse = {
  items: ReviewItem[];
  missingFields: Field[];
  questions: Question[];
  requestType: "project" | "no-clear-deliverable";
  dropped: DroppedProposal[];
  thread: ThreadInfo;
  // The exact text the model saw, after masking.
  maskedText: string;
  // Where the proposals came from: a live model call or a stored sample.
  source: { kind: "live" | "sample" | "local"; model: string | null };
};

export type AnalyzeErrorCode =
  | "empty"
  | "too_long"
  | "rate_limited"
  | "timeout"
  | "invalid_model_output"
  | "not_configured"
  | "provider_error"
  | "bad_request";

export type AnalyzeError = {
  error: { code: AnalyzeErrorCode; message: string; retryAfterSeconds: number | null };
};

export const MAX_INPUT_CHARS = 10_000;
