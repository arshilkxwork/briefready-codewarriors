import { describe, expect, it } from "vitest";
import { localAnalysis } from "../lib/local";
import { buildAnalysis, prepare } from "../lib/pipeline";
import { withReviewReply } from "../lib/reviewReply";
import type { Proposal } from "../lib/schema";
import { addSkipped } from "../lib/skipped";

const proposal = (field: Proposal["field"], value: string, status: Proposal["proposedStatus"] = "Confirmed", quote = value): Proposal =>
  ({ field, value, quote, qualifier: "none", polarity: "include", proposedStatus: status, supersedes: [], note: "" });
const live = (text: string, list: Proposal[]) => {
  const prep = prepare(text);
  return addSkipped(prep, buildAnalysis(prep, withReviewReply(prep, list), { kind: "live", model: "m" })).items;
};
// "+website" is Confirmed, "-login" is ruled out, "?app" is Unclear.
const marks = (items: ReturnType<typeof live>) =>
  items.map((i) => (i.status === "Unclear" ? "?" : i.polarity === "exclude" ? "-" : "+") + i.value.toLowerCase()).sort();
const local = (text: string) => marks(localAnalysis(text).items);

describe("approving one item in the client review", () => {
  const review = (...lines: string[]) => `Client's reply : My scope review\n${lines.map((l, i) => `${i + 1}. ${l}`).join("\n")}`;
  const text = "Need a website. Maybe a WhatsApp button. My trainer thinks we need an app.";
  const seen = [proposal("deliverable", "website"), proposal("feature", "WhatsApp button", "Unclear"), proposal("deliverable", "app", "Unclear", "an app")];

  it("doesn't approve a shorter item inside its name", () => {
    expect(marks(live(`${text}\n\n${review("Approve · To confirm · Features · WhatsApp button")}`, seen)))
      .toEqual(["+website", "+whatsapp button", "?app"]);
    expect(marks(live(`${text}\n\n${review("Approve · To confirm · Features · WhatsApp button")}`, [seen[0], seen[1], proposal("deliverable", "app", "Unclear")])))
      .toEqual(["+website", "+whatsapp button", "?app"]);
  });
  it("doesn't approve a whole word inside a longer name", () => {
    expect(marks(live(`Need a website. Maybe app login. My trainer thinks we need an app.\n\n${review("Approve · To confirm · Features · app login")}`,
      [seen[0], proposal("feature", "app login", "Unclear"), seen[2]]))).toEqual(["+app login", "+website", "?app"]);
  });
  it("doesn't reopen a shorter item either", () => {
    expect(marks(live(`Need an app with a WhatsApp button.\n\n${review("Change · Features · WhatsApp button")}`,
      [proposal("deliverable", "app", "Confirmed", "an app"), proposal("feature", "WhatsApp button")]))).toEqual(["+app", "?whatsapp button"]);
  });
  it("still approves the item itself", () => {
    expect(marks(live(`${text}\n\n${review("Approve · To confirm · Project · app")}`, seen))).toEqual(["+app", "+website", "?whatsapp button"]);
  });
});

describe("no wait", () => {
  it.each([
    "Need a website. No wait, a landing page.",
    "Need a website, no wait, a landing page.",
    "Need a website. No, wait, a landing page.",
    "Need a website... no wait a landing page",
    "Need a website\nNo wait, a landing page",
    "Need a website for my shop. No wait, a landing page.",
    "Need a website. No wait, we need a landing page.",
    "Need a website. No wait, need a landing page.",
  ])("replaces the project in %s", (text) => {
    const { items } = localAnalysis(text);
    expect(marks(items)).toEqual(["+landing page"]);
    expect(items[0].history).toMatchObject([{ value: "website", reason: "superseded" }]);
  });
  it.each(["a landing page", "No wait, a landing page"])("replaces it when the AI returns both, quoting %s", (quote) => {
    expect(marks(live("Need a website. No wait, a landing page.", [proposal("deliverable", "website"), proposal("deliverable", "landing page", "Confirmed", quote)])))
      .toEqual(["+landing page"]);
  });
  it("replaces only the project just before it", () => {
    expect(local("Need a logo. Need a website. No wait, an app.")).toEqual(["+app", "+logo"]);
  });
  it("asks when other details sit in between", () => {
    expect(local("Need a website with login. No wait, a landing page.")).toEqual(["+landing page", "+login", "?website"]);
  });
  it.each([
    ["Need a website. No wait, maybe a landing page.", ["+website", "?landing page"]],
    ["Need a website. No wait, also a logo.", ["+logo", "+website"]],
    ["Need a website. No wait, a logo too.", ["+logo", "+website"]],
  ])("keeps the project in %s", (text, want) => expect(local(text)).toEqual(want));
  it.each([
    "Need a website. Dark mode please. No wait, light theme only.",
    "Need a website. Dark mode please. No, wait, light theme.",
    "Need a website with dark mode, no wait, light theme",
    "Need a website with dark mode. Actually we want a light theme.",
    "Need a website. Dark mode chahiye. Nahi nahi, light theme.",
    "Need a website. Dark mode. Light theme instead.",
    "Need a website with dark mode. Dark mode is a must. No wait, light theme.",
  ])("replaces the theme in %s", (text) => {
    const { items } = localAnalysis(text);
    expect(marks(items)).toEqual(["+light theme", "+website"]);
    expect(items.find((i) => /light/i.test(i.value))?.history).toMatchObject([{ reason: "superseded" }]);
  });
  it.each([
    ["Need a website. Dark mode. Light theme only.", ["+website", "?dark mode", "?light theme"]],
    ["Need a website with dark mode and light mode.", ["+dark mode", "+light mode", "+website"]],
    ["Need a website with dark mode. No wait, light mode too.", ["+dark mode", "+light mode", "+website"]],
    ["Need a website with dark mode. Actually make it 7 pages. Light mode is there already.", ["+7", "+dark mode", "+light mode", "+website"]],
  ])("doesn't guess the theme in %s", (text, want) => expect(local(text)).toEqual(want));
  it.each([
    ["Need a website. Gallery please. No wait, blog only.", ["+blog", "+website", "?gallery"]],
    ["Need a website with login and gallery. No wait, just a blog.", ["+blog", "+website", "?gallery", "?login"]],
    ["Need a website on WordPress. No wait, Shopify.", ["+shopify", "+website", "?wordpress"]],
    ["Need a website with login. No wait, remove it.", ["+website", "?login"]],
    ["Need a website with gallery and login. No wait, skip that.", ["+gallery", "+website", "?login"]],
  ])("asks about the earlier item in %s", (text, want) => expect(local(text)).toEqual(want));
  it.each([
    ["Need a website. Gallery please. No wait, also a blog.", ["+blog", "+gallery", "+website"]],
    ["Need a website. Gallery please. No wait, add a blog.", ["+blog", "+gallery", "+website"]],
    ["Need a website with login. No wait, keep login.", ["+login", "+website"]],
    ["Need a website with login. No wait time for users please.", ["+login", "+website"]],
    ["Need a website with login, 5 pages. No wait, 7 pages.", ["+7", "+login", "+website"]],
  ])("keeps the earlier item in %s", (text, want) => expect(local(text)).toEqual(want));
});

