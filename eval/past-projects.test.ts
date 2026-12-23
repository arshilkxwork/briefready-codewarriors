import { describe, expect, it } from "vitest";
import { localAnalysis } from "../lib/local";
import { buildAnalysis, prepare } from "../lib/pipeline";
import type { Proposal } from "../lib/schema";

const confirmed = (items: ReturnType<typeof localAnalysis>["items"]) =>
  items.filter((i) => i.status === "Confirmed" && i.polarity === "include").map((i) => i.value.toLowerCase()).sort();
const local = (text: string) => confirmed(localAnalysis(text).items);

// The words, and everything that may be Confirmed.
const PAST: [string, string[]][] = [
  ["I had an app made last year. Now I need a website.", ["website"]],
  ["I had an app made last year for 2 lakh and it was terrible. This time just a website with a contact form.", ["contact form", "website"]],
  ["We got a website built in 2022 for 80k. Need a landing page now.", ["landing page"]],
  ["Our website was made by a cousin. We want an app.", ["app"]],
  ["We paid 2 lakh for an app that never worked. Need a website.", ["website"]],
  ["We spent 90k on a website with login, chat and a blog. Now we need an app.", ["app"]],
  ["Pichle saal app banwaya tha, bekar nikla. Ab website chahiye.", ["website"]],
  ["Humne ek app banwayi thi 1 lakh me. Ab website chahiye.", ["website"]],
  ["I had an app made last year but now I need a website.", ["website"]],
  ["I had an app built, now need a website with login.", ["login", "website"]],
  ["My nephew built a website with a blog. We want an app.", ["app"]],
  ["The last agency gave us a chatbot nobody used. Need a website.", ["website"]],
  ["We bought an app with login and gallery. Need a landing page.", ["landing page"]],
  ["The app was developed in 2021 for 3 lakh. We need a website.", ["website"]],
  ["Need a website. We had an app made before and hated it.", ["website"]],
  ["We hired a freelancer who made us an app. Total waste. We want a website.", ["website"]],
  ["Two years ago my brother designed our logo. Need a website now.", ["website"]],
  ["I bought a Shopify store from someone for 40k. Looking for a landing page.", ["landing page"]],
  ["Previously we had a site with booking and login. Now only a landing page needed.", ["landing page"]],
  ["Maine pehle ek website banwai thi 20k me. Ab app chahiye.", ["app"]],
  ["They charged us 60k for a website. We need an app.", ["app"]],
  // "Fix it" is about the new app, and an old price is never this budget.
  ["We had a website built for 80k in 2021. We need a new app. Please fix it.", ["app"]],
  ["I had an app made last year for 2 lakh. Now need a website. Please update the app later.", ["website"]],
  ["We had a website built for 80k in 2021. Please fix it.", ["website"]],
  // Words that also start requests, used here about the old project.
  ["I had an app made last year, budget 2 lakh. Need a website.", ["website"]],
  ["I had an app made last year, budget was 2 lakh. Need a website.", ["website"]],
  ["I had an app made last year, budget 2 lakh for the app. Need a website.", ["website"]],
  ["We had an app developed, code was bad, budget 3 lakh gone. Want a website.", ["website"]],
  ["They made us a website, keep in mind it cost 80k. Need an app.", ["app"]],
  ["We had a website built with a new logo and a blog. Need an app.", ["app"]],
  ["We bought an app to create and keep a wishlist. Need a website.", ["website"]],
  ["We got a website built, blog add karwaya tha. Ab app chahiye.", ["app"]],
];
// A new request in the same sentence as the old project.
const SAME_SENTENCE: [string, string[], string[]][] = [
  ["We got a website built in 2022 for 80k, build an app with login.", ["app", "login"], ["website", "80k"]],
  ["We launched a store last month, add a blog and payment gateway.", ["blog", "payment gateway"], ["store"]],
  ["I had an app made last year, budget 50k for a website.", ["50k", "website"], ["app"]],
  ["Our website was built last year, keep the blog.", ["blog"], []],
  ["We designed a website, build it in React with login.", ["react", "login"], []],
  ["Pichle saal website banwaya tha, blog add karo.", ["blog"], ["website"]],
  ["Our app was developed for 3 lakh, new website budget 50k.", ["50k", "website"], ["app", "3 lakh"]],
  ["We had a site made in 2020, please also create a gallery.", ["gallery"], ["site"]],
];
// Someone writing about their client: their own advice isn't the client's request.
const ADVICE: [string, string][] = [
  ["Client wants a website. I told him an app is better.", "app"],
  ["Client wants a website. I told them to add a blog.", "blog"],
  ["She needs a website. I suggested an app.", "app"],
  ["Client wants a website. We suggested an app.", "app"],
  ["Client wants a website. We told them to add a blog.", "blog"],
  ["Client wants a website. I suggested an app, a blog and login.", "blog"],
  ["Client wants a website. I told him, he needs an app.", "app"],
  ["Client wants a website. I told him an app is better but he should add a blog.", "blog"],
];
// What the client decided after hearing the advice.
const DECIDED: [string, string[], string[]][] = [
  ["I recommended a blog, but he agreed to login and a website.", ["login", "website"], ["blog"]],
  ["I suggested an app, he approved a website with login.", ["login", "website"], ["app"]],
  ["We recommended an app, however she approved a blog. Need a website.", ["blog", "website"], ["app"]],
];
// Past-sounding words in a real request. These must stay Confirmed.
const REQUESTS: [string, string[]][] = [
  ["I had an idea for an app. Need login and a blog.", ["blog", "login"]],
  ["We've got a budget of 50k. Need a website.", ["50k", "website"]],
  ["I want to get a website made for my shop.", ["website"]],
  ["I need to get built a website with login.", ["login", "website"]],
  ["We need an app built by March with login.", ["app", "login"]],
  ["We decided on a website with a blog.", ["blog", "website"]],
  ["Website banwani hai, login chahiye.", ["login", "website"]],
  ["Ek website banaya jaye with login.", ["login", "website"]],
  ["I got your number from Ravi. Need a website with login.", ["login", "website"]],
  ["We need a website. It should have a blog and login.", ["blog", "login", "website"]],
  ["I told you I need a website.", ["website"]],
  ["Please get an app made for us, budget 80k.", ["80k", "app"]],
  ["Our website was made by a cousin. We need a new website with login.", ["login", "website"]],
  ["We made a list: website, blog, gallery.", ["blog", "gallery", "website"]],
  ["I got approval for a website with login. Budget 50k.", ["50k", "login", "website"]],
  ["We've built a great team and need an app with login.", ["app", "login"]],
  ["I made a website on Wix. Please redesign it.", ["website"]],
  ["I had a website, and I want login added to it.", ["login"]],
  ["Can you make what we had: a website with login and blog.", ["blog", "login", "website"]],
  ["Website made in WordPress with login chahiye.", ["login", "website", "wordpress"]],
  ["A friend had an app made by you. I want an app with login.", ["app", "login"]],
  ["We need the website made by 5 March, with a blog.", ["5 march", "blog", "website"]],
];

