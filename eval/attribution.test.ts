import { expect, it } from "vitest";
import { localAnalysis } from "../lib/local";
import { buildAnalysis, prepare } from "../lib/pipeline";

const speakers = ["My trainer", "Our customers", "Our staff", "My teacher", "The consultant",
  "Rahul", "Neha", "A visitor", "The board", "Our sales lead", "His architect", "The client",
  "Their accountant", "My partner", "The developers", "Our subscribers", "राहुल"];

it.each(speakers)("keeps %s's suggestion out of commitments in both paths", who => {
  for (const verb of ["thinks we need", "says we need", "wants", "think we need", "say we need", "want"]) {
    const text = who + " " + verb + " an app";
    const fixture = buildAnalysis(prepare(text), [{field:"deliverable", value:"app", quote:"app",
      proposedStatus:"Confirmed", qualifier:"none", polarity:"include", note:"", supersedes:[]}],
      {kind:"live", model:"fixture"});
    for (const draft of [localAnalysis(text),fixture]) {
      expect(draft.items[0], text).toMatchObject({status:"Unclear", qualifier:"attributed"});
    }
  }
});

it("keeps the client's own separate request", () => {
  const items = localAnalysis("Rahul wants an app. We really want a website.").items;
  expect(items.filter(i => i.status === "Confirmed").map(i => i.value)).toEqual(["website"]);
});

it("restores evidence omitted by a final-date-only proposal", () => {
  const text = "Website by 1 March, no wait, 15 March";
  const result = buildAnalysis(prepare(text), [{field:"deadline", value:"15 March", quote:"15 March",
    proposedStatus:"Confirmed", qualifier:"none", polarity:"include", note:"", supersedes:[]}],
    {kind:"live", model:"fixture"});
  expect(result.items[0].history).toMatchObject([{quote:"1 March",reason:"superseded"}]);
});
it("keeps the requested replacement separate from the old platform", () => {
  const items = localAnalysis("My current website is on Wix… Need a new one").items;
  expect(items.filter(i => i.status === "Confirmed").map(i => i.value)).toEqual(["website"]);
});
it("reads Hindi quantities and Hinglish ownership", () => {
  const items = localAnalysis("मुझे एक वेबसाइट चाहिए, 5 पेज, बजट 20 हजार. photos hum bhej denge").items;
  expect(items.filter(i => i.status === "Confirmed").map(i=>i.field)).toEqual(["deliverable","pages","budget","contentOwner"]);
});
it("keeps a reported list together until a direct request", () => {
  const items = localAnalysis("My trainer thinks we need an app, login and checkout, but I want a website.").items;
  expect(items.filter(i => i.status === "Confirmed").map(i => i.value)).toEqual(["website"]);
});

it.each([
  ["Our school wants a website with 5 pages.", ["website", "5"]],
  ["As requested, need a website.", ["website"]],
  ["My company wants an app with login.", ["app", "login"]],
  ["Need a website that feels modern and has a gallery.", ["website", "gallery"]],
] as const)("keeps direct scope confirmed in %s", (text, expected) => {
  const { items } = localAnalysis(text);
  expect(items.filter(i => i.status === "Confirmed").map(i => i.value)).toEqual(expected);
  expect(items.some(i => i.rulesApplied.includes("attributed"))).toBe(false);
});

it("keeps the trainer's opinion unclear", () => {
  expect(localAnalysis("My trainer thinks we need an app").items).toMatchObject([
    { value: "app", status: "Unclear", qualifier: "attributed" },
  ]);
});
