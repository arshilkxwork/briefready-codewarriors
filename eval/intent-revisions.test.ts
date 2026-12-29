import { expect, it } from "vitest";
import { localAnalysis } from "../lib/local";
import { buildAnalysis, prepare } from "../lib/pipeline";
import { compareScope, laterMessage, nextVersion, saveVersion, unmatched } from "../lib/changes";
import { versionDraft } from "../lib/versionDraft";
import type { Proposal } from "../lib/schema";

function proposed(value: string, quote = value, polarity: Proposal["polarity"] = "include"): Proposal {
  return {field:value === "website" ? "deliverable" : "feature", value, quote, polarity, qualifier:"none", proposedStatus:"Confirmed", note:"", supersedes:[]};
}
const live = (text: string, item: Proposal) => buildAnalysis(prepare(text), [proposed("website"), item], {kind:"live", model:"fixture"});

it.each([
  ["Login was in the old quote.", "Login"],
  ["We have decided to postpone login.", "login"],
  ["We postponed login.", "login"],
  ["The previous proposal included a blog.", "blog"],
  ["In the earlier brief we listed login.", "login"],
  ["The superseded scope included a cart.", "cart"],
  ["We deferred login and gallery.", "gallery"],
  ["Login is on hold.", "Login"],
  ["Login has been postponed.", "Login"],
  ["Please put the blog on hold.", "blog"],
  ["We replaced login with a cart.", "login"],
  ["Login was superseded by a cart.", "Login"],
  ["We wanted a blog before, not now.", "blog"],
  ["We discussed adding login.", "login"],
  ["We wanted a cart last time.", "cart"],
  ["We needed a cart before.", "cart"],
  ["We were going to add a cart.", "cart"],
  ["Login was a must.", "Login"],
  ["We have a blog already.", "blog"],
  ["My users would love a cart.", "cart"],
  ["Our customers need a cart.", "cart"],
  ["We talked about adding a gallery.", "gallery"],
  ["We are dropping the blog.", "blog"],
  ["We are removing login.", "login"],
  ["We needed login.", "login"],
  ["We originally wanted login.", "login"],
  ["We discussed the blog, but nothing was decided.", "blog"],
  ["We want a blog, not now.", "blog"],
])("asks before pricing disputed work in %s", (phrase, value) => {
  const text = "Need a website with a contact form. " + phrase;
  for (const result of [localAnalysis(text), live(text, proposed(value)), live(text, proposed(value, phrase))]) {
    expect(result.items.find(i=>i.value==="website")?.status).toBe("Confirmed");
    expect(result.items.find(i=>i.value===value)?.status).toBe("Unclear");
    expect(saveVersion(result.items)?.items.map(i=>i.value)).not.toContain(value);
  }
});

it.each(["We postponed login and now need a cart.", "The old quote included login but please add a cart.",
  "We replaced login with a cart.", "Login was superseded by a cart.", "Please include a cart in the new quote.",
  "We need a cart.", "As discussed, add a cart.", "We wanted a blog before, now we need a cart.",
  "We discussed login and now we need a cart.", "We have a blog already. Add a cart.",
  "Customers can add products to a cart.", "We need a cart before Friday.", "We discussed adding a blog but please build a cart."])(
  "keeps a current request in %s", phrase => {
    expect(localAnalysis("Need a website. "+phrase).items.find(i=>i.value==="cart")).toMatchObject({status:"Confirmed",polarity:"include"});
  });

const original = "Need a website with a booking form.";
const first = live(original, proposed("booking form"));
const base = saveVersion(first.items)!;
it.each(["Drop the booking form.", "Remove the booking form.", "No booking form."])("drops the same feature across modes: %s", message => {
  const later = laterMessage(base, message);
  for (const result of [localAnalysis(later.text), live(later.text, proposed("booking","booking","exclude")), live(later.text, proposed("booking",message,"exclude"))]) {
    const diff = compareScope(base, result, later.text, later.start);
    expect(diff.dropped.map(x=>x.before.value)).toEqual(["booking form"]);
    expect(diff.open).toEqual([]);
    expect(unmatched(result,later.text,later.start)).toEqual([]);
    const saved = versionDraft(nextVersion(base,diff), first, original, message);
    expect(saved.result.items.filter(i=>i.field==="feature")).toMatchObject([{value:"booking form",polarity:"exclude",status:"Confirmed"}]);
  }
});
it("does not silently remove a form for a vague or conditional instruction", () => {
  for (const msg of ["Drop booking.", "Maybe drop the booking form."]) {
    const later = laterMessage(base,msg);
    const diff = compareScope(base,localAnalysis(later.text),later.text,later.start);
    expect(diff.dropped).toEqual([]);
    expect(diff.open.length).toBeGreaterThan(0);
  }
});

it.each(["We wanted a blog before. We need a blog now.", "We discussed the cart and decided to add a blog."])(
  "keeps the later explicit instruction in %s", phrase => {
    const result = localAnalysis("Need a website. " + phrase);
    expect(result.items.find(i=>i.value === "blog")?.status).toBe("Confirmed");
  });

it("keeps a later withdrawal despite an earlier request", () => {
  expect(localAnalysis("Need a website. We need login. Login was a must, not now.").items
    .find(i=>i.value==="login")?.status).toBe("Unclear");
});

it("preserves the exact local form label and its evidence", () => {
  const result = localAnalysis(original);
  const form = result.items.find(i=>i.field==="feature")!;
  expect(form).toMatchObject({value:"booking form",quote:"booking form",status:"Confirmed"});
  expect(original.slice(form.sourceStart,form.sourceEnd)).toBe(form.quote);
});

it.each([
  ["Login and gallery were in the old quote.", ["Login","gallery"]],
  ["Login and gallery have been postponed.", ["Login","gallery"]],
  ["Login, blog and gallery were postponed.", ["Login","blog","gallery"]],
  ["The old quote included login, 5 pages and ₹40k.", ["login","5","₹40k"]],
  ["The previous proposal included 7 pages.", ["7"]],
  ["5 pages were in the original quote.", ["5"]],
] as const)("does not save any part of a retired list in %s", (phrase, values) => {
  const result = localAnalysis("Need a website. " + phrase);
  for (const value of values) {
    expect(result.items.find(i=>i.value===value)?.status).toBe("Unclear");
    expect(saveVersion(result.items)?.items.map(i=>i.value)).not.toContain(value);
  }
});

it("keeps a new instruction independent of a postponed list", () => {
  const result = localAnalysis("Need a website. We postponed login, now add a gallery.");
  expect(result.items.find(i=>i.value==="gallery")?.status).toBe("Confirmed");
  expect(result.items.find(i=>i.value==="login")?.status).toBe("Unclear");
});

it("does not spread a singular postponement to the preceding request", () => {
  const result = localAnalysis("Need a website, login was postponed.");
  expect(result.items.find(i=>i.value==="website")?.status).toBe("Confirmed");
  expect(result.items.find(i=>i.value==="login")?.status).toBe("Unclear");
});
