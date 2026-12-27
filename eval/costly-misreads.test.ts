import { describe, expect, it } from "vitest";
import { blockedPromises } from "../lib/blocked";
import { compareScope, laterMessage, saveVersion } from "../lib/changes";
import { costlyTerms, isServiceTerm } from "../lib/costly";
import { localAnalysis } from "../lib/local";
import { buildAnalysis, prepare } from "../lib/pipeline";
import { budgetLimit, comparePrice, quoteVerdict } from "../lib/quote";
import type { Proposal } from "../lib/schema";
import { buildBrief, TBC } from "../lib/templates";

const said = (field: Proposal["field"], value: string, quote = value, more: Partial<Proposal> = {}): Proposal =>
  ({ field, value, quote, polarity: "include", proposedStatus: "Confirmed", qualifier: "none", supersedes: [], note: "", ...more });
const live = (text: string, ...p: Proposal[]) =>
  buildAnalysis(prepare(text), [said("deliverable", "website"), ...p], { kind: "live", model: "synthetic-fixture" });
const short = (r: ReturnType<typeof localAnalysis>) =>
  r.items.map((i) => `${i.status === "Unclear" ? "? " : ""}${i.polarity === "exclude" ? "no " : ""}${i.value}`);
const local = (text: string) => short(localAnalysis(text));

describe("a budget with tax on top", () => {
  it.each([
    ["Need a website. We can do 50k + GST.", "50k + GST", "none"],
    ["Need a website. Budget 50k+ GST.", "50k + GST", "none"],
    ["Need a website. Budget 50k + 18% GST.", "50k + 18% GST", "none"],
    ["Need a website. Budget max ₹50,000 plus GST.", "₹50,000 plus GST", "at_most"],
    ["Need a website. Budget under 50k + GST.", "50k + GST", "below"],
    ["Need a website. Budget at least 50k + GST.", "50k + GST", "at_least"],
    ["Need a website. Budget 40-50k + GST.", "40-50k + GST", "approximate"],
    ["Need a website. Budget 50k+.", "50k", "at_least"],
    ["Need a website. Budget 50k + hosting.", "50k", "none"],
  ])("%s", (text, value, qualifier) => {
    const budget = localAnalysis(text).items.find((i) => i.field === "budget")!;
    expect(budget).toMatchObject({ value, qualifier, status: "Confirmed" });
    expect(text.slice(budget.sourceStart, budget.sourceEnd)).toBe(budget.quote);
  });
  it("keeps the tax when the AI leaves it out", () => {
    for (const quote of ["50k", "We can do 50k + GST"]) {
      const budget = live("Need a website. We can do 50k + GST.", said("budget", "50k", quote)).items.find((i) => i.field === "budget");
      expect(budget).toMatchObject({ value: "50k + GST", qualifier: "none", status: "Confirmed" });
    }
  });
  it("doesn't move the tax to another amount", () => {
    expect(local("Need a website. Budget 50k for design and 10k + GST for hosting.").join()).not.toContain("50k + GST");
  });
  it("checks the price before tax", () => {
    const limit = budgetLimit(localAnalysis("Need a website. Budget under ₹50k + 18% GST.").items)!;
    expect(limit).toMatchObject({ cents: 5_000_000, edge: "below", tax: "GST" });
    expect(comparePrice(limit, "49999")).toContain("fits");
    expect(comparePrice(limit, "50000")).toContain("breaks");
  });
});

