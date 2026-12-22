import { expect, it } from "vitest";
import { localAnalysis } from "../lib/local";
import { buildAnalysis, prepare } from "../lib/pipeline";

function proposed(text: string, value: string, quote: string) {
  return buildAnalysis(prepare(text), [{
    field: "feature",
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
  ["Need a website. Login hasn't been approved yet.", "login"],
  ["Need a website. Payment gateway has not been approved.", "payment gateway"],
  ["Need a website. The blog hasn't yet been approved.", "blog"],
  ["Need a website. Newsletter has not been signed off.", "newsletter"],
  ["Need a website. Booking hasn't been signed off yet.", "booking"],
] as const)("flags passive unapproved wording in %s", (text, value) => {
  const local = localAnalysis(text).items.find((i) => i.value.toLowerCase() === value);
  expect(local?.status).toBe("Unclear");
  expect(proposed(text, value, value).status).toBe("Unclear");
});

it("keeps approved website confirmed when login hasn't been approved yet", () => {
  const text = "Need a website. Client approved the website. Login hasn't been approved yet.";
  const items = localAnalysis(text).items;
  expect(items.find((i) => i.field === "deliverable")?.status).toBe("Confirmed");
  expect(items.find((i) => i.value.toLowerCase() === "login")?.status).toBe("Unclear");
});
