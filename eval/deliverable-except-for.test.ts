import { expect, it } from "vitest";
import { localAnalysis } from "../lib/local";
import { buildAnalysis, prepare } from "../lib/pipeline";

it.each([
  ["Build a website, except for the blog.", "blog"],
  ["Need a website, except for dark mode.", "dark mode"],
  ["Build a website without login, except for staff.", "login"],
] as const)("keeps deliverable confirmed when 'except for' excludes a feature in %s", (text, feature) => {
  const local = localAnalysis(text).items;
  expect(local.find((i) => i.field === "deliverable")).toMatchObject({ status: "Confirmed", polarity: "include" });
  const feat = local.find((i) => i.value.toLowerCase() === feature);
  expect(feat?.polarity).toBe("exclude");

  const live = buildAnalysis(prepare(text), [
    { field: "deliverable", value: "website", quote: "website", polarity: "include", proposedStatus: "Confirmed", qualifier: "none", supersedes: [], note: "" },
    { field: "feature", value: feature, quote: feature, polarity: "exclude", proposedStatus: "Confirmed", qualifier: "none", supersedes: [], note: "" },
  ], { kind: "live", model: "test fixture" }).items;
  expect(live.find((i) => i.field === "deliverable")).toMatchObject({ status: "Confirmed", polarity: "include" });
});

it.each([
  "Build a website unless we lose funding.",
  "Build a website, except if we lose funding.",
  "Build a website, except for phase 2.",
])("still flags real deliverable conditions in %s", (text) => {
  const local = localAnalysis(text).items;
  expect(local.find((i) => i.field === "deliverable")?.status).toBe("Unclear");

  const live = buildAnalysis(prepare(text), [
    { field: "deliverable", value: "website", quote: "website", polarity: "include", proposedStatus: "Confirmed", qualifier: "none", supersedes: [], note: "" },
  ], { kind: "live", model: "test fixture" }).items;
  expect(live.find((i) => i.field === "deliverable")?.status).toBe("Unclear");
});
