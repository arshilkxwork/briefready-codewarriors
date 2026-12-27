import { describe, expect, it } from "vitest";
import { align, clock, evidenceIn } from "@/lib/evidence";
import { changeOrderText, compareScope, laterMessage, saveVersion } from "@/lib/changes";
import { localAnalysis } from "@/lib/local";

const cues = [
  { text: "Hi, I need a website for my bakery.", start: 0, end: 4 },
  { text: "Five pages and a vilog.", start: 4, end: 9 },
  { text: "Budget is under 40k.", start: 9, end: 12 },
  { text: "Maybe a login later, but no login now.", start: 65, end: 70 },
];
const heard = cues.map((c) => c.text).join(" ");
const at = (text: string, words: string, transcript = text, nth = 0) => {
  let start = -1;
  for (let i = 0; i <= nth; i++) start = text.indexOf(words, start + 1);
  if (start < 0) throw new Error(`“${words}” isn't in the text`);
  return evidenceIn({ transcript, cues }, text)(start, start + words.length);
};

describe("Where a decision was said", () => {
  it("finds the part of the recording each quote came from", () => {
    expect(at(heard, "website")).toEqual({ start: 0, corrected: false });
    expect(at(heard, "Budget is under 40k")).toEqual({ start: 9, corrected: false });
    expect(clock(at(heard, "Maybe a login later")!.start)).toBe("1:05");
  });

  it("tells repeated words apart", () => {
    const text = "Budget is 40k. No, wait. Budget is 50k.";
    const said = evidenceIn({ transcript: text, cues: [{ text: "Budget is 40k.", start: 1, end: 3 }, { text: "No, wait. Budget is 50k.", start: 7, end: 9 }] }, text);
    expect(said(0, 6)?.start).toBe(1);
    expect(said(text.lastIndexOf("Budget"), text.length)?.start).toBe(7);
  });

  it("keeps the moment when the words around it, or the words themselves, were corrected", () => {
    const text = heard.replace("vilog", "blog").replace("Five pages", "5 pages").replace("under 40k", "under ₹45,000");
    expect(at(text, "blog")).toEqual({ start: 4, corrected: true });
    expect(at(text, "5 pages")).toEqual({ start: 4, corrected: true });
    expect(at(text, "under ₹45,000")).toEqual({ start: 9, corrected: true });
    expect(at(text, "no login now")).toEqual({ start: 65, corrected: false });
  });

  it("places a corrected first word and a fully rewritten note at the start", () => {
    expect(at(heard.replace("Hi, I need", "Hello, we want"), "Hello, we want")).toEqual({ start: 0, corrected: true });
    expect(at("Something else entirely", "else")).toEqual({ start: 0, corrected: true });
  });

  it("gives no moment to words typed before or after the note", () => {
    const text = `Need a website.\n${heard}\nAlso 12 pages.`;
    expect(at(text, "website", heard)).toBeNull();
    expect(at(text, "website", heard, 1)).toEqual({ start: 0, corrected: false });
    expect(at(text, "12 pages", heard)).toBeNull();
  });

  it("still finds spoken words after the request was edited, without claiming the edits", () => {
    const text = heard.replace("for my bakery", "for my bakery, with a shop");
    expect(at(text, "Budget is under 40k", heard)).toEqual({ start: 9, corrected: false });
    expect(at(text, "with a shop", heard)).toBeNull();
    // A new request isn't evidence just because it shares a word with an old recording.
    expect(at("I need a website with 9 pages", "website", heard)).toBeNull();
  });

  it("works in Hindi and without any timings", () => {
    const text = "दुकान के लिए वेबसाइट चाहिए। लॉगिन नहीं चाहिए।";
    const hindi = [{ text: "दुकान के लिए वेबसाइट चाहिए।", start: 0, end: 3 }, { text: "लॉगिन नहीं चाहिए।", start: 3, end: 5 }];
    const start = text.indexOf("लॉगिन");
    expect(evidenceIn({ transcript: text, cues: hindi }, text)(start, text.length)).toEqual({ start: 3, corrected: false });
    expect(evidenceIn({ transcript: text, cues: [] }, text)(start, text.length)).toEqual({ start: 0, corrected: false });
    expect(evidenceIn({ transcript: text, cues: [] }, `Need an app. ${text}`)(0, 11)).toBeNull();
  });

  it("lines up the longest shared run first", () => {
    expect(align(["a", "x", "b", "c"], ["b", "a", "b", "c"])).toEqual([1, -1, 2, 3]);
    expect(align(["a"], [])).toEqual([-1]);
  });

  it("stays quick on a 15-minute recording", () => {
    const long = Array.from({ length: 150 }, (_, i) => ({ text: `Page ${i} needs a photo and a price and a button.`, start: i * 6, end: i * 6 + 6 }));
    const text = long.map((c) => c.text).join(" ");
    const before = performance.now();
    const said = evidenceIn({ transcript: text, cues: long }, text);
    expect(said(text.indexOf("Page 149"), text.length)?.start).toBe(149 * 6);
    expect(performance.now() - before).toBeLessThan(500);
  });
});

describe("Voice evidence in a change order", () => {
  it("says where in the client's own voice note each change was said", () => {
    const baseline = saveVersion(localAnalysis("Need a website with login. 5 pages.").items)!;
    const message = "Please also add a gallery. Drop the login.";
    const later = laterMessage(baseline, message);
    const diff = compareScope(baseline, localAnalysis(later.text, later.clientName), later.text, later.start);
    const plain = changeOrderText(baseline, diff);
    expect(plain).toContain('(you wrote: "Please also add a gallery")');
    const spoken = changeOrderText(baseline, diff, undefined, (quote) => (quote.includes("gallery") ? "0:02" : null));
    expect(spoken).toContain('(your voice note, 0:02: "Please also add a gallery")');
    expect(spoken).toContain('(you wrote: "Drop the login")');
  });
});
