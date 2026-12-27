import { describe, expect, it } from "vitest";
import { changeOrderText, compareScope, laterMessage, nextVersion, saveVersion } from "../lib/changes";
import type { ReviewItem } from "../lib/contracts";
import { localAnalysis } from "../lib/local";
import { addPrices, budgetLimit, checkExtra, priceLabel, statedBudget } from "../lib/quote";
import { StoredDraft } from "../lib/storedDraft";

const base = saveVersion(localAnalysis("Need a website. 5 pages with login. Budget under ₹50k.").items)!;
const compare = (message: string, from = base) => {
  const later = laterMessage(from, message);
  return compareScope(from, localAnalysis(later.text, later.clientName), later.text, later.start);
};
const limitOf = (items: ReviewItem[]) => budgetLimit(items) ?? statedBudget(items);
const limit = limitOf(localAnalysis("Need a website. Budget under ₹50k.").items);
const check = (price: string, extra: string, at = limit) => checkExtra({ limit: at, limitText: "under ₹50k", price, extra });

describe("the extra price for a change", () => {
  it("goes into the message the client is asked to confirm", () => {
    const diff = compare("Please also add a gallery.");
    const text = changeOrderText(base, diff, { price: "₹8,000", time: "3 days" });
    expect(text).toContain("ADDED\n1. Features · gallery");
    expect(text.split("\n").slice(-4)).toEqual(["Extra price for these changes: ₹8,000", "Extra time: 3 days", "",
      "These changes aren't part of the agreed scope yet. Please confirm the numbered lines and the extra price and time before I start on them."]);
    expect(changeOrderText(base, diff, { price: "₹8,000", time: "" })).toMatch(/₹8,000\n\nThese .* the extra price before I start on them\.$/);
    expect(changeOrderText(base, diff, { price: "", time: "3 days" })).toMatch(/3 days\n\nThese .* the extra time before I start on them\.$/);
  });
  it("leaves the message as it was when no price is given, or nothing changed", () => {
    const diff = compare("Please also add a gallery.");
    expect(changeOrderText(base, diff, { price: "", time: "" })).toBe(changeOrderText(base, diff));
    expect(changeOrderText(base, diff)).toMatch(/I'll tell you if the price or date changes\.$/);
    const open = compare("Maybe a blog later.");
    expect(changeOrderText(base, open, { price: "₹8,000", time: "" })).toBe(changeOrderText(base, open));
  });
  it.each([
    ["45000", "8k", true, "Your new total is ₹53,000. It breaks the client’s limit (under ₹50k). Agree a new one before you start."],
    ["42,000", "₹8,000", true, "Your new total is ₹50,000. It breaks the client’s limit (under ₹50k). Agree a new one before you start."],
    ["41,999.50", "8000", false, "Your new total is ₹49,999.5. It fits the client’s limit (under ₹50k)."],
    ["", "8000", false, "Enter your price under “Safe to quote?” to check the new total against the client’s limit (under ₹50k)."],
    ["45000", "", false, "Optional. The client then agrees to the work and its price together."],
    ["45000", "free", true, "Enter one positive amount, such as 8000 or 8k."],
    ["45000", "-8000", true, "Enter one positive amount, such as 8000 or 8k."],
    ["45000", "0", true, "Enter one positive amount, such as 8000 or 8k."],
    ["45000", "$100", true, "Use the client’s currency. No conversion is applied."],
    ["cheap", "8000", true, "Your price under “Safe to quote?” can’t be added to this. Check both amounts."],
  ])("checks %s plus %s", (price, extra, problem, text) => {
    expect(check(price, extra)).toEqual({ problem, text });
  });
  it("asks first above a budget the client never called a limit, and says when there is nothing to check", () => {
    const budget = limitOf(localAnalysis("Need a website. Budget is ₹50k.").items);
    expect(check("45000", "8k", budget)).toEqual({ problem: true, text: "Your new total is ₹53,000. It is above the client’s budget (under ₹50k). Agree a new one before you start." });
    expect(check("", "8k", null)).toEqual({ problem: false, text: "The client gave no single limit to check this against." });
  });
  it("uses a limit the later message changed", () => {
    const next = nextVersion(base, compare("Please also add a gallery. Budget is now under ₹60k."));
    expect(limitOf(next.items.map((i) => ({ ...i, status: "Confirmed" }) as ReviewItem))).toMatchObject({ cents: 6_000_000, edge: "below" });
  });
  it("adds amounts written differently, and only in one currency", () => {
    expect(addPrices("45k", "8,000")).toBe("53,000");
    expect(addPrices("₹1.5 lakh", "25000")).toBe("₹1,75,000");
    expect(addPrices("₹45,000", "$100")).toBeNull();
    expect(priceLabel("8k", "₹")).toBe("₹8,000");
    expect(priceLabel("8k")).toBe("8,000");
    expect(priceLabel("a bit")).toBeNull();
  });
  it("stays with the version it was agreed for, through later versions and a refresh", () => {
    const v2 = nextVersion(base, compare("Please also add a gallery."), new Date(), { price: "₹8,000", time: "3 days" });
    expect(v2.extras).toEqual([{ version: 2, price: "₹8,000", time: "3 days" }]);
    const v3 = nextVersion(v2, compare("Drop the login.", v2));
    expect(v3.extras).toEqual(v2.extras);
    expect(nextVersion(v3, compare("Please also add a blog.", v3), new Date(), { price: "₹5,000", time: "" }).extras).toEqual([
      ...v2.extras!, { version: 4, price: "₹5,000", time: "" }]);
    expect(nextVersion(base, compare("Drop the login."))).not.toHaveProperty("extras");
    expect(StoredDraft.shape.baseline.parse(JSON.parse(JSON.stringify(v3)))).toEqual(v3);
    // Drafts saved by an earlier release have no extras.
    expect(StoredDraft.shape.baseline.parse(JSON.parse(JSON.stringify(base)))).toEqual(base);
  });
});