describe("dropping something without saying “the”", () => {
  it.each([
    "Need a website with login. Actually scrap login, just a contact form.",
    "Need a website with login. Scrap login, just a contact form.",
    "Need a website with login. Ok so forget about login, just a contact form.",
    "Need a website with login. Actually drop login, just a contact form.",
    "Need a website with login, actually cancel login. Need a contact form.",
  ])("%s", (text) => {
    expect(local(text)).toEqual(["website", "no login", "contact form"]);
  });
  it("covers a second item, but not a new request", () => {
    expect(local("Need a website with login and blog. Actually scrap login and blog.")).toEqual(["website", "no login", "no blog"]);
    expect(local("Need a website with login. Scrap login and add gallery.")).toEqual(["website", "no login", "gallery"]);
    expect(local("Need a website with blog. Scrap blog comments.")).toEqual(["website", "blog", "no blog comments"]);
  });
  it.each([
    ["Need a website. Users can view and cancel orders.", ["website", "orders"]],
    ["Need an app.\nFeatures:\nCancel orders\nTrack orders", ["app", "orders"]],
    ["Need a website with login. Please don't scrap login.", ["website", "login"]],
    ["Need a website with login for a scrap dealer.", ["website", "login"]],
    ["Need a website with login. Please forget login issues.", ["website", "login"]],
    ["Need a website with login. Scrap login. Actually keep login.", ["website", "login"]],
    ["Need a website with login. No login. Actually add login.", ["website", "login"]],
  ])("doesn't drop it: %s", (text, want) => {
    expect(local(text)).toEqual(want);
  });
  it.each(["Should we scrap login?", "Maybe scrap login.", "My partner says scrap login.", "Scrap login if it costs extra."])("asks about it: %s", (end) => {
    expect(local(`Need a website with login. ${end}`)).toEqual(["website", "? login"]);
  });
  it("accepts the AI's exclusion, and never confirms only the first mention", () => {
    const text = "Need a website with login. Actually scrap login.";
    const r = live(text, said("feature", "login", "scrap login", { polarity: "exclude" }));
    expect(short(r)).toEqual(["website", "no login"]);
    expect(blockedPromises(r).blocked).toEqual([]);
    for (const quote of ["login", "Actually scrap login"]) expect(short(live(text, said("feature", "login", quote)))).toEqual(["website", "? login"]);
  });
  // gpt-oss-20b returned this on 27 December 2026: a bare "login" for the exclusion.
  it("finds the dropped mention when the AI quotes only the name", () => {
    const text = "Need a website with login. Actually scrap login, just a contact form. We can do 50k + GST.";
    const r = live(text, said("feature", "login", "login", { polarity: "exclude" }), said("feature", "contact form"), said("budget", "50k + GST"));
    expect(short(r)).toEqual(["website", "no login", "contact form", "50k + GST"]);
    expect(r.items[1]).toMatchObject({ status: "Confirmed", sourceStart: text.lastIndexOf("login") });
    expect(blockedPromises(r).blocked).toEqual([]);
    const kept = live("Need a website with login. Users can cancel login sessions.", said("feature", "login", "login", { polarity: "exclude" }));
    expect(short(kept)).toEqual(["website", "? login"]);
  });
  it("counts as dropped in a later message", () => {
    const base = saveVersion(localAnalysis("Need a website with login.").items)!;
    const { text, start } = laterMessage(base, "Actually scrap login.");
    expect(compareScope(base, localAnalysis(text), text, start).dropped.map((d) => d.before.value)).toEqual(["login"]);
  });
});

describe("payment terms and decision dates", () => {
  it.each(["Half the payment now, half later.", "50% payment upfront.", "Payment after delivery.", "Advance payment is fine."])("isn't a payment feature: %s", (terms) => {
    expect(local(`Need a website. ${terms}`)).toEqual(["website"]);
    const r = live(`Need a website. ${terms}`, said("feature", /payment/i.exec(terms)![0], terms));
    expect(short(r)).toEqual(["website"]);
    expect(blockedPromises(r).blocked).toEqual([]);
  });
  it.each(["Need a website with payment.", "Need a website with advance payment option.", "Need a website where users pay half the payment now."])("is still a feature: %s", (text) => {
    expect(local(text)).toEqual(["website", "payment"]);
  });
  it.each(["My boss will decide the budget next week.", "Next week we will decide the budget.", "I'll confirm by Friday.", "Let's talk tomorrow."])("isn't a deadline: %s", (text) => {
    const r = localAnalysis(`Need a website. ${text}`);
    expect(r.items.filter((i) => i.field === "deadline").map((i) => i.status)).toEqual(["Unclear"]);
    expect(r.questions.find((q) => q.field === "deadline")?.text).toBe("By what date do you need it?");
  });
  it.each(["We have to launch next week.", "We'll confirm the colours and need it by Friday.", "Need it by Friday, my boss will decide the colours."])("is still a deadline: %s", (text) => {
    expect(localAnalysis(`Need a website. ${text}`).items.filter((i) => i.field === "deadline").map((i) => i.status)).toEqual(["Confirmed"]);
  });
});

describe("words that cost more than the price shows", () => {
  const kinds = (text: string) => costlyTerms(text).map((c) => `${c.kind}: ${c.quote}`);
  it.each([
    ["Need a website. We can pay upto 60k all inclusive.", "all inclusive"],
    ["Need a website. Budget is Rs. 60,000 all-inclusive.", "all-inclusive"],
    ["Need a website. Budget 60k. All inclusive.", "All inclusive"],
    ["Need a website. 60k all in, please.", "all in"],
    ["Need a website. 60 हज़ार all inclusive.", "all inclusive"],
    ["Website chahiye, 40k mein sab kuch included.", "sab kuch included"],
    ["Need a website. The price is 50k including everything.", "including everything"],
  ])("asks what an all-inclusive price covers: %s", (text, quote) => {
    expect(kinds(text)).toEqual([`extra-cost: ${quote}`]);
  });
  it.each([
    "Need a website for our all-inclusive resort. Budget 60k.",
    "Need a website for an all inclusive holiday company, budget 60k.",
    "Need a website for all inclusive tours. Budget 60k.",
    "Need a website. 60k, not all inclusive.",
    "Need a website. My last developer charged 60k all inclusive.",
    "Need a website with all in one place. Budget 60k.",
    "We need a school site that is all inclusive for children of every ability. Budget 60k.",
  ])("doesn't warn: %s", (text) => {
    expect(kinds(text)).toEqual([]);
  });
  it("warns about open-ended work and extra costs, in the client's words", () => {
    expect(kinds("Need a website, 50k including hosting and unlimited revisions.")).toEqual(["extra-cost: including hosting", "open-ended: unlimited revisions"]);
    expect(kinds("Hosting and domain included. As many changes as I want, lifetime support.")).toEqual(["extra-cost: Hosting and domain included", "open-ended: As many changes", "open-ended: lifetime support"]);
  });
  it.each(["No unlimited revisions.", "Budget excluding hosting.", "Hosting is not included.", "I don't need unlimited changes.", "Our last agency gave unlimited revisions.",
    "A shop with unlimited products and free delivery.", "I want unlimited revisions. Ok, 3 revisions is fine."])("stays quiet: %s", (text) => {
    expect(kinds(text)).toEqual([]);
  });
  it("is never Safe while the work has no limit, and a broken limit still blocks", () => {
    const at = { limit: budgetLimit(localAnalysis("Need a website. Budget under ₹50k.").items), limitText: "under ₹50k", unclear: 0, proposed: 0, missing: 0, stale: false, openEnded: ["unlimited revisions"] };
    expect(quoteVerdict({ ...at, price: "49999" })).toEqual({ level: "ask", word: "Ask first", detail: "₹49,999 fits, but “unlimited revisions” has no limit. Agree one before you quote" });
    expect(quoteVerdict({ ...at, price: "50000" }).word).toBe("Blocked");
    expect(quoteVerdict({ ...at, price: "49999", openEnded: [] }).word).toBe("Safe");
  });
});

