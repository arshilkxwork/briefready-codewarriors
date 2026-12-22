// Real AI answers for the example messages, shown only when the live AI can't
// answer. An edited message never matches, so nobody sees another request's result.

import type { AnalyzeErrorCode, AnalyzeResponse } from "./contracts";
import { buildAnalysis, prepare } from "./pipeline";
import { proposalsFor, SAMPLES } from "./samples";
import { addSkipped } from "./skipped";
import saved from "./savedAnswers.json";

type Saved = { text: string; savedAt: string; response: AnalyzeResponse };
export const DEMO_ANSWERS = saved as Saved[];

const INPUT_ERRORS: AnalyzeErrorCode[] = ["empty", "too_long", "bad_request"];

const normal = (text: string) => text.replace(/\s+/g, " ").trim();

export function savedAnswer(text: string, clientName: string | null, code: AnalyzeErrorCode): AnalyzeResponse | null {
  if (INPUT_ERRORS.includes(code)) return null;
  // Offsets point into the saved text, so only space after it may differ.
  const demo = DEMO_ANSWERS.find((d) => d.text === text.trimEnd());
  if (demo) return addSkipped(prepare(demo.text, clientName), demo.response);
  const sample = SAMPLES.find((s) => !s.inputOnly && normal(s.text) === normal(text) && (s.clientName ?? null) === clientName);
  if (!sample) return null;
  const recorded = proposalsFor(sample, true);
  if (recorded.origin !== "recorded") return null;
  const prep = prepare(text, clientName);
  return addSkipped(prep, buildAnalysis(prep, recorded.items, { kind: "sample", model: recorded.model }));
}
