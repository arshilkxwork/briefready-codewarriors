import { describe, expect, it } from "vitest";
import { localAnalysis } from "../lib/local";
import { amount, budgetLimit, comparePrice, quoteVerdict, statedBudget } from "../lib/quote";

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

describe("a budget the client never called a limit", () => {
  const read = (text: string) => statedBudget(localAnalysis("Need a website. " + text).items);
  const verdict = (text: string, price: string) => quoteVerdict({ limit: read(text), limitText: "₹40k", price, unclear: 0, proposed: 0, missing: 0, stale: false });
  it.each([
    ["Budget 40k.", 40000], ["Budget 40k + GST.", 40000], ["Budget is around 40k.", 40000], ["Budget ₹40,000.", 40000],
    ["Website chahiye, budget 40k hai.", 40000], ["Budget 30-40k.", 40000], ["Budget 30k to 40k.", 40000], ["Budget 1-2 lakh.", 200000],
  ])("reads %s", (text, rupees) => {
    expect(read(text)?.cents).toBe(rupees * 100);
    expect(budgetLimit(localAnalysis("Need a website. " + text).items)).toBeNull();
  });
  it("leaves limits, unclear amounts and part budgets alone", () => {
    for (const text of ["Budget under 40k.", "Budget max 40k.", "Budget maybe 40k.", "Budget 40k for design and 15k for development.", "No budget yet."]) expect(read(text), text).toBeNull();
    const [budget] = localAnalysis("Website. Budget 40k.").items.filter((i) => i.field === "budget");
    for (const value of ["40k for design", "40k per month", "40k for 5 pages"]) expect(statedBudget([{ ...budget, value }]), value).toBeNull();
  });
  it("reads a range the AI wrote out in full", () => {
    const [budget] = localAnalysis("Website. Budget 40k.").items.filter((i) => i.field === "budget");
    for (const value of ["₹30,000 - ₹40,000", "30k-40k", "around 40k"]) expect(statedBudget([{ ...budget, value }])?.cents, value).toBe(4000000);
  });
  it("asks above the figure and never blocks", () => {
    expect(verdict("Budget ₹40k.", "40000")).toMatchObject({ level: "go", word: "Safe" });
    expect(verdict("Budget ₹40k.", "40001")).toEqual({ level: "ask", word: "Ask first", detail: "₹40,001 is above the client’s budget (₹40k)" });
    expect(verdict("Budget ₹40k.", "")).toMatchObject({ word: "Enter your price", detail: "to check it against the client’s budget (₹40k)" });
    expect(comparePrice(read("Budget 40k.")!, "35k")).toContain("fits this budget");
    expect(comparePrice(read("Budget 40k.")!, "45k")).toContain("ask first");
    expect(verdict("Budget ₹40k.", "$30").level).toBe("ask");
  });
});

it("reads shorthand L, lakhs and crores in local budgets", () => {
  for (const [text, cents] of [
    ["Budget under ₹1.5L.", 15_000_000],
    ["Budget under 1.5L.", 15_000_000],
    ["Budget under 2L.", 20_000_000],
    ["Budget under ₹1.5 L.", 15_000_000],
    ["Budget under 2 lakhs.", 20_000_000],
    ["Budget under 2 crores.", 2_000_000_000],
  ] as const) {
    const items = localAnalysis("Need a website. " + text).items;
    expect(budgetLimit(items)?.cents, text).toBe(cents);
  }
  expect(localAnalysis("Need a website. Need 50 liters info.").items.filter((i) => i.field === "budget")).toEqual([]);
  expect(localAnalysis("Need a website. 5 lines of text.").items.filter((i) => i.field === "budget")).toEqual([]);
  for (const text of [
    "for selling 5L paint cans.",
    "for 20L water jar delivery.",
    "for 1 L bottle shop.",
    "5 l of info on homepage.",
  ]) {
    expect(localAnalysis("Need a website " + text).items.filter((i) => i.field === "budget"), text).toEqual([]);
  }
});
