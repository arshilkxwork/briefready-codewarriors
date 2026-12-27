import { describe, expect, it } from "vitest";
import { localAnalysis } from "../lib/local";
import { buildAnalysis, prepare } from "../lib/pipeline";
import type { Proposal } from "../lib/schema";

const plain = (field: string, value: string, quote: string, more = {}) => ({ field, value, quote, qualifier: "none", polarity: "include", supersedes: [], proposedStatus: "Confirmed", note: "", ...more }) as Proposal;
// The local rules, and an AI answer that calls the item agreed.
const both = (sentence: string, thing: string) => {
  const text = `Need a website. ${sentence}`;
  const ai = buildAnalysis(prepare(text), [plain("deliverable", "website", "website"), plain("feature", thing, new RegExp(thing, "i").exec(sentence)![0])], { kind: "live", model: null });
  return [localAnalysis(text), ai].map((r) => r.items.filter((i) => i.field === "feature").map((i) => `${i.status} ${i.polarity}`).join());
};

describe("words that leave a feature open", () => {
  it.each([
    ["We have yet to decide on a blog.", "blog"], ["We have not made up our minds about login.", "login"], ["A blog isn't something we have agreed upon.", "blog"],
    ["Login is still awaiting the owner's sign-off.", "login"], ["A newsletter would be helpful, but isn't a requirement.", "newsletter"], ["If it is inexpensive, put a gallery on it.", "gallery"],
    ["The jury is still out on checkout.", "checkout"], ["Budget allowing, add a gallery.", "gallery"], ["Don't use a login instead of the gallery.", "gallery"],
    ["My wife is against the blog, I am for it.", "blog"], ["We looked at checkout, then decided against it for now.", "checkout"], ["The board votes on the blog on Friday.", "blog"], ["I keep changing my mind on the blog.", "blog"],
  ])("never confirms it: %s", (sentence, thing) => {
    for (const result of both(sentence, thing)) expect(result).not.toMatch(new RegExp(`Confirmed (?:include|exclude)$`));
  });
  it.each([["Do not let the developer add a blog under any circumstances.", "blog"], ["Please make sure nobody adds a blog.", "blog"], ["I am not looking to add checkout.", "checkout"],
    ["We thought about checkout but decided against it.", "checkout"], ["We have zero need for a blog.", "blog"], ["I am against a blog, we want a gallery.", "blog"]])("rules it out: %s", (sentence, thing) => {
    expect(both(sentence, thing)[0]).toMatch(/^Confirmed exclude/);
    expect(both(sentence, thing)[1]).not.toContain("Confirmed include");
  });
  it.each([["We need login.", "login"], ["Do not leave out the blog.", "blog"], ["Customers must be able to use login.", "login"], ["Please add a gallery if you can.", "gallery"], ["We have decided on a blog.", "blog"], ["Blog ko skip mat karna.", "blog"]])("still confirms a plain request: %s", (sentence, thing) => {
    expect(both(sentence, thing)[0]).toBe("Confirmed include");
  });
});

it.each(["Nobody wants a login. Need a website with login.", "Need a website with login. Nobody wants a login."])("keeps both sides of a contradiction open: %s", (text) => {
  expect(localAnalysis(text).items.filter((i) => i.field === "feature").map((i) => i.status)).toEqual(["Unclear", "Unclear"]);
});

describe("a number the client corrects", () => {
  const hindi = "मुझे एक वेबसाइट चाहिए। पाँच पेज, नहीं मेरा मतलब सात पेज चाहिए।";
  const pages = (r: ReturnType<typeof localAnalysis>) => r.items.filter((i) => i.field === "pages").map((i) => `${i.status} ${i.value} ${i.qualifier}`);
  const ai = (text: string, site: string, ...p: Proposal[]) => pages(buildAnalysis(prepare(text), [plain("deliverable", "website", site), ...p], { kind: "live", model: null }));
  it("is the last one, whatever the AI made of it", () => {
    const quote = "पाँच पेज, नहीं मेरा मतलब सात पेज चाहिए";
    expect(pages(localAnalysis(hindi))).toEqual(["Confirmed 7 none"]);
    expect(ai(hindi, "वेबसाइट", plain("pages", "5-7", quote, { qualifier: "approximate" }))).toEqual(["Confirmed 7 none"]);
    expect(ai(hindi, "वेबसाइट", plain("pages", "5", quote))).toEqual(["Confirmed 7 none"]);
    expect(ai(hindi, "वेबसाइट", plain("pages", "7", "सात पेज चाहिए", { supersedes: [{ value: "5", quote: "पाँच पेज" }] }))).toEqual(["Confirmed 7 none"]);
    expect(ai(hindi, "वेबसाइट", plain("pages", "5", "पाँच पेज")).join()).not.toContain("Confirmed 5");
  });
  it.each(["Five pages, no, I mean seven pages.", "5 pages, sorry, 7 pages.", "5 pages, wait, 7.", "5 pages nahi 7 pages.", "Paanch page, matlab saat page."])("reads %s as 7", (words) => {
    expect(pages(localAnalysis(`Need a website. ${words}`))).toEqual(["Confirmed 7 none"]);
    expect(ai(`Need a website. ${words}`, "website", plain("pages", "5-7", words.slice(0, -1), { qualifier: "approximate" }))).toEqual(["Confirmed 7 none"]);
  });
  it("keeps a real range, and never makes one from two separate numbers", () => {
    for (const words of ["5-7 pages", "5 to 7 pages", "paanch se saat page"]) expect(ai(`Need a website. ${words}.`, "website", plain("pages", "5-7", words, { qualifier: "approximate" }))).toEqual(["Confirmed 5-7 approximate"]);
    const two = "5 pages for the shop and 7 pages for the blog";
    expect(ai(`Need a website. ${two}.`, "website", plain("pages", "5-7", two)).join()).toMatch(/^Unclear/);
  });
  it.each([["Budget 50k, sorry, 60k.", "budget", "60k"], ["Ready in 2 weeks, no, 3 weeks.", "deadline", "3 weeks"]])("works for %s", (words, field, value) => {
    expect(localAnalysis(`Need a website. ${words}`).items.filter((i) => i.field === field).map((i) => [i.status, i.value])).toEqual([["Confirmed", value]]);
  });
});

