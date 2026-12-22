import { expect, it } from "vitest";
import { localAnalysis } from "../lib/local";

it.each([
  "Need a website. Login mat dalna.",
  "Need a website. Login mat karna.",
  "Need a website. Login mat rakhna.",
  "Need a website. Login mat banana.",
  "Need a website. Login rehne do.",
])("excludes feature in %s", (text) => {
  const { items } = localAnalysis(text);
  expect(items.find((i) => i.value.toLowerCase() === "website")).toMatchObject({
    status: "Confirmed",
    polarity: "include",
  });
  expect(items.find((i) => i.value.toLowerCase() === "login")).toMatchObject({
    status: "Confirmed",
    polarity: "exclude",
  });
});
