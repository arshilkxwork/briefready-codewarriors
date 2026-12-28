import { expect, it } from "vitest";
import { localAnalysis } from "../lib/local";
import { buildAnalysis, prepare } from "../lib/pipeline";
import { budgetLimit, checkPrice } from "../lib/quote";
import { paymentTerms } from "../lib/costly";

it.each([
  ["We used to need a cart.", "cart"],
  ["We used to want login and a cart.", "cart"],
  ["We used to require login.", "login"],
  ["Our customers keep asking for an app but we have no plans to build one.", "app"],
  ["Our users have been asking for login.", "login"],
  ["We have no plans to add a cart.", "cart"],
  ["We need a cart. That’s no longer the case.", "cart"],
  ["We need a cart. We no longer need it.", "cart"],
  ["We want login, but we've changed our minds.", "login"],
])("keeps old or disputed scope out of confirmed work: %s", (phrase, value) => {
  const text = "Need a website. " + phrase;
  const local = localAnalysis(text);
  expect(local.items.find(i => i.value === "website")?.status).toBe("Confirmed");
  expect(local.items.find(i => i.value === value)?.status).toBe("Unclear");
  for (const quote of [value, phrase]) {
    const result = buildAnalysis(prepare(text), [{ field:value === "app" ? "deliverable" : "feature",
      value, quote, polarity:"include", proposedStatus:"Confirmed", qualifier:"none", supersedes:[], note:"" }],
      {kind:"live", model:"fixture"});
    expect(result.items.find(i => i.value === value)?.status).toBe("Unclear");
  }
});

it.each(["We need a cart. We no longer need login.", "We used to need login, but now we need a cart.",
  "Customers can ask for help. Add a cart.", "We keep asking for a cart."])("respects current requests: %s", phrase => {
  expect(localAnalysis("Need a website. " + phrase).items.find(i => i.value === "cart"))
    .toMatchObject({status:"Confirmed", polarity:"include"});
});

it.each([["No more than", "at_most", "50001"], ["No less than", "at_least", "49999"]])(
  "keeps %s inclusive and separates the advance", (words, edge, outside) => {
    const text = "Need a website. " + words + " ₹50,000 including GST. 50% advance.";
    const limit = budgetLimit(localAnalysis(text).items);
    expect(limit?.edge).toBe(edge);
    expect(checkPrice(limit!, "50000").fits).toBe(true);
    expect(checkPrice(limit!, outside).fits).toBe(false);
    expect(paymentTerms(text)).toEqual(["50% advance"]);
  });

it("keeps numeric page boundaries inclusive", () => {
  expect(localAnalysis("Need a website. No fewer than 6 pages.").items.find(i => i.field === "pages"))
    .toMatchObject({status:"Confirmed", polarity:"include", qualifier:"at_least"});
});

it("applies the ceiling to pages without turning the budget into a ceiling", () => {
  const { items } = localAnalysis("Budget 60k. No more than 5 pages.");
  expect(items).toMatchObject([
    {field:"budget", value:"60k", status:"Confirmed", polarity:"include", qualifier:"none"},
    {field:"pages", value:"5", status:"Confirmed", polarity:"include", qualifier:"at_most"},
  ]);
  expect(budgetLimit(items)).toBeNull();
});

it.each(["including GST", "inclusive of VAT", "tax included"])("retains %s in the total, not as an extra charge", suffix => {
  const text = "Need a website. No more than ₹50,000 " + suffix + ". 50% advance.";
  const budget = "₹50,000 " + suffix;
  const live = buildAnalysis(prepare(text), [{ field:"budget", value:"₹50,000", quote:budget,
    polarity:"include", proposedStatus:"Confirmed", qualifier:"none", supersedes:[], note:"" },
    { field:"deliverable", value:"website", quote:"website", polarity:"include", proposedStatus:"Confirmed",
      qualifier:"none", supersedes:[], note:"" }], {kind:"live", model:"fixture"});
  for (const result of [localAnalysis(text), live]) {
    expect(result.items.find(i => i.field === "budget")).toMatchObject({value:budget,quote:budget});
    const limit = budgetLimit(result.items);
    expect(limit).toMatchObject({cents:5_000_000,edge:"at_most"});
    expect(limit?.tax).toBeUndefined();
  }
});
