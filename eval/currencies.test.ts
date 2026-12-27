import { describe, expect, it } from "vitest";
import { currencyIn } from "../lib/currency";
import { localAnalysis } from "../lib/local";
import { buildAnalysis, prepare } from "../lib/pipeline";
import { addPrices, amount, budgetLimit, checkExtra, checkPrice, clientCurrency, extraProblem, priceLabel, quoteVerdict } from "../lib/quote";
import type { Proposal } from "../lib/schema";

const REST = " Deadline 20 March 2027. 5 pages with login. I will send the photos and text. Done when it is live on my domain.";
const word = (budget: string, price: string) => {
  const { items, missingFields } = localAnalysis(`Need a website. ${budget}${REST}`);
  return quoteVerdict({ limit: budgetLimit(items), limitText: "", price, unclear: items.filter((i) => i.status === "Unclear").length, proposed: 0, missing: missingFields.length, stale: false }).word;
};

describe("currencies other than ₹, $, € and £", () => {
  it.each([["CAD $500", "CAD "], ["C$500", "CAD "], ["$500 CAD", "CAD "], ["500 Canadian dollars", "CAD "], ["A$900", "AUD "], ["AED 2,000", "AED "], ["2000 dirhams", "AED "],
    ["PKR Rs 5000", "PKR "], ["¥5000", "JPY "], ["US$500", "$"], ["USD $500", "$"], ["rs. 500", "₹"], ["$500 or ₹4000", "mixed"], ["CAD 500 or USD 400", "mixed"], ["500", ""], ["cad drawings", ""]])("reads %s", (text, expected) => {
    expect(currencyIn(text)).toBe(expected);
  });
  it.each([["Budget under CAD $500.", "USD 499"], ["Budget under CAD $500.", "$499"], ["Budget under C$500.", "$499"], ["Budget under $500 CAD.", "$499"], ["Budget under 500 CAD.", "$499"],
    ["Budget under 500 Canadian dollars.", "$499"], ["Budget under PKR 50,000.", "₹49,000"], ["Budget under $500.", "C$499"]])("never treats %s as the same money as %s", (budget, price) => {
    expect(word(budget, price)).not.toBe("Safe");
  });
  it.each([["Budget under CAD $500.", "CAD 499"], ["Budget under CAD $500.", "499"], ["Budget under C$500.", "C$499"], ["Budget under AED 2000.", "1900 AED"], ["Budget under US$500.", "USD 499"], ["Budget under ₹50,000.", "Rs. 49,000"]])("fits %s with %s", (budget, price) => {
    expect(word(budget, price)).toBe("Safe");
  });
  it("keeps the code when the AI leaves it out of the value or the quote", () => {
    const text = "Need a website. Budget under CAD $500.";
    const p = (field: string, value: string, quote: string, qualifier = "none") => ({ field, value, quote, qualifier, polarity: "include", supersedes: [], proposedStatus: "Confirmed", note: "" }) as Proposal;
    for (const quote of ["$500", "under CAD $500"]) {
      const { items } = buildAnalysis(prepare(text), [p("deliverable", "website", "website"), p("budget", "$500", quote, "below")], { kind: "live", model: null });
      expect(budgetLimit(items)).toMatchObject({ cents: 50_000, currency: "CAD ", edge: "below" });
    }
  });
  it("labels them so the client can't mistake them", () => {
    expect(priceLabel("C$1,500")).toBe("CAD 1,500");
    expect(amount("500 widgets")).toBeNull();
    const limit = budgetLimit(localAnalysis("Need a website. Budget under CAD $500.").items)!;
    expect(checkPrice(limit, "499").message).toBe("CAD 499 fits this limit.");
  });
});

describe("an extra price in another currency", () => {
  const limit = budgetLimit(localAnalysis("Need a website. Budget under ₹50,000.").items);
  it("is never added to a price written without a currency", () => {
    expect(addPrices("45,000", "$100", "₹")).toBeNull();
    expect(extraProblem("45,000", "$100", "₹")).toBe("Use the client’s currency. No conversion is applied.");
    expect(currencyIn("In 2019 won an award")).toBe("");
    expect(checkExtra({ limit, limitText: "under ₹50,000", price: "45,000", extra: "$100" }).problem).toBe(true);
    expect(addPrices("45,000", "4,000", "₹")).toBe("₹49,000");
    expect(addPrices("$450", "4,000", "₹")).toBeNull();
  });
  it("is refused when the budget itself is still open", () => {
    const { items } = localAnalysis("Need a website. Maybe a budget of ₹50,000 or so, not sure yet.");
    expect(clientCurrency(items)).toBe("₹");
    expect(checkExtra({ limit: null, limitText: "", price: "45,000", extra: "$100", currency: clientCurrency(items) }).problem).toBe(true);
  });
  it("only stops amounts that can't be added", () => {
    expect(extraProblem("45,000", "", "₹")).toBeNull();
    expect(extraProblem("45,000", "8k", "₹")).toBeNull();
    // Over the limit is the client's choice, so it stays a warning.
    expect(checkExtra({ limit, limitText: "under ₹50,000", price: "45,000", extra: "8k" }).problem).toBe(true);
    expect(extraProblem("45,000", "free", "₹")).toMatch(/^Enter one positive amount/);
    expect(extraProblem("cheap", "8k", "₹")).toMatch(/can’t be added/);
  });
});
