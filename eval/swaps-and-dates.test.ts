import { describe, expect, it } from "vitest";
import { compareScope, laterMessage, nextVersion, saveVersion } from "../lib/changes";
import { localAnalysis } from "../lib/local";
import { buildAnalysis, prepare } from "../lib/pipeline";
import type { Proposal } from "../lib/schema";
import { addSkipped, SKIPPED_RULE } from "../lib/skipped";
import { swapsIn } from "../lib/swaps";

const said = (field: Proposal["field"], value: string, quote = value, more: Partial<Proposal> = {}): Proposal =>
  ({ field, value, quote, proposedStatus: "Confirmed", qualifier: "none", polarity: "include", supersedes: [], note: "", ...more });
const short = (r: { items: { status: string; polarity: string; value: string }[] }) =>
  r.items.map((i) => `${i.status === "Unclear" ? "? " : ""}${i.polarity === "exclude" ? "no " : ""}${i.value}`);
const base = saveVersion(localAnalysis("Need a website with login and a gallery. 5 pages.").items)!;

// The same two steps the server runs on an AI answer.
function live(text: string, proposals: Proposal[], clientName?: string | null) {
  const prep = prepare(text, clientName);
  return addSkipped(prep, buildAnalysis(prep, proposals, { kind: "live", model: "synthetic-fixture" }));
}
function change(message: string, proposals?: Proposal[]) {
  const l = laterMessage(base, message);
  const result = proposals
    ? live(l.text, proposals, l.clientName)
    : localAnalysis(l.text, l.clientName);
  return compareScope(base, result, l.text, l.start);
}
const lines = (d: ReturnType<typeof change>) => ({
  changed: d.changed.map((c) => `${c.before.value} > ${c.after.value}`), added: d.added.map((a) => a.item.value),
  dropped: d.dropped.map((x) => x.before.value), open: d.open.map((o) => o.item.value),
});
const none = { changed: [], added: [], dropped: [], open: [] };

