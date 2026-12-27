// Server-side adapters for Groq, Cloudflare Workers AI and Claude. Sends the masked text, asks for JSON
// that matches the proposal schema, and turns the response into the app's
// fixed shape (or a typed error). Request text is never logged.

import Anthropic from "@anthropic-ai/sdk";
import type { AnalyzeErrorCode } from "./contracts";
import { retrySeconds } from "./http";
import { MAX_PROPOSALS, MODEL_OUTPUT_JSON_SCHEMA, ModelOutputSchema, ProposalSchema, type ModelOutput } from "./schema";
import { baselinePrompt, briefReadyPrompt, userMessage } from "./prompt";

export const DEFAULT_MODEL = "claude-opus-5-5";
export const WORKERS_AI_MODEL = "@cf/openai/gpt-oss-20b";
export const DEFAULT_GROQ_MODEL = "openai/gpt-oss-20b";
// Groq lists rate limits per model, so a second model can answer while the first is full.
export const DEFAULT_GROQ_BACKUP_MODEL = "openai/gpt-oss-120b";
type Effort = "low" | "medium" | "high" | "xhigh" | "max";
const EFFORTS: Effort[] = ["low", "medium", "high", "xhigh", "max"];
// Stays inside the route's 60-second limit, with one schema retry and no transport retries.
const TIMEOUT_MS = 20_000;
// Groq usually answers in one or two seconds. After this long the backup is asked instead.
const STALL_MS = 8_000;
// All Groq and Cloudflare attempts and waits together, below the browser's 55-second limit.
const GROQ_BUDGET_MS = 48_000;
// A longer wait than this is shown to the user instead.
const MAX_QUIET_WAIT_MS = 6_000;

// A proposal the model returned in a shape BriefReady can't use (for example
// an unknown field). It is thrown away and shown as removed.
export type RejectedProposal = { field: string; value: string; quote: string; proposedStatus: string };

export type ModelResult =
  | { ok: true; output: ModelOutput; model: string; usage: unknown; rejected: RejectedProposal[] }
  | { ok: false; code: AnalyzeErrorCode; message: string; retryAfterSeconds: number | null };

// Only the part of the client this module uses, so tests can pass a fake.
export type MessagesClient = Pick<Anthropic, "beta">;

export type CallOptions = {
  mode?: "briefready" | "baseline";
  isThread?: boolean;
  clientToken?: string | null;
  model?: string;
  client?: MessagesClient;
};

function effort(): Effort {
  const configured = process.env.BRIEFREADY_EFFORT as Effort | undefined;
  return configured && EFFORTS.includes(configured) ? configured : "low";
}

function makeClient(): MessagesClient | null {
  // On a server the key comes from ANTHROPIC_API_KEY. Locally, an
  // `ant auth login` profile also works with the zero-argument client.
  try {
    return new Anthropic({ maxRetries: 0, timeout: TIMEOUT_MS });
  } catch {
    return null;
  }
}

const NOT_CONFIGURED: Extract<ModelResult, { ok: false }> = {
  ok: false,
  code: "not_configured",
  message: "Live analysis isn't set up on this server yet, so no AI result is available.",
  retryAfterSeconds: null,
};

// One automatic retry when the reply can't be read as the schema.
export async function callModel(maskedText: string, opts: CallOptions = {}): Promise<ModelResult> {
  // Prefer Groq when configured. An injected Claude client remains useful
  // for existing tests and explicit integrations.
  const key = process.env.GROQ_API_KEY?.trim();
  if (!opts.client && key) {
    const deadline = Date.now() + GROQ_BUDGET_MS;
    const result = await callGroq(key, maskedText, opts, deadline);
    if (!result.ok && (result.busy || result.transient || result.code === "timeout") &&
        !opts.model && opts.mode !== "baseline") {
      const fallback = await callWorkersAI(maskedText, opts, deadline);
      if (fallback?.ok) return strip(fallback);
    }
    // Preserve Groq's retry delay if the optional provider is also unavailable.
    return strip(result);
  }
  const client = opts.client ?? makeClient();
  if (!client) return NOT_CONFIGURED;
  const first = await callOnce(client, maskedText, opts);
  if (first.ok || !first.schemaFailure) return strip(first);
  console.error("model output failed the schema; retrying once");
  return strip(await callOnce(client, maskedText, opts));
}

type Attempt = ModelResult & { schemaFailure?: boolean; busy?: boolean; transient?: boolean; stalled?: boolean; declined?: boolean };

