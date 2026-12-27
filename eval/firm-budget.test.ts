import { describe, expect, it } from "vitest";
import { localAnalysis } from "@/lib/local";
import { buildAnalysis, prepare } from "@/lib/pipeline";
import { budgetLimit, checkPrice } from "@/lib/quote";
import type { Proposal } from "@/lib/schema";

const said = (field: Proposal["field"], value: string, quote = value, more: Partial<Proposal> = {}): Proposal =>
  ({ field, value, quote, polarity: "include", proposedStatus: "Confirmed", qualifier: "none", supersedes: [], note: "", ...more });
const live = (text: string, ...p: Proposal[]) => buildAnalysis(prepare(text), [said("deliverable", "website"), ...p], { kind: "live", model: "synthetic-fixture" }).items;
const CLINIC = "Need a website. We can stretch to 60k but not a rupee more. Has to be live before 1 Feb because of our opening.";

describe("Words that make a budget a limit", () => {
  it.each([
    "We can stretch to 60k but not a rupee more.", "We have 60k, not one paisa extra.", "Budget 60k and not a penny more.",
    "Budget is 60k. That's our limit.", "Budget 60k, that is the absolute maximum.", "I can pay 60k. I can't go higher.",
    "Budget 60k, we cannot spend more.", "Budget 60k, nothing more.", "Budget 60k, ek rupaya bhi zyada nahi.",
  ])("%s", (words) => {
    const budget = localAnalysis(`Need a website. ${words}`).items.find((i) => i.field === "budget")!;
    expect(budget).toMatchObject({ value: "60k", qualifier: "at_most", status: "Confirmed" });
    const limit = budgetLimit([budget])!;
    expect([checkPrice(limit, "60000").fits, checkPrice(limit, "60001").fits]).toEqual([true, false]);
  });

  it.each([["60k", "none"], ["We can stretch to 60k", "at_most"], ["We can stretch to 60k but not a rupee more", "at_most"]] as const)("reads them however the AI quotes the amount: %s", (quote, qualifier) => {
    expect(live(CLINIC, said("budget", "60k", quote, { qualifier })).find((i) => i.field === "budget")).toMatchObject({ qualifier: "at_most", status: "Confirmed" });
  });

  it.each([
    "Budget 60k. No more than 5 pages.", "Budget 60k. We can't do more pages now.", "Budget 60k. We can't go higher than 5 pages.", "Budget 60k. That's our final offer, reply soon.", "Budget 60k. No more calls please.",
  ])("doesn't make one up: %s", (words) => {
    expect(localAnalysis(`Need a website. ${words}`).items.find((i) => i.field === "budget")).toMatchObject({ value: "60k", qualifier: "none" });
  });

  it("still notices a real difference in currency", () => {
    expect(live("Need a website. Budget 500 dollars, not a rupee more.", said("budget", "500 rupees", "500 dollars, not a rupee more")).find((i) => i.field === "budget")?.status).toBe("Unclear");
  });

  it("keeps “before” with a date in a longer quote", () => {
    expect(live(CLINIC, said("deadline", "1 Feb", "Has to be live before 1 Feb because of our opening")).find((i) => i.field === "deadline")).toMatchObject({ value: "before 1 Feb", status: "Confirmed" });
  });
});
