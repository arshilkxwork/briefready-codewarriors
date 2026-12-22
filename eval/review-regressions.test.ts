import { expect, it } from "vitest";
import { mask } from "../lib/mask";
import { localAnalysis, localProposals } from "../lib/local";
import { buildAnalysis, prepare } from "../lib/pipeline";
import { expandReply } from "../lib/templates";
import { amount, budgetLimit, comparePrice } from "../lib/quote";

it.each(["Build 3 pages for login road map", "Need 5 Pages Home Page Block", "Need 10 item menu design lane"])("preserves scope in %s", text => {
  expect(mask(text).masked).toBe(text);
});
it.each(["Sector 14, Gurgaon", "Sector 14A, Noida", "23 MG Road", "42, Park street"])("masks %s", address => {
  expect(mask("Need a website in " + address).masked).toBe("Need a website in [ADDRESS_1]");
});

it.each(["Bina blog and login ke", "Bina login aur blog ke", "Bina login, blog ke", "Don't add login or blog", "Skip login, blog", "Avoid login and blog", "Don't include login or blog"])("excludes both items in %s", line => {
  const { items } = localAnalysis("Need a website. " + line + ". Add a gallery.");
  for (const value of ["login", "blog", "gallery"]) {
    expect(items.find(i => i.value === value)).toMatchObject({ status: "Confirmed", polarity: value === "gallery" ? "include" : "exclude" });
  }
});
it.each(["1,50,000", "1,25,50,000", "1,500,000"])("keeps grouped budget %s in one answer", value => {
  const questions = ["budget", "pages"].map(text => ({ id:text, text, field:"budget" as const, options:[], itemId:null, allowsFreeText:true }));
  expect(expandReply("1 " + value + ", 2 5", questions)).toContain("A: " + value + "\nQ: pages\nA: 5");
});

it.each(["an", "the", ""])("replaces only the corrected deliverable with article '%s'", article => {
  const prep = prepare("I want a logo and a website, no wait, " + article + " app.");
  const proposals = localProposals(prep);
  proposals.find(p => p.value === "app")!.supersedes = [{ value:"website", quote:"website" }];
  const {items} = buildAnalysis(prep, proposals, {kind:"live", model:"fixture"});
  expect(items.map(i => i.value)).toEqual(["logo","app"]);
  expect(items[1]).toMatchObject({status:"Confirmed", history:[{value:"website",reason:"superseded"}]});
});
it("keeps feature lists distinct from reference sites", () => {
  const {items} = localAnalysis("Need a website with features like login and blog.");
  expect(items.map(i => i.status)).toEqual(["Confirmed","Confirmed","Confirmed"]);
  expect(localAnalysis("Need a website like Zomato.").items[0].status).toBe("Unclear");
});
it.each([["pages","5 pages","10 pages"],["budget","50k","60k"],["deadline","5 March","10 March"]])("keeps the requested %s", (field, yes, no) => {
  const items = localAnalysis("Need a website. Need " + yes + ", not " + no + ".").items.filter(i=>i.field===field);
  expect(items.map(i=>[i.quote,i.status,i.polarity])).toEqual([[yes,"Confirmed","include"],[no,"Confirmed","exclude"]]);
});
it("recognizes a price for pages and avoids years and phones", () => {
  for (const n of ["50000","2026","9876543210"]) {
    const budgets = localAnalysis("Need a website. " + n + " for 5 pages.").items.filter(i=>i.field==="budget");
    expect(budgets.map(i=>i.value)).toEqual(n==="50000"?[n]:[]);
  }
});
it("supports cr in quotes and requests", () => {
  expect(amount("50 cr")).toEqual(amount("50 crore"));
  expect(budgetLimit(localAnalysis("Website. Budget under 50 cr.").items)?.cents).toBe(amount("50 crore")!.cents);
});
it.each(["₹49k","Rs 49k"])("compares %s against an unspecified currency", text => {
  const limit = budgetLimit(localAnalysis("Website. Budget under 50k.").items);
  expect(comparePrice(limit!,text)).toContain("₹49,000 fits");
});
it("also resolves an adjacent local correction without model history", () => {
  const {items} = localAnalysis("I want a website, no wait, an app.");
  expect(items).toHaveLength(1);
  expect(items[0]).toMatchObject({value:"app", status:"Confirmed", history:[{value:"website"}]});
});
it("does not exclude the new instruction or turn a ceiling into an exclusion", () => {
  const {items} = localAnalysis("Website. Bina login aur blog ke, add gallery. Not more than 5 pages.");
  expect(items.find(i=>i.value==="gallery")).toMatchObject({polarity:"include",status:"Confirmed"});
  expect(items.find(i=>i.field==="pages")).toMatchObject({polarity:"include",qualifier:"at_most"});
});

it.each(["Skip login, gallery is a must", "Don't add login, gallery is needed", "Avoid login, gallery chahiye", "Bina login, gallery chahiye", "Skip login and gallery is needed", "Skip login, blog, gallery is a must"])("keeps the new request after an exclusion: %s", line => {
  const {items} = localAnalysis("Need a website. " + line + ".");
  expect(items.find(i=>i.value==="gallery")).toMatchObject({polarity:"include",status:"Confirmed"});
  expect(items.find(i=>i.value==="login")).toMatchObject({polarity:"exclude",status:"Confirmed"});
});
it.each(["42 mg road", "23 park street", "7 Lake view road"])("still masks an address typed without capitals: %s", address => {
  expect(mask("My shop is at " + address + ".").masked).toBe("My shop is at [ADDRESS_1].");
  expect(mask("Need 5 pages " + address + ".").masked).toBe("Need 5 pages [ADDRESS_1].");
});
it.each(["features like Swiggy", "pages like zomato"])("asks about a reference in '%s'", text => {
  expect(localAnalysis("Need a website with " + text + ".").items[0].status).toBe("Unclear");
});
it.each(["No login for 5 pages", "Skip login on 5 pages"])("does not negate a quantity in %s", line => {
  const {items} = localAnalysis("Need a website. " + line + ".");
  expect(items.find(i => i.value === "login")?.polarity).toBe("exclude");
  expect(items.find(i => i.field === "pages")).toMatchObject({status:"Confirmed", polarity:"include"});
});