function strip(r: Attempt): ModelResult {
  if (r.ok) return r;
  return { ok: false, code: r.code, message: r.message, retryAfterSeconds: r.retryAfterSeconds };
}

async function callOnce(client: MessagesClient, maskedText: string, opts: CallOptions): Promise<Attempt> {
  const model = opts.model ?? process.env.BRIEFREADY_MODEL ?? DEFAULT_MODEL;
  const system =
    opts.mode === "baseline"
      ? baselinePrompt()
      : briefReadyPrompt({ isThread: !!opts.isThread, clientToken: opts.clientToken ?? null });

  let response: Anthropic.Beta.BetaMessage;
  try {
    response = await client.beta.messages.create({
      model,
      max_tokens: 16000,
      // If a safety classifier declines, the API re-runs the request on a
      // fallback model inside the same call.
      betas: ["server-side-fallback-2026-07-01"],
      fallbacks: "default",
      system,
      messages: [{ role: "user", content: userMessage(maskedText) }],
      output_config: {
        effort: effort(),
        format: { type: "json_schema", schema: MODEL_OUTPUT_JSON_SCHEMA },
      },
    });
  } catch (err) {
    return fromError(err);
  }

  if (response.stop_reason === "refusal") {
    console.error(`model refused: category=${response.stop_details?.category ?? "?"}`);
    return {
      ok: false,
      code: "provider_error",
      message: "The AI declined to analyse this request, so nothing was confirmed.",
      retryAfterSeconds: null,
    };
  }
  if (response.stop_reason === "max_tokens") return { ...invalid(), schemaFailure: true };

  const text = response.content
    .filter((b): b is Anthropic.Beta.BetaTextBlock => b.type === "text")
    .map((b) => b.text)
    .join("");

  return parseOutput(text, response.model, response.usage);
}

function parseOutput(text: string, model: string, usage: unknown): Attempt {
  let content: unknown;
  try {
    content = JSON.parse(text);
  } catch {
    return { ...invalid(), schemaFailure: true };
  }
  const parsed = ModelOutputSchema.safeParse(content);
  if (parsed.success) {
    return { ok: true, output: parsed.data, model, usage, rejected: [] };
  }
  const salvaged = salvage(content);
  if (salvaged) {
    return { ok: true, output: { items: salvaged.items }, model, usage, rejected: salvaged.rejected };
  }
  return { ...invalid(), schemaFailure: true };
}

// Which models may answer, in order. A caller that names a model (the evaluation)
// gets only that one. The optional plain-prompt comparison never uses the backup,
// so it can't spend the allowance kept for real checks.
function groqModels(opts: CallOptions): string[] {
  if (opts.model) return [opts.model];
  const main = process.env.BRIEFREADY_GROQ_MODEL?.trim() || DEFAULT_GROQ_MODEL;
  const backup = process.env.BRIEFREADY_GROQ_BACKUP_MODEL?.trim() || DEFAULT_GROQ_BACKUP_MODEL;
  return opts.mode === "baseline" || backup === "off" || backup === main ? [main] : [main, backup];
}

// Main model, then the backup if the main one is full or stalls, then one short wait.
async function callGroq(key: string, maskedText: string, opts: CallOptions, deadline: number): Promise<Attempt> {
  const call = (model: string, limit = TIMEOUT_MS) =>
    callGroqOnce(key, maskedText, opts, model, Math.min(limit, Math.max(1, deadline - Date.now())));

  let soonest: { model: string; result: Attempt; seconds: number } | null = null;
  let stalled: Attempt | null = null;
  const models = groqModels(opts);
  for (const model of models) {
    const hasBackup = model !== models[models.length - 1];
    const limit = hasBackup ? STALL_MS : TIMEOUT_MS;
    let result = await call(model, limit);
    if (!result.ok && result.schemaFailure) result = await call(model, limit);
    if (result.ok) return result;
    if (result.stalled && hasBackup) {
      stalled = result;
      continue;
    }
    // The backup is a bonus: if it fails for its own reasons, report that the main model is full.
    if (!result.busy) {
      if (soonest) {
        if (result.transient || result.code === "timeout") break;
        return { ...soonest.result, busy: false };
      }
      // A refusal is an answer. Any other backup failure leaves the stall as the problem.
      return stalled && !result.declined ? stalled : result;
    }
    const seconds = result.retryAfterSeconds ?? Infinity;
    if (!soonest || seconds < soonest.seconds) soonest = { model, result, seconds };
  }
  if (!soonest) return NOT_CONFIGURED;

  const wait = soonest.seconds * 1_000;
  if (wait > MAX_QUIET_WAIT_MS || Date.now() + wait >= deadline) return soonest.result;
  await new Promise((resolve) => setTimeout(resolve, wait));
  const last = await call(soonest.model);
  if (last.ok || last.busy) return last;
  return last.transient || last.code === "timeout" ? soonest.result : { ...soonest.result, busy: false };
}

