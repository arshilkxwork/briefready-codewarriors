import { expect, it, describe } from "vitest";
import { localAnalysis } from "../lib/local";
import { budgetLimit, checkPrice, quoteVerdict, amount } from "../lib/quote";
import { buildAnalysis, prepare } from "../lib/pipeline";
import type { Proposal } from "../lib/schema";
import { compareScope, laterMessage, nextVersion, saveVersion } from "../lib/changes";
import { versionDraft } from "../lib/versionDraft";
import { scopeCoverage } from "../lib/coverage";

const fixture = (field: Proposal["field"], value: string, quote = value, polarity: Proposal["polarity"] = "include", proposedStatus: Proposal["proposedStatus"] = "Confirmed"): Proposal => ({
  field, value, quote, polarity, proposedStatus, qualifier:"none", supersedes:[], note:"",
});
const checked = (text:string, ...p: Proposal[]) => buildAnalysis(prepare(text), [fixture("deliverable","website"), ...p], {kind:"live",model:"synthetic-fixture"});
const find = (text:string, value:string) => localAnalysis(text).items.find(i => i.value.toLowerCase() === value.toLowerCase());
describe("fresh judge cases: confirmed decisions require evidence", () => {
  it.each([
    ["Need a website. I haven't decided about the blog. We need a gallery.", "blog"],
    ["Need a website, but don't assume the booking feature yet.", "booking"],
    ["Need a website. I wouldn't mind having login, but I definitely need a contact form.", "login"],
  ])("keeps a deferred decision open in both paths: %s", (text,value) => {
    expect(find(text,value)?.status).toBe("Unclear");
    expect(checked(text,fixture("feature",value)).items.find(i=>i.value===value)?.status).toBe("Unclear");
  });
  it("does not mistake a double negative for optional", () => {
    const text = "Need a website. Login is not optional. Don't forget the contact form.";
    for (const r of [localAnalysis(text),checked(text,fixture("feature","Login"),fixture("feature","contact form"))]) {
      expect(r.items.filter(i=>i.field==="feature").map(i=>i.status)).toEqual(["Confirmed","Confirmed"]);
    }
  });
  it("does not invent a project from browsing interests", () => {
    const text = "I love seeing websites with good design, but I'm not hiring anyone.";
    expect(localAnalysis(text).requestType).toBe("no-clear-deliverable");
    expect(buildAnalysis(prepare(text), [fixture("deliverable","websites")], {kind:"live",model:"fixture"}).requestType).toBe("no-clear-deliverable");
    expect(find("I love seeing websites. Need a portfolio.","portfolio")?.status).toBe("Confirmed");
  });
  it("records an adjacent explicit page correction with grounded history", () => {
    const text = "I need 6 pages, actually make that 9. Budget below 40k. Need a website.";
    const r = localAnalysis(text);
    const pages = r.items.filter(i=>i.field==="pages");
    expect(pages).toHaveLength(1);
    expect(pages[0]).toMatchObject({value:"9",status:"Confirmed",quote:"actually make that 9"});
    expect(pages[0].history).toContainEqual(expect.objectContaining({value:"6",quote:"6 pages",reason:"superseded"}));
    expect(checked(text,fixture("pages","6","6 pages")).items.find(i=>i.field==="pages")?.status).toBe("Unclear");
    expect(find("Need a website. Need 6 pages, actually make that 9 products.","6")?.status).toBe("Confirmed");
    for (const i of [pages[0], ...pages[0].history]) expect(text.slice(i.sourceStart,i.sourceEnd)).toBe(i.quote);
  });
  it("separates present launch from future phase, even with a shared AI quote", () => {
    const quote = "Do not include payment gateway at launch, though we might add it in phase two";
    const text = "Need a website. " + quote + ".";
    for (const r of [localAnalysis(text),checked(text,fixture("feature","payment gateway",quote),fixture("feature","payment gateway",quote,"exclude"))]) {
      expect(r.items.filter(i=>i.field==="feature")).toEqual([expect.objectContaining({polarity:"exclude",status:"Confirmed",quote:"Do not include payment gateway at launch"})]);
      expect(r.questions.filter(q=>q.text.includes("payment gateway"))).toHaveLength(0);
    }
    const onlyTentative = checked(text,fixture("feature","payment gateway",quote,"exclude","Unclear"));
    expect(onlyTentative.items.find(i=>i.field==="feature")?.status).toBe("Unclear");
    expect(find("Need a website. No login until the bank approves.","login")?.status).toBe("Unclear");
  });
  it("does not confuse a deposit with the total, or a content date with delivery", () => {
    expect(find("Need a website. Budget is ₹30,000, of which ₹5,000 is the advance.","₹30,000")?.status).toBe("Confirmed");
    expect(find("Need a website. Budget under ₹50k excluding hosting, and hosting is ₹5k yearly.","₹50k")?.status).toBe("Confirmed");
    expect(find("Need a website. Today I can send content. Need it within 3 weeks.","3 weeks")?.status).toBe("Confirmed");
    expect(find("Need a website. We spoke yesterday and I emailed you today. Please add login by 20 February.","20 February")?.status).toBe("Confirmed");
  });
  it("captures new common feature wording without reading today's specials as a deadline", () => {
    const r = localAnalysis("Build a restaurant site. Guests must be able to reserve a table and see today's specials. Cater to screen reader users and add wheelchair accessibility details.");
    expect(r.items.filter(i=>i.field==="deadline")).toHaveLength(0);
    for (const value of ["reserve a table","today's specials","screen reader users","wheelchair accessibility details"]) {
      expect(r.items.find(i=>i.value===value)).toMatchObject({field:"feature",status:"Confirmed"});
    }
  });
});
describe("quote safety", () => {
  it("preserves USD, EUR, GBP and INR explicitly, including suffixes", () => {
    for (const [raw,currency] of [["USD 500","$"],["EUR 500","€"],["GBP 500","£"],["500 rupees","₹"],["INR 500","₹"]]) {
      const limit = budgetLimit(localAnalysis("Need a website. Budget under "+raw+".").items);
      expect(limit).toMatchObject({currency,cents:50000,edge:"below"});
      expect(checkPrice(limit!, raw).fits).toBe(false);
    }
    const usd = budgetLimit(localAnalysis("Need a website. Budget under USD 500.").items)!;
    expect(checkPrice(usd,"₹499").fits).toBeNull();
    expect(checked("Need a website. Budget under USD 500.",fixture("budget","500","500")).items.find(i=>i.field==="budget")?.status).toBe("Unclear");
    expect(amount("USD 500 INR")).toBeNull();
  });
  it("reads Hindi script and word page counts without assuming currency",()=>{
    const r=localAnalysis("मुझे एक वेबसाइट चाहिए। सात पेज चाहिए। बजट २०,००० रुपये से कम है।");
    expect(r.items.find(i=>i.field==="pages")).toMatchObject({value:"7",status:"Confirmed"});
    expect(budgetLimit(r.items)).toEqual({cents:2000000,currency:"₹",edge:"below"});
    expect(checkPrice(budgetLimit(r.items)!,"₹२०,०००").fits).toBe(false);
  });
  it("retains a spelled Hindi amount with an explicit rupee suffix",()=>{
    const r=localAnalysis("मुझे अपनी दुकान के लिए एक वेबसाइट चाहिए। सात पेज चाहिए। बजट चालीस हजार रुपये है। लॉगिन नहीं चाहिए।");
    expect(r.items.find(i=>i.field==="budget")).toMatchObject({value:"चालीस हजार रुपये",status:"Confirmed"});
    expect(amount("चालीस हजार रुपये")).toMatchObject({currency:"₹",cents:4000000});
  });
  it("only marks a fitting quote safe with no missing details and a known currency",()=>{
    const limit = budgetLimit(localAnalysis("Need a website. Budget under ₹50k.").items)!;
    const base = {limit,limitText:"under ₹50k", price:"49k",unclear:0,proposed:0,missing:0,stale:false};
    expect(quoteVerdict(base).word).toBe("Safe");
    expect(quoteVerdict({...base,missing:4})).toMatchObject({word:"Ask first",level:"ask"});
    expect(quoteVerdict({...base,missing:4,price:"50k"})).toMatchObject({word:"Blocked",level:"stop"});
    expect(quoteVerdict({...base,limit:{...limit,currency:""}}).level).toBe("ask");
    expect(quoteVerdict({...base,price:"$499"}).level).toBe("ask");
  });
});
describe("saved scope safety",()=>{
  const base = saveVersion(localAnalysis("Need a website. 5 pages. Login and checkout. Budget under ₹50k.").items)!;
  const diff = (message:string,b=base) => {
    const l=laterMessage(b,message);
    return compareScope(b,localAnalysis(l.text,l.clientName),l.text,l.start);
  };
  it("does not retain a deliverable the client no longer wants",()=>{
    const r=localAnalysis("We no longer want a website, just an app.");
    expect(r.items.find(i=>i.value==="website")).toMatchObject({polarity:"exclude",status:"Confirmed"});
    expect(r.items.find(i=>i.value==="app")).toMatchObject({polarity:"include",status:"Confirmed"});
  });
  it("drops an explicit exception, not the rest of the saved scope",()=>{
    expect(diff("Keep everything except guest checkout.").dropped.map(d=>d.before.value)).toEqual(["checkout"]);
  });
  it("calculates a clear relative total only from a single exact agreed count",()=>{
    const d=diff("We want 2 more pages.");
    expect(d.changed).toEqual([expect.objectContaining({before:expect.objectContaining({value:"5"}),after:expect.objectContaining({value:"7",quote:"We want 2 more pages."})})]);
    const v2=nextVersion(base,d);
    expect(v2.items.find(i=>i.field==="pages")?.value).toBe("7");
    expect(diff("We want 2 more pages.",v2).changed).toHaveLength(0);
    expect(diff("We want 2 more pages.",v2).open[0].why).toContain("already set");
    expect(diff("Add 2 pages.").changed[0].after.value).toBe("7");
    expect(diff("Add 2 more pages.").changed[0].after.value).toBe("7");
    expect(diff("Add 2 extra pages.").changed[0].after.value).toBe("7");
    expect(diff("Remove 2 more pages.").changed[0].after.value).toBe("3");
    expect(diff("2 fewer pages.").changed[0].after.value).toBe("3");
    for(const msg of ["Maybe add 2 more pages.","Add 2 pages and a gallery.","Remove 8 pages.","Add 2 fewer pages."]) {
      expect(diff(msg).changed).toHaveLength(0);
      expect(diff(msg).open.some(o=>o.item.field==="pages")).toBe(true);
    }
    const ranged=saveVersion(localAnalysis("Need a website. At least 5 pages.").items)!;
    expect(diff("We want 2 more pages.",ranged).open[0].item.field).toBe("pages");
  });
  it("explains an agreed derived total, links the replaced count and accounts for the exact delta",()=>{
    const text="Need a website. 5 pages.";
    const original=localAnalysis(text);
    const b=saveVersion(original.items)!;
    const message="We want 2 more pages.";
    const v2=nextVersion(b,diff(message,b));
    const d=versionDraft(v2,original,text,message);
    const page=d.result.items.find(i=>i.field==="pages")!;
    expect(page.reason).toContain("5 + 2 = 7 pages");
    expect(page.history).toContainEqual(expect.objectContaining({quote:"5 pages",reason:"superseded"}));
    expect(d.text.slice(page.sourceStart,page.sourceEnd)).toBe(message);
    expect(scopeCoverage(d.text,d.result.items).gaps).toHaveLength(0);
  });
  it("never reinterprets a relative budget as a new total",()=>{
    for (const text of ["Increase the budget by ₹5k.","Budget increased by ₹5k."]) {
      const d=diff(text);
      expect(d.changed).toHaveLength(0);
      expect(d.open.find(o=>o.item.field==="budget")?.why).toContain("not the agreed new total");
      expect(checked("Need a website. "+text,fixture("budget","₹5k")).items.find(i=>i.field==="budget")?.status).toBe("Unclear");
    }
  });
  it("does not pretend relative date changes are a new calendar date",()=>{
    const d=diff("Actually the deadline moved back by two weeks.");
    expect(d.changed).toHaveLength(0);
    expect(d.open[0].item.field).toBe("deadline");
  });
});
