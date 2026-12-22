import { expect, it } from "vitest";
import { localAnalysis } from "../lib/local";
import { buildAnalysis, prepare } from "../lib/pipeline";
import { addSkipped } from "../lib/skipped";

const find = (text: string, value: string) => localAnalysis(text).items.filter((i) => i.value.toLowerCase() === value);

it.each([
  ["Need a website. Papa ne bola blog bhi chahiye.", "blog"],
  ["Website chahiye. Boss ne kaha app banao.", "app"],
  ["Website chahiye. Usne bola app bhi chahiye.", "app"],
  ["Website chahiye. Unhone kaha login bhi chahiye.", "login"],
  ["Website chahiye. Rahul ne suggest kiya chatbot.", "chatbot"],
  ["Need a website. Mera partner bol raha hai blog bhi daal do.", "blog"],
  ["Website chahiye. Meri wife keh rahi hai login bhi ho.", "login"],
  ["Website chahiye. Blog bhi chahiye papa bol rahe hain.", "blog"],
  ["Need a website. Mere bhai ko lagta hai app chahiye.", "app"],
  ["Website chahiye. Mera dost chahta hai ki app bhi ho.", "app"],
  ["Need a website. Partner ke hisaab se app chahiye.", "app"],
])("keeps someone else's Hinglish opinion unclear: %s", (text, value) => {
  expect(find(text, value)).toMatchObject([{ status: "Unclear", qualifier: "attributed" }]);
  expect(find(text, "website")).toMatchObject([{ status: "Confirmed" }]);
});

it.each([
  "Maine bola tha website chahiye.",
  "Mai ne bola website chahiye.",
  "Humne kaha tha website chahiye.",
  "Hum ne bola tha website chahiye.",
  "Mein bol raha hoon website chahiye.",
  "Ap ne bola tha 5 din, website chahiye.",
  "Main bol raha hoon website chahiye.",
  "Mujhe lagta hai website chahiye.",
  "Hame lagta hai website chahiye.",
  "Hum chahte hain ek website.",
  "Mere hisaab se website chahiye.",
  "Budget ke hisaab se website bana do.",
  "Papa ne bola app chahiye lekin mujhe website chahiye.",
])("keeps the client's own Hinglish request confirmed: %s", (text) => {
  expect(find(text, "website")).toMatchObject([{ status: "Confirmed" }]);
});

it("lowers the AI's Confirmed and restores the opinion when the AI skips it", () => {
  const text = "Need a website. Papa ne bola blog bhi chahiye.";
  const p = (field: "deliverable" | "feature", value: string) => ({ field, value, quote: value, qualifier: "none" as const,
    polarity: "include" as const, proposedStatus: "Confirmed" as const, supersedes: [], note: "" });
  const live = { kind: "live" as const, model: "test" };
  const prep = prepare(text);
  for (const list of [[p("deliverable", "website"), p("feature", "blog")], [p("deliverable", "website")]]) {
    expect(addSkipped(prep, buildAnalysis(prep, list, live)).items.map((i) => [i.value, i.status]))
      .toEqual([["website", "Confirmed"], ["blog", "Unclear"]]);
  }
});
