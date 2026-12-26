import { describe, expect, it } from "vitest";
import { localAnalysis } from "../lib/local";
import { budgetLimit, quoteVerdict } from "../lib/quote";
import { StoredDraft } from "../lib/storedDraft";
import { formatBriefMarkdown } from "../lib/templates";

const limit = budgetLimit(localAnalysis("Need a website. Budget under ₹50k.").items);
const ask = (price: string, more: Partial<Parameters<typeof quoteVerdict>[0]> = {}) => {
  const v = quoteVerdict({ limit, limitText: "under ₹50k", price, unclear: 0, proposed: 0, missing: 0, stale: false, ...more });
  return `${v.level}: ${v.word} · ${v.detail}`;
};
describe("Safe to quote?", () => {
  it("is safe only when the price fits and nothing waits for approval", () => {
    expect(ask("49999")).toBe("go: Safe · ₹49,999 fits (under ₹50k) and 0 unapproved items");
    expect(ask("49999", { unclear: 1 })).toBe("ask: Ask first · ₹49,999 fits, but 1 unclear item could change the work");
    expect(ask("49999", { unclear: 2, proposed: 1 })).toContain("2 unclear items and 1 unapproved proposal");
  });
  it("blocks a price over the limit, whatever else is open", () => {
    for (const more of [{}, { unclear: 3 }]) expect(ask("50000", more)).toBe("stop: Blocked · ₹50,000 breaks the client’s limit (under ₹50k)");
  });
  it("never says safe without a readable price, or after the request changed", () => {
    for (const price of ["", " ", "abc", "0", "-5", "$400", "40k-60k"]) expect(ask(price)).toMatch(/^ask: Enter your price/);
    expect(ask("49999", { stale: true })).toMatch(/^ask: Not yet/);
  });
  it("without a limit, reports only what is unclear", () => {
    expect(ask("", { limit: null })).toMatch(/^go: Nothing unclear/);
    expect(ask("", { limit: null, missing: 5 })).toBe("ask: Ask first · Nothing is unclear, but 5 details are missing and there is no price limit to check");
    expect(ask("", { limit: null, unclear: 1 })).toMatch(/^ask: Ask first/);
  });
});
it("writes Markdown that client text can't break", () => {
  const out = formatBriefMarkdown([{ key: "deliverable", label: "Project", value: "web*site* <b>x</b> | [a](b)", itemIds: [], edited: true }],
    [{ id: "1", text: "Login_page", edited: false }, { id: "2", text: " ", edited: false }], "# Hi\n\n- need `site`\n1. two");
  expect(out).toBe(["# Project brief (draft)", "", "- **Project:** web\\*site\\* \\<b\\>x\\</b\\> \\| \\[a\\](b) _(Proposed)_", "",
    "## Deliverables checklist", "", "- [ ] Login\\_page", "", "## Original request", "", "> \\# Hi  ", ">", "> \\- need \\`site\\`  ", "> 1\\. two"].join("\n"));
});
it("opens drafts saved before versions existed, and refuses a broken version", () => {
  const draft = { text: "a", analyzedText: "a", clientName: null, origin: { kind: "local" }, brief: [], generatedBrief: [], checklist: [], result: localAnalysis("Need a website.") };
  expect(StoredDraft.safeParse(draft).success).toBe(true);
  expect(StoredDraft.safeParse({ ...draft, baseline: null }).success).toBe(true);
  expect(StoredDraft.safeParse({ ...draft, baseline: { version: 1, savedAt: "x", items: [{ field: "nope" }], open: [] } }).success).toBe(false);
});