// One optional, bounded attempt. Never follow redirects with a bearer token.
export async function callWorkersAI(maskedText: string, opts: CallOptions, deadline: number, maxTokens = 8192): Promise<Attempt | null> {
  const account = process.env.CLOUDFLARE_ACCOUNT_ID?.trim();
  const token = process.env.CLOUDFLARE_AI_TOKEN?.trim();
  const remaining = deadline - Date.now();
  if (!account || !/^[a-f0-9]{32}$/i.test(account) || !token || remaining < 1000) return null;

  const model = WORKERS_AI_MODEL;
  const system = opts.mode === "baseline" ? baselinePrompt() : briefReadyPrompt({ isThread: !!opts.isThread, clientToken: opts.clientToken ?? null });
  try {
    const response = await fetch(`https://api.cloudflare.com/client/v4/accounts/${account}/ai/v1/chat/completions`, {
      method: "POST",
      headers: { Authorization: "Bearer " + token, "Content-Type": "application/json" },
      cache: "no-store",
      redirect: "error",
      signal: AbortSignal.timeout(Math.min(TIMEOUT_MS, remaining)),
      body: JSON.stringify({
        model,
        messages: [{ role: "system", content: system }, { role: "user", content: userMessage(maskedText) }],
        temperature: 0,
        max_tokens: maxTokens,
        stream: false,
        response_format: { type: "json_schema", json_schema: { name: "briefready", strict: true, schema: MODEL_OUTPUT_JSON_SCHEMA } },
      }),
    });
    if (!response.ok) return null;
    const data = await response.json();
    const choice = data?.choices?.[0];
    if (choice?.finish_reason !== "stop" || choice.message?.refusal || typeof choice.message?.content !== "string") return null;
    return parseOutput(choice.message.content, model, data.usage);
  } catch {
    // Transport and JSON errors may contain private data.
    return null;
  }
}

// Use Groq's strict structured output endpoint. The same schema and parser
// are shared with Claude; no request, credential or provider response is logged.
export async function callGroqOnce(key: string, maskedText: string, opts: CallOptions, model: string, timeoutMs: number): Promise<Attempt> {
  const system = opts.mode === "baseline" ? baselinePrompt()
    : briefReadyPrompt({ isThread: !!opts.isThread, clientToken: opts.clientToken ?? null });
  const signal = AbortSignal.timeout(timeoutMs);
  try {
    const response = await fetch("https://api.groq.com/openai/v1/chat/completions", {
      method: "POST",
      headers: { Authorization: "Bearer " + key, "Content-Type": "application/json" },
      cache: "no-store",
      redirect: "error",
      signal,
      body: JSON.stringify({
        model,
        messages: [{ role: "system", content: system }, { role: "user", content: userMessage(maskedText) }],
        max_completion_tokens: 16000,
        temperature: 0,
        reasoning_effort: "low",
        response_format: { type: "json_schema", json_schema: { name: "briefready", strict: true, schema: MODEL_OUTPUT_JSON_SCHEMA } },
      }),
    });
    if (!response.ok) {
      if (response.status === 401 || response.status === 403) {
        return { ...NOT_CONFIGURED, message: "The Groq key on this server isn't accepted, so no AI result is available." };
      }
      if (response.status === 429) {
        const wait = retrySeconds(response.headers.get("retry-after"));
        return { ok: false, code: "rate_limited", message: "Groq is rate limited. Try again shortly or check locally.", retryAfterSeconds: wait, busy: true };
      }
      if (response.status === 408 || response.status === 504) return { ok: false, code: "timeout", message: "The AI took too long to answer. Try again or check locally.", retryAfterSeconds: null };
      // Groq sometimes answers 400 when its own output breaks the schema. The
      // same request usually works the second time, so it gets the one retry.
      return { ok: false, transient: response.status >= 500, code: "provider_error", message: "Groq returned an error (" + response.status + "). Try again or check locally.", retryAfterSeconds: null, schemaFailure: response.status === 400 };
    }
    const data = await response.json() as { model?: string; usage?: unknown; choices?: Array<{ finish_reason?: string; message?: { content?: unknown; refusal?: unknown } }> };
    const choice = data?.choices?.[0];
    if (choice?.message?.refusal || choice?.finish_reason === "content_filter") {
      return { ok: false, declined: true, code: "provider_error", message: "The AI declined this request, so nothing was confirmed.", retryAfterSeconds: null };
    }
    if (choice?.finish_reason === "length" || typeof choice?.message?.content !== "string") return { ...invalid(), schemaFailure: true };
    return parseOutput(choice.message.content, typeof data.model === "string" ? data.model : model, data.usage);
  } catch (err) {
    if (signal.aborted) return { ok: false, stalled: true, code: "timeout", message: "The AI took too long to answer. Try again or check locally.", retryAfterSeconds: null };
    if (err instanceof SyntaxError) return { ...invalid(), schemaFailure: true };
    return { ok: false, transient: true, code: "provider_error", message: "Couldn't reach Groq. Try again shortly or check locally.", retryAfterSeconds: null };
  }
}

