import { expect, it } from "vitest";
import { localAnalysis } from "../lib/local";
import { buildAnalysis, prepare } from "../lib/pipeline";
import { budgetLimit } from "../lib/quote";
import type { Proposal } from "../lib/schema";

function proposed(text:string, value:string, quote:string, polarity:Proposal["polarity"]="include") {
  return buildAnalysis(prepare(text), [{field:"feature", value, quote, polarity, proposedStatus:"Confirmed",
    qualifier:"none", supersedes:[], note:""}], {kind:"live",model:"test fixture"}).items[0];
}

it.each([
  ["The client hasn't approved the payment gateway yet.", "payment gateway"],
  ["Login is not yet approved.", "login"],
  ["We're still awaiting approval for the newsletter.", "newsletter"],
  ["Login is mandatory unless we decide to use guest checkout.", "login"],
  ["Login is mandatory unless we decide to use guest checkout.", "checkout"],
  ["Without login except for staff.", "login"],
  ["Without login, except for staff.", "login"],
])("keeps decisions open in %s (%s)", (phrase, value) => {
  const text = "Need a website. " + phrase;
  const local = localAnalysis(text).items;
  expect(local[0]).toMatchObject({status:"Confirmed",value:"website"});
  expect(local.find(i=>i.value.toLowerCase() === value)?.status).toBe("Unclear");
  for (const quote of [value,phrase]) {
    const item = proposed(text,value,quote,phrase.startsWith("Without") ? "exclude" : "include");
    expect(item.status).toBe("Unclear");
    if (phrase.includes("unless")) expect(item.reason).toContain("guest checkout");
    if (phrase.includes("staff")) expect(item.reason).toContain("staff");
  }
});

it.each(["Don't remove the blog.", "Do not drop our blog.", "Never remove that blog."])("retains %s", phrase => {
  const text = "Need a website. " + phrase;
  for (const item of [localAnalysis(text).items[1], proposed(text,"blog","blog"), proposed(text,"blog",phrase)]) {
    expect(item).toMatchObject({status:"Confirmed", polarity:"include"});
  }
  expect(proposed(text,"blog","blog","exclude").status).toBe("Unclear");
});
it("does not lose the exclusion in another clause",()=>{
  expect(localAnalysis("Need a website. Remove the login but don't remove the blog.").items.map(i=>i.polarity))
    .toEqual(["include","exclude","include"]);
});
it.each([
  ["Five public pages plus two private pages.", "pages", ["five public pages","two private pages"]],
  ["2 public pages and 2 private pages.", "pages", ["2 public pages","2 private pages"]],
  ["Budget 40k for design and 15k for development.", "budget", ["40k for design","15k for development"]],
  ["Budget 40k for design and 40k for development.", "budget", ["40k for design","40k for development"]],
] as const)("retains separately labelled quantities in %s",(phrase,field,values)=>{
  const text = "Need a website. "+phrase;
  const items = localAnalysis(text).items.filter(i=>i.field===field);
  expect(items.map(i=>i.value.toLowerCase())).toEqual(values);
  for(const item of items) {
    expect(item.status).toBe("Confirmed");
    expect(text.slice(item.sourceStart,item.sourceEnd)).toBe(item.quote);
  }
  expect(budgetLimit(items)).toBeNull();
});
it.each(["40k for design and 15k for design", "40k or 15k", "5 pages and 8 pages"])("still challenges %s",phrase=>{
  expect(localAnalysis("Need a website. "+phrase).items[1].status).toBe("Unclear");
});
