import { expect, it } from "vitest";
import { localAnalysis } from "../lib/local";
import { buildAnalysis, prepare } from "../lib/pipeline";

it.each([
  "Login needs board approval.",
  "I’m still deciding whether we need login.",
  "Add login only after the client signs off.",
  "Login requires the owner's sign-off.",
  "We're deciding if we want login.",
])("keeps conditional work open in %s", phrase => {
  const text = "Need a website. " + phrase;
  const local = localAnalysis(text);
  expect(local.items[0].status).toBe("Confirmed");
  expect(local.items[1].status).toBe("Unclear");
  for (const quote of [phrase, phrase.match(/login/i)![0]]) {
    const ai = buildAnalysis(prepare(text), [{field:"feature",value:"login",quote,proposedStatus:"Confirmed",polarity:"include",qualifier:"none",supersedes:[],note:""}], {kind:"live",model:"fixture"});
    expect(ai.items[0].status).toBe("Unclear");
  }
});
it("keeps the blog and excludes only its comments", () => {
  const {items} = localAnalysis("Need a website. I want a blog. No blog comments.");
  expect(items.map(i => [i.value,i.status,i.polarity])).toEqual([
    ["website","Confirmed","include"],["blog","Confirmed","include"],["blog comments","Confirmed","exclude"],
  ]);
});
it.each(["Login was approved by the board.", "We need login.", "Client signed off on login."])("preserves actual agreement in %s", text => {
  expect(localAnalysis("Need a website. "+text).items[1].status).toBe("Confirmed");
});
it("handles the exact previous request and narrow AI quotes", () => {
  const text = "Need a website. I had asked for a blog. No blog comments please.";
  const proposals = ["include","exclude"].map(polarity => ({
    field:"feature" as const, value:"blog", quote:"blog", proposedStatus:"Confirmed" as const,
    polarity:polarity as "include" | "exclude", qualifier:"none" as const, supersedes:[], note:"",
  }));
  for (const result of [localAnalysis(text), buildAnalysis(prepare(text), proposals, {kind:"live",model:"fixture"})]) {
    expect(result.items.filter(i=>i.field==="feature").map(i=>[i.value,i.polarity,i.status])).toEqual([
      ["blog","include","Confirmed"],["blog comments","exclude","Confirmed"],
    ]);
  }
});