describe("Hinglish 'don't forget'", () => {
  it.each(["mat bhoolna", "mat bhulna", "mat bhoolo", "ko mat bhoolna", "bhoolna mat", "bhool mat jana", "miss mat karna", "skip mat karna", "mat hatana", "mat chhodna"])(
    "asks for the login in: login %s", (words) => {
      expect(local(`Need a website. Login ${words}.`)).toEqual(["+login", "+website"]);
      expect(local(`Need a website. Contact form ${words}.`)).toEqual(["+contact form", "+website"]);
    });
  it.each(["mat dalna", "mat karna", "mat rakhna", "mat banana", "hata do", "skip karo", "rehne do"])("still rules it out in: login %s", (words) => {
    expect(local(`Need a website. Login ${words}.`)).toEqual(["+website", "-login"]);
  });
  it("reads each one separately", () => {
    expect(local("Need a website. Login mat dalna, blog mat bhoolna.")).toEqual(["+blog", "+website", "-login"]);
    expect(local("Need a website. Login mat dalna blog mat bhoolna.")).toEqual(["+blog", "+website", "-login"]);
  });
});

describe("Hinglish 'my brother says'", () => {
  it.each([
    ["Mera bhai bolta hai app chahiye.", "?app"],
    ["Meri behen kehti hai blog chahiye.", "?blog"],
    ["Dost bolte hain login chahiye.", "?login"],
    ["Mera partner kehta hai ki app chahiye.", "?app"],
    ["Papa kehte h app chahiye.", "?app"],
    ["Trainer bolta hai app chahiye.", "?app"],
    ["Customers bolte hain login chahiye.", "?login"],
    ["App chahiye, mera bhai bolta hai.", "?app"],
  ])("keeps it Unclear: %s", (text, want) => {
    expect(local(text)).toEqual([want]);
    expect(local(`Need a website. ${text}`)).toEqual(["+website", want]);
  });
  it("adds it back when the AI leaves it out", () => {
    expect(marks(live("Need a website. Mera bhai bolta hai app chahiye.", [proposal("deliverable", "website")]))).toEqual(["+website", "?app"]);
  });
  it.each(["Main bolta hoon app chahiye.", "Hum bolte hain app chahiye.", "Bhai bolta hu app chahiye.", "Main bol raha hoon app chahiye."])(
    "counts the client's own words: %s", (text) => expect(local(text)).toEqual(["+app"]));
});

describe("a real deadline or budget next to a business word", () => {
  const read = (text: string) => localAnalysis(text).items.filter((i) => ["deadline", "budget"].includes(i.field)).map((i) => i.status);
  it.each([
    "Need a website for my shop that is open 24/7 by 15 Jan.",
    "Need a call booking website by 15 Jan.",
    "Need a website with a call button by 15 Jan.",
    "Need a website for my cafe open on weekends by 15 Jan.",
    "15 Jan tak call booking website chahiye.",
    "Need an ecommerce website with free delivery for Rs 25,000.",
    "Need a website for my gym membership for 30k.",
    "Need a food delivery app for 2 lakh.",
    "Need a website with delivery tracking under 40k.",
    "30k mein membership website chahiye.",
  ])("confirms it: %s", (text) => expect(read(text)).toEqual(["Confirmed"]));
  it.each([
    "Coaching website. Call me on 5 Jan to discuss.",
    "Need a website. Call me by 5 Jan.",
    "Need a website, let's have a call on 5 Jan.",
    "I want a call with you before 5 Jan about a website.",
    "Need a website. Shop is closed on 5 Jan.",
    "Need a website for my shop that will open by 15 Jan.",
    "Need a website for my shop. We open on 15 Jan.",
    "Need a website. Membership is 1500 rupees.",
    "Need a website with free delivery above Rs 500.",
    "Need a website with free delivery under Rs 500.",
    "Need a website for my gym. Fees 2000 rupees.",
    "Need a website with delivery charges Rs 50.",
    "Need a website for gym membership at 2000 rupees.",
    "Need a website selling membership for 2000 rupees.",
  ])("still asks: %s", (text) => expect(read(text)).not.toContain("Confirmed"));
});
