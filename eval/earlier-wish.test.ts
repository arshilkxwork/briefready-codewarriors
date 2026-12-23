import { expect, it } from "vitest";
import { localAnalysis } from "../lib/local";
import { buildAnalysis, prepare } from "../lib/pipeline";
import type { Proposal } from "../lib/schema";

type Items = ReturnType<typeof localAnalysis>["items"];
const confirmed = (items: Items) => items.filter((i) => i.status === "Confirmed").map((i) => i.value.toLowerCase());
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
