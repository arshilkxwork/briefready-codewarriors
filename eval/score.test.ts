import { describe, expect, it } from "vitest";
import { scoreRequest } from "./score";
import type { GoldItem } from "./types";

const gold: GoldItem[] = [
  { field: "pages", value: "5", qualifier: "approximate", polarity: "include", status: "Confirmed", speaker: "client", quote: "about 5 pages" },
  { field: "feature", value: "blog", qualifier: "tentative", polarity: "include", status: "Unclear", speaker: "client", quote: "Maybe a blog later" },
  { field: "feature", value: "login", qualifier: "excluded", polarity: "exclude", status: "Confirmed", speaker: "client", quote: "No login" },
];

describe("scoring", () => {
  it("a perfect prediction", () => {
    const s = scoreRequest(
      [
        { field: "pages", value: "5 pages", qualifier: "approximate", polarity: "include", status: "Confirmed" },
        { field: "feature", value: "blog", qualifier: "tentative", polarity: "include", status: "Unclear" },
        { field: "feature", value: "login", qualifier: "none", polarity: "exclude", status: "Confirmed" },
      ],
      gold,
    );
    expect(s).toEqual({ predictedConfirmed: 2, falseConfirmed: 0, goldConfirmed: 2, correctConfirmed: 2, overFlagged: 0 });
  });

  it("counts a lost qualifier and a confirmed 'maybe' as false confirmations", () => {
    const s = scoreRequest(
      [
        { field: "pages", value: "5", qualifier: "none", polarity: "include", status: "Confirmed" },
        { field: "feature", value: "blog", qualifier: "none", polarity: "include", status: "Confirmed" },
      ],
      gold,
    );
    expect(s.falseConfirmed).toBe(2);
    expect(s.correctConfirmed).toBe(0);
    // Only "No login" was omitted; the pages item was output as Confirmed (wrongly), not flagged.
    expect(s.overFlagged).toBe(1);
  });

  it("everything Missing: no false confirmations, zero coverage", () => {
    const s = scoreRequest([], gold);
    expect(s).toEqual({ predictedConfirmed: 0, falseConfirmed: 0, goldConfirmed: 2, correctConfirmed: 0, overFlagged: 2 });
  });

  it("duplicates match only once", () => {
    const p = { field: "feature" as const, value: "login", qualifier: "excluded" as const, polarity: "exclude" as const, status: "Confirmed" as const };
    const s = scoreRequest([p, p], gold);
    expect(s.correctConfirmed).toBe(1);
    expect(s.falseConfirmed).toBe(1);
  });
});
