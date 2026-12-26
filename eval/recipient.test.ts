import { it, expect } from "vitest";
import { protectReview, unlockReview } from "../lib/recipient";
import { signedPath } from "../lib/approval";

const review = {id:"a".repeat(12), version:3, sig:"b".repeat(64), issued:1, expires:5, lines:["Pages · 7 pages","Project · वेबसाइट"]};
it("keeps the code and customer data out of the link, then restores the signed review",async()=>{
  const {path,code} = await protectReview(signedPath(review)!);
  expect(path).not.toContain(code);
  expect(path).not.toContain("Pages");
  expect(await unlockReview(path.slice(7),code)).toEqual(review);
});
it("rejects missing codes, other recipients, corrupt fragments and unsigned links",async()=>{
  const a = await protectReview(signedPath(review)!);
  const b = await protectReview(signedPath(review)!);
  expect(await unlockReview(a.path.slice(7),b.code)).toBeNull();
  expect(await unlockReview(a.path.slice(7),"")).toBeNull();
  expect(await unlockReview(a.path.slice(7,-5),a.code)).toBeNull();
  await expect(protectReview("/review#v1=abc")).rejects.toThrow();
});
