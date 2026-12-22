import { expect, it } from "vitest";
import { localAnalysis } from "../lib/local";

it.each([
  "Need a website. Budget 50k ke aas paas.",
  "Need a website. Budget kareeban 50k.",
  "Need a website. Budget 50k ish.",
])("marks budget approximate in %s", (text) => {
  const { items } = localAnalysis(text);
  expect(items.find((i) => i.value.toLowerCase() === "website")).toMatchObject({
    status: "Confirmed",
    polarity: "include",
  });
  expect(items.find((i) => i.field === "budget")).toMatchObject({
    status: "Confirmed",
    qualifier: "approximate",
  });
});
