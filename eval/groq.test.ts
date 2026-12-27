import { afterEach, describe, expect, it, vi } from "vitest";
import { callModel } from "../lib/model";

const proposal = { items: [{ field: "deliverable", value: "website", quote: "website", qualifier: "none", polarity: "include", proposedStatus: "Confirmed", supersedes: [], note: "direct request" }] };
const completion = (content: string) => Response.json({ model: "openai/gpt-oss-20b", choices: [{ finish_reason: "stop", message: { content } }] });
function setup(...responses: Response[]) {
  vi.stubEnv("GROQ_API_KEY", "test-key");
  vi.stubEnv("CLOUDFLARE_AI_TOKEN", "");
  vi.stubEnv("BRIEFREADY_GROQ_MODEL", "");
  vi.stubEnv("BRIEFREADY_GROQ_BACKUP_MODEL", "");
  const request = vi.fn();
  for (const response of responses) request.mockResolvedValueOnce(response);
  vi.stubGlobal("fetch", request);
  return request;
}
afterEach(() => { vi.unstubAllEnvs(); vi.unstubAllGlobals(); vi.useRealTimers(); });
describe("Groq adapter", () => {
  it("sends strict JSON schema and masked text, and parses results", async () => {
    const request = setup(completion(JSON.stringify(proposal)));
    const result = await callModel("Need a website for [PERSON_1]");
    expect(result).toMatchObject({ ok: true, model: "openai/gpt-oss-20b", output: proposal });
    const [url, options] = request.mock.calls[0];
    expect(url).toBe("https://api.groq.com/openai/v1/chat/completions");
    expect(JSON.parse(options.body)).toMatchObject({ temperature: 0, model: "openai/gpt-oss-20b", response_format: { type: "json_schema", json_schema: { strict: true } } });
    expect(options.body).toContain("[PERSON_1]");
    expect(options.signal).toBeInstanceOf(AbortSignal);
    expect(options.redirect).toBe("error");
  });
  it("retries malformed JSON once", async () => {
    const request = setup(completion("bad"), completion(JSON.stringify(proposal)));
    expect((await callModel("website")).ok).toBe(true);
    expect(request).toHaveBeenCalledTimes(2);
  });
  it("retries a 400 once, then reports it", async () => {
    const request = setup(new Response("PRIVATE TEXT", { status: 400 }), completion(JSON.stringify(proposal)));
    expect((await callModel("website")).ok).toBe(true);
    expect(request).toHaveBeenCalledTimes(2);
    const failing = setup(new Response("PRIVATE TEXT", { status: 400 }), new Response("PRIVATE TEXT", { status: 400 }));
    const result = await callModel("website");
    expect(result).toMatchObject({ ok: false, code: "provider_error" });
    expect(JSON.stringify(result)).not.toContain("PRIVATE TEXT");
    expect(failing).toHaveBeenCalledTimes(2);
  });
  it.each([[401, "not_configured"], [403, "not_configured"], [504, "timeout"], [500, "provider_error"]])("maps HTTP %s without exposing the response body", async (status, code) => {
    const request = setup(new Response("PRIVATE TEXT", { status: Number(status), headers: { "retry-after": "3" } }));
    const result = await callModel("website");
    expect(result).toMatchObject({ ok: false, code });
    expect(JSON.stringify(result)).not.toContain("PRIVATE TEXT");
    expect(request).toHaveBeenCalledTimes(1);
  });
});

