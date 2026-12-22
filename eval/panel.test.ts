import { expect, it } from "vitest";
import { localAnalysis } from "../lib/local";
import { buildAnalysis, prepare } from "../lib/pipeline";
import type { Proposal } from "../lib/schema";

it("keeps both cafe features alongside the site", () => {
  const { items } = localAnalysis("Website for my cafe with menu and table reservation");
  expect(items.filter(i => i.status === "Confirmed").map(i => i.value)).toEqual(["Website", "menu", "table reservation"]);
});
it("preserves quantities, cash on delivery and responsibility", () => {
  const { items } = localAnalysis("Build an online store. 50-60 products. No COD. You handle images.");
  expect(items).toEqual(expect.arrayContaining([
    expect.objectContaining({ value: "50-60 products", field: "feature" }),
    expect.objectContaining({ value: "COD", polarity: "exclude" }),
    expect.objectContaining({ value: "You handle images", field: "contentOwner" }),
  ]));
});
it.each(["I hate websites with popups", "I dislike apps with login", "I can't stand websites"])("does not sell a dislike as scope: %s", text => {
  expect(localAnalysis(text).items.filter(i => i.status === "Confirmed")).toEqual([]);
});
it("keeps the corrected deadline and explains it", () => {
  const date = localAnalysis("Need a website by 1 March, no wait, 15 March").items.find(i => i.field === "deadline");
  expect(date).toMatchObject({ status: "Confirmed", value: "15 March" });
  expect(date?.reason).toContain("no wait");
  const bare = localAnalysis("1 March, no wait, 15 March").items[0];
  expect(bare).toMatchObject({ status: "Unclear", value: "15 March" });
  expect(bare.reason).toContain("no wait");
});
const proposal = (field: Proposal["field"], value: string, quote = value): Proposal => ({
  field, value, quote, qualifier: "none", proposedStatus: "Confirmed", polarity: "include", note: "", supersedes: [],
});
it("keeps performance conditions intact", () => {
  const value = "live on our domain and loads under 3 seconds";
  const result = buildAnalysis(prepare("Need a website. Done when " + value),
    [proposal("deliverable", "website"), proposal("definitionOfDone", value)], {kind:"live", model:"fixture"});
  expect(result.items[1]).toMatchObject({ qualifier: "none", status: "Confirmed", value });
  expect(result.items[1].reason).not.toContain("under live");
});
it("retains Hindi quotes in both paths", () => {
  const text = "मुझे एक वेबसाइट चाहिए";
  const res = buildAnalysis(prepare(text), [proposal("deliverable", "website", "वेबसाइट")], {kind:"live", model:"fixture"});
  for (const r of [res, localAnalysis(text)]) expect(r.items[0]).toMatchObject({ quote:"वेबसाइट", status:"Confirmed" });
});
