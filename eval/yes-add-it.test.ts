import { describe, expect, it } from "vitest";
import { localAnalysis } from "@/lib/local";
import { mayHaveMissed } from "@/lib/missed";
import { buildAnalysis, prepare } from "@/lib/pipeline";
import type { Proposal } from "@/lib/schema";

const said = (field: Proposal["field"], value: string, quote = value, more: Partial<Proposal> = {}): Proposal =>
  ({ field, value, quote, polarity: "include", proposedStatus: "Confirmed", qualifier: "none", supersedes: [], note: "", ...more });
const live = (text: string, client: string | null, ...list: Proposal[]) => buildAnalysis(prepare(text, client), list, { kind: "live", model: "synthetic-fixture" });
const chat = (offer: string, reply: string) => `Karan: need landing page\nYou: ${offer}\nKaran: ${reply}`;
const answer = (offer: string, reply: string) => localAnalysis(chat(offer, reply), "Karan").items.find((i) => i.field === "feature");

describe("a yes that says what to do", () => {
  it.each(["yes add it", "ok add it", "yes please add it too", "haan daal do", "sure, include that", "yes we want it", "yes definitely", "haan chahiye", "ok add it please"])("%s", (reply) => {
    expect(answer("Online booking too?", reply)).toMatchObject({ value: "Online booking", status: "Confirmed", polarity: "include" });
  });
  it.each(["yes add it later", "yes add it if it's cheap", "yes add it but not now", "ok do that in phase 2", "yes don't add it", "yes, maybe add it"])("isn't a plain yes: %s", (reply) => {
    expect(answer("Online booking too?", reply)?.status).toBe("Unclear");
  });
  it.each(["yes add it", "ok keep it", "haan chahiye", "yes we want it", "haan daal do"])("never drops the gallery when the client says %s", (reply) => {
    for (const offer of ["Should I skip the gallery?", "No gallery, right?"]) expect(answer(offer, reply)?.status).toBe("Unclear");
  });
  it("counts for a feature only the AI knows, and keeps the AI's doubt", () => {
    const text = chat("Sure. Virtual tour too?", "yes add it");
    const tour = (more = {}) => live(text, "Karan", said("deliverable", "landing page"), said("feature", "virtual tour", "Virtual tour", more)).items[1];
    expect(tour()).toMatchObject({ status: "Confirmed", reason: "Confirmed: suggested by You; the client replied “yes add it”" });
    expect(tour({ proposedStatus: "Unclear", qualifier: "question" }).status).toBe("Unclear");
  });
});

describe("the rest of a sentence the brief only partly covers", () => {
  const list = (text: string, ...items: Proposal[]) => mayHaveMissed(text, live(text, null, ...items));
  it("lists the receipt beside the donation page", () => {
    expect(list("Humare NGO ke liye website banani hai. Donation page zaroori hai, 80G receipt automatic milni chahiye.", said("deliverable", "website"), said("feature", "donation page", "Donation page"))).toEqual(["80G receipt automatic milni chahiye"]);
  });
  it.each([
    "Need a website. Need a website!", "App nahi chal raha, naya app chahiye.", "Need a website. We had asked for login and a blog, please add both.",
    "Need a website. I had asked for a blog and login, but not needed now.", "Need a website with a blog, it should be fast.",
  ])("adds nothing for: %s", (text) => {
    expect(mayHaveMissed(text, localAnalysis(text))).toEqual([]);
  });
  it("leaves the speaker's name out", () => {
    const text = "Priya: Need a website.\nPriya: Cake customiser is a must.";
    expect(mayHaveMissed(text, localAnalysis(text, "Priya"))).toEqual(["Cake customiser is a must"]);
  });
});
