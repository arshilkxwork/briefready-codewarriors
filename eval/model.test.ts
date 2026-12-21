import Anthropic from "@anthropic-ai/sdk";
import { afterEach, describe, expect, it, vi } from "vitest";
import { callModel, salvage, type MessagesClient } from "../lib/model";

const good = {
  items: [
    {
      field: "deliverable",
      value: "website",
      quote: "website",
      qualifier: "none",
      polarity: "include",
      proposedStatus: "Confirmed",
      supersedes: [],
      note: "asked directly",
    },
  ],
};

// A response shaped like the SDK's BetaMessage, with only the fields the code reads.
function reply(text: string, stop_reason = "end_turn", extra: Record<string, unknown> = {}) {
  return {
    model: "claude-opus-5-5",
    stop_reason,
    stop_details: null,
    content: [{ type: "text", text }],
    usage: { input_tokens: 10, output_tokens: 10 },
    ...extra,
  };
}

// A fake client whose create() returns (or throws) each value in turn.
function fakeClient(...results: unknown[]) {
  const create = vi.fn();
  for (const r of results) {
    if (r instanceof Error) create.mockRejectedValueOnce(r);
    else create.mockResolvedValueOnce(r);
  }
  const client = { beta: { messages: { create } } } as unknown as MessagesClient;
  return { client, create };
}

const apiError = (status: number, type: string, headers: Record<string, string> = {}) =>
  Anthropic.APIError.generate(status, { error: { type, message: "x" } }, "x", new Headers(headers));

afterEach(() => vi.restoreAllMocks());

describe("callModel (Claude API)", () => {
  it("sends the masked text with the JSON schema, effort and refusal fallbacks", async () => {
    const { client, create } = fakeClient(reply(JSON.stringify(good)));
    const r = await callModel("Need a [PERSON_1] website", { client });
    expect(r.ok).toBe(true);
    if (r.ok) expect(r.output.items[0].value).toBe("website");
    const params = create.mock.calls[0][0];
    expect(params.model).toBe("claude-opus-5-5");
    expect(params.output_config.format.type).toBe("json_schema");
    expect(params.output_config.effort).toBe("low");
    expect(params.fallbacks).toBe("default");
    expect(params.betas).toContain("server-side-fallback-2026-07-01");
    expect(params.messages[0].content).toContain("[PERSON_1]");
    expect(params).not.toHaveProperty("thinking");
  });

  it("rejects output that doesn't match the schema, after one retry", async () => {
    const bad = reply(JSON.stringify({ items: [{ field: "colour", value: "red" }] }));
    const { client, create } = fakeClient(bad, bad);
    vi.spyOn(console, "error").mockImplementation(() => {});
    const r = await callModel("Need a website", { client });
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.code).toBe("invalid_model_output");
    expect(create).toHaveBeenCalledTimes(2);
  });

  it("rejects content that isn't JSON, then succeeds on the retry", async () => {
    const { client, create } = fakeClient(reply("Sure! Here's the brief"), reply(JSON.stringify(good)));
    vi.spyOn(console, "error").mockImplementation(() => {});
    const r = await callModel("Need a website", { client });
    expect(r.ok).toBe(true);
    expect(create).toHaveBeenCalledTimes(2);
  });

  it("treats a refusal as a failure: nothing confirmed", async () => {
    const { client } = fakeClient(reply("", "refusal", { stop_details: { type: "refusal", category: null } }));
    vi.spyOn(console, "error").mockImplementation(() => {});
    const r = await callModel("Need a website", { client });
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.code).toBe("provider_error");
  });

  it("passes on Retry-After from a 429", async () => {
    const { client } = fakeClient(apiError(429, "rate_limit_error", { "retry-after": "7" }));
    vi.spyOn(console, "error").mockImplementation(() => {});
    const r = await callModel("Need a website", { client });
    expect(r.ok).toBe(false);
    if (!r.ok) {
      expect(r.code).toBe("rate_limited");
      expect(r.retryAfterSeconds).toBe(7);
    }
  });

  it("reports an overloaded API (529) with a 'busy' message, not a crash", async () => {
    const { client } = fakeClient(apiError(529, "overloaded_error"));
    vi.spyOn(console, "error").mockImplementation(() => {});
    const r = await callModel("Need a website", { client });
    expect(r.ok).toBe(false);
    if (!r.ok) {
      expect(r.code).toBe("provider_error");
      expect(r.message).toContain("busy");
    }
  });

  it("reports a rejected key as not configured", async () => {
    const { client } = fakeClient(apiError(401, "authentication_error"));
    vi.spyOn(console, "error").mockImplementation(() => {});
    const r = await callModel("Need a website", { client });
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.code).toBe("not_configured");
  });

  it("reports a timeout and a network failure separately", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const t = await callModel("x", { client: fakeClient(new Anthropic.APIConnectionTimeoutError()).client });
    expect(!t.ok && t.code).toBe("timeout");
    const n = await callModel("x", { client: fakeClient(new Anthropic.APIConnectionError({ message: "down" })).client });
    expect(!n.ok && n.code).toBe("provider_error");
  });

  it("never logs the error message, which can echo request text", async () => {
    const err = Anthropic.APIError.generate(400, { error: { type: "invalid_request_error", message: "SECRET CLIENT TEXT" } }, "SECRET CLIENT TEXT", new Headers());
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    await callModel("x", { client: fakeClient(err).client });
    expect(log.mock.calls.flat().join(" ")).not.toContain("SECRET");
  });
});

describe("salvaging a model answer that failed the schema", () => {
  it("keeps the valid proposals and rejects the one with an unknown field", () => {
    const failed = JSON.stringify({
      items: [good.items[0], { ...good.items[0], field: "polarity", value: "exclude login", quote: "No login" }],
    });
    const r = salvage(failed);
    expect(r?.items.map((i) => i.value)).toEqual(["website"]);
    expect(r?.rejected).toEqual([{ field: "polarity", value: "exclude login", quote: "No login", proposedStatus: "Confirmed" }]);
  });

  it("uses the valid part of a reply instead of failing the whole request", async () => {
    const mixed = JSON.stringify({ items: [good.items[0], { ...good.items[0], field: "polarity" }] });
    const { client, create } = fakeClient(reply(mixed));
    const r = await callModel("Need a website. No login.", { client });
    expect(r.ok).toBe(true);
    if (r.ok) {
      expect(r.output.items).toHaveLength(1);
      expect(r.rejected).toHaveLength(1);
    }
    expect(create).toHaveBeenCalledTimes(1);
  });

  it("text that isn't an items object can't be salvaged", () => {
    expect(salvage("Sure! Here is the brief")).toBeNull();
    expect(salvage({ foo: 1 })).toBeNull();
  });
});
