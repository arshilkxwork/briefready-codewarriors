import { it,expect } from "vitest";
import { reviewPath, readReview } from "../lib/share";

it("round trips only selected content through a URL fragment", () => {
  const lines = ["वेबसाइट · 5 पेज", "Logo & menu #1", "Proposed · ₹20,000"];
  const link = new URL(reviewPath(lines)!, "https://example.com");
  expect(link.pathname + link.search).toEqual("/review");
  expect(readReview(link.hash)).toEqual(lines);
});
it("rejects malformed, empty and oversized reviews", () => {
  for (const hash of ["#v1=%", "#v1=[1]", "#v1={}", "#v1=[null]", "#v1=[]", "#v1="+"a".repeat(6100)]) expect(readReview(hash)).toEqual([]);
  expect(reviewPath([""])).toBeNull();
  expect(reviewPath(["x".repeat(601)])).toBeNull();
});
