import { expect, it } from "vitest";
import { localAnalysis } from "../lib/local";

const businesses = [
  "restaurant",
  "cafe",
  "shop",
  "store",
  "startup",
  "clinic",
  "hospital",
  "hotel",
  "gym",
  "salon",
  "bakery",
  "ngo",
];

it.each(businesses)("confirms direct request from our %s", (biz) => {
  const { items } = localAnalysis(`Our ${biz} wants a website.`);
  expect(items.find((i) => i.value.toLowerCase() === "website")).toMatchObject({
    status: "Confirmed",
    polarity: "include",
  });
  expect(items.some((i) => i.rulesApplied.includes("attributed"))).toBe(false);
});

it("keeps reported requests unclear for staff and third parties", () => {
  expect(localAnalysis("My shop manager wants an app.").items).toMatchObject([
    { value: "app", status: "Unclear", qualifier: "attributed" },
  ]);
  expect(localAnalysis("Their restaurant wants a website.").items).toMatchObject([
    { value: "website", status: "Unclear", qualifier: "attributed" },
  ]);
});
