import { expect, it } from "vitest";
import { localAnalysis } from "../lib/local";
import { buildAnalysis, prepare } from "../lib/pipeline";
import { withMissed, leftOut } from "../lib/notInBrief";
import { quoteVerdict, statedBudget } from "../lib/quote";
import type { Proposal } from "../lib/schema";

const proposal = (value:string, quote=value, polarity:Proposal["polarity"]="include"):Proposal => ({
  field:value==="website"?"deliverable":"feature", value, quote, polarity, qualifier:"none",
  proposedStatus:"Confirmed", note:"", supersedes:[],
});
const live=(text:string,p:Proposal)=>buildAnalysis(prepare(text),[proposal("website"),p],{kind:"live",model:"fixture"});
const rejected = ["Keep login out of this build.", "Make sure login is left out.", "We opted out of login.",
  "We dropped the idea of login.", "The client rejected login.", "Login didn't make the cut.",
  "Please leave login out.", "Our client has rejected login.", "Login did not make the cut.",
  "We opted out of adding login.", "Make sure login is left out of the scope."];

it.each(rejected)("keeps an explicit exclusion out of the brief in %s",phrase=>{
  const text="Need a website with a contact form. "+phrase;
  const value=/^Login/.test(phrase)?"Login":"login";
  const local=withMissed(text,localAnalysis(text));
  expect(local.items.find(i=>i.value==="contact form")).toMatchObject({status:"Confirmed",polarity:"include"});
  expect(local.items.filter(i=>/login/i.test(i.value))).toMatchObject([{status:"Confirmed",polarity:"exclude"}]);
  for(const quote of [value,phrase]){
    const result=live(text,proposal(value,quote));
    expect(result.items.find(i=>i.value===value)).toMatchObject({status:"Unclear"});
    expect(live(text,proposal(value,quote,"exclude")).items.find(i=>i.value===value)).toMatchObject({polarity:"exclude",status:"Confirmed"});
  }
});
it.each(["Don't leave login out.", "Never keep login out.", "We have not opted out of login.",
  "The client never rejected login.", "Keep login available.", "Keep login out of stock alerts.",
  "We need login. The client rejected login issues."])("does not infer a rejection from %s",phrase=>{
  expect(localAnalysis("Need a website. "+phrase).items.some(i=>/login$/i.test(i.value)&&i.status==="Confirmed"&&i.polarity==="exclude")).toBe(false);
});
it.each(["Keep login out of this build.","The client rejected login.","Make sure login is left out."])("checks a withdrawal missed by the model in %s",phrase=>{
  expect(live("Need a website with login. "+phrase,proposal("login","website with login")).items.find(i=>i.value==="login")?.status).toBe("Unclear");
});

it.each(["Keep login and blog out of this build.", "The client rejected login and blog.",
  "Login and blog didn't make the cut.", "We opted out of login, blog and gallery."])("checks every rejected list item in %s",phrase=>{
  const r=localAnalysis("Need a website. "+phrase+" Add a contact form.");
  for (const name of ["login","blog",...(phrase.includes("gallery")?["gallery"]:[])]) {
    expect(r.items.find(i=>i.value.toLowerCase()===name)).toMatchObject({status:"Confirmed",polarity:"exclude"});
  }
  expect(r.items.find(i=>i.value==="contact form")).toMatchObject({status:"Confirmed",polarity:"include"});
});

it("detects old contradictory decisions before quoting or sharing",async()=>{
  const {conflictingScope}=await import("../lib/rejection");
  const text="Need a website. Keep login out of this build.";
  const items=localAnalysis(text).items;
  expect(conflictingScope(text,items)).toBeNull();
  const login=items.find(i=>i.value==="login")!;
  const stale={...login,polarity:"include" as const};
  expect(conflictingScope(text,[stale])).toBe("login");
  expect(conflictingScope("",[login,{...stale,value:"the Login"}])).toBe("the Login");
});
it("separates features by source ID and preserves commas inside a single name",async()=>{
  const {decisionLines}=await import("../lib/proposals");
  const {buildBrief}=await import("../lib/templates");
  const items=localAnalysis("Need a website. Add a contact form and gallery. No login or blog.").items;
  const lines=()=>decisionLines(buildBrief(items).map(s=>({...s,edited:false})),items);
  expect(lines()).toEqual(expect.arrayContaining(["Features · contact form","Features · gallery","Not included · login","Not included · blog"]));
  items.find(i=>i.value==="gallery")!.value="gallery, with captions";
  expect(lines()).toContain("Features · gallery, with captions");
});

