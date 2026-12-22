import { it, expect } from "vitest";
import { sameRequest, StoredDraft } from "../lib/storedDraft";
import { localAnalysis } from "../lib/local";
import { buildBrief, buildChecklist } from "../lib/templates";

const text = "Need a website. Maybe login.";
const result = localAnalysis(text);
const generatedBrief = buildBrief(result.items).map(s => ({...s, edited:false}));
const draft = {
  text, analyzedText:text, clientName:null, result, origin:{kind:"local"}, generatedBrief,
  brief:generatedBrief.map(s => ({...s, edited:true, value:"My edit"})),
  checklist:buildChecklist(result.items).map(c => ({id:c.id, text:c.text, edited:false})),
};

it("restores valid manual changes", () => {
  expect(StoredDraft.parse(JSON.parse(JSON.stringify(draft)))).toEqual(draft);
});
it.each([{result:{}}, {result:{...result, items:[{}]}}, {result:{...result, questions:[null]}},
  {checklist:[{}]}, {brief:null}, {origin:{kind:"obsolete"}}])("rejects partial drafts %#", partial => {
  expect(StoredDraft.safeParse({...draft,...partial}).success).toBe(false);
});

const bakery = "Need a website for my bakery. Login can wait. Budget under 50k.";
it.each([bakery, bakery + " Need 5 pages.", bakery.replace("50k", "60k")])("keeps edits for the same request: %s", (next) => {
  expect(sameRequest(bakery, next)).toBe(true);
});
it.each(["Hi, we are a gym. Need an app by 15 March. Budget 2 lakh.", "Need a website for my salon. Budget under 30k."])("starts clean for another project: %s", (next) => {
  expect(sameRequest(bakery, next)).toBe(false);
});

it.each([["Website 50k","Website 60k"],["Website","Websites"],["Websites","Website"]])(
  "keeps a short draft after a single correction from %s to %s", (before, after) => {
    expect(sameRequest(before, after)).toBe(true);
  });
it("does not assume two unrelated requests with no long words are identical", () => {
  expect(sameRequest("ऐप","वेबसाइट")).toBe(false);
});
