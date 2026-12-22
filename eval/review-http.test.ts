import { afterEach, expect, it, vi } from "vitest";
import { callModel, salvage } from "../lib/model";
import { readAnalysis } from "../lib/http";
import { POST } from "../app/api/analyze/route";

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

it.each([["Wed, 21 Oct 2015 07:28:45 GMT",45], ["0",1]] as const)("handles Retry-After %s across layers", async (header, seconds) => {
  vi.useFakeTimers();
  vi.setSystemTime(new Date("2015-10-21T07:28:00Z"));
  vi.stubEnv("GROQ_API_KEY","fixture");
  vi.stubEnv("CLOUDFLARE_AI_TOKEN","");
  const limited = () => new Response("", {status:429, headers:{"Retry-After":header}});
  const fetchMock = vi.fn(async () => limited());
  vi.stubGlobal("fetch",fetchMock);
  const pending = callModel("website",{mode:"baseline"});
  if (header === "0") await vi.advanceTimersByTimeAsync(1000);
  expect(await pending).toMatchObject({code:"rate_limited", retryAfterSeconds:seconds});
  expect(await readAnalysis(limited())).toMatchObject({error:{retryAfterSeconds:seconds}});
});

it.each([["example.org, internal.example",400],["unrelated.example, example.org",403]])("compares the public host first in %s", async (host, expected) => {
  const res = await POST(new Request("https://example.org/api/analyze", {
    method:"POST", headers:{origin:"https://example.org","x-forwarded-host":String(host),"content-type":"application/json"}, body:"{}",
  }));
  expect(res.status).toBe(expected);
});

it("does not salvage more proposals than the schema allows", () => {
  const item = {field:"feature",value:"login",quote:"login",polarity:"include",proposedStatus:"Confirmed",qualifier:"none",supersedes:[],note:""};
  expect(salvage({items:Array(41).fill(item)})).toBeNull();
});