describe("one feature swapped for another", () => {
  it.each([
    ["Swap the login for Google sign-in.", "login > Google sign-in"],
    ["Please replace the login with Google sign-in", "login > Google sign-in"],
    ["Change login to Google sign-in.", "login > Google sign-in"],
    ["Switch from login to phone OTP.", "login > phone OTP"],
    ["Use Google sign-in instead of the login.", "login > Google sign-in"],
    ["Instead of the gallery, add a blog.", "gallery > blog"],
    ["Replace the gallery with a blog on the homepage.", "gallery > blog"],
    ["Login ki jagah OTP chahiye.", "login > OTP"],
    ["Gallery hata ke blog laga do.", "gallery > blog"],
  ])("%s", (message, want) => {
    expect(lines(change(message))).toEqual({ ...none, changed: [want] });
  });
  it("replaces the old item in the next version instead of ruling it out", () => {
    const next = nextVersion(base, change("Swap the login for Google sign-in."));
    expect(next.items.map((i) => `${i.polarity} ${i.value}`)).toEqual(["include website", "include gallery", "include 5", "include Google sign-in"]);
  });
  it("handles two items given up for one, and other changes beside it", () => {
    expect(lines(change("Replace login and gallery with a blog."))).toEqual({ ...none, changed: ["login > blog"], dropped: ["gallery"] });
    expect(lines(change("Instead of the gallery, add a blog and FAQ."))).toEqual({ ...none, changed: ["gallery > blog"], added: ["FAQ"] });
    expect(lines(change("Replace the gallery with the login."))).toEqual({ ...none, dropped: ["gallery"] });
  });
  it.each([
    ["Can we swap the login for Google sign-in?", ["login", "Google sign-in"]],
    ["Maybe swap the gallery for a blog.", ["gallery", "blog"]],
    ["If budget allows, swap the gallery for a blog.", ["gallery", "blog"]],
    ["Change the gallery to a blog.", ["gallery", "blog"]],
    ["Replace the login with something simpler.", ["login"]],
    ["Don't swap the login for Google sign-in.", ["Google sign-in"]],
    ["Swap the website for an app.", ["website", "app"]],
    ["I had asked for a blog instead of the gallery.", ["gallery", "blog"]],
  ])("asks first: %s", (message, open) => {
    const d = lines(change(message));
    expect({ ...d, open: [] }).toEqual(none);
    expect(open).toEqual(expect.arrayContaining(d.open));
    expect(d.open).toContain(open.at(-1));
  });
  it("asks when the names only partly match", () => {
    const d = change("Swap the user login for OTP.");
    expect(lines(d)).toEqual({ ...none, added: ["OTP"], open: ["login"] });
    expect(d.open[0].item.quote).toBe("Swap the user login for OTP");
  });
  it("keeps the login when the client takes it back or only describes it", () => {
    expect(lines(change("Swap the login for Google sign-in. Actually keep the login."))).toEqual({ ...none, added: ["Google sign-in"] });
    expect(lines(change("Change the login button to blue."))).toEqual(none);
    expect(lines(change("Users can swap the login for a guest checkout.")).changed).toEqual([]);
  });

  // The words decide, whichever way the AI reports the swap.
  it.each([
    ["only the new item", [said("feature", "Google sign-in")]],
    ["both as wanted", [said("feature", "login"), said("feature", "Google sign-in")]],
    ["the old one ruled out", [said("feature", "login", "login", { polarity: "exclude" }), said("feature", "Google sign-in")]],
    ["the old one superseded", [said("feature", "Google sign-in", "Google sign-in", { supersedes: [{ value: "login", quote: "login" }] })]],
  ])("reads an AI answer with %s", (_name, proposals) => {
    const d = lines(change("Swap the login for Google sign-in.", [said("deliverable", "website"), ...proposals]));
    expect([...d.added, ...d.dropped]).toEqual([]);
    expect(d.changed.length ? d.changed : d.open).toContain(d.changed.length ? "login > Google sign-in" : "Google sign-in");
  });
  it("reads an AI answer that quotes the whole sentence for both", () => {
    const whole = "Swap the login for Google sign-in";
    const d = lines(change(`${whole}.`, [said("deliverable", "website"), said("feature", "login", whole), said("feature", "Google sign-in", whole)]));
    expect(d).toEqual({ ...none, changed: ["login > Google sign-in"] });
  });
  // gpt-oss-20b did this in two of four tries on 27 December 2026.
  it.each([
    ["only the old item", [said("feature", "login", "Swap the login for Google sign-in.")]],
    ["the old item ruled out", [said("feature", "login", "login", { polarity: "exclude" })]],
    ["neither item", []],
  ])("asks about both when the AI lists %s", (_name, proposals) => {
    const d = change("Swap the login for Google sign-in.", [said("deliverable", "website"), ...proposals]);
    expect({ ...lines(d), open: lines(d).open.sort() }).toEqual({ ...none, open: ["Google sign-in", "login"] });
    expect(d.open.find((o) => o.item.value === "Google sign-in")!.why).toContain("the AI left this out");
  });
  it("adds a left-out replacement once, as a question, and nothing else", () => {
    const skipped = (text: string, list: Proposal[], client?: string) => live(text, list, client).items.filter((i) => i.rulesApplied.includes(SKIPPED_RULE)).map((i) => `${i.status} ${i.value}`);
    const site = said("deliverable", "website");
    expect(skipped("Need a website. Swap the login for Google login.", [site, said("feature", "login")])).toEqual(["Unclear Google login"]);
    expect(skipped("Need a website. Maybe swap the login for a blog.", [site, said("feature", "login")])).toEqual(["Unclear blog"]);
    expect(skipped("Need a website. Swap the login for Google sign-in.", [site, said("feature", "Google sign-in")])).toEqual([]);
    expect(skipped("Need a website. Don't swap the login for Google sign-in.", [site, said("feature", "login")])).toEqual([]);
    expect(skipped("Need a website. Replace the login with something simpler.", [site, said("feature", "login")])).toEqual([]);
    expect(skipped("Client: Need a website with login.\nYou: Swap the login for Google sign-in?\nClient: Let me think.", [site, said("feature", "login")], "Client")).toEqual([]);
  });
  it("never raises what the AI marked Unclear", () => {
    const d = lines(change("Swap the login for Google sign-in.", [said("deliverable", "website"), said("feature", "Google sign-in", "Google sign-in", { proposedStatus: "Unclear" })]));
    expect(d.changed).toEqual([]);
    expect(d.open).toContain("Google sign-in");
  });

  it("keeps one of them in a first message, with the other as its history", () => {
    const r = localAnalysis("Need a website with login. Swap the login for Google sign-in.");
    expect(short(r)).toEqual(["website", "Google sign-in"]);
    expect(r.items[1].history.map((h) => [h.value, h.reason])).toEqual([["login", "superseded"]]);
    expect(short(localAnalysis("Need a website with a blog instead of a gallery."))).toEqual(["website", "blog"]);
    expect(short(localAnalysis("Need an online store. We want to switch from Shopify to WordPress."))).toEqual(["online store", "WordPress"]);
  });
  it("doesn't drop anything on the freelancer's own suggestion", () => {
    const r = localAnalysis("Client: Need a website with login.\nYou: Swap the login for Google sign-in?\nClient: Let me think.", "Client");
    expect(short(r)).toEqual(["website", "? login", "? Google sign-in"]);
  });
  it("stays fast on long text", () => {
    const start = performance.now();
    for (const s of ["swap ", "please ", "instead of ", "a b ", "and ", "ki jagah ", " ", "\t", "replace the login with "]) swapsIn(s.repeat(Math.floor(5000 / s.length)));
    expect(performance.now() - start).toBeLessThan(1500);
  });

  it.each([
    ["Swap the login for OTP, not later.", "sure"],
    ["Replace login with Google sign-in, don't forget.", "sure"],
    ["Replace login with Google sign-in, don't miss it.", "sure"],
    ["Don't forget to swap the login for Google sign-in.", "sure"],
    ["Don't drop the gallery, swap the login for Google sign-in.", "sure"],
    ["Login ki jagah OTP mat bhoolna.", "sure"],
    ["Don't swap the login for Google sign-in.", "refused"],
    ["No, don't swap the login for Google sign-in.", "refused"],
    ["Swap the login for Google sign-in, don't do it.", "refused"],
    ["Swap the login for Google sign-in, not happening.", "refused"],
    ["Swap the login for Google sign-in, no need.", "refused"],
    ["Login ki jagah OTP mat lagao.", "refused"],
    ["Swap the login for Google sign-in, not sure.", "unsure"],
    ["I'm not sure we should swap the login for Google sign-in.", "unsure"],
    ["Swap the login for Google sign-in, not now.", "unsure"],
    ["Swap the login for Google sign-in, not yet.", "unsure"],
    ["Instead of the gallery, don't add a blog.", "refused"],
    ["Instead of the gallery, never add a blog.", "refused"],
    ["I never asked for a blog instead of a gallery.", "refused"],
    ["Swap the login for OTP, never mind.", "refused"],
    ["Swap the login for OTP, not anymore.", "refused"],
    ["Swap the login for OTP, no thanks.", "refused"],
    ["Swap the login for OTP, not until next month.", "refused"],
    ["Swap the login for OTP, not before Friday.", "refused"],
    ["Swap the login for OTP, not going to do that.", "refused"],
    ["Swap the login for OTP, not later, actually never mind.", "refused"],
    ["Don't forget, don't swap the login for Google sign-in.", "refused"],
    ["Swap the login for Google sign-in, not sure, actually don't.", "refused"],
  ])("classifies incidental vs real negation in %s", (message, want) => {
    expect(swapsIn(message)[0]?.says).toBe(want);
  });

  it("applies swaps with incidental reminders end-to-end", () => {
    expect(lines(change("Swap the login for OTP, not later."))).toEqual({ ...none, changed: ["login > OTP"] });
    expect(lines(change("Replace login with Google sign-in, don't forget."))).toEqual({ ...none, changed: ["login > Google sign-in"] });
    expect(lines(change("Swap the login for OTP, not sure.")).changed).toEqual([]);
    expect(lines(change("Swap the login for OTP, not now.")).changed).toEqual([]);
  });
});

