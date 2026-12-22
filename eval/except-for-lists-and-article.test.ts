import { expect, it } from "vitest";
import { localAnalysis } from "../lib/local";

it.each([
  ["Need a website, except for a blog.", ["blog"]],
  ["Need a website, except for an admin panel.", ["admin panel"]],
  ["Build a website, except for the blog and search.", ["blog", "search"]],
  ["Build a website, except for login and blog.", ["login", "blog"]],
] as const)("excludes every item in %s", (text, excluded) => {
  const items = localAnalysis(text).items;
  expect(items.find((i) => i.field === "deliverable")).toMatchObject({ status: "Confirmed", polarity: "include" });
  for (const name of excluded) {
    expect(items.find((i) => i.value.toLowerCase() === name)).toMatchObject({ status: "Confirmed", polarity: "exclude" });
  }
});

it("does not extend 'except for' to a new sentence or 'and add' clause", () => {
  const s1 = localAnalysis("Build a website, except for the blog. Add search.").items;
  expect(s1.find((i) => i.value.toLowerCase() === "blog")).toMatchObject({ status: "Confirmed", polarity: "exclude" });
  expect(s1.find((i) => i.value.toLowerCase() === "search")).toMatchObject({ status: "Confirmed", polarity: "include" });

  const s2 = localAnalysis("Build a website, except for the blog, and add dark mode.").items;
  expect(s2.find((i) => i.value.toLowerCase() === "blog")).toMatchObject({ status: "Confirmed", polarity: "exclude" });
  expect(s2.find((i) => i.value.toLowerCase() === "dark mode")).toMatchObject({ status: "Confirmed", polarity: "include" });
});
