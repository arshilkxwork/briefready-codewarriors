import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import type { AnalyzeResponse } from "@/lib/contracts";
import { localAnalysis } from "@/lib/local";
import { mayHaveMissed } from "@/lib/missed";
import { buildAnalysis, prepare } from "@/lib/pipeline";
import type { Proposal } from "@/lib/schema";
import { addSkipped } from "@/lib/skipped";

const said = (field: Proposal["field"], value: string, quote = value, more: Partial<Proposal> = {}): Proposal =>
  ({ field, value, quote, polarity: "include", proposedStatus: "Confirmed", qualifier: "none", supersedes: [], note: "", ...more });
function live(text: string, client: string | null, list: Proposal[]): AnalyzeResponse {
  const prep = prepare(text, client);
  return addSkipped(prep, buildAnalysis(prep, list, { kind: "live", model: "synthetic-fixture" }));
}
const missed = (text: string, list: Proposal[], client: string | null = null) => mayHaveMissed(text, live(text, client, list));
const local = (text: string) => mayHaveMissed(text, localAnalysis(text));

describe("what the live AI skipped", () => {
  it("lists a page and a product count without a verb", () => {
    expect(missed("Need an online store on Shopify for handmade bags, about 40 products. Cash on delivery and UPI both. Actually skip UPI for now. Free returns page. Budget 70-80k, 40% advance.", [
      said("deliverable", "online store"), said("platform", "Shopify"), said("feature", "cash on delivery", "Cash on delivery"), said("feature", "UPI", "skip UPI", { polarity: "exclude" }), said("budget", "70-80k"),
    ])).toEqual(["about 40 products", "Free returns page"]);
  });
  it("lists options, rounds and files, but not payment terms or someone else's price", () => {
    expect(missed("Logo and packaging for my candle brand. 3 options, 2 rounds of changes max. I'll pay 8k, half upfront. Last designer took 15k!! Need source files.", [
      said("deliverable", "logo", "Logo"), said("deliverable", "packaging"), said("budget", "8k"),
    ])).toEqual(["3 options", "2 rounds of changes max", "Need source files"]);
  });
  it("lists the builder's idea that the client put off", () => {
    expect(missed("Riya: Restaurant ke liye website chahiye, menu aur table booking\nYou: Online ordering bhi chahiye?\nRiya: abhi nahi, baad mein dekhenge\nRiya: 25k se zyada nahi", [
      said("deliverable", "website"), said("feature", "menu"), said("feature", "table booking"), said("budget", "25k", "25k se zyada nahi", { qualifier: "at_most" }),
    ], "Riya")).toEqual(["Online ordering"]);
  });
  it("says “no” when the skipped item was refused", () => {
    expect(missed("Need a website. No login.", [said("deliverable", "website")])).toEqual(["no login"]);
  });
  it("lists a skipped budget or date once", () => {
    expect(missed("Need a website. Budget 40k. Ready by 5 March.", [said("deliverable", "website")])).toEqual(["40k", "5 March"]);
  });
});

it.each([
  "Need a website with a booking form.", "Need a website, 50k including hosting.", "Need a website. I can pay 500 per page per month.",
  "Need a website. We have 40 products already.", "Need a website. See our Facebook page.", "Need a website. My last site had a returns page.",
  "Need a website. 50% advance, rest on delivery.", "Hello, we run a dental clinic. Need a website.",
])("adds nothing for: %s", (text) => {
  expect(local(text)).toEqual([]);
});
it("leaves out another business's app and one name for the same site", () => {
  expect(missed("The gym across the road has a member app. We only want a website.", [said("deliverable", "website")])).toEqual([]);
  expect(missed("I need a portfolio site.", [said("deliverable", "website", "site")])).toEqual([]);
});
it("doesn't quote the builder as the client", () => {
  expect(missed("Riya: Need a website\nYou: I can add 3 sections and a returns page", [said("deliverable", "website")], "Riya")).toEqual([]);
});

describe("on the hand-labelled messages", () => {
  type Gold = { field: Proposal["field"]; value: string; quote: string; qualifier: Proposal["qualifier"]; polarity: Proposal["polarity"]; status: Proposal["proposedStatus"] };
  const { requests } = JSON.parse(readFileSync("eval/synthetic.json", "utf8")) as { requests: { text: string; clientName: string | null; gold: Gold[] }[] };
  const props = (gold: Gold[]) => gold.map((g) => said(g.field, g.value, g.quote, { qualifier: g.qualifier, polarity: g.polarity, proposedStatus: g.status }));
  it("lists nothing when no item was skipped", () => {
    expect(requests.flatMap((r) => missed(r.text, props(r.gold), r.clientName))).toEqual([]);
  });
  it("lists most items when one is skipped", () => {
    let caught = 0, skipped = 0;
    for (const r of requests) for (const g of r.gold) {
      if (g.field === "style" || g.field === "deliverable") continue;
      const result = live(r.text, r.clientName, props(r.gold.filter((x) => x !== g)));
      if (result.items.some((i) => i.field === g.field && i.quote.includes(g.quote))) continue;
      skipped++;
      const [quote, list] = [g.quote.toLowerCase(), mayHaveMissed(r.text, result).map((s) => s.toLowerCase().replace(/^no /, ""))];
      if (list.some((s) => s.includes(quote) || quote.includes(s))) caught++;
    }
    expect(skipped).toBeGreaterThan(40);
    expect(caught / skipped).toBeGreaterThan(0.85);
  });
});