describe("dates named in words", () => {
  const deadline = (text: string) => localAnalysis(text).items.filter((i) => i.field === "deadline").map((i) => `${i.status} ${i.value}`);
  it.each([
    ["Need a website by end of January.", "end of January"],
    ["Need a website by the end of January 2027.", "end of January 2027"],
    ["Need a website by the end of next month.", "end of next month"],
    ["Need a website by mid February.", "mid February"],
    ["Need a website in the first week of March.", "first week of March"],
    ["Need a website by March.", "March"],
    ["Need a website by April 22nd.", "April 22nd"],
    ["Need a website before Republic Day.", "before Republic Day"],
    ["Need a website before our Diwali sale.", "Diwali"],
    ["Website chahiye Republic Day tak.", "Republic Day"],
    ["Website chahiye January ke end tak.", "January ke end"],
  ])("%s", (text, want) => {
    expect(deadline(text)).toEqual([`Confirmed ${want}`]);
  });
  it.each(["Need a website for our Diwali sale.", "Need a Republic Day poster.", "We opened in January. Need a website.", "Need a website. We may add pages."])(
    "isn't a due date: %s", (text) => {
      expect(deadline(text)).toEqual([]);
      expect(localAnalysis(text).missingFields).toContain("deadline");
    });
  it("applies to an AI answer too", () => {
    const run = (text: string, value: string) => buildAnalysis(prepare(text), [said("deliverable", "website"), said("deadline", value)], { kind: "live", model: "synthetic-fixture" });
    expect(short(run("Need a website before Republic Day.", "Republic Day"))).toEqual(["website", "before Republic Day"]);
    expect(short(run("Need a website for our Diwali sale.", "Diwali"))).toEqual(["website"]);
  });
  it("shows a moved deadline as a change", () => {
    const dated = saveVersion(localAnalysis("Need a website by 15 January.").items)!;
    const l = laterMessage(dated, "We need it by the end of January.");
    expect(lines(compareScope(dated, localAnalysis(l.text), l.text, l.start)).changed).toEqual(["15 January > end of January"]);
  });
});