it("flags the two recorded recognition errors without guessing words or prices",async()=>{
  const {speechWarnings}=await import("../lib/speechReview");
  const hi="मुझे साथ पेज की मेब साइट चाहे, लोग नहीं चाहे, बज़त 40 फ़गार रूप यहे.";
  const mix="मुझे एक मेब साइट चाहे विद अ कंटक्ट फॉर्म अबी लॉगिन मतलगादा 5 पेज़ेस प्लीज";
  expect(speechWarnings(hi)[0]).toContain("page count");
  expect(speechWarnings(mix)[0]).toContain("negative");
  expect(localAnalysis(hi).items.some(i=>i.field==="budget"&&i.status==="Confirmed")).toBe(false);
  expect(localAnalysis(mix).items.find(i=>i.value==="लॉगिन")).toMatchObject({status:"Unclear"});
  const fixed="मुझे एक वेबसाइट चाहिए with a contact form. अभी लॉगिन मत लगाना। Five pages please.";
  expect(speechWarnings(fixed)).toEqual([]);
  expect(localAnalysis(fixed).items.find(i=>i.value==="लॉगिन")).toMatchObject({status:"Confirmed",polarity:"exclude"});
});

it.each(["Keep login out of this build if it costs extra.", "Keep login out unless the client agrees."])("keeps conditions open in %s",phrase=>{
  expect(localAnalysis("Need a website. "+phrase).items.find(i=>i.value==="login")?.status).toBe("Unclear");
});

it("does not suppress a second request next to a rejection",()=>{
  const text="Need a website. The client rejected login and wants a custom calendar.";
  const result=withMissed(text,localAnalysis(text));
  expect(result.items.some(i=>i.status==="Unclear" && i.quote.includes("calendar"))).toBe(true);
});

it.each([
  "We rejected login issues.",
  "The client rejected login bugs.",
  "We dropped login problems.",
  "We rejected login page issues.",
  "Do not say we rejected login.",
  "Don't say we rejected login.",
  "Never tell the client we rejected login.",
  "It's not true that we rejected login.",
  "Do not claim we dropped the login.",
])("does not exclude login in %s", phrase => {
  const text = "Need a website. Login is needed. " + phrase;
  expect(localAnalysis(text).items.some(i => /^login$/i.test(i.value) && i.status === "Confirmed" && i.polarity === "exclude")).toBe(false);
});

it.each([
  "We rejected login page.",
  "We rejected login, issues remain.",
  "Don't add chat we dropped login.",
])("still excludes login in %s", phrase => {
  expect(localAnalysis("Need a website. " + phrase).items.find(i => /^login$/i.test(i.value))).toMatchObject({ status: "Confirmed", polarity: "exclude" });
});

it("does not treat negated meta-statements as explicit rejections", async () => {
  const { explicitRejection } = await import("../lib/rejection");
  expect(explicitRejection("Do not say we rejected ", ".")).toBeNull();
  expect(explicitRejection("Don't say we rejected ", ".")).toBeNull();
  expect(explicitRejection("It's not true that we rejected ", ".")).toBeNull();
  expect(explicitRejection("We rejected ", ".")).toBe("We rejected");
});

it.each([
  ["Need a website. Login, blog nahi chahiye.", "Login"],
  ["Need a website. Login, blog mat dalna.", "Login"],
  ["Need a website. Login, blog not needed.", "Login"],
  ["मुझे वेबसाइट चाहिए। लॉगिन, ब्लॉग नहीं चाहिए।", "लॉगिन"],
  ["Need a website. Gallery, login, blog nahi chahiye.", "Gallery"],
  ["Need a website. Login, blog later.", "Login"],
])("keeps earlier comma-list items open before trailing negation or deferral: %s", (text, first) => {
  const item = localAnalysis(text).items.find((i) => i.value === first);
  expect(item).toMatchObject({ status: "Unclear", polarity: "include" });
});