describe("hosting and revisions under the wrong label", () => {
  const byField = (r: ReturnType<typeof live>) => r.items.map((i) => `${i.status === "Unclear" ? "? " : ""}${i.field}: ${i.polarity === "exclude" ? "no " : ""}${i.value}`);
  // Both labels came from gpt-oss-20b on 27 December 2026.
  it("moves them to the scope and asks for the real answer", () => {
    const r = live("Need a website with 5 pages and a gallery. Budget under ₹50k + GST, including hosting and unlimited revisions.",
      said("feature", "gallery"), said("platform", "hosting included", "including hosting"), said("definitionOfDone", "unlimited revisions"));
    expect(byField(r)).toEqual(["deliverable: website", "feature: gallery", "feature: hosting included", "feature: unlimited revisions"]);
    expect(r.items.every((i) => i.status === "Confirmed")).toBe(true);
    expect(r.missingFields).toContain("definitionOfDone");
    expect(buildBrief(r.items).find((s) => s.key === "definitionOfDone")?.value).toBe(TBC);
    expect(blockedPromises(r).blocked).toEqual([]);
  });
  it.each([
    ["Need a website on WordPress hosting.", said("platform", "WordPress hosting"), "platform: WordPress hosting"],
    ["Need a website. It is finished after 3 revisions.", said("definitionOfDone", "3 revisions"), "definitionOfDone: 3 revisions"],
    ["Need a website. Done when it is live on my domain.", said("definitionOfDone", "live on my domain", "Done when it is live on my domain"), "definitionOfDone: live on my domain"],
  ])("leaves a real answer alone: %s", (text, item, want) => {
    expect(byField(live(text, item))[1]).toBe(want);
  });
  it("keeps an exclusion and an unconfirmed status", () => {
    expect(byField(live("Need a website. No hosting.", said("platform", "hosting", "hosting", { polarity: "exclude" })))[1]).toBe("feature: no hosting");
    expect(byField(live("Need a website. Maybe hosting included.", said("platform", "hosting included")))[1]).toBe("? feature: hosting included");
    expect(byField(live("Need a website, unlimited revisions.", said("definitionOfDone", "unlimited revisions", "unlimited revisions", { proposedStatus: "Unclear" })))[1]).toBe("? feature: unlimited revisions");
  });
  it("doesn't count as a feature list or a project", () => {
    expect(live("Need a website, hosting included.", said("platform", "hosting included")).missingFields).toContain("feature");
    const alone = buildAnalysis(prepare("Unlimited revisions please."), [said("definitionOfDone", "Unlimited revisions")], { kind: "live", model: "synthetic-fixture" });
    expect(alone.requestType).toBe("no-clear-deliverable");
    expect(alone.items.map((i) => i.status)).toEqual(["Unclear"]);
  });
  it("tells services from product features", () => {
    for (const v of ["hosting", "Hosting and domain included", "free SSL", "1 year maintenance", "3 rounds of revisions", "as many changes as I want"]) expect(isServiceTerm(v), v).toBe(true);
    for (const v of ["AWS hosting", "domain search", "changes", "hosting dashboard", "maintenance requests", "order changes", "live on my domain"]) expect(isServiceTerm(v), v).toBe(false);
    const start = performance.now();
    for (const v of ["1".repeat(300) + "x", "free ".repeat(80) + "x", "hosting ".repeat(60) + "x"]) expect(isServiceTerm(v)).toBe(false);
    expect(performance.now() - start).toBeLessThan(200);
  });
});

it("doesn't count a logo the client already has as something held back", () => {
  const text = "Need a website. We already have a logo. My trainer thinks we need an app. My boss will decide the budget next week.";
  const r = live(text, said("deliverable", "logo"), said("deliverable", "app"), said("deadline", "next week"), said("feature", "login", "with login"));
  expect(blockedPromises(r).blocked).toEqual(["app", "login"]);
});
