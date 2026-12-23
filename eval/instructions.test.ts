import { expect, it } from "vitest";
import { buildAnalysis, prepare } from "../lib/pipeline";
import type { Proposal } from "../lib/schema";

// What an AI that confirms everything would send.
const check = (text: string, items: [string, string][]) => buildAnalysis(prepare(text),
  items.map(([field, value]) => ({ field, value, quote: value, qualifier: "none", polarity: "include", proposedStatus: "Confirmed", supersedes: [], note: "" })) as Proposal[],
  { kind: "live", model: "m" }).items;

// "Fix it" doesn't say what to build.
it.each([
  ["We had a website built for 80k in 2021. We need a new app. Please fix it.", "fix it"],
  ["We need a new app. Please fix it.", "Please fix it"],
  ["Need a website. Just do it asap.", "do it asap"],
  ["Need a website. Can you build this for us?", "build this for us"],
  ["Need a website. Finish everything soon.", "Finish everything soon"],
  ["Need a website. Get it done.", "Get it done"],
  ["Website chahiye. Isko theek kar do.", "Isko theek kar do"],
  ["Website chahiye. Bana do please.", "Bana do please"],
])("isn't confirmed: %s", (text, value) => {
  const items = check(text, [["feature", value]]).filter((i) => i.field === "feature");
  expect(items.filter((i) => i.status === "Confirmed")).toEqual([]);
  expect(items[0]?.reason).toContain("doesn't say what is needed");
});

it.each([
  ["Need a website. Make it bilingual.", "Make it bilingual"],
  ["Need a website. Fix the checkout.", "Fix the checkout"],
  ["Need a website. Add login to it.", "Add login to it"],
  ["Need a website. Build this gallery.", "Build this gallery"],
  ["Need a website with a do it yourself guide.", "do it yourself guide"],
  ["Website chahiye. Gallery bana do.", "Gallery bana do"],
])("still confirmed: %s", (text, value) => {
  expect(check(text, [["deliverable", "website"], ["feature", value]]).find((i) => i.field === "feature")).toMatchObject({ status: "Confirmed" });
});

it("asks what should be done instead of offering it as a feature", () => {
  const text = "We need a new app. Please fix it.";
  const analysis = buildAnalysis(prepare(text), [{ field: "feature", value: "fix it", quote: "fix it", qualifier: "none", polarity: "include", proposedStatus: "Confirmed", supersedes: [], note: "" }], { kind: "live", model: "m" });
  const questions = analysis.questions.map((q) => q.text).join(" ");
  expect(questions).toContain("What exactly should be done?");
  expect(questions).not.toContain("Do you want fix it included");
});

// The live model files "fix it" under definition of done, not features.
it.each(["definitionOfDone", "deliverable", "platform", "style", "contentOwner", "feature"])("isn't confirmed as %s", (field) => {
  const items = check("We need a new app. Please fix it.", [["deliverable", "app"], [field, "fix it"]]);
  expect(items.filter((i) => i.status === "Confirmed").map((i) => i.value)).toEqual(["app"]);
});
it.each([
  ["Need a website. It is done when it goes live on my domain.", "goes live on my domain"],
  ["Need a website. Work is complete once I approve the final review.", "complete once I approve the final review"],
  ["Need a website. The project is finished when the site is live.", "finished when the site is live"],
])("still confirms a real definition of done: %s", (text, value) => {
  expect(check(text, [["deliverable", "website"], ["definitionOfDone", value]]).find((i) => i.field === "definitionOfDone")).toMatchObject({ status: "Confirmed" });
});
