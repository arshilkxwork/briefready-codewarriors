import { describe, expect, it } from "vitest";
import { localAnalysis } from "../lib/local";
import { buildAnalysis, prepare } from "../lib/pipeline";
import { statusLabel } from "../app/components/labels";
import { formatValue } from "../lib/templates";

const status = (text: string, value: string) => localAnalysis(text).items.find((i) => i.value.toLowerCase() === value)?.status;

describe("an earlier wish, then doubt about something else", () => {
  for (const rest of ["no longer need cart", "but not sure about chat", "but not sure about the chat", "but I'm not sure about chat", "no longer want login"])
    it(`keeps the blog: ${rest}`, () => expect(status(`Need a website. I had asked for a blog, ${rest}.`, "blog")).toBe("Confirmed"));
  for (const rest of ["no longer need it", "but not sure about it", "but not sure about the blog", "but not sure now", "no longer needed", "no longer need a blog", "no longer", "but we're not really sure about that"])
    it(`asks about the blog: ${rest}`, () => expect(status(`Need a website. I had asked for a blog, ${rest}.`, "blog")).toBe("Unclear"));
});

describe("a limit the AI read the wrong way round", () => {
  const read = (message: string, value: string, quote: string, qualifiers: string[]) => buildAnalysis(prepare(message), qualifiers.map((qualifier) => (
    { field: "pages" as const, value, quote, qualifier: qualifier as "at_most", polarity: "include" as const, proposedStatus: "Confirmed" as const, supersedes: [], note: "" })), { kind: "live", model: "m" }).items;
  for (const value of ["10", "10 pages", "At least 10 pages", "at most 10 pages"]) for (const wrong of ["at_most", "below"])
    it(`never shows ${wrong} for "At least 10 pages" (${value})`, () => {
      const [item] = read("Need a website. At least 10 pages.", value, "At least 10 pages", [wrong]);
      expect(item.status).toBe("Unclear");
      expect(item.qualifier).toBe("at_least");
      expect(formatValue(item).toLowerCase()).toBe("at least 10 pages");
      expect(statusLabel(item)).toBe("Unclear");
    });
  it("shows no limit when the client wrote none", () => {
    const [item] = read("Need a website with 10 pages.", "10 pages", "10 pages", ["at_most"]);
    expect([item.status, formatValue(item)]).toEqual(["Unclear", "10 pages"]);
  });
  it("isn't confirmed by a second, correct proposal for the same words", () => {
    for (const order of [["at_most", "at_least"], ["at_least", "at_most"]]) {
      const items = read("Need a website. At least 10 pages.", "10 pages", "At least 10 pages", order);
      expect(items.map((i) => [i.status, i.qualifier])).toEqual([["Unclear", "at_least"]]);
    }
  });
});
