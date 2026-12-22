import { expect, it } from "vitest";
import { localAnalysis } from "../lib/local";
import { amount, budgetLimit, comparePrice } from "../lib/quote";

it.each([["under","50000",false],["under","49,999.99",true],["max","50k",true],["max","50000.01",false]] as const)(
  "compares %s 50k to %s", (word,price,fits) => {
    const limit = budgetLimit(localAnalysis("Website. Budget " + word + " 50k.").items);
    expect(comparePrice(limit!,price)).toContain(fits ? "fits" : "breaks");
  });
it("declines uncertain limits and ambiguous inputs", () => {
  expect(budgetLimit(localAnalysis("Website. Budget around 50k.").items)).toBeNull();
  for (const text of ["-5", "50-60k", "20,00", "Infinity", "0"]) expect(amount(text)).toBeNull();
  expect(amount("₹1,00,000")).toEqual(amount("INR 1 lakh"));
  expect(comparePrice({currency:"₹", cents:5000,edge:"below"}, "$20")).toContain("currency");
});

it("reads one amount when the value repeats the limit word", () => {
  const budget = localAnalysis("Website. Budget under 50k.").items.find(i => i.field === "budget")!;
  expect(comparePrice(budgetLimit([{ ...budget, value: "under 50k" }])!, "50000")).toContain("breaks");
  expect(budgetLimit([{ ...budget, value: "50k to 60k" }])).toBeNull();
});
