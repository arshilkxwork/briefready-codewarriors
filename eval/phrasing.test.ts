// Requests written after the first release, to catch wording the original set missed.
import { expect, it } from "vitest";
import { localAnalysis, unreadSentences } from "../lib/local";
import { buildAnalysis, prepare } from "../lib/pipeline";
import { buildBrief, buildChecklist, expandReply, replyHint } from "../lib/templates";
import type { Proposal } from "../lib/schema";

const brief = (text: string, key: string) => buildBrief(localAnalysis(text).items).find((s) => s.key === key)?.value;
const find = (text: string, value: string) => localAnalysis(text).items.find((i) => i.value.toLowerCase() === value.toLowerCase());

it.each([
  ["Website should not have more than 6 pages.", "pages", "at most 6 pages"],
  ["Need a website. Budget shouldn't cross 60k.", "budget", "at most 60k"],
  ["Need a website. Budget can’t exceed 45,000.", "budget", "at most 45,000"],
  ["Need a website. Budget is not less than 60k.", "budget", "at least 60k"],
  ["Need a website. We don't need more than 5 pages.", "pages", "at most 5 pages"],
  ["Build a dashboard. It shouldn't take longer than 4 weeks.", "deadline", "at most 4 weeks"],
  ["Logo chahiye. 5000 se upar nahi.", "budget", "at most 5000"],
  ["Website banwani hai, budget 20 hazaar ke andar.", "budget", "at most 20 hazaar"],
  ["Need a website for more than 60k.", "budget", "over 60k"],
])("reads the limit in %s", (text, key, expected) => {
  expect(brief(text, key)).toBe(expected);
});

it.each([
  ["Need a website. Budget is 25-30k.", "budget", "about 25-30k"],
  ["Need a website. Budget between 30k and 40k.", "budget", "about 30k-40k"],
  ["Need a website. Budget 20000 to 25000.", "budget", "about 20000 to 25000"],
  ["Website chahiye, 3 se 4 pages.", "pages", "about 3-4 pages"],
])("keeps both ends of the range in %s", (text, key, expected) => {
  expect(brief(text, key)).toBe(expected);
});

it.each([
  ["Need a website. I am not asking for a blog.", "blog"],
  ["Need a website. We don't need a blog anymore.", "blog"],
  ["Need a website. We aren't looking for online payments right now.", "online payments"],
  ["Need a website. We won't be needing a newsletter.", "newsletter"],
  ["Need a website. We never asked for a chatbot.", "chatbot"],
  ["I want a landing page, not a full website.", "website"],
  ["App chahiye, login ke bina.", "login"],
])("rules out the item in %s", (text, value) => {
  expect(find(text, value)).toMatchObject({ status: "Confirmed", polarity: "exclude" });
  const lines = buildChecklist(localAnalysis(text).items).filter((c) => c.text.toLowerCase().includes(value));
  for (const line of lines) expect(line.text).toMatch(/\b(?:no|not|without|exclude[ds]?)\b/i);
});

it.each([
  ["We were quoted 80k by another agency for a website.", "80k"],
  ["The old site had 12 pages. The new website needs a gallery.", "12"],
  ["Redesign our website. Competitor has a blog. We only want a gallery.", "blog"],
  ["I already have a logo. Need a landing page.", "logo"],
  ["Need a mobile app. No login, blog or payments.", "blog"],
  ["Need a poster. Rs 2000 each.", "Rs 2000"],
  ["Website should have at least 4 pages but no more than 7.", "4"],
  ["Need a website. Don't touch the checkout.", "checkout"],
])("does not confirm a fact that isn't a requirement: %s", (text, value) => {
  expect(find(text, value)?.status).toBe("Unclear");
});

it.each([
  ["Website banana hai. Don't forget to include a contact form.", "contact form"],
  ["Redesign our existing website.", "website"],
  ["Please remove the newsletter from the site and add a blog.", "blog"],
  ["Please remove the newsletter from the site and add a blog.", "site"],
  ["Competitor has a blog. We want a website with a blog.", "blog"],
])("still confirms the real request in %s", (text, value) => {
  expect(find(text, value)).toMatchObject({ status: "Confirmed", polarity: "include" });
});

