import { afterEach, describe, expect, it, vi } from "vitest";
import { callModel } from "../lib/model";

const proposal = { items: [{ field: "deliverable", value: "website", quote: "website", qualifier: "none", polarity: "include", proposedStatus: "Confirmed", supersedes: [], note: "direct request" }] };
const completion = (content: string) => Response.json({ model: "openai/gpt-oss-20b", choices: [{ finish_reason: "stop", message: { content } }] });
function setup(...responses: Response[]) {
  vi.stubEnv("GROQ_API_KEY", "test-key");
  vi.stubEnv("BRIEFREADY_GROQ_MODEL", "");
  const request = vi.fn();
  for (const response of responses) request.mockResolvedValueOnce(response);
  vi.stubGlobal("fetch", request);
  return request;
}
afterEach(() => { vi.unstubAllEnvs(); vi.unstubAllGlobals(); });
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
  it.each([[401, "not_configured"], [403, "not_configured"], [429, "rate_limited"], [504, "timeout"], [500, "provider_error"]])("maps HTTP %s without exposing the response body", async (status, code) => {
    const request = setup(new Response("PRIVATE TEXT", { status: Number(status), headers: { "retry-after": "3" } }));
    const result = await callModel("website");
    expect(result).toMatchObject({ ok: false, code });
    expect(JSON.stringify(result)).not.toContain("PRIVATE TEXT");
    expect(request).toHaveBeenCalledTimes(1);
  });
});
