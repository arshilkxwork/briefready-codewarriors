import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { buildAnalysis, prepare } from "../lib/pipeline";
import { budgetLimit, comparePrice } from "../lib/quote";
import { SAMPLES } from "../lib/samples";
import { DEMO_ANSWERS, savedAnswer } from "../lib/savedAnswers";

describe("saved AI answers", () => {
  it.each(DEMO_ANSWERS)("still matches its text and today's rules: $text", ({ text, response }) => {
    for (const i of response.items) expect(text.slice(i.sourceStart, i.sourceEnd)).toBe(i.quote);
    const again = buildAnalysis(prepare(text), response.items.map((i) => ({ field: i.field, value: i.value, quote: i.quote,
      qualifier: i.qualifier, polarity: i.polarity, proposedStatus: i.proposedStatus, supersedes: [], note: "" })), { kind: "sample", model: null });
    expect(again.items.map((i) => [i.value, i.status, i.qualifier])).toEqual(response.items.map((i) => [i.value, i.status, i.qualifier]));
  });
  it("covers the README message and the 50k trap", () => {
    const readme = /^> (Need a website\..*)$/m.exec(readFileSync("README.md", "utf8"))![1].trim();
    for (const text of [readme, readme.replace("under 50k", "max 50k"), SAMPLES[0].text, SAMPLES[0].text + "\n"]) {
      expect(savedAnswer(text, null, "rate_limited")?.source, text).toMatchObject({ kind: "sample", model: "openai/gpt-oss-20b" });
    }
  });
  it("never answers an edited message, another client or an input error", () => {
    const text = SAMPLES[0].text;
    expect(savedAnswer(text.replace("50k", "60k"), null, "rate_limited")).toBeNull();
    expect(savedAnswer(text + " Add a blog.", null, "rate_limited")).toBeNull();
    expect(savedAnswer(text, null, "too_long")).toBeNull();
    const chat = SAMPLES.find((s) => s.id === "thread-tentative")!;
    expect(savedAnswer(chat.text, "Client", "timeout")?.items.length).toBeGreaterThan(0);
    expect(savedAnswer(chat.text, "You", "timeout")).toBeNull();
  });
  it("keeps the README price check working when the AI returns the limit word", () => {
    const [strict, inclusive] = [DEMO_ANSWERS[1], DEMO_ANSWERS[2]].map((d) => budgetLimit(d.response.items)!);
    expect(DEMO_ANSWERS[1].response.items.find((i) => i.field === "budget")?.value).toBe("under 50k");
    expect(comparePrice(strict, "50000")).toContain("breaks");
    expect(comparePrice(strict, "49999")).toContain("fits");
    expect(comparePrice(inclusive, "50000")).toContain("fits");
  });
  it("declines a budget value with two amounts", () => {
    const budget = DEMO_ANSWERS[1].response.items.find((i) => i.field === "budget")!;
    for (const value of ["under 50-60k", "50k to 60k", "under 50k for 5 pages", "under 50kg"]) expect(budgetLimit([{ ...budget, value }]), value).toBeNull();
  });
});
