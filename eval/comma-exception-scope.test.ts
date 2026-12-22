import { expect, it } from "vitest";
import { localAnalysis } from "../lib/local";
import { buildAnalysis, prepare } from "../lib/pipeline";
import type { Proposal } from "../lib/schema";

function proposed(text: string, value: string, quote: string, polarity: Proposal["polarity"] = "include") {
  return buildAnalysis(prepare(text), [
    { field: "deliverable", value: "website", quote: "website", polarity: "include", proposedStatus: "Confirmed", qualifier: "none", supersedes: [], note: "" },
    { field: "feature", value, quote, polarity, proposedStatus: "Confirmed", qualifier: "none", supersedes: [], note: "" },
  ], { kind: "live", model: "test fixture" }).items.find((i) => i.value.toLowerCase() === value.toLowerCase())!;
}

it.each([
  ["Need a website. Login is mandatory, unless we decide to use guest checkout.", "login", "include", "guest checkout"],
  ["Need a website. Login is required, except for staff.", "login", "include", "except for staff"],
  ["Need a website. No login is needed, except for staff.", "login", "exclude", "except for staff"],
  ["Need a website. Do not add checkout, until the bank signs off.", "checkout", "exclude", "until the bank signs off"],
  ["Need a website. Without login, except for staff.", "login", "exclude", "except for staff"],
] as const)("keeps comma-separated condition open in %s", (text, value, polarity, snippet) => {
  const local = localAnalysis(text).items.find((i) => i.value.toLowerCase() === value)!;
  expect(local.status).toBe("Unclear");
  expect(local.reason).toContain(snippet);
  expect(text.slice(local.sourceStart, local.sourceEnd)).toBe(local.quote);

  const live = proposed(text, value, value, polarity);
  expect(live.status).toBe("Unclear");
  expect(live.reason).toContain(snippet);
  expect(text.slice(live.sourceStart, live.sourceEnd)).toBe(live.quote);
});

it("does not bleed a comma exception across 'but' or another sentence", () => {
  const text = "Need a website. Remove login, but keep blog, except on mobile. Add gallery.";
  const items = localAnalysis(text).items;
  expect(items.find((i) => i.value.toLowerCase() === "login")).toMatchObject({ status: "Confirmed", polarity: "exclude" });
  expect(items.find((i) => i.value.toLowerCase() === "blog")?.status).toBe("Unclear");
  expect(items.find((i) => i.value.toLowerCase() === "gallery")).toMatchObject({ status: "Confirmed", polarity: "include" });
});

it("does not flag a trailing exception on a different feature separated by a comma", () => {
  const text = "Need a website. Add login, add blog, unless guest checkout is used.";
  const items = localAnalysis(text).items;
  expect(items.find((i) => i.value.toLowerCase() === "login")).toMatchObject({ status: "Confirmed", polarity: "include" });
  expect(items.find((i) => i.value.toLowerCase() === "blog")?.status).toBe("Unclear");
});

it.each([
  ["Need a website. Remove login and add blog, except for mobile.", "exclude", "include"],
  ["Need a website. Remove login and keep blog, unless we get funding.", "exclude", "include"],
] as const)("does not bleed a trailing comma condition across 'and <verb>' in %s", (text, loginPol, blogPol) => {
  const local = localAnalysis(text).items;
  expect(local.find((i) => i.value.toLowerCase() === "login")).toMatchObject({ status: "Confirmed", polarity: loginPol, quote: "login" });
  expect(local.find((i) => i.value.toLowerCase() === "blog")).toMatchObject({ status: "Unclear", polarity: blogPol });
});