describe("when a Groq model is full", () => {
  const MAIN = "openai/gpt-oss-20b", BACKUP = "openai/gpt-oss-120b";
  const full = (retryAfter?: string) => new Response("PRIVATE TEXT", { status: 429, headers: retryAfter ? { "retry-after": retryAfter } : {} });
  const good = () => completion(JSON.stringify(proposal));
  const models = (request: ReturnType<typeof setup>) => request.mock.calls.map(([, o]) => JSON.parse(o.body).model);

  it("asks the backup model at once, with the same masked text", async () => {
    const request = setup(full("30"), good());
    expect((await callModel("Need a website for [PERSON_1]")).ok).toBe(true);
    expect(models(request)).toEqual([MAIN, BACKUP]);
    expect(request.mock.calls[1][1].body).toContain("[PERSON_1]");
  });
  it("waits quietly, then retries the model that frees up first", async () => {
    vi.useFakeTimers();
    const request = setup(full("5"), full("2"), good());
    const pending = callModel("website");
    await vi.advanceTimersByTimeAsync(1_900);
    expect(request).toHaveBeenCalledTimes(2);
    await vi.advanceTimersByTimeAsync(200);
    expect((await pending).ok).toBe(true);
    expect(models(request)).toEqual([MAIN, BACKUP, BACKUP]);
  });
  it("doesn't hold the user for a long or unknown wait", async () => {
    const long = setup(full("3600"), full("40"));
    expect(await callModel("website")).toMatchObject({ ok: false, code: "rate_limited", retryAfterSeconds: 40 });
    expect(long).toHaveBeenCalledTimes(2);
    const unknown = setup(full(), full());
    const result = await callModel("website");
    expect(result).toMatchObject({ ok: false, code: "rate_limited", retryAfterSeconds: null });
    expect(JSON.stringify(result)).not.toContain("PRIVATE TEXT");
    expect(unknown).toHaveBeenCalledTimes(2);
  });
  it("stops after one quiet retry", async () => {
    vi.useFakeTimers();
    const request = setup(full("1"), full("1"), full("1"));
    const pending = callModel("website");
    await vi.advanceTimersByTimeAsync(1_100);
    expect(await pending).toMatchObject({ ok: false, code: "rate_limited" });
    expect(request).toHaveBeenCalledTimes(3);
  });
  it("reports the full main model when the backup isn't available on the account", async () => {
    for (const status of [403, 404, 500]) {
      setup(full("30"), new Response("PRIVATE TEXT", { status }));
      expect(await callModel("website")).toMatchObject({ ok: false, code: "rate_limited", retryAfterSeconds: 30 });
    }
  });
  it("keeps the backup for real checks and named-model runs on one model", async () => {
    const compare = setup(full("30"));
    expect((await callModel("website", { mode: "baseline" })).ok).toBe(false);
    expect(models(compare)).toEqual([MAIN]);
    const named = setup(full("30"));
    await callModel("website", { model: "openai/other" });
    expect(models(named)).toEqual(["openai/other"]);
    const off = setup(full("30"));
    vi.stubEnv("BRIEFREADY_GROQ_BACKUP_MODEL", "off");
    await callModel("website");
    expect(models(off)).toEqual([MAIN]);
  });
});

describe("when the main Groq model stalls", () => {
  const MAIN = "openai/gpt-oss-20b", BACKUP = "openai/gpt-oss-120b";
  const good = () => completion(JSON.stringify(proposal));
  // Only the listed models hang; the rest answer from the queue.
  function stall(hanging: string[], ...responses: Response[]) {
    vi.useFakeTimers();
    vi.spyOn(AbortSignal, "timeout").mockImplementation((ms) => {
      const c = new AbortController();
      setTimeout(() => c.abort(new DOMException("late", "TimeoutError")), ms);
      return c.signal;
    });
    const request = setup();
    request.mockImplementation((_url: string, o: RequestInit) => hanging.includes(JSON.parse(o.body as string).model)
      ? new Promise((_, reject) => o.signal!.addEventListener("abort", () => reject(o.signal!.reason)))
      : Promise.resolve(responses.shift()));
    return request;
  }
  const models = (request: ReturnType<typeof setup>) => request.mock.calls.map(([, o]) => JSON.parse(o.body).model);
  afterEach(() => { vi.restoreAllMocks(); });

  it("asks the backup after 8 seconds, with the same masked text", async () => {
    const request = stall([MAIN], good());
    const pending = callModel("Need a website for [PERSON_1]");
    await vi.advanceTimersByTimeAsync(7_900);
    expect(models(request)).toEqual([MAIN]);
    await vi.advanceTimersByTimeAsync(200);
    expect((await pending).ok).toBe(true);
    expect(models(request)).toEqual([MAIN, BACKUP]);
    expect(request.mock.calls[1][1].body).toContain("[PERSON_1]");
  });
  it("reports a timeout once the backup has had 20 seconds", async () => {
    const request = stall([MAIN, BACKUP]);
    let done = false;
    const pending = callModel("website").finally(() => { done = true; });
    await vi.advanceTimersByTimeAsync(27_900);
    expect(done).toBe(false);
    await vi.advanceTimersByTimeAsync(200);
    expect(await pending).toMatchObject({ ok: false, code: "timeout" });
    expect(request).toHaveBeenCalledTimes(2);
  });
  it("gives the only model its full 20 seconds", async () => {
    for (const opts of [{ mode: "baseline" as const }, { model: MAIN }]) {
      const request = stall([MAIN]);
      let done = false;
      const pending = callModel("website", opts).finally(() => { done = true; });
      await vi.advanceTimersByTimeAsync(19_900);
      expect(done).toBe(false);
      await vi.advanceTimersByTimeAsync(200);
      expect(await pending).toMatchObject({ ok: false, code: "timeout" });
      expect(models(request)).toEqual([MAIN]);
      vi.restoreAllMocks();
    }
  });
  it("waits for a full backup when it frees up soon", async () => {
    const request = stall([MAIN], new Response("PRIVATE TEXT", { status: 429, headers: { "retry-after": "2" } }), good());
    const pending = callModel("website");
    await vi.advanceTimersByTimeAsync(10_100);
    expect((await pending).ok).toBe(true);
    expect(models(request)).toEqual([MAIN, BACKUP, BACKUP]);
  });
  it("still reports the stall when the backup isn't available on the account", async () => {
    for (const status of [403, 404, 500]) {
      stall([MAIN], new Response("PRIVATE TEXT", { status }));
      const pending = callModel("website");
      await vi.advanceTimersByTimeAsync(8_100);
      expect(await pending).toMatchObject({ ok: false, code: "timeout" });
      vi.restoreAllMocks();
    }
  });
  it("doesn't pass a request the backup declined to another provider", async () => {
    const request = stall([MAIN], Response.json({ choices: [{ finish_reason: "content_filter" }] }), good());
    vi.stubEnv("CLOUDFLARE_ACCOUNT_ID", "a".repeat(32));
    vi.stubEnv("CLOUDFLARE_AI_TOKEN", "cf-test");
    const pending = callModel("website");
    await vi.advanceTimersByTimeAsync(8_100);
    expect(await pending).toMatchObject({ ok: false, code: "provider_error" });
    expect(models(request)).toEqual([MAIN, BACKUP]);
  });
});

