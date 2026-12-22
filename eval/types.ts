import type { Field, Polarity, Qualifier, Speaker, Status } from "../lib/contracts";

export type EvalSet = "fresh" | "challenge" | "bakeoff" | "dev" | "holdout" | "synthetic-holdout";

export type GoldItem = {
  field: Field;
  value: string;
  qualifier: Qualifier;
  polarity: Polarity;
  status: Status;
  speaker: Speaker;
  // The exact quote. Offsets are added by `npm run eval:locate`, never typed by hand.
  quote: string;
  sourceStart?: number;
  sourceEnd?: number;
};

export type EvalRequest = {
  id: string;
  set: EvalSet;
  source: "real" | "synthetic";
  // Redacted text only. Never names, contacts or confidential details.
  text: string;
  clientName: string | null;
  gold: GoldItem[];
  language?: string;
  labelledBy?: string;
};

export type EvalFile = { requests: EvalRequest[] };

// One predicted item, from any baseline.
export type Prediction = {
  field: Field;
  value: string;
  qualifier: Qualifier;
  polarity: Polarity;
  status: Status;
};
