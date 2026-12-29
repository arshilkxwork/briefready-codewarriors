import { expect, it } from "vitest";
import { localAnalysis } from "../lib/local";
import { compareScope, laterMessage, nextVersion, saveVersion, unmatched } from "../lib/changes";
import { buildAnalysis, prepare } from "../lib/pipeline";
import { withMissed } from "../lib/notInBrief";
import { versionDraft } from "../lib/versionDraft";
import { conflictingScope } from "../lib/rejection";

const intro = "Need a website with a contact form. ";
const analysis = (text:string) => withMissed(text,localAnalysis(text));
it.each(["Leave out login and blog.", "Please leave out login, blog and gallery.",
  "Get rid of login and blog.", "Do not build login or blog.", "No need for login or blog.",
  "Don't add login or blog.", "Please drop login and blog."])("excludes the entire list in %s",phrase=>{
  const text=intro+phrase+" Add booking.";
  const items=analysis(text).items;
  for(const value of ["login","blog",...(phrase.includes("gallery")?["gallery"]:[])]){
    const item=items.find(i=>i.value===value)!;
    expect(item).toMatchObject({status:"Confirmed",polarity:"exclude"});
    expect(conflictingScope(text,[{...item,polarity:"include"}])).toBeTruthy();
    for(const quote of [phrase,value]){
      const proposals=["website",value].map(v=>({field:v==="website"?"deliverable" as const:"feature" as const,
        value:v,quote:v==="website"?v:quote,polarity:"include" as const,qualifier:"none" as const,proposedStatus:"Confirmed" as const,note:"",supersedes:[]}));
      expect(buildAnalysis(prepare(text),proposals,{kind:"live",model:"fixture"}).items.find(i=>i.value===value)?.status).toBe("Unclear");
    }
  }
  for(const v of ["booking","contact form"])expect(items.find(i=>i.value===v)).toMatchObject({polarity:"include",status:"Confirmed"});
});
it.each(["Don't leave out login and blog.","Never leave out login and blog.","No need to leave out login and blog."])("protects negated orders in %s",phrase=>{
  expect(analysis(intro+phrase).items.filter(i=>i.polarity==="exclude" && i.status==="Confirmed")).toHaveLength(0);
});
it.each(["Login was for the old site.", "Login and blog were only for our previous app.", "Login was part of the old website.", "Login was for the earlier quote."])("keeps historical features open in %s",phrase=>{
  const items=analysis(intro+phrase+" Add booking.").items;
  expect(items.find(i=>i.value==="Login")).toMatchObject({status:"Unclear"});
  const stale = {...items.find(i=>i.value==="Login")!,status:"Confirmed" as const};
  expect(conflictingScope(intro+phrase+" Add booking.",[stale])).toBe("Login");
  if(phrase.includes("blog"))expect(items.find(i=>i.value==="blog")).toMatchObject({status:"Unclear"});
  expect(items.find(i=>i.value==="booking")).toMatchObject({status:"Confirmed"});
});
const original=intro+"Add a gallery. 5 pages.";
const prior=analysis(original);
const base=saveVersion(prior.items)!;
function compare(message:string,b=base){
  const l=laterMessage(b,message);
  const r=analysis(l.text);
  return {d:compareScope(b,r,l.text,l.start),rest:unmatched(r,l.text,l.start)};
}
it.each(["Two more pages.","Add two more pages.","Please add two pages.","2 more pages. Leave out gallery and contact form.","Two more pages. Leave out gallery and contact form."])("handles exact changes and replay in %s",message=>{
  const {d,rest}=compare(message);
  expect(d.changed.map(c=>c.after.value)).toEqual(["7"]);
  expect(d.open).toHaveLength(0);
  expect(rest).toEqual([]);
  if(message.includes("gallery"))expect(d.dropped.map(x=>x.before.value).sort()).toEqual(["contact form","gallery"]);
  const next=nextVersion(base,d);
  expect(compare(message,next).d.changed).toHaveLength(0);
  expect(compare("2 more pages.",next).d.changed).toHaveLength(0);
  expect(versionDraft(next,prior,original,message).result.items.find(i=>i.field==="pages")?.reason).toContain("5 + 2 = 7");
});
it.each(["Maybe two more pages.","Two more pages. Actually make it eight pages.","Two more pages if affordable.","Two more pages. Only if there's time."])("asks on ambiguous changes in %s",m=>{
  expect(compare(m).d.changed).toHaveLength(0);
  expect(compare(m).d.open.length).toBeGreaterThan(0);
});

it.each(["We should leave out login and blog.","We need to leave out login and blog."])("keeps a removal instruction together in %s",phrase=>{
  const items=analysis(intro+phrase).items;
  for(const value of ["login","blog"])expect(items.find(i=>i.value===value)).toMatchObject({status:"Confirmed",polarity:"exclude"});
});
it("a condition after the list applies to both exclusions",()=>{
  const items=analysis(intro+"Leave out login and blog if time is short.").items;
  for(const value of ["login","blog"])expect(items.find(i=>i.value===value)?.status).toBe("Unclear");
});
it.each(["Leave out login and add gallery.","Leave out login, gallery is required.","Leave out login, but include gallery."])("stops at the next instruction in %s",phrase=>{
  const items=analysis(intro+phrase).items;
  expect(items.find(i=>i.value==="gallery")).toMatchObject({status:"Confirmed",polarity:"include"});
});

it("checks currency-free conditional lakh shorthand before quoting",()=>{
  const budgets=analysis(intro+"Can spend 2.5L, 3L if its really good.").items.filter(i=>i.field==="budget");
  expect(budgets).toMatchObject([{value:"2.5L",status:"Unclear"}]);
  expect(budgets[0].reason).toContain("3L");
  expect(analysis(intro+"Can spend 2.5L, 3L if its really good.").items.filter(i=>i.field==="feature").map(i=>i.value)).toEqual(["contact form"]);
  const features=analysis(intro+"Can spend 2.5L, 3L if you add a gallery.").items.filter(i=>i.field==="feature");
  expect(features.some(i=>i.value==="gallery")).toBe(true);
  expect(features.map(i=>i.value)).toEqual(["contact form","gallery"]);
  expect(features[1].status).toBe("Unclear");
});
it("does not turn conditional rupee-prefixed lakh amounts into features",()=>{
  const text=intro+"We can spend ₹2.5L, ₹3L if its really good.";
  const items=analysis(text).items;
  expect(items.filter(i=>i.field==="budget")).toMatchObject([{value:"₹2.5L",status:"Confirmed"}]);
  expect(items.filter(i=>i.field==="feature").map(i=>i.value)).toEqual(["contact form"]);
  const withFeature=analysis(intro+"We can spend ₹2.5L, ₹3L if you add a gallery.").items;
  expect(withFeature.filter(i=>i.field==="feature").map(i=>i.value)).toEqual(["contact form","gallery"]);
  expect(withFeature.find(i=>i.value==="gallery")?.status).toBe("Unclear");
});
it.each(["Don't add checkout until launch.","Do not add checkout, until the bank signs off."])("preserves the direction of a temporary refusal in %s",phrase=>{
  expect(analysis(intro+phrase).items.find(i=>i.value==="checkout")).toMatchObject({status:"Unclear",polarity:"exclude"});
});
