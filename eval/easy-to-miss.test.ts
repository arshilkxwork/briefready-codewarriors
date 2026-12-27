import { describe, expect, it } from "vitest";
import { paymentTerms } from "@/lib/costly";
import { localAnalysis } from "@/lib/local";
import { buildAnalysis, prepare } from "@/lib/pipeline";
import { addSkipped } from "@/lib/skipped";
import type { Proposal } from "@/lib/schema";

const said = (field: Proposal["field"], value: string, quote = value, more: Partial<Proposal> = {}): Proposal =>
  ({ field, value, quote, polarity: "include", proposedStatus: "Confirmed", qualifier: "none", supersedes: [], note: "", ...more });
function live(text: string, ...list: Proposal[]) {
  const prep = prepare(text);
  return addSkipped(prep, buildAnalysis(prep, list, { kind: "live", model: "synthetic-fixture" }));
}
const short = (items: { status: string; field: string; value: string }[]) => items.map((i) => `${i.status} ${i.field} ${i.value}`);
const CLINIC = "Need a site where patients can book appointments, plus a page for each of our 4 doctors. Hindi and English both. No online payment for now.";

describe("languages and a page for each", () => {
  it("reads them without the AI", () => {
    expect(short(localAnalysis(CLINIC).items)).toEqual(["Confirmed deliverable site", "Confirmed feature page for each of our 4 doctors", "Confirmed feature Hindi and English", "Confirmed feature online payment"]);
  });
  it.each([
    ["Need a website in Hindi and English.", "Hindi and English"], ["Website chahiye, hindi aur english dono mein.", "hindi aur english"],
    ["Need a bilingual website.", "bilingual"], ["Need a website in Hindi, Marathi and English.", "Hindi, Marathi and English"],
    ["Need a website with a page per service.", "page per service"], ["Need a website, separate page for each branch.", "separate page for each branch"],
    ["Website chahiye. Har course ka alag page.", "Har course ka alag page"],
    ["Need a website with one page for each product.", "page for each product"],
  ])("%s", (text, value) => {
    const { items } = localAnalysis(text);
    expect(items.find((i) => i.field === "feature")).toMatchObject({ value, status: "Confirmed" });
    expect(items.some((i) => i.field === "pages")).toBe(false);
  });
  it.each([
    "Need a website. I speak Hindi and English.", "Need a website. You can call me in Hindi or English.", "Need a website. We can talk in Hindi and English.",
    "Need a website for my English classes.", "Need a website with 5 pages.", "Need a website. I can pay 500 per page per month.",
  ])("doesn't invent one: %s", (text) => {
    expect(localAnalysis(text).items.filter((i) => i.field === "feature")).toEqual([]);
  });
  it.each(["No Hindi and English versions please, only Hindi.", "Maybe Hindi and English later."])("keeps a no or a maybe: %s", (words) => {
    const item = localAnalysis(`Need a website. ${words}`).items.find((i) => i.field === "feature");
    expect(item?.status === "Confirmed" && item.polarity === "include").toBe(false);
  });

  it("asks about them when the AI leaves them out", () => {
    const r = live(CLINIC, said("deliverable", "site"));
    expect(short(r.items)).toEqual(["Confirmed deliverable site", "Unclear feature page for each of our 4 doctors", "Unclear feature Hindi and English"]);
    for (const i of r.items.slice(1)) {
      expect(i.reason).toMatch(/^Unclear: .*the AI left this out, so our rules added it$/);
      expect(CLINIC.slice(i.sourceStart, i.sourceEnd)).toBe(i.quote);
      expect(r.questions.some((q) => q.itemId === i.id)).toBe(true);
    }
  });
  it("leaves the AI's own items alone", () => {
    const list = [said("deliverable", "site"), said("feature", "doctor pages", "a page for each of our 4 doctors"), said("feature", "Hindi and English", "Hindi and English both")];
    expect(short(live(CLINIC, ...list).items)).toEqual(["Confirmed deliverable site", "Confirmed feature doctor pages", "Confirmed feature Hindi and English"]);
  });
  it("never takes 4 doctors for a 4-page site", () => {
    const r = live(CLINIC, said("deliverable", "site"), said("pages", "4", "a page for each of our 4 doctors"));
    const each = r.items.find((i) => i.field === "feature");
    expect(each).toMatchObject({ value: "page for each of our 4 doctors", status: "Confirmed" });
    expect(each?.reason).not.toContain("the price covers");
    expect(r.items.find((i) => i.field === "pages")).toMatchObject({ status: "Unclear" });
    expect(r.missingFields).toContain("pages");
    const five = "Need a website, 5 pages with a page for each service.";
    expect(live(five, said("deliverable", "website"), said("pages", "5", "5 pages with a page for each service")).items.find((i) => i.field === "pages")).toMatchObject({ status: "Confirmed" });
  });
  it("keeps the AI's doubt about the doctor pages", () => {
    const r = live(CLINIC, said("deliverable", "site"), said("pages", "4", "a page for each of our 4 doctors", { proposedStatus: "Unclear" }));
    expect(short(r.items)).toContain("Unclear feature page for each of our 4 doctors");
  });
  it.each(["bilingual", "Bilingual website", "multilingual support", "both languages"])("keeps the client's words when the AI says %s", (value) => {
    const r = live(CLINIC, said("deliverable", "site"), said("feature", value, "Hindi and English both"));
    expect(short(r.items)).toContain("Confirmed feature Hindi and English");
    expect(r.dropped).toEqual([]);
  });
  it("still drops languages the client didn't name", () => {
    expect(live("Need a website with a blog.", said("deliverable", "website"), said("feature", "bilingual", "blog")).dropped).toHaveLength(1);
  });
  it.each([
    ["before 1 Feb", "below"], ["before 1 Feb", "at_most"], ["by 1 Feb", "at_most"], ["1 Feb tak", "at_most"],
  ] as const)("keeps “%s” when the AI calls it %s", (when, qualifier) => {
    expect(live(`Need a website live ${when}.`, said("deliverable", "website"), said("deadline", "1 Feb", when, { qualifier })).items.find((i) => i.field === "deadline")).toMatchObject({ status: "Confirmed" });
  });
  it("still doubts a limit the client never wrote", () => {
    expect(live("Need a website. Launch is 1 Feb.", said("deliverable", "website"), said("deadline", "1 Feb", "Launch is 1 Feb", { qualifier: "below" })).items.find((i) => i.field === "deadline")).toMatchObject({ status: "Unclear" });
  });
  it("leaves the builder's words out", () => {
    const chat = "Riya: Need a website\nYou: Hindi and English both?\nRiya: let me think";
    expect(live(chat, said("deliverable", "website")).items.map((i) => i.value)).toEqual(["website"]);
  });
});

