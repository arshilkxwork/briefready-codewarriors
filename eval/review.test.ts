import { it, expect } from "vitest";
import { localAnalysis } from "../lib/local";
import { mask, unmaskString } from "../lib/mask";
import { readAnalysis } from "../lib/http";
import { buildBrief, buildChecklist, expandReply, formatWhatsApp, replyHint, formatBriefText } from "../lib/templates";
import { SAMPLES, proposalsFor } from "../lib/samples";
import { prepare, buildAnalysis } from "../lib/pipeline";

it.each([
  ["Budget under 50k", "budget","under 50k"],
  ["max 40k budget", "budget","at most 40k"],
  ["Need 5 pages minimum", "pages","at least 5 pages"],
  ["At least 3 pages","pages","at least 3 pages"],
  ["Budget below ₹20,000","budget","under ₹20,000"],
  ["Within 3 weeks", "deadline","at most 3 weeks"],
  ["Kam se kam 2 pages", "pages","at least 2 pages"],
  ["Budget 50k se zyada nahi", "budget","at most 50k"],
  ["Budget 50k se jyada nahi", "budget","at most 50k"],
  ["up to 4 pages","pages","at most 4 pages"],
  ["No problem if it takes 3 weeks", "deadline","3 weeks"],
  ["Can you add a contact form?", "features","contact form"],
  ["please add a blog?", "features","blog"],
  ["login bhi daal do?", "features","login"],
  ["Budget over 60k", "budget","over 60k"],
])("preserves %s through copy", (request,key,value) => {
  const text = "Build a website. " + request;
  const {items} = localAnalysis(text);
  const sections = buildBrief(items).map(s=>({...s,edited:false}));
  expect(sections.find(s => s.key === key)?.value).toBe(value);
  expect(formatBriefText(sections,buildChecklist(items).map(c=>({...c,edited:false})),text).split("ORIGINAL REQUEST")[0]).toContain(value);
});
it.each(["Yes, but skip it","Haan lekin nahi","Okay if free","Sure?", "Yes, only the blog", "haan shayad"])("rejects ambiguous acceptance %s", answer => {
  const r = localAnalysis("Client: Need a website\nYou: WordPress?\nClient: " + answer);
  expect(r.items.find(i => i.field === "platform")?.status).toBe("Unclear");
});
it.each(["Swiggy","Amazon"])("asks about the scope of %s",brand=>{
  const r=localAnalysis("Build me an app like "+brand);
  expect(r.items[0].status).toBe("Unclear");
  expect(r.questions[0].text).toContain("features");
});
it("masks identifiers and restores offsets",()=>{
  const text="Priya here from Sunrise Yoga, @sunriseyoga_pune, 23 MG Road, 27ABCDE1234F1Z5, ABCDE1234F. Need a website.";
  const m=mask(text);
  expect(m.masked).not.toMatch(/Priya|Sunrise|MG Road|ABCDE|@/i);
  expect(unmaskString(m,m.masked)).toBe(text);
  const i=localAnalysis(text).items[0];
  expect(text.slice(i.sourceStart,i.sourceEnd)).toBe("website");
});
it("matches hints to choices and preserves amounts",()=>{
  const qs=localAnalysis("Need a website").questions;
  const d=qs.find(q=>q.field==="deadline")!;
  expect(d.options).toEqual(["Not sure"]);
  expect(formatWhatsApp(qs)).not.toMatch(/Within|₹/);
  expect(expandReply(replyHint(qs).replace("Reply like: ",""),qs)).toContain("A: 20 Jan");
  expect(expandReply("1 ₹50,000",[qs.find(q=>q.field==="budget")!])).toContain("A: ₹50,000");
});
it.each([408,504,524,429,502,200])("reports HTML HTTP %i without exposing it", async status=>{
  const r=await readAnalysis(new Response("<html>proxy error</html>",{status}));
  expect(r).toHaveProperty("error.code",[408,504,524].includes(status)?"timeout":status===429?"rate_limited":"provider_error");
  expect(JSON.stringify(r)).not.toMatch(/connection|html/);
});
it.each(SAMPLES.filter(s=>!s.inputOnly))("preserves evidence in both demo modes for $id",s=>{
  for(const replay of [false,true]){
    const p=proposalsFor(s,replay);
    const r=buildAnalysis(prepare(s.text,s.clientName),p.items,{kind:"sample",model:p.model});
    for(const i of r.items) {
      expect(s.text.slice(i.sourceStart,i.sourceEnd)).toBe(i.quote);
      if(i.proposedStatus==="Unclear") expect(i.status).toBe("Unclear");
    }
  }
});

it.each(["QR code","WhatsApp button","share button","PDF export","Hindi support"])("recognises %s",feature=>{
  const r = localAnalysis("Need a website. Add a "+feature+".");
  expect(r.items.some(i=>i.field==="feature" && i.value===feature && i.status==="Confirmed")).toBe(true);
});
it("maps numeric replies to the relevant question",()=>{
  const text = "Build a website.";
  const qs = localAnalysis(text).questions;
  const reply = expandReply("1 8, 2 20 Jan",qs);
  const r=localAnalysis(text+"\n\nClient's reply "+reply);
  expect(buildBrief(r.items).find(b=>b.key==="pages")?.value).toBe("8 pages");
  expect(buildBrief(r.items).find(b=>b.key==="deadline")?.value).toBe("20 Jan");
});
it("distinguishes client-supplied assets from design work",()=>{
  const r=localAnalysis("website chahiye. Logo hum denge.");
  expect(r.items.map(i=>i.field)).toEqual(["deliverable","contentOwner"]);
});
it("refuses to silently invent or strip an amount multiplier",()=>{
  const prep=prepare("Need 5 pages. Budget 20k.");
  const r=buildAnalysis(prep,[
    {field:"pages",value:"5",quote:"5 pages",proposedStatus:"Confirmed",polarity:"include",qualifier:"none",note:"",supersedes:[]},
    {field:"budget",value:"20",quote:"20k",proposedStatus:"Confirmed",polarity:"include",qualifier:"none",note:"",supersedes:[]}
  ],{kind:"sample",model:null});
  expect(r.items[1].status).toBe("Unclear");
});
