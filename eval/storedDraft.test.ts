import { it, expect } from "vitest";
import { StoredDraft } from "../lib/storedDraft";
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