it.each([
  ["Portfolio. Five pages.", "pages", "5 pages"],
  ["Portfolio. Budget 15000.", "budget", "15000"],
  ["Portfolio. Need it before Jan 10.", "deadline", "before Jan 10"],
  ["App with push notifications and Razorpay integration.", "features", "push notifications; Razorpay integration"],
])("picks up %s", (text, key, expected) => {
  expect(brief(text, key)?.replace(/[,\n•-]+\s*/g, "; ")).toBe(expected);
});

it("drops the older price once the client replaces it", () => {
  const text = "The budget was 50k but now it is 35k. Website with 5 pages.";
  expect(brief(text, "budget")).toBe("35k");
});

// The checker must hold even when the proposal misreads the sentence.
const propose = (text: string, p: Partial<Proposal>) =>
  buildAnalysis(prepare(text), [{
    field: "feature", value: "", quote: "", proposedStatus: "Confirmed",
    polarity: "include", qualifier: "none", note: "", supersedes: [], ...p,
  } as Proposal], { kind: "sample", model: null }).items[0];

it("corrects or lowers a misread proposal", () => {
  expect(propose("Website should not have more than 6 pages.", { field: "pages", value: "6", quote: "6 pages" }))
    .toMatchObject({ status: "Confirmed", qualifier: "at_most" });
  expect(propose("Need a website. I am not asking for a blog.", { value: "blog", quote: "blog" }).status).toBe("Unclear");
  expect(propose("Need a website. An agency quoted 80k.", { field: "budget", value: "80k", quote: "80k" }).status).toBe("Unclear");
});

it("uses the client's word when a proposed limit has the right direction", () => {
  const text = "Need a website, budget under 50k.";
  const check = (qualifier: Proposal["qualifier"], proposedStatus: Proposal["proposedStatus"] = "Confirmed") => {
    const base = { polarity: "include", note: "", supersedes: [] } as const;
    return buildAnalysis(prepare(text), [
      { ...base, supersedes: [], field: "deliverable", value: "website", quote: "website", qualifier: "none", proposedStatus: "Confirmed" },
      { ...base, supersedes: [], field: "budget", value: "50k", quote: "budget under 50k", qualifier, proposedStatus },
    ], { kind: "sample", model: null }).items.find((i) => i.field === "budget");
  };
  expect(check("at_most")).toMatchObject({ status: "Confirmed", qualifier: "below" });
  expect(check("at_least")?.status).toBe("Unclear");
  expect(check("at_most", "Unclear")?.status).toBe("Unclear");
});

it("accepts the lettered answers the app suggests", () => {
  const text = "Need a website, budget under 50k, minimum 5 pages.";
  const questions = localAnalysis(text).questions;
  const reply = expandReply(replyHint(questions).replace("Reply like: ", ""), questions);
  const after = localAnalysis(text + "\n\nClient's reply " + reply);
  expect(after.missingFields).not.toContain("deadline");
  expect(after.missingFields).not.toContain("contentOwner");
  expect(after.items.find((i) => i.field === "contentOwner")).toMatchObject({ status: "Confirmed", value: "You create them" });
});

it("lists sentences that produced nothing", () => {
  const text = "We want a booking app. It must not have ads. Budget 50k.";
  expect(unreadSentences(text, localAnalysis(text).items)).toEqual(["It must not have ads."]);
});

it("doesn't call a chat answer unread when its question was read", () => {
  const unread = (reply: string, question = "WordPress chalega?") => {
    const text = `Client: website chahiye\nYou: ${question}\nClient: ${reply}`;
    return unreadSentences(text, localAnalysis(text).items);
  };
  expect(unread("haan lekin abhi nahi")).toEqual([]);
  expect(unread("yes but not now")).toEqual([]);
  // New information and answers to questions that were not read still show.
  expect(unread("haan aur mascot bhi chahiye")).toEqual(["Client: haan aur mascot bhi chahiye"]);
  expect(unread("mascot zaroor banana hai")).toEqual(["Client: mascot zaroor banana hai"]);
  expect(unread("haan lekin abhi nahi", "Mascot banau kya?")).toContain("Client: haan lekin abhi nahi");
});