describe("another number after a stated one", () => {
  const read = (words: string, field = "pages") => localAnalysis(`Need a website. ${words}`).items.filter((i) => i.field === field && i.polarity === "include").map((i) => `${i.status} ${i.value}`).join();
  it.each([["4 pages. No wait, 3 pages. Actually 4 pages.", "4"], ["5 pages, no, 7, no, 8.", "8"], ["Pages: 5. Sorry, 7.", "7"], ["5 pages, not 3.", "5"], ["5 pages, sorry 6 please.", "6"], ["Paanch page nahi, saat hi rakho.", "7"]])("corrects it: %s", (words, value) => {
    expect(read(words)).toBe("Confirmed " + value);
  });
  it.each(["5 pages, sorry, 2 logos too.", "5 pages, no, 2 languages also.", "5 pages, wait, 3 of them in Hindi.", "5 pages, actually 2 are ready.", "5 pages, no 2 look the same.", "5 pages, sorry, I have 2 kids so call after 5."])("counts something else: %s", (words) => {
    expect(read(words)).toBe("Confirmed 5");
  });
  it.each(["5 pages, no, 6 or 7.", "5 pages, no, 6 to 8.", "5 pages, no, maybe 6.", "5 pages. 3 pages. 5 pages."])("leaves it open: %s", (words) => expect(read(words)).toBe("Unclear 5"));
  it("does the same for money and time", () => {
    expect(read("Budget is ₹50,000, sorry, 45,000 rupees.", "budget")).toBe("Confirmed 45,000 rupees");
    expect(read("Budget 50k, no, 2 instalments.", "budget")).toBe("Confirmed 50k");
    expect(read("Ready in 3 weeks, no, 2 people will test it.", "deadline")).toBe("Confirmed 3 weeks");
  });
});

describe("remarks about a meeting, a freelancer or someone else", () => {
  const all = (text: string) => localAnalysis(text).items.map((i) => `${i.status} ${i.value}`);
  it.each(["I am free on 5 March.", "I am available on 5 March.", "We are travelling on 5 March.", "We can meet on 5 March."])("confirms no deadline: %s", (words) => {
    expect(all(`${words} Need a website with login.`)).toEqual(expect.arrayContaining(["Unclear 5 March", "Confirmed website", "Confirmed login"]));
  });
  it("still confirms a due date", () => expect(all("Need a website ready on 5 March.")).toContain("Confirmed 5 March"));
  it.each(["The gym across the road has a member app.", "Most salons have an app now.", "Our competitor has an app."])("confirms nothing that belongs to someone else: %s", (words) => {
    expect(all(`${words} We need a website.`)).toEqual(["Unclear app", "Confirmed website"]);
  });
  it.each([["Looking for someone who can build a website with login.", ["Confirmed website", "Confirmed login"]], ["We need a freelancer who can design a logo.", ["Confirmed logo"]],
    ["We want to hire a good developer who can create an online store with checkout.", ["Confirmed online store", "Confirmed checkout"]], ["I saw your website. Need a logo.", ["Confirmed logo"]], ["Please share your portfolio. Need a website.", ["Confirmed website"]]])("reads the request itself: %s", (text, expected) => expect(all(text)).toEqual(expected));
  it.each(["My friend is someone who can make a logo.", "Our nephew is a designer who can make a logo.", "I met someone who can make a logo.", "We already hired someone who can make a logo.", "There is a tool that can create a logo.",
    "We are not looking for someone who can make a logo.", "Do you know someone who can make a logo?"])("confirms no work that isn't asked for: %s", (words) => {
    expect(all(`${words} We need a website.`)).toEqual(["Unclear logo", "Confirmed website"]);
  });
});

it("reads a long list quickly, however it is written", () => {
  localAnalysis("Need a website with login.");
  const quick = (text: string) => {
    const start = performance.now();
    localAnalysis(text.slice(0, 10_000));
    expect(performance.now() - start).toBeLessThan(1500);
  };
  const list = "gallery contact form booking calendar photo album team page map social links newsletter signup customer reviews video tour price table ";
  for (const words of [list, "blog and ", "blog" + " ".repeat(40), "a blog, the gallery, a map, ", "the blog or the gallery "]) quick("Not sure about a login and " + words.repeat(400));
  quick("Website for my cafe please. Pages: a home page, the about page, a gallery, the menu, a contact form, the map, a blog, the reviews, a newsletter, the team page, "
    + "a booking form, the price list, a chat button, the offers page, a photo slider, the opening hours, a careers page, the privacy page, a video, the social links, a search, the FAQ.");
  quick("Website with 5 pages" + " ".repeat(9000) + "please");
});
