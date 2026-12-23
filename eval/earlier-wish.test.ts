import { expect, it } from "vitest";
import { localAnalysis } from "../lib/local";
import { buildAnalysis, prepare } from "../lib/pipeline";
import type { Proposal } from "../lib/schema";

type Items = ReturnType<typeof localAnalysis>["items"];
// "Skip login" is Confirmed as excluded, which isn't a wish.
const confirmed = (items: Items) => items.filter((i) => i.status === "Confirmed" && i.polarity !== "exclude").map((i) => i.value.toLowerCase());
const live = (text: string, items: [string, string][]) => buildAnalysis(prepare(text),
  items.map(([field, value]) => ({ field, value, quote: value, qualifier: "none", polarity: "include", proposedStatus: "Confirmed", supersedes: [], note: "" })) as Proposal[],
  { kind: "live", model: "m" }).items;

// "I had asked" is the client speaking, not someone else.
it.each([
  ["Need a website. I had asked for a blog and login.", ["blog", "login"]],
  ["Need a website. We had mentioned a 50k budget.", ["50k"]],
  ["Need a website. We had requested a contact form.", ["contact form"]],
  ["Need a website. I have asked for a blog.", ["blog"]],
  ["Need a website. We had asked for login and a blog, please add both.", ["login", "blog"]],
  ["Need a website. I had asked for a blog. Make it bilingual.", ["blog"]],
  ["Need a website. Budget 50k, make it 5 pages.", ["50k", "5"]],
  ["Need a website with 5 pages. Make it 2 weeks.", ["5", "2 weeks"]],
])("the client's own earlier words count: %s", (text, want) => {
  expect(confirmed(localAnalysis(text).items)).toEqual(expect.arrayContaining(want));
});

// Something they said before and then changed.
it.each([
  ["We had said 7 pages, make it 4.", "pages", "7"],
  ["Need a website. 7 pages, make it 4.", "pages", "7"],
  ["Need a website. I had asked for a blog but skip it.", "feature", "blog"],
  ["Need a website. I had asked for a blog. Skip it.", "feature", "blog"],
  ["Need a website. I had asked for a blog earlier, not needed now.", "feature", "blog"],
  ["Need a website. My partner had asked for a blog.", "feature", "blog"],
  ["Need a website. The client had asked for a blog.", "feature", "blog"],
  ["Need a website. Rahul had suggested login.", "feature", "login"],
])("isn't confirmed: %s", (text, field, value) => {
  expect(confirmed(localAnalysis(text).items)).not.toContain(value);
  expect(confirmed(live(text, [[field, value]]))).not.toContain(value);
});

it("confirms the new page count, not the old one", () => {
  const items = live("We had said 7 pages, make it 4. Website with testimonials. Budget stays 30k.", [["pages", "7"], ["pages", "4"]]);
  expect(confirmed(items)).not.toContain("7");
  expect(confirmed(live("We had said 7 pages, make it 4. Website with testimonials.", [["pages", "4"]]))).toContain("4");
});

// A budget in the same sentence as an old project.
it.each([
  ["I had an app made last year, budget ₹50,000 for a website.", ["₹50,000", "website"]],
  ["I had an app made last year, budget 50k for the website.", ["50k", "website"]],
  ["I had an app made last year, budget is Rs 1,50,000 for the new website.", ["website"]],
])("starts a new request: %s", (text, want) => {
  const got = confirmed(localAnalysis(text).items);
  expect(got).toEqual(expect.arrayContaining(want));
  expect(got).not.toContain("app");
});
it("keeps the old project's price in the past", () => {
  expect(confirmed(localAnalysis("I had an app made last year, budget ₹2,00,000 for the app. Need a website.").items)).toEqual(["website"]);
});

// A later "but", "not" or "now" about something else doesn't change the earlier wish.
it.each([
  ["Need a website. I had asked for a blog, but no login.", ["blog"]],
  ["Need a website. I had asked for a blog and login, not a cart.", ["blog", "login"]],
  ["Need a website. We had requested login and blog earlier.", ["blog", "login"]],
  ["Need a website. I had asked for a blog before launch.", ["blog"]],
  ["Need a website. I had asked for a blog, don't add search.", ["blog"]],
  ["Need a website. I had asked for a blog and now a contact form.", ["blog", "contact form"]],
  ["Need a website. I had mentioned a 50k budget, but I also want login.", ["50k", "login"]],
  ["Need a website. I had mentioned a 50k budget, but we need 5 pages.", ["50k"]],
  ["Need a website. I had asked for a blog, login not needed.", ["blog"]],
  ["Need a website. I had asked for a blog and login but skip login.", ["blog"]],
  ["Need a website. I had asked for a blog. Login is not needed now.", ["blog"]],
  ["Need a website. I had asked for a blog, and don't forget the login.", ["blog", "login"]],
  ["Need a website. I had mentioned a 50k budget, now 10 products are ready.", ["50k"]],
  ["Need a website. I had mentioned a 50k budget, but now I want login.", ["50k"]],
])("keeps the earlier wish: %s", (text, want) => {
  expect(confirmed(localAnalysis(text).items)).toEqual(expect.arrayContaining(want));
});

it.each([
  ["Need a website. I had asked for a blog and login, but not needed now.", "feature", ["blog", "login"]],
  ["Need a website. I had asked for a blog and login but skip both.", "feature", ["blog", "login"]],
  ["Need a website. I had asked for a blog and login but skip login.", "feature", ["login"]],
  ["Need a website. I had asked for a blog but I don't need it anymore.", "feature", ["blog"]],
  ["Need a website. I had asked for a blog, but forget the blog.", "feature", ["blog"]],
  ["Need a website. I had asked for a blog, but now I want a gallery instead.", "feature", ["blog"]],
  ["Need a website. I had asked for a blog but changed my mind.", "feature", ["blog"]],
  ["Need a website. I had asked for a blog. Not needed now.", "feature", ["blog"]],
  ["Need a website. I had asked for a blog. We don't want it anymore.", "feature", ["blog"]],
  ["Need a website. I had asked for a blog lekin ab nahi chahiye.", "feature", ["blog"]],
  ["Need a website. I had asked for a blog but rehne do.", "feature", ["blog"]],
  ["Need a website. I had asked for a blog. Drop the blog.", "feature", ["blog"]],
  ["Need a website. I had asked for a blog but we don't need the blog.", "feature", ["blog"]],
  ["Need a website. I had asked for a blog but the blog is not needed.", "feature", ["blog"]],
  ["Need a website. I had asked for a blog but now I want a gallery instead of the blog.", "feature", ["blog"]],
  ["Need a website. We had said 50k but make it ₹70,000.", "budget", ["50k"]],
  ["Need a website. We had said 50k but now 70k.", "budget", ["50k"]],
  ["Need a website. We had said 50k, actually 70k.", "budget", ["50k"]],
  ["Need a website. We had said 7 pages but now 4 pages.", "pages", ["7"]],
])("still sees the change: %s", (text, field, dropped) => {
  for (const value of dropped) {
    expect(confirmed(localAnalysis(text).items)).not.toContain(value);
    expect(confirmed(live(text, [[field, value]]))).not.toContain(value);
  }
});

it("doesn't read \"instead of a cart\" as dropping the blog", () => {
  const blog = localAnalysis("Need a website. I had asked for a blog instead of a cart.").items.find((i) => i.value === "blog");
  expect(blog?.reason).not.toContain("changed this afterwards");
});

it("doesn't read \"no blog comments\" as dropping the blog", () => {
  expect(confirmed(live("Need a website. I had asked for a blog. No blog comments please.", [["feature", "blog"]]))).toContain("blog");
});
