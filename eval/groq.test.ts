import { afterEach, describe, expect, it, vi } from "vitest";
import { callModel } from "../lib/model";

const proposal = { items: [{ field: "deliverable", value: "website", quote: "website", qualifier: "none", polarity: "include", proposedStatus: "Confirmed", supersedes: [], note: "direct request" }] };
const completion = (content: string) => Response.json({ model: "openai/gpt-oss-20b", choices: [{ finish_reason: "stop", message: { content } }] });
function setup(...responses: Response[]) {
  vi.stubEnv("GROQ_API_KEY", "test-key");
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
