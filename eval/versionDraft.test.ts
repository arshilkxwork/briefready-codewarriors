import { expect, it } from "vitest";
import { localAnalysis } from "../lib/local";
import { compareScope, laterMessage, nextVersion, saveVersion, changeCount } from "../lib/changes";
import { buildBrief, buildChecklist } from "../lib/templates";
import { budgetLimit } from "../lib/quote";
import { versionDraft } from "../lib/versionDraft";

it("projects the accepted scope into every downstream draft with original evidence", () => {
  const text = "Need a website. 5 pages with login. Budget under 50k.";
  const original = localAnalysis(text);
  const first = saveVersion(original.items)!;
  const message = "Please also add a gallery. Drop the login. Make it 7 pages now. Maybe a cart. Budget under 40k.";
  const later = laterMessage(first,message);
  const result = localAnalysis(later.text);
  const v2 = nextVersion(first,compareScope(first,result,later.text,later.start));
  const draft = versionDraft(v2, original, text, message);
  for (const i of draft.result.items) expect(draft.text.slice(i.sourceStart,i.sourceEnd)).toBe(i.quote);
  const fields = Object.fromEntries(buildBrief(draft.result.items).map(f=>[f.key,f.value]));
  expect(fields).toMatchObject({features:"gallery",notIncluded:"login",pages:"7 pages"});
  expect(buildChecklist(draft.result.items).map(c=>c.text)).toEqual(["Website","7 pages","Gallery","Not included: login"]);
  expect(budgetLimit(draft.result.items)?.cents).toBe(4000000);
  expect(draft.result.items.find(i=>i.value==="cart")?.status).toBe("Unclear");
  expect(changeCount(compareScope(v2,result,later.text,later.start))).toBe(0);
});