it("lowers an overconfident AI proposal on a comma-only negated list", () => {
  const text = "Need a website. Login, blog nahi chahiye.";
  const r = live(text, proposal("login", "Login"));
  expect(r.items.find((i) => i.value === "login")?.status).toBe("Unclear");
});

it.each([
  ["Drop login and gallery.", ["login", "gallery"]],
  ["Drop login, gallery.", ["login", "gallery"]],
  ["Drop the login and the gallery.", ["login", "gallery"]],
  ["Drop login, gallery and chat.", ["login", "gallery", "chat"]],
])("excludes every item in %s", (phrase, names) => {
  const r = localAnalysis("Need a website. " + phrase);
  for (const name of names) {
    expect(r.items.find((i) => i.value.toLowerCase() === name)).toMatchObject({ status: "Confirmed", polarity: "exclude" });
  }
});

it("does not let overconfident AI keep login or gallery after Drop login and gallery", () => {
  const text = "Need a website with login and gallery. Drop login and gallery.";
  const r = buildAnalysis(prepare(text), [proposal("website"), proposal("login", "login"), proposal("gallery", "gallery")], { kind: "live", model: "fixture" });
  expect(r.items.find((i) => i.value === "login")?.status).toBe("Unclear");
  expect(r.items.find((i) => i.value === "gallery")?.status).toBe("Unclear");
});

it("handles sentence-opening Drop, Remove, Delete and Also drop in local and AI paths", () => {
  for (const phrase of ["Drop login.", "Remove login.", "Delete login.", "Also drop login."]) {
    const text = "Need a website with login and gallery. " + phrase;
    expect(localAnalysis(text).items.find((i) => i.value === "login"), phrase).toMatchObject({ status: "Confirmed", polarity: "exclude" });
    expect(live(text, proposal("login", "login")).items.find((i) => i.value === "login")?.status, phrase).toBe("Unclear");
  }
});

it.each([
  "We don't need to drop login.",
  "We don't want to leave out login.",
  "We did not decide to leave out login.",
  "We decided not to leave out login.",
  "We haven't agreed to skip login.",
])("keeps negated removal %s strictly Unclear (include)", (phrase) => {
  const text = "Need a website. " + phrase;
  expect(withMissed(text, localAnalysis(text)).items.find((i) => i.field === "feature" && i.value.toLowerCase() === "login"), phrase)
    .toMatchObject({ status: "Unclear", polarity: "include" });
  expect(live(text, proposal("login", "login")).items.find((i) => i.value === "login"), phrase)
    .toMatchObject({ status: "Unclear", polarity: "include" });
});

it.each([
  "Don't add chat, skip login.",
  "Don't forget to leave out login.",
  "We don't need login.",
  "We don't want to add login.",
  "Approve · Not included · login issues.",
])("preserves real exclusions in %s", (phrase) => {
  const text = "Need a website. " + phrase;
  expect(localAnalysis(text).items.find((i) => i.field === "feature" && i.value.toLowerCase() === "login"), phrase)
    .toMatchObject({ status: "Confirmed", polarity: "exclude" });
});

it("keeps conditional rupee-prefixed lakh budget verdict at Ask first", () => {
  const text = "Need a website with a contact form. 5 pages. By 10 March. I will provide content. Done when live. We can spend ₹2.5L, ₹3L if its really good.";
  const r = withMissed(text, localAnalysis(text));
  const lo = leftOut(text, r);
  const lim = statedBudget(r.items);
  const v = quoteVerdict({ limit: lim, limitText: "₹2.5L", price: "250000", unclear: r.items.filter((i) => i.status === "Unclear").length, proposed: 0, missing: r.missingFields.length, stale: false, missed: lo.requests, leftOut: lo.words });
  expect(v.word).toBe("Ask first");
});
