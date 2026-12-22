import { expect, it } from "vitest";
import { localAnalysis } from "../lib/local";

it.each([
  "Need a website. Login can wait.",
  "Need a website. Login is not a priority.",
  "Need a website. Login down the line.",
  "Need a website. Hold off on login.",
  "Need a website. Login dekh lenge.",
])("marks deferred feature unclear in %s", (text) => {
  const { items } = localAnalysis(text);
  expect(items.find((i) => i.value.toLowerCase() === "website")).toMatchObject({
    status: "Confirmed",
    polarity: "include",
  });
  expect(items.find((i) => i.value.toLowerCase() === "login")).toMatchObject({
    status: "Unclear",
    qualifier: "tentative",
  });
});
