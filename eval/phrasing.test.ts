// Requests written after the first release, to catch wording the original set missed.
import { expect, it } from "vitest";
import { localAnalysis, missedRequests, unreadSentences } from "../lib/local";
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
  ["Build a dashboard. It shouldn't take longer than 4 weeks.", "deadline", "within 4 weeks"],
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

const confirmed = (text: string) => localAnalysis(text).items
  .filter((i) => i.status === "Confirmed")
  .map((i) => `${i.field}:${i.value.toLowerCase()}:${i.polarity}`);

it("doesn't confirm the earlier website as this job", () => {
  const got = confirmed("I paid 1 lakh for the last website and it was bad. Now I want a mobile app for my gym, budget 80k max.");
  expect(got.filter((x) => x.startsWith("deliverable"))).toEqual(["deliverable:mobile app:include"]);
  expect(confirmed("Redesign our old website, budget 30k.")).toContain("deliverable:website:include");
});

it("keeps a feature unclear when a condition comes before it", () => {
  expect(find("Need a booking app. If budget allows, add WhatsApp reminders.", "WhatsApp reminders")?.status).toBe("Unclear");
  expect(find("If you are free, I need a website with 6 pages.", "6")?.status ?? "Confirmed").toBe("Confirmed");
});

it("doesn't read a start date as the deadline", () => {
  expect(confirmed("Please don't start before 1 March. I want an online store.").some((x) => x.startsWith("deadline"))).toBe(false);
  expect(brief("Work can start on 5 Feb. Need the website live by 20 March.", "deadline")).toContain("20 March");
});

it("reads 'app nahi, website chahiye' as website only", () => {
  const got = confirmed("Hame app nahi website chahiye.");
  expect(got).toContain("deliverable:website:include");
  expect(got).not.toContain("deliverable:app:include");
  expect(confirmed("Website nahi hai abhi, banana hai.")).toContain("deliverable:website:include");
});

it("lets a real date stand next to ASAP", () => {
  expect(brief("Need an app ASAP, by 9 April at the latest.", "deadline")).toContain("9 April");
});

it("takes '5 nahi, 8 pages kar do' as a correction", () => {
  expect(brief("Client: ek website banani hai\nYou: 5 pages theek rahenge?\nClient: 5 nahi, 8 pages kar do", "pages")).toContain("8");
});

it("judges a repeated word where the client talks about this job", () => {
  const text = "Our current website has a chatbot nobody uses. Please build a new website without a chatbot.";
  const p = (field: string, value: string, polarity: string) => ({
    field, value, quote: value, qualifier: "none", polarity, proposedStatus: "Confirmed", supersedes: [], note: "",
  }) as Proposal;
  const { items } = buildAnalysis(prepare(text), [p("deliverable", "website", "include"), p("feature", "chatbot", "exclude")], { kind: "live", model: null });
  expect(items.map((i) => [i.value, i.status, i.sourceStart])).toEqual([
    ["website", "Confirmed", text.lastIndexOf("website")],
    ["chatbot", "Confirmed", text.lastIndexOf("chatbot")],
  ]);
  const onlyOld = buildAnalysis(prepare("Our current website has a chatbot nobody uses. Need a logo."), [p("deliverable", "website", "include")], { kind: "live", model: null });
  expect(onlyOld.items[0].status).toBe("Unclear");
});

it("keeps start dates and counts when the quote holds the whole phrase", () => {
  const text = "Please don't start before 1 March. I want an e-commerce store, maximum 40 products.";
  const p = (field: string, value: string, quote: string) => ({
    field, value, quote, qualifier: "none", polarity: "include", proposedStatus: "Confirmed", supersedes: [], note: "",
  }) as Proposal;
  const { items } = buildAnalysis(prepare(text), [
    p("deliverable", "e-commerce store", "e-commerce store"),
    p("deadline", "1 March", "Please don't start before 1 March"),
    p("feature", "products", "maximum 40 products"),
  ], { kind: "live", model: null });
  expect(Object.fromEntries(items.map((i) => [i.field, i.status]))).toEqual({ deliverable: "Confirmed", deadline: "Unclear", feature: "Unclear" });
});

it.each([["20k each", "Unclear"], ["20k", "Unclear"]])("reads a rate quoted as %s", (quote, status) => {
  const { items } = buildAnalysis(prepare("Need a website and brochure, 20k each."), [
    { field: "deliverable", value: "website", quote: "website", qualifier: "none", polarity: "include", proposedStatus: "Confirmed", supersedes: [], note: "" },
    { field: "budget", value: "20k", quote, qualifier: "none", polarity: "include", proposedStatus: "Confirmed", supersedes: [], note: "" },
  ] as Proposal[], { kind: "live", model: null });
  expect(items.find((i) => i.field === "budget")?.status).toBe(status);
});

it("doesn't find 'site' inside 'website'", () => {
  const got = confirmed("The existing site has 20 pages. The new website needs only 8 pages.");
  expect(got.filter((x) => x.startsWith("deliverable"))).toEqual(["deliverable:website:include"]);
});

it.each([
  ["Need a clinic website. Add a blog if there is time.", "blog"],
  ["Ek chatbot chahiye. 2 hafte mein ho jaye to accha hai.", "2 hafte"],
  ["Need a restaurant website. My cousin paid 15k for his site.", "site"],
])("keeps the loose part unclear in %s", (text, value) => {
  expect(find(text, value)?.status).toBe("Unclear");
});

