import { describe, expect, it } from "vitest";
import { localAnalysis } from "../lib/local";
import { notInBrief, withMissed } from "../lib/notInBrief";
import { prepare } from "../lib/pipeline";
import { withoutNotices } from "../lib/threads";

const MARK = "\u200e";
const seen = (text: string, client: string | null = null) => {
  const r = withMissed(text, localAnalysis(text, client)), left = notInBrief(text, r);
  for (const i of r.items) expect(text.slice(i.sourceStart, i.sourceEnd)).toBe(i.quote);
  return { items: r.items.map((i) => `${i.status} ${i.value}`), left: [...left.requests, ...left.words], client: r.thread.clientName, deadline: r.items.filter((i) => i.field === "deadline").map((i) => i.value) };
};

describe("an exported WhatsApp chat", () => {
  const PLAIN = ["Confirmed website", "Confirmed gallery", "Confirmed 20000"];
  it.each([
    "Messages and calls are end-to-end encrypted. No one outside of this chat, not even WhatsApp, can read or listen to them.",
    "Messages and calls are end-to-end encrypted. Only people in this chat can read, listen to, or share them. Learn more.",
    "Messages to this chat and calls are now secured with end-to-end encryption. Tap for more info.",
    "This business uses a secure service from Meta to manage this chat. Tap to learn more.", "Your security code with Priya changed. Tap to learn more.",
    "<Media omitted>", "image omitted", "video omitted", "Contact card omitted", `Brochure.pdf • ${MARK}2 pages ${MARK}document omitted`, "<attached: 00000012-PHOTO-2027-01-20-10-15-00.jpg>",
    "Logo design 2027.pdf (file attached)\nLogo design 2027.pdf", "This message was deleted.", "You deleted this message", `Missed voice call, ${MARK}Tap to call back`, `Video call, ${MARK}No answer`,
    "location: https://maps.google.com/?q=12.97,77.59", "null",
  ])("takes nothing from WhatsApp's own line: %s", (line) => {
    const iphone = `[20/12/2026, 10:14:05 AM] Priya: ${MARK}${line}\n[20/12/2026, 10:14:09 AM] Priya: Hello, I want a website with a gallery\n[20/12/2026, 10:16:00 AM] Priya: Budget 20000`;
    expect(seen(iphone, "Priya")).toMatchObject({ items: PLAIN, left: [], client: "Priya" });
    const android = `20/12/2026, 10:14 am - Priya: Hello, I want a website with a gallery\n20/12/2026, 10:15 am - Priya: ${line}\n20/12/2026, 10:16 am - Priya: Budget 20000`;
    expect(seen(android, "Priya")).toMatchObject({ items: PLAIN, left: [] });
  });
  it("reads past notices that name nobody", () => {
    const text = `20/12/2026, 10:14 am - Messages and calls are end-to-end encrypted. Only people in this chat can read, listen to, or share them. Learn more.
20/12/2026, 10:14 am - Priya created group "Website"
20/12/2026, 10:14 am - Priya added you
20/12/2026, 10:15 am - Priya: Hello, I want a website with a gallery
20/12/2026, 10:16 am - Priya: Budget 20000 <This message was edited>`;
    expect(seen(text, "Priya")).toMatchObject({ items: PLAIN, left: [] });
    expect(localAnalysis(text, "Priya").items.find((i) => i.field === "budget")?.qualifier).toBe("none");
  });
  it("doesn't take an ok for the answer when a photo stands between", () => {
    const chat = (middle: string) => `[20/12/2026, 10:14:09 AM] Priya: Need a website\n[20/12/2026, 10:15:00 AM] Me: Should I add a blog?\n${middle}[20/12/2026, 10:16:00 AM] Priya: ok`;
    expect(seen(chat(""), "Priya").items).toContain("Confirmed blog");
    expect(seen(chat(`[20/12/2026, 10:15:30 AM] Priya: ${MARK}image omitted\n`), "Priya").items).toContain("Unclear blog");
  });
  it.each(["Messages and calls should be end-to-end encrypted.", "Video call", "Add video calling to the app.", "Guests can delete a message.", "We send documents by courier."])("keeps the client's own words: %s", (words) => {
    expect(withoutNotices(`Priya: ${words}\nYou: ok`)).toBe(`Priya: ${words}\nYou: ok`);
  });
  it("keeps notices and file names away from the AI", () => {
    const text = `[20/12/2026, 10:14:05 AM] Priya: ${MARK}Messages and calls are end-to-end encrypted. Only people in this chat can read, listen to, or share them.\n[20/12/2026, 10:14:09 AM] Priya: Need a website`;
    const { masked, original } = prepare(text);
    expect(original).toHaveLength(text.length);
    expect(masked.masked).not.toContain("encrypted");
    expect(masked.masked).toContain("Need a website");
  });
});

describe("a pasted email", () => {
  const SENT = "From: Suresh Kumar <suresh@example.com>\nTo: me@example.com\nDate: Mon, 20 Dec 2026 at 10:14\nSubject: Website for Kumar Textiles\n\n";
  const BODY = "Dear Sir,\nWe need a website with login. Budget is 40k.\n\nRegards,\nSuresh Kumar\nDirector, Kumar Textiles Pvt Ltd\n+91 98765 43210\nsuresh@example.com";
  it.each([["with its header", SENT + BODY], ["as a reply", `On Mon, 20 Dec 2026 at 10:14, Suresh Kumar <suresh@example.com> wrote:\n${BODY.replace(/^/gm, "> ")}\n\nSent from my iPhone`]])("is one client's message, %s", (_, text) => {
    expect(seen(text)).toMatchObject({ items: [expect.stringMatching(/^Confirmed website$/i), "Confirmed login", "Confirmed 40k"], left: [], client: null, deadline: [] });
  });
  it("keeps a date the client writes", () => expect(seen("Need a website.\nDate: 5 March 2027\nBudget: 40k").items).toContain("Confirmed 5 March 2027"));
  it("still finds the request under the signature", () => expect(seen(SENT + BODY + "\n\nPS: bills should go to Tally every night.").items).toContain("Unclear bills should go to Tally every night"));
});
