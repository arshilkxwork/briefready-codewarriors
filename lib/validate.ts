import { MAX_INPUT_CHARS, type AnalyzeErrorCode } from "./contracts";

export type InputCheck = { ok: true; text: string } | { ok: false; code: AnalyzeErrorCode; message: string };

export function validateInput(raw: unknown): InputCheck {
  if (typeof raw !== "string") return { ok: false, code: "bad_request", message: "Send the request as text." };
  if (raw.trim().length === 0) {
    return { ok: false, code: "empty", message: "Paste a client request to get started." };
  }
  if (raw.length > MAX_INPUT_CHARS) {
    return {
      ok: false,
      code: "too_long",
      message: `That's ${raw.length.toLocaleString("en-IN")} characters. The limit is ${MAX_INPUT_CHARS.toLocaleString("en-IN")}; trim it and try again.`,
    };
  }
  return { ok: true, text: raw };
}