// Maps SDK errors to the app's error codes. Most specific class first.
// Logs only the status and error type: an error message can echo request text.
function fromError(err: unknown): Attempt {
  if (err instanceof Anthropic.APIError) {
    console.error(`claude error ${err.status ?? "-"}: type=${err.type ?? "?"}`);
  }
  if (err instanceof Anthropic.RateLimitError) {
    const seconds = retrySeconds(err.headers?.get("retry-after"));
    return {
      ok: false,
      code: "rate_limited",
      message: seconds
        ? `Too many requests right now. Try again in ${seconds} seconds.`
        : "Too many requests right now. Wait a minute and try again.",
      retryAfterSeconds: seconds,
    };
  }
  if (err instanceof Anthropic.OverloadedError) {
    return {
      ok: false,
      code: "provider_error",
      message: "The AI service is busy right now. Try again in a minute, or try a saved sample.",
      retryAfterSeconds: null,
    };
  }
  if (err instanceof Anthropic.AuthenticationError || err instanceof Anthropic.PermissionDeniedError) {
    return {
      ok: false,
      code: "not_configured",
      message: "The AI key on this server isn't accepted, so no AI result is available.",
      retryAfterSeconds: null,
    };
  }
  if (err instanceof Anthropic.APIConnectionTimeoutError) {
    return {
      ok: false,
      code: "timeout",
      message: "The AI took too long to answer. Try again in a moment.",
      retryAfterSeconds: null,
    };
  }
  if (err instanceof Anthropic.APIConnectionError) {
    return {
      ok: false,
      code: "provider_error",
      message: "Couldn't reach the AI service. Try again shortly.",
      retryAfterSeconds: null,
    };
  }
  if (err instanceof Anthropic.APIError) {
    return {
      ok: false,
      code: "provider_error",
      message: `The AI service returned an error (${err.status ?? "unknown"}). Try again in a moment.`,
      retryAfterSeconds: null,
    };
  }
  // No credentials at all surfaces here, from the SDK, before any request.
  console.error("claude call failed before reaching the API");
  return { ...NOT_CONFIGURED };
}

// Splits a model answer that failed the schema into usable proposals and
// rejected ones. Returns null if it isn't an {items: [...]} object at all.
export function salvage(raw: unknown): { items: ModelOutput["items"]; rejected: RejectedProposal[] } | null {
  let data = raw;
  if (typeof raw === "string") {
    try {
      data = JSON.parse(raw);
    } catch {
      return null;
    }
  }
  const list = (data as { items?: unknown })?.items;
  if (!Array.isArray(list) || list.length > MAX_PROPOSALS) return null;
  // Nothing usable at all counts as a failure (and gets the one retry), not as an empty answer.
  if (list.length > 0 && !list.some((entry) => ProposalSchema.safeParse(entry).success)) return null;
  const items: ModelOutput["items"] = [];
  const rejected: RejectedProposal[] = [];
  for (const entry of list) {
    const ok = ProposalSchema.safeParse(entry);
    if (ok.success) {
      items.push(ok.data);
      continue;
    }
    const e = (entry ?? {}) as Record<string, unknown>;
    const str = (v: unknown) => (typeof v === "string" ? v.slice(0, 200) : "");
    rejected.push({ field: str(e.field) || "?", value: str(e.value), quote: str(e.quote), proposedStatus: str(e.proposedStatus) || "?" });
  }
  return { items, rejected };
}

function invalid(): ModelResult {
  return {
    ok: false,
    code: "invalid_model_output",
    message: "The AI's answer didn't match the expected format, so nothing was confirmed. Try again.",
    retryAfterSeconds: null,
  };
}
