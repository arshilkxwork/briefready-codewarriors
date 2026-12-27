import { describe, expect, it } from "vitest";
import { localAnalysis } from "@/lib/local";
import { buildAnalysis, prepare } from "@/lib/pipeline";
import { budgetLimit, checkPrice } from "@/lib/quote";
import type { Proposal } from "@/lib/schema";

const said = (field: Proposal["field"], value: string, quote = value, more: Partial<Proposal> = {}): Proposal =>
  ({ field, value, quote, polarity: "include", proposedStatus: "Confirmed", qualifier: "none", supersedes: [], note: "", ...more });
const live = (text: string, client: string | null, ...list: Proposal[]) =>
  buildAnalysis(prepare(text, client), [said("deliverable", "website"), ...list], { kind: "live", model: "synthetic-fixture" });
const budgets = (a: ReturnType<typeof live>) => a.items.filter((i) => i.field === "budget");
const fits = (a: ReturnType<typeof live>, text: string) => { const limit = budgetLimit(a.items); return limit && checkPrice(limit, text).fits; };
const local = (text: string) => budgets(localAnalysis(`Need a website. ${text}.`))[0];

describe("a target and a higher limit", () => {
  const GYM = "Want a gym website. Budget around 60k, can't cross 70k. Go live by 20 January.";
  const aim = said("budget", "60k", "Budget around 60k", { qualifier: "approximate" });
  const limit = said("budget", "70k", "can't cross 70k", { qualifier: "at_most" });
  it.each([
    ["two budgets", [aim, limit]], ["the limit first", [limit, aim]], ["two bare amounts", [said("budget", "60k"), said("budget", "70k")]],
    ["the limit replacing the target", [{ ...limit, supersedes: [{ value: "60k", quote: "Budget around 60k" }] }]],
    ["one range", [said("budget", "60k-70k", "Budget around 60k, can't cross 70k", { qualifier: "approximate" })]],
  ] as const)("uses the limit when the AI returns %s", (_, list) => {
    const a = live(GYM, null, ...(list as readonly Proposal[]));
    expect(budgets(a)).toHaveLength(1);
    expect(budgets(a)[0]).toMatchObject({ value: "70k", status: "Confirmed", qualifier: "at_most" });
    expect(budgets(a)[0].reason).toMatch(/aiming for “(?:Budget around )?60k”/);
    expect([fits(a, "68k"), fits(a, "72k")]).toEqual([true, false]);
  });
  it("keeps the AI's doubt about either amount", () => {
    expect(budgets(live(GYM, null, aim, { ...limit, proposedStatus: "Unclear" }))[0].status).toBe("Unclear");
    expect(budgets(live(GYM, null, { ...aim, proposedStatus: "Unclear" }, limit))[0].status).toBe("Unclear");
  });
  it.each(["Budget 60k, max 70k", "Max 70k, ideally around 60k", "Budget lagbhag 60k, 70k se zyada nahi ja sakte", "50-60k, 70k max",
    "Budget around 60k for the website, can't cross 70k", "Budget 60k. We can't go above 70k in total"])("reads %s", (text) => {
    expect(local(text)).toMatchObject({ value: "70k", status: "Confirmed", qualifier: "at_most" });
  });
  it.each(["Around 70k, max 60k", "Max 70k. Budget is 60k", "60k for the website, app max 70k", "60k for the website, max 70k for the app", "Budget $60k, max ₹70k",
    "Around 60k + GST, max 70k", "At least 60k, max 70k", "Budget maybe 60k, max 70k", "logo 10k, max 70k", "40k advance, max 70k"])("still asks about %s", (text) => {
    expect(local(text).status).toBe("Unclear");
  });
  it("doesn't use a limit on the app for the whole job", () => {
    const text = "Need a website and app. 60k for the website, app max 70k.";
    for (const list of [[said("budget", "60k", "60k for the website"), said("budget", "70k", "app max 70k")], [said("budget", "70k", "max 70k", { supersedes: [{ value: "60k", quote: "60k" }] })]]) {
      expect(budgets(live(text, null, ...list))[0].status).toBe("Unclear");
    }
  });
});

describe("an answer to your price", () => {
  const FIRM = "Asha: we need a website for our law firm\nYou: 55k, 3 weeks\nAsha: ok with 3 weeks, but 45k max";
  const answer = said("budget", "45k", "45k max", { qualifier: "at_most", supersedes: [{ value: "55k", quote: "55k" }] });
  it.each([["alone", [answer]], ["beside your price", [said("budget", "55k"), answer]]] as const)("stands when the AI says it replaces yours, %s", (_, list) => {
    const a = live(FIRM, "Asha", ...list);
    expect(budgets(a)).toHaveLength(1);
    expect(budgets(a)[0]).toMatchObject({ value: "45k", status: "Confirmed", qualifier: "at_most", history: [] });
    expect(a.dropped.filter((d) => d.field === "budget")).toMatchObject([{ value: "55k", reason: "The client answered this price with “45k”." }]);
    expect(fits(a, "50k")).toBe(false);
  });
  it("still asks when the client changes their own amount", () => {
    const text = "Asha: need a website\nAsha: budget 55k\nYou: ok\nAsha: 45k max";
    expect(budgets(live(text, "Asha", said("budget", "45k", "45k max", { supersedes: [{ value: "55k", quote: "budget 55k" }] })))[0].status).toBe("Unclear");
  });
  it("still asks when someone else named the other amount", () => {
    const text = "Asha: need a website\nRavi: budget 55k\nYou: ok\nAsha: 45k max";
    expect(budgets(live(text, "Asha", said("budget", "55k"), said("budget", "45k")))[0].status).toBe("Unclear");
  });
});
