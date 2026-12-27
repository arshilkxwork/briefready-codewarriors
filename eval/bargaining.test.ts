import { describe, expect, it } from "vitest";
import { conditionalAmounts } from "@/lib/conditional";
import { localAnalysis } from "@/lib/local";
import { mayHaveMissed } from "@/lib/missed";
import { buildAnalysis, prepare } from "@/lib/pipeline";
import { budgetLimit, checkPrice, statedBudget } from "@/lib/quote";
import type { Proposal } from "@/lib/schema";

const said = (field: Proposal["field"], value: string, quote = value, more: Partial<Proposal> = {}): Proposal =>
  ({ field, value, quote, polarity: "include", proposedStatus: "Confirmed", qualifier: "none", supersedes: [], note: "", ...more });
const live = (text: string, client: string | null, ...list: Proposal[]) => buildAnalysis(prepare(text, client), list, { kind: "live", model: "synthetic-fixture" });
const budgets = (a: ReturnType<typeof live>) => a.items.filter((i) => i.field === "budget");
const price = (a: ReturnType<typeof live>, text: string) => { const limit = budgetLimit(a.items) ?? statedBudget(a.items); return limit && checkPrice(limit, text); };

describe("a higher budget with a condition", () => {
  const SALON = "hey need an app for my salon chain. can spend 2.5L, 3L if its really good. want to launch on womens day";
  const app = said("deliverable", "app");
  it.each([
    ["one range", [said("budget", "2.5L-3L", "2.5L, 3L if its really good", { qualifier: "approximate" })]],
    ["two amounts", [said("budget", "2.5L"), said("budget", "3L", "3L if its really good")]],
    ["the lower amount", [said("budget", "2.5L")]],
  ] as const)("keeps the lower amount when the AI returns %s", (_, list) => {
    const a = live(SALON, null, app, ...list);
    expect(budgets(a)).toHaveLength(1);
    expect(budgets(a)[0]).toMatchObject({ value: "2.5L", status: "Confirmed", qualifier: "none", reason: "Confirmed: “3L” only “if its really good”" });
    expect(price(a, "2.8L")).toMatchObject({ fits: null, over: true });
    expect(price(a, "2.5L")?.fits).toBe(true);
  });
  it("never confirms the higher amount on its own", () => {
    const a = live(SALON, null, app, said("budget", "3L"));
    expect(budgets(a)[0]).toMatchObject({ value: "3L", status: "Unclear" });
    expect(price(a, "2.8L")).toBeNull();
  });
  it("doesn't raise a budget the AI was unsure about", () => {
    expect(budgets(live(SALON, null, app, said("budget", "2.5L-3L", "2.5L, 3L if its really good", { proposedStatus: "Unclear" })))[0].status).toBe("Unclear");
  });
  it("counts a later amount without the condition", () => {
    const text = "Need an app. Budget 40k, 50k if you finish by March.\nOk, 50k final.";
    expect(budgets(live(text, null, app, said("budget", "50k", "50k final")))[0]).toMatchObject({ value: "50k", status: "Confirmed", qualifier: "at_most" });
  });
  it.each([
    ["40k, can stretch to 50k if the design is great", "40k", "50k"], ["40k but 50k if you finish by March", "40k", "50k"],
    ["25 hazaar, agar kaam accha hua to 30 hazaar", "25 hazaar", "30 hazaar"], ["40k, if you finish early we can do 50k", "40k", "50k"],
    ["₹40,000, max ₹50,000 if needed", "₹40,000", "₹50,000"],
  ])("reads %s", (text, low, high) => {
    expect(conditionalAmounts(text).map((c) => [c.low.text, c.high.text])).toEqual([[low, high]]);
  });
  it.each(["40k to 50k if possible", "40-50k if you can", "between 40k and 50k if possible", "website 40k, app 60k if possible", "40k, 5000 extra if early",
    "30k now, 40k when launched", "5 pages, 7 if needed", "40k if simple, 50k if complex", "50k if you finish by March", "Budget 40k. 50k if it goes well"])("leaves %s alone", (text) => {
    expect(conditionalAmounts(text)).toEqual([]);
  });
});

describe("an amount the client calls final", () => {
  const budget = (text: string) => budgets(live(`Need a menu redesign. ${text}`, null, said("deliverable", "menu redesign"), said("budget", "10k")))[0];
  it.each(["10k final", "10k is final", "10k is our final budget", "10k final hai", "10k, final", "10k final and need it by Friday"])("is a limit: %s", (text) => {
    expect(budget(text)).toMatchObject({ status: "Confirmed", qualifier: "at_most" });
  });
  it.each(["10k final?", "10k final payment on delivery", "Budget 10k. Final design by March", "20k advance, 10k final"])("isn't a limit: %s", (text) => {
    expect(budget(text).qualifier).not.toBe("at_most");
  });
});

describe("agreeing to one part of an offer", () => {
  const chat = (reply: string) => `Neha: Need menu redesign for our cafe\nYou: 12k for both, 2 revisions\nNeha: ${reply}\nNeha: need by Friday`;
  const revisions = (reply: string, more: Partial<Proposal> = {}) =>
    live(chat(reply), "Neha", said("deliverable", "menu redesign"), said("definitionOfDone", "2 revisions", "2 revisions", more)).items.find((i) => i.value === "2 revisions");
  it.each(["10k final. ok with 2 revisions", "10k final, ok with 2 revisions", "10k final and ok with 2 revisions", "ok with 2 revisions", "2 revisions is ok. 10k final", "we're fine with 2 revisions", "ok with 2 revisions, 50% payment upfront"])("counts: %s", (reply) => {
    expect(revisions(reply)?.status).toBe("Confirmed");
  });
  it.each(["ok with 2 revisions?", "ok with 2 revisions if you do it for 8k", "ok with 2 revisions, but let me ask my partner", "ok with 2 revisions. actually make it 3",
    "not ok with 2 revisions", "10k final. maybe ok with 2 revisions", "ok with 2 revisions. dekhte hai", "ok with 2 revisions, can't do 12k", "10k final"])("doesn't count: %s", (reply) => {
    expect(revisions(reply)?.status).toBe("Unclear");
  });
  it("keeps the AI's doubt", () => {
    expect(revisions("ok with 2 revisions", { proposedStatus: "Unclear" })?.status).toBe("Unclear");
  });
  it("drops your price once the client answers with theirs", () => {
    const text = chat("10k final. ok with 2 revisions");
    for (const a of [localAnalysis(text, "Neha"), live(text, "Neha", said("deliverable", "menu redesign"), said("budget", "12k"), said("budget", "10k"))]) {
      expect(budgets(a)).toHaveLength(1);
      expect(budgets(a)[0]).toMatchObject({ value: "10k", status: "Confirmed", qualifier: "at_most" });
      expect(price(a, "12k")?.fits).toBe(false);
    }
  });
  it("keeps your price open when you reply with a new one", () => {
    const text = "Neha: Need a menu redesign\nNeha: budget 10k\nYou: 12k";
    expect(budgets(live(text, "Neha", said("deliverable", "menu redesign"), said("budget", "10k"), said("budget", "12k"))).every((i) => i.status === "Unclear")).toBe(true);
  });
  it("doesn't list agreed revisions as missed", () => {
    const text = chat("10k final. ok with 2 revisions");
    const a = live(text, "Neha", said("deliverable", "menu redesign"), said("definitionOfDone", "2 revisions"), said("budget", "10k"), said("deadline", "Friday"));
    expect(mayHaveMissed(text, a)).toEqual([]);
  });
});