it("separates this job from the last one and from hearsay", () => {
  expect(brief("Our old website took 3 months. The new website should be done in 4 weeks.", "deadline")).toContain("4 weeks");
  expect(confirmed("Someone told me a website costs 1 lakh, is that true? I need a website for my salon.")).toContain("deliverable:website:include");
  expect(brief("Need a website. Deadline is the 15th of April.", "deadline")).toContain("15th of April");
});

it.each(["15th April", "1st May", "April 22nd", "3rd of June"])("reads the date in 'by %s'", (date) => {
  expect(brief(`Need a website by ${date}.`, "deadline")).toContain(date);
});

it.each(["yes fine", "haan ji", "ok thanks", "ji bilkul"])("counts '%s' as the client's yes", (reply) => {
  const { items } = localAnalysis(`Client: I need a portfolio\nYou: WordPress ok?\nClient: ${reply}`);
  expect(items.find((i) => i.value === "WordPress")?.status).toBe("Confirmed");
});

it.each(["yes but not now", "ok let me check", "fine, ask my partner", "haan dekhte hai"])("doesn't count '%s' as a yes", (reply) => {
  const { items } = localAnalysis(`Client: I need a portfolio\nYou: WordPress ok?\nClient: ${reply}`);
  expect(items.find((i) => i.value === "WordPress")?.status).toBe("Unclear");
});

it.each([
  "If we get funding, we will build an app. For now a website is enough.",
  "My brother has an app for his shop. Need a website.",
  "I saw an app with a chatbot, looked cool. Need a website.",
])("confirms only the website in %s", (text) => {
  expect(confirmed(text).filter((x) => x.endsWith("include"))).toEqual(["deliverable:website:include"]);
});

it("reads 'nahi chal raha' as broken, not as unwanted", () => {
  expect(localAnalysis("App nahi chal raha, naya app chahiye.").items.some((i) => i.polarity === "exclude")).toBe(false);
});

it("treats the day sales start as the deadline", () => {
  expect(brief("Need an online store. We want to start selling by 5 March.", "deadline")).toContain("5 March");
});

it("keeps product counts, 'only' and hearsay apart", () => {
  const p = (field: string, value: string, quote: string, qualifier = "none") => ({
    field, value, quote, qualifier, polarity: "include", proposedStatus: "Confirmed", supersedes: [], note: "",
  }) as Proposal;
  const run = (text: string, list: Proposal[]) => buildAnalysis(prepare(text), list, { kind: "live", model: null }).items;
  const store = run("Build us an online store. No COD, only UPI payments. Not more than 30 products for launch.", [
    p("deliverable", "online store", "online store"),
    p("feature", "UPI payments", "only UPI payments"),
    p("pages", "30", "Not more than 30 products for launch", "at_most"),
  ]);
  expect(store.map((i) => [i.field, i.status])).toEqual([["deliverable", "Confirmed"], ["feature", "Confirmed"], ["pages", "Unclear"]]);
  const site = [p("deliverable", "website", "website")];
  expect(run("Someone told me a website costs 1 lakh, is that true? I need a 4 page website.", site)[0].status).toBe("Confirmed");
  expect(run("My partner wants an app. The app should be blue.", [p("deliverable", "app", "app")])[0].status).toBe("Unclear");
});

const missed = (text: string) => {
  const r = localAnalysis(text);
  return missedRequests(text, r.items, r.thread.clientName);
};
it.each([
  ["Please redesign our NGO site. Donation page is a must. Around 10 pages.", ["Donation page is a must."]],
  ["Need a website for my gym. A BMI calculator should be there. Trainers need their own profile pages.", ["A BMI calculator should be there.", "Trainers need their own profile pages."]],
  ["Website chahiye. Countdown timer zaroori hai. Budget 30k.", ["Countdown timer zaroori hai."]],
  ["वेबसाइट चाहिए। दान पेज ज़रूरी है। बजट 40k.", ["दान पेज ज़रूरी है।"]],
  ["Priya: Need a website.\nPriya: Cake customiser is a must.\nYou: You should also have a loyalty programme.", ["Cake customiser is a must."]],
])("lists requests that no item covers: %s", (text, expected) => {
  expect(missed(text)).toEqual(expected);
});
it.each([
  ["an introduction", "Hello, we run a dental clinic. Need a website."],
  ["a request to talk or for a quote", "Need a website. I need to discuss the timeline. We need a quote from you."],
  ["the old site", "Need a website. Our old site had a donation page and we needed it."],
  ["a remark", "Need a website. Timing is very important to us. Please add it."],
  ["an answer to our question", "Need a website.\n\nClient's reply:\nQ: Do you want the app included?\nA: No, not needed."],
  ["something an item covers", "Need a website. Login is a must. Budget is not decided yet."],
])("doesn't list %s as a missed request", (_, text) => {
  expect(missed(text)).toEqual([]);
});
it("stops listing a request once an item covers it", () => {
  const text = "Need a website. Donation page is a must.";
  const { items } = localAnalysis(text);
  const added = { ...items[0], id: "later", field: "feature" as const, value: "donation page", quote: "donation page", sourceStart: 900, sourceEnd: 913 };
  expect(missedRequests(text, [...items, added])).toEqual([]);
});
