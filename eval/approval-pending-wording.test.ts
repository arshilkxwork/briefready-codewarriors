import { expect, it } from "vitest";
import { localAnalysis } from "../lib/local";
import { buildAnalysis, prepare } from "../lib/pipeline";

function liveCheck(text: string, value: string) {
  return buildAnalysis(prepare(text), [
    { field: "deliverable", value: "website", quote: "website", polarity: "include", proposedStatus: "Confirmed", qualifier: "none", supersedes: [], note: "" },
    { field: "feature", value, quote: value, polarity: "include", proposedStatus: "Confirmed", qualifier: "none", supersedes: [], note: "" },
  ], { kind: "live", model: "test fixture" }).items.find((i) => i.value.toLowerCase() === value.toLowerCase())!;
}

it.each([
  ["Need a website. No approval yet for login.", "login"],
  ["Need a website. Login is awaiting client's approval.", "login"],
  ["Need a website. Login is pending the final board approval.", "login"],
  ["Need a website. Login hasn't actually been approved yet.", "login"],
  ["Need a website. Login hasn't formally been approved.", "login"],
  ["Need a website. Login is not really approved yet.", "login"],
  ["Need a website. We mustn't approve the blog yet.", "blog"],
] as const)("keeps %s unclear without marking it excluded", (text, value) => {
  const local = localAnalysis(text).items.find((i) => i.value.toLowerCase() === value)!;
  expect(local).toMatchObject({ status: "Unclear", polarity: "include" });
  const live = liveCheck(text, value);
  expect(live).toMatchObject({ status: "Unclear", polarity: "include" });
});

it.each([
  ["Need a website. Client approved the website and signed off on the blog.", "blog"],
  ["Need a website. Management approved the payment gateway.", "payment gateway"],
] as const)("still keeps approved wording confirmed in %s", (text, value) => {
  expect(localAnalysis(text).items.find((i) => i.value.toLowerCase() === value)).toMatchObject({ status: "Confirmed", polarity: "include" });
  expect(liveCheck(text, value)).toMatchObject({ status: "Confirmed", polarity: "include" });
});
