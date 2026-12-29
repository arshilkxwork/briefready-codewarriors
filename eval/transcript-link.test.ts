import { describe, expect, it } from "vitest";
import { corrections } from "@/lib/evidence";
import { addTranscript, readTranscriptLink, takeTranscriptReply, transcriptPath, transcriptReply } from "@/lib/transcriptLink";

const HINDI = "मुझे दुकान के लिए वेबसाइट चाहिए। लॉगिन नहीं चाहिए। बजट ₹40,000 से कम।";
const open = (text: string) => readTranscriptLink(transcriptPath(text)!.slice("/transcript".length));

describe("A link where the client checks their transcript", () => {
  it("carries the exact text in the fragment, in any script", () => {
    for (const text of ["Need a website.\nNo login & under 50% off?", HINDI, "Café “quotes” 👍 <b>x</b>"]) {
      expect(open(text)).toBe(text);
      expect(transcriptPath(text)).toMatch(/^\/transcript#t1=[\w-]+$/);
    }
  });

  it("says when a transcript is empty or too long for a link", () => {
    expect(transcriptPath("  ")).toBeNull();
    expect(open("word ".repeat(1200))).toBe("word ".repeat(1200).trim());
    expect(transcriptPath("word ".repeat(2000))).toBeNull();
  });

  it("opens nothing from a cut or edited link", () => {
    for (const hash of ["", "#", "#t1=", "#t1=%%%", "#v1=abcd", "#t1=" + "a".repeat(9001), "#t1=gICA"]) expect(readTranscriptLink(hash), hash.slice(0, 20)).toBe("");
  });

  it("takes the client's text out of a pasted reply", () => {
    expect(takeTranscriptReply(transcriptReply(HINDI))).toBe(HINDI);
    const chat = `[27/12/26, 7:50 pm] Priya: ${transcriptReply("Five pages.\nNo login.")}\n[27/12/26, 7:52 pm] Priya: Thanks!`;
    expect(takeTranscriptReply(chat)).toBe("Five pages.\nNo login.");
    // The latest reply counts when a chat has two.
    expect(takeTranscriptReply(`${transcriptReply("4 pages")}\n\n${transcriptReply("5 pages")}`)).toBe("5 pages");
    expect(takeTranscriptReply("Five pages. No login.")).toBeNull();
    expect(takeTranscriptReply("My voice note, checked\n")).toBeNull();
  });

  it("keeps date-prefixed transcript lines while cutting real WhatsApp headers", () => {
    const dated = "Need a website.\n12/01/2027 launch date.\nBudget 50k.";
    expect(takeTranscriptReply(transcriptReply(dated))).toBe(dated);
    for (const line of ["12-01-2027 is the deadline.", "15.05.2027 handover.", "12/01/2027, 5:00 pm launch event."]) {
      const text = `Need a website.\n${line}`;
      expect(takeTranscriptReply(transcriptReply(text)), line).toBe(text);
    }
    for (const next of [
      "[27/12/26, 7:52 pm] Priya: Thanks!",
      "[27/12/2026, 7:52:10\u202fPM] Priya: Thanks!",
      "[7:52 pm, 27/12/2026] Priya: Thanks!",
      "27/12/26, 19:52 - Priya: Thanks!",
      "27/12/26, 7:52 pm - Priya: Thanks!",
      "\u200e[27/12/26, 7:52 pm] Priya: Thanks!",
    ]) {
      expect(takeTranscriptReply(`${transcriptReply("Need a website.\n12/01/2027 launch date.")}\n${next}`), next)
        .toBe("Need a website.\n12/01/2027 launch date.");
    }
  });
});

describe("Adding a transcript to a message", () => {
  it("goes under what was typed, and a correction takes its place", () => {
    expect(addTranscript("", "No login")).toBe("No login");
    const once = addTranscript("Need a website.\n", "Five vilogs");
    expect(once).toBe("Need a website.\nFive vilogs");
    expect(addTranscript(once + "\nThanks", "Five blogs, $& too", "Five vilogs")).toBe("Need a website.\nFive blogs, $& too\nThanks");
    // The old words were edited away, so nothing can be replaced.
    expect(addTranscript("Need an app.", "Five blogs", "Five vilogs")).toBe("Need an app.\nFive blogs");
  });
});

describe("What the review changed", () => {
  it("lists replaced, added and removed words in order", () => {
    expect(corrections("I need a vilog and five pages with login", "I need a blog and 5 pages. No shop"))
      .toEqual([{ heard: "vilog", now: "blog" }, { heard: "five", now: "5" }, { heard: "with login", now: "No shop" }]);
    expect(corrections("Need a website", "Need a small website please")).toEqual([{ heard: "", now: "small" }, { heard: "", now: "please" }]);
    expect(corrections("Need a a website", "Need a website")).toEqual([{ heard: "a", now: "" }]);
  });

  it("notices a changed currency, but not punctuation or capitals", () => {
    expect(corrections("Budget is £40,000", "Budget is ₹40,000")).toEqual([{ heard: "£", now: "₹" }]);
    expect(corrections("no login, five pages", "No login. Five pages!")).toEqual([]);
    expect(corrections("", "")).toEqual([]);
  });

  it("works in Hindi", () => {
    expect(corrections("बजट चालीस हजार रुपये है", "बजट पचास हजार रुपये है")).toEqual([{ heard: "चालीस", now: "पचास" }]);
  });
});