describe("optional Cloudflare fallback", () => {
  const account = "a".repeat(32);
  function configured(...responses: Response[]) {
    const request = setup(...responses);
    vi.stubEnv("CLOUDFLARE_ACCOUNT_ID", account);
    vi.stubEnv("CLOUDFLARE_AI_TOKEN", "cf-test");
    return request;
  }
  const failure = (status: number) => new Response("private", { status, headers: { "retry-after": "30" } });
  const success = () => completion(JSON.stringify(proposal));

  it("uses separate credentials, the same masked messages and schema, then returns to Groq", async () => {
    const request = configured(failure(429), failure(429), success(), success());
    expect(await callModel("website [PERSON_1]")).toMatchObject({ ok: true, model: "@cf/openai/gpt-oss-20b", output: proposal });
    const [url, options] = request.mock.calls[2];
    expect(url).toBe(`https://api.cloudflare.com/client/v4/accounts/${account}/ai/v1/chat/completions`);
    expect(options).toMatchObject({ redirect: "error", cache: "no-store", headers: { Authorization: "Bearer cf-test" } });
    const primary = JSON.parse(request.mock.calls[0][1].body);
    expect(JSON.parse(options.body)).toMatchObject({ messages: primary.messages, response_format: primary.response_format });
    expect(await callModel("website")).toMatchObject({ model: "openai/gpt-oss-20b" });
    expect(request.mock.calls[3][1].headers.Authorization).toBe("Bearer test-key");
  });
  it.each([503, 504, 408])("handles temporary status %i", async status => {
    configured(failure(status), success());
    expect(await callModel("website")).toMatchObject({ ok: true, model: "@cf/openai/gpt-oss-20b" });
  });
  it("preserves the original rate limit on invalid JSON, refusal or provider error", async () => {
    for (const response of [completion("private"), failure(403), Response.json({ choices: [{ finish_reason: "content_filter" }] })]) {
      const request = configured(failure(429), failure(429), response);
      const result = await callModel("website");
      expect(result).toMatchObject({ code: "rate_limited", retryAfterSeconds: 30 });
      expect(JSON.stringify(result)).not.toContain("private");
      expect(request).toHaveBeenCalledTimes(3);
    }
  });
  it("keeps comparisons and explicit models pinned", async () => {
    for (const opts of [{ mode: "baseline" as const }, { model: "pinned" }]) {
      const request = configured(failure(429));
      await callModel("website", opts);
      expect(request).toHaveBeenCalledTimes(1);
    }
  });
  it("does not forward refusals, authentication errors or schema errors", async () => {
    for (const response of [failure(401), failure(403), Response.json({ choices: [{ finish_reason: "content_filter" }] }), completion("bad")]) {
      const request = configured(response, completion("bad"));
      await callModel("website");
      expect(request.mock.calls.every(([url]) => url.startsWith("https://api.groq.com/"))).toBe(true);
    }
  });
  it("stops when the backup declines after the primary rate limit", async () => {
    const request = configured(failure(429), Response.json({ choices: [{ finish_reason: "content_filter" }] }));
    expect(await callModel("website")).toMatchObject({ code: "rate_limited" });
    expect(request).toHaveBeenCalledTimes(2);
  });
  it("skips malformed or incomplete configuration", async () => {
    const request = configured(failure(503));
    vi.stubEnv("CLOUDFLARE_ACCOUNT_ID", "../invalid");
    await callModel("website");
    expect(request).toHaveBeenCalledTimes(1);
  });
});