describe("how the client wants to pay", () => {
  it.each([
    ["Logo please. I'll pay 8k, half upfront. Need source files.", ["half upfront"]],
    ["Need a website. 50% advance, rest on delivery.", ["50% advance", "rest on delivery"]],
    ["Need a website. Payment after delivery only.", ["Payment after delivery only"]],
    ["Website chahiye. Aadha advance, baaki baad mein.", ["Aadha advance", "baaki baad mein"]],
    ["Need a website. We pay in 3 instalments.", ["We pay in 3 instalments"]],
    ["Need a website. No advance.", ["No advance"]],
  ])("%s", (text, terms) => expect(paymentTerms(text)).toEqual(terms));
  it.each([
    "Need a booking site. Customers pay 20% advance.", "Need an app with an advance payment option.", "Add pay on delivery.", "Need a website. Book in advance.",
    "My last designer wanted 50% upfront.", "Need a website. 50% off now on all cakes.", "Need a website in 3 weeks.",
  ])("says nothing for: %s", (text) => expect(paymentTerms(text)).toEqual([]));
  it("reads only the client in a chat", () => {
    const chat = "Riya: Need a website\nYou: 50% advance please\nRiya: I can do 30% upfront";
    expect(paymentTerms(chat, "Riya")).toEqual(["I can do 30% upfront"]);
  });
});
