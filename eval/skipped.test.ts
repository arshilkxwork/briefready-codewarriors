import { expect, it } from "vitest";
import { DEMO_ANSWERS, savedAnswer } from "../lib/savedAnswers";
import { buildAnalysis, prepare } from "../lib/pipeline";
import { addSkipped, SKIPPED_RULE } from "../lib/skipped";
import type { Proposal } from "../lib/schema";
import { expandReply } from "../lib/templates";

const README = DEMO_ANSWERS[1].text;
const p = (field: Proposal["field"], value: string, quote = value, more: Partial<Proposal> = {}): Proposal =>
  ({ field, value, quote, qualifier: "none", polarity: "include", proposedStatus: "Confirmed", supersedes: [], note: "", ...more });
function run(text: string, list: Proposal[]) {
  const prep = prepare(text);
  const before = buildAnalysis(prep, list, { kind: "live", model: "test" });
  return { before, after: addSkipped(prep, before) };
}
const added = (r: ReturnType<typeof run>) => r.after.items.filter((i) => i.rulesApplied.includes(SKIPPED_RULE));

it("adds the trainer's app back to the README message and asks about it", () => {
  const r = run(README, [p("deliverable", "website"), p("budget", "under 50k", "under 50k"), p("pages", "5", "5 pages"), p("feature", "login")]);
  expect(added(r)).toMatchObject([{ field: "deliverable", value: "app", status: "Unclear", proposedStatus: "Unclear", qualifier: "attributed" }]);
  expect(added(r)[0].reason).toContain("the AI left this out");
  expect(README.slice(added(r)[0].sourceStart, added(r)[0].sourceEnd)).toBe("app");
  expect(r.after.items.filter((i) => !added(r).includes(i))).toEqual(r.before.items);
  expect(r.after.questions.some((q) => q.itemId === added(r)[0].id)).toBe(true);
  expect(r.after.missingFields).toEqual(r.before.missingFields);
});
it("covers the saved README answer too", () => {
  expect(savedAnswer(README, null, "rate_limited")!.items.find((i) => i.value === "app")).toMatchObject({ status: "Unclear", qualifier: "attributed" });
});
it.each([
  ["Need a website. Maybe a blog later.", "blog"],
  ["Website chahiye. Shayad blog bhi.", "blog"],
  ["My partner wants an app but I only want a website.", "app"],
])("adds a skipped maybe or opinion: %s", (text, value) => {
  const site = /website/i.exec(text)![0];
  expect(added(run(text, [p("deliverable", site)]))).toMatchObject([{ value, status: "Unclear" }]);
});
it("works when the AI returned nothing for a lone opinion", () => {
  const r = run("My trainer thinks we need an app.", []);
  expect(added(r)).toMatchObject([{ value: "app", status: "Unclear" }]);
  expect(r.after.requestType).toBe("project");
});
it.each([
  ["the AI already listed it", README, [p("deliverable", "website"), p("feature", "mobile app", "My trainer thinks we need an app", { value: "app" }), p("feature", "login")]],
  ["the client wants the same thing", "Need an app. My trainer thinks we need an app.", [p("deliverable", "app", "Need an app")]],
  ["it is a polite phrase", "Mujhe ek chatbot chahiye. 2 hafte mein ho jaye to accha hai.", [p("deliverable", "chatbot"), p("deadline", "2 hafte", "2 hafte")]],
  ["it is a firm request the AI missed", "Need a website. Add a blog.", [p("deliverable", "website")]],
  ["it would give a second page count", "Need a website with 5 pages. My partner thinks 10 pages.", [p("deliverable", "website"), p("pages", "5", "5 pages")]],
  ["the client answered our question", "Need a website. My trainer thinks we need an app.\n\nClient's reply:\nQ: Do you want the app included?\nA: No", [p("deliverable", "website")]],
])("adds nothing when %s", (_, text, list) => {
  const r = run(text, list as Proposal[]);
  expect(r.after).toBe(r.before);
});
it("doesn't reopen the app once the client says no to it", () => {
  const { questions } = run(README, [p("deliverable", "website")]).after;
  const n = questions.findIndex((q) => /\bapp\b/.test(q.text)) + 1;
  expect(n).toBeGreaterThan(0);
  const text = `${README}\n\nClient's reply ${expandReply(`${n} No`, questions)}`;
  expect(text).toContain("A: No");
  expect(added(run(text, [p("deliverable", "website")])).map((i) => i.value)).toEqual(["login"]);
});
