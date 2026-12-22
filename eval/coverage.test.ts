import { expect, it } from "vitest";
import { scopeCoverage } from "../lib/coverage";
import { localAnalysis } from "../lib/local";
import { readAnalysis } from "../lib/http";

it("detects extra phrases inside a broad quote", () => {
  const text = "website with menu and table reservation";
  const site = localAnalysis(text).items[0];
  const c = scopeCoverage(text, [{...site, quote:text, sourceEnd:text.length}]);
  expect(c.gaps.map(g => text.slice(g.start,g.end))).toEqual(["menu","table reservation"]);
  expect(c.matched).toBe(1);
});
it("shows missed quantities, responsibilities and short phrases", () => {
  const text = "Website. 50-60 products, you handle images. COD.";
  const c = scopeCoverage(text,localAnalysis(text).items.slice(0,1));
  expect(c.gaps.map(g => text.slice(g.start,g.end))).toEqual(["50-60 products","you handle images","COD"]);
});
it.each([["Too Many Requests",null,60],["<html>blocked</html>","12",12],['{"error":{"code":"any","message":"Too Many Requests"}}',"9",9]] as const)("normalizes firewall body %s", async (body,header,expected) => {
  const r = await readAnalysis(new Response(body,{status:429, headers:header ? {"Retry-After":header} : {}}));
  expect(r).toMatchObject({error:{code:"rate_limited",retryAfterSeconds:expected}});
  expect(JSON.stringify(r)).not.toContain("Too Many Requests");
});

it.each(["Need a website. Budget under 50k. Need 5 pages minimum. Maybe add login later.",
  "We need a website with five pages. Budget: ₹20000. No login."])("avoids false alarms on represented terms in %s", text => {
  expect(scopeCoverage(text, localAnalysis(text).items).gaps.map(g=>text.slice(g.start,g.end))).toEqual([]);
});
it("keeps omitted quantities visible even when a budget is present", () => {
  const text = "Website. Budget under 50k. Upload 500 SKUs.";
  const c = scopeCoverage(text, localAnalysis(text).items);
  expect(c.gaps.map(g=>text.slice(g.start,g.end))).toContain("Upload 500 SKUs");
});