it.each(PAST)("past work isn't promised: %s", (text, want) => {
  expect(local(text)).toEqual(want);
});
it.each(ADVICE)("the freelancer's advice stays open: %s", (text, value) => {
  expect(local(text)).not.toContain(value);
});
it.each([...SAME_SENTENCE, ...DECIDED])("keeps the new request and only that: %s", (text, want, not) => {
  expect(local(text)).toEqual(expect.arrayContaining(want));
  for (const value of not) expect(local(text)).not.toContain(value);
});
it.each(REQUESTS)("still a request: %s", (text, want) => {
  expect(local(text)).toEqual(expect.arrayContaining(want));
});
it("keeps what it lowered, with the reason", () => {
  const app = localAnalysis(PAST[0][0]).items.find((i) => i.value === "app");
  expect(app).toMatchObject({ status: "Unclear" });
  expect(app?.reason).toContain("had an app made last year");
});

it("doesn't call the client's choice the freelancer's advice", () => {
  const items = localAnalysis("I suggested an app, but the client wants a website.").items;
  expect(items.find((i) => i.value === "app")?.reason).toContain("your advice");
  expect(items.find((i) => i.value === "website")?.reason).not.toContain("your advice");
});

describe("an AI that confirms everything", () => {
  const live = (text: string, items: [string, string][]) => confirmed(buildAnalysis(prepare(text),
    items.map(([field, value]) => ({ field, value, quote: value, qualifier: "none", polarity: "include", proposedStatus: "Confirmed", supersedes: [], note: "" })) as Proposal[],
    { kind: "live", model: "m" }).items);
  it("can't confirm the old app or its price", () => {
    expect(live(PAST[1][0], [["deliverable", "app"], ["budget", "2 lakh"], ["deliverable", "website"], ["feature", "contact form"]])).toEqual(["contact form", "website"]);
    expect(live(PAST[2][0], [["deliverable", "website"], ["budget", "80k"], ["deliverable", "landing page"]])).toEqual(["landing page"]);
    expect(live("I had an app made last year for 2 lakh. Now need a website. Please update the app later.", [["deliverable", "app"], ["budget", "2 lakh"], ["deliverable", "website"]])).toEqual(["website"]);
    expect(live("We had a website built for 80k in 2021. We need a new app. Please fix it.", [["deliverable", "website"], ["budget", "80k"], ["deliverable", "app"]])).toEqual(["app"]);
    expect(live(ADVICE[0][0], [["deliverable", "website"], ["deliverable", "app"]])).not.toContain("app");
  });
});
