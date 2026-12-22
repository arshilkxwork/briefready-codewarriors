import { expect, it } from "vitest";
import { localAnalysis } from "../lib/local";
import { buildAnalysis, prepare } from "../lib/pipeline";
import type { Proposal } from "../lib/schema";

function proposed(text: string, field: Proposal["field"], value: string, quote: string) {
  return buildAnalysis(prepare(text), [{
    field,
    value,
    quote,
    polarity: "include",
    proposedStatus: "Confirmed",
    qualifier: "none",
    supersedes: [],
    note: "",
  }], { kind: "live", model: "test fixture" }).items[0];
}

it.each([
  ["Need a website. Client approved the website.", "deliverable", "website", "website"],
  ["Need a website. Client signed off on the website.", "deliverable", "website", "website"],
  ["Need a website. Client approved login.", "feature", "login", "login"],
  ["Need a website. Management approved the payment gateway.", "feature", "payment gateway", "payment gateway"],
  ["Need a website. Account approved the newsletter.", "feature", "newsletter", "newsletter"],
] as const)("does not treat words ending in 'nt' as negated approval in %s", (text, field, value, quote) => {
  const local = localAnalysis(text).items.find((i) => i.field === field && i.value.toLowerCase() === value);
  expect(local).toMatchObject({ status: "Confirmed", polarity: "include" });
  const live = proposed(text, field, value, quote);
  expect(live).toMatchObject({ status: "Confirmed", polarity: "include" });
});

it.each([
  ["Need a website. Payment gateway isn't approved.", "payment gateway"],
  ["Need a website. The client didn't sign off on login.", "login"],
  ["Need a website. The client didnt sign off on login.", "login"],
  ["Need a website. I won't approve the blog.", "blog"],
  ["Need a website. We cannot approve the newsletter.", "newsletter"],
  ["Need a website. Login is not yet approved.", "login"],
] as const)("still flags real negated approval in %s", (text, value) => {
  const local = localAnalysis(text).items.find((i) => i.value.toLowerCase() === value);
  expect(local?.status).toBe("Unclear");
  expect(proposed(text, "feature", value, value).status).toBe("Unclear");
});
