import { expect, it } from "vitest";
import { localAnalysis } from "../lib/local";

it.each([
  "Need a website bina login ke.",
  "Login ke bina website chahiye.",
])("excludes login without excluding website in %s", (text) => {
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
