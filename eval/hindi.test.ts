import { expect, it } from "vitest";
import { blockedPromises } from "../lib/blocked";
import { compareScope, laterMessage, saveVersion } from "../lib/changes";
import type { AnalyzeResponse, Field } from "../lib/contracts";
import { scopeCoverage } from "../lib/coverage";
import { hinglish, readHindi } from "../lib/hindi";
import { localAnalysis } from "../lib/local";
import { buildAnalysis, prepare } from "../lib/pipeline";
import type { Proposal } from "../lib/schema";

const said = (field: Field, value: string, quote = value, more: Partial<Proposal> = {}): Proposal =>
  ({ field, value, quote, qualifier: "none", polarity: "include", proposedStatus: "Confirmed", supersedes: [], note: "", ...more });
const no: Partial<Proposal> = { polarity: "exclude", qualifier: "excluded" };
const check = (text: string, items: Proposal[]) => buildAnalysis(prepare(text), items, { kind: "live", model: "fixture" });
const short = (r: AnalyzeResponse) => r.items.map((i) => `${i.status === "Confirmed" ? "" : "? "}${i.polarity === "exclude" ? "no " : ""}${i.value}`);
const quotesAreExact = (text: string, r: AnalyzeResponse) => {
  for (const i of r.items) expect(text.slice(i.sourceStart, i.sourceEnd)).toBe(i.quote);
};

// Both transcripts, and the AI's answers to them, came from the live site on 27 December 2026.
const SHOP = "मुझे अपनी दुकान के लिए एक वेब साइट चाहिए, 5 पेज चाहिए, बजट 20,000 रुपए है, लोगिन नहीं चाहिए.";
const GALLERY = "गया वेब साइट चाहिए विद गैलरी, लाजिन नहीं चाहिए, बजिट 50,000 से कम, शायद बलाग बाद में.";

it("keeps every item of a Hindi voice note that the AI named in English", () => {
  const r = check(SHOP, [said("deliverable", "website", "वेब साइट"), said("pages", "5", "5 पेज"), said("budget", "20,000 रुपए"), said("feature", "login", "लोगिन नहीं चाहिए", no)]);
  expect(short(r)).toEqual(["website", "5", "20,000 रुपए", "no login"]);
  expect(r.dropped).toEqual([]);
  quotesAreExact(SHOP, r);
});
it("does the same for Hinglish that came back in Hindi script", () => {
  const r = check(GALLERY, [said("deliverable", "website", "वेब साइट"), said("feature", "gallery", "गैलरी"), said("feature", "login", "लाजिन नहीं चाहिए", no), said("budget", "50,000 से कम", "बजिट 50,000 से कम", { qualifier: "below" })]);
  expect(r.requestType).toBe("project");
  expect(short(r)).toEqual(["website", "gallery", "no login", "50,000 से कम"]);
  expect(r.items[3].qualifier).toBe("below");
  quotesAreExact(GALLERY, r);
});
it("reads both without any AI", () => {
  expect(short(localAnalysis(SHOP))).toEqual(["वेब साइट", "5", "20,000 रुपए", "no लोगिन"]);
  expect(short(localAnalysis(GALLERY))).toEqual(["वेब साइट", "गैलरी", "no लाजिन", "50,000", "? बलाग"]);
});

it.each([
  ["वेबसाइट चाहिए, लॉगिन मत भूलना, गैलरी नहीं चाहिए।", ["वेबसाइट", "लॉगिन", "no गैलरी"]],
  ["मेरा भाई बोल रहा है ऐप बनाओ। मुझे वेबसाइट चाहिए।", ["? ऐप", "वेबसाइट"]],
  ["वेबसाइट चाहिए बिना लॉगिन के, ब्लॉग बाद में देखेंगे", ["वेबसाइट", "no लॉगिन", "? ब्लॉग"]],
  ["वेबसाइट नहीं, ऐप चाहिए", ["no वेबसाइट", "ऐप"]],
  ["वेबसाइट चाहिए और लॉगिन की ज़रूरत नहीं है", ["वेबसाइट", "no लॉगिन"]],
  ["वेबसाइट चाहिए। गैलरी शायद। ५ पेज, बजट पचास हजार", ["वेबसाइट", "? गैलरी", "5", "पचास हजार"]],
  ["राहुल: वेबसाइट चाहिए\nYou: लॉगिन भी डाल दूं?\nराहुल: नहीं", ["वेबसाइट", "? लॉगिन"]],
])("applies the Hinglish rules to %s", (text, expected) => {
  const r = localAnalysis(text);
  expect(short(r)).toEqual(expected);
  quotesAreExact(text, r);
});

it("lowers Hindi doubt and hearsay even when the AI calls it Confirmed", () => {
  for (const [text, quote] of [["वेबसाइट चाहिए, शायद गैलरी", "गैलरी"], ["वेबसाइट चाहिए। राहुल ने बोला गैलरी डालो", "गैलरी"], ["वेबसाइट चाहिए, गैलरी बाद में", "गैलरी"]]) {
    expect(short(check(text, [said("deliverable", "website", "वेबसाइट"), said("feature", "gallery", quote)]))).toEqual(["website", "? gallery"]);
  }
  // Said to be wanted, but the client ruled it out.
  expect(short(check("वेबसाइट चाहिए, गैलरी नहीं चाहिए", [said("deliverable", "website", "वेबसाइट"), said("feature", "gallery", "गैलरी")]))[1]).toBe("? gallery");
});
it("still throws out what a Hindi client never said", () => {
  const r = check("वेबसाइट चाहिए, गैलरी भी", [said("deliverable", "website", "वेबसाइट"), said("feature", "login", "गैलरी"), said("feature", "लॉगिन", "गैलरी"), said("feature", "cart", "कार्ट"), said("pages", "9", "वेबसाइट")]);
  expect(short(r)).toEqual(["website"]);
  expect(r.dropped).toHaveLength(4);
});
it("explains itself in the client's own script", () => {
  const reasons = localAnalysis("वेबसाइट चाहिए, बजट 15 हजार से ज्यादा नहीं, गैलरी शायद").items.map((i) => i.reason);
  expect(reasons.join(" ")).toMatch(/चाहिए[\s\S]*से ज्यादा नहीं[\s\S]*15 हजार[\s\S]*शायद/);
  expect(reasons.join(" ")).not.toMatch(/chahiye|zyada|hazaar|shayad/);
});
it("keeps a name and phone number private and the quotes in place", () => {
  const text = "राहुल शर्मा: वेबसाइट चाहिए, call 98765 43210\nYou: ओके\nराहुल शर्मा: गैलरी भी चाहिए";
  const prep = prepare(text);
  expect(prep.masked.masked).not.toMatch(/98765|राहुल/);
  const r = localAnalysis(text);
  expect(short(r)).toEqual(["वेबसाइट", "गैलरी"]);
  quotesAreExact(text, r);
});
it("maps every position back to the source", () => {
  for (const text of [SHOP, GALLERY, "A।ब ५० C", "", "नमस्ते", "plain English"]) {
    const read = readHindi(text);
    expect(read.toSource(0, read.text.length)).toEqual({ start: 0, end: text.length });
    for (const m of text.matchAll(/[A-Za-z0-9,]+/g)) expect(read.text.startsWith(m[0], read.fromSource(m.index))).toBe(true);
  }
  expect(hinglish("राहुल ने बोला")).toBe("rahul ne bola");
});
it("doesn't list a covered Hindi word as unread", () => {
  const text = "एक वेब साइट चाहिए, स्लाइडर";
  const items = check(text, [said("deliverable", "website", "वेब साइट")]).items;
  expect(scopeCoverage(text, items).gaps.map((g) => text.slice(g.start, g.end))).toEqual(["स्लाइडर"]);
});
it("sees that a later Hindi message drops the login agreed in English", () => {
  const first = localAnalysis("Need a website with login and gallery.");
  const base = saveVersion(first.items)!;
  const { text, start } = laterMessage(base, "लॉगिन नहीं चाहिए। ब्लॉग चाहिए।");
  const diff = compareScope(base, localAnalysis(text), text, start);
  expect(diff.dropped.map((d) => d.before.value)).toEqual(["login"]);
  expect(diff.added.map((a) => a.item.value)).toEqual(["ब्लॉग"]);
});

// The live answer to this message on 27 December 2026. The page said BriefReady had
// blocked "product catalog", "COD", "website" and "payment gateway".
const SAREES = "Bhai ek online store banana hai sarees ke liye, 200 products, razorpay chahiye, COD abhi nahi, budget 60-70k, diwali se pehle";
it("keeps what the client asked for when the AI uses a more general name", () => {
  const r = check(SAREES, [said("deliverable", "website", "online store"), said("feature", "product catalog", "200 products", { qualifier: "at_most" }),
    said("feature", "payment gateway", "razorpay chahiye"), said("feature", "COD", "COD abhi nahi", no), said("budget", "60-70k", "budget 60-70k"), said("deadline", "diwali se pehle")]);
  expect(short(r)).toEqual(["online store", "? product catalog", "razorpay", "no COD", "60-70k", "diwali se pehle"]);
  expect(blockedPromises(r)).toEqual({ blocked: [], check: [] });
});
it("doesn't stretch a name to something else", () => {
  const r = check("Need a landing page and a poster. Pay me by UPI? No, bank.", [said("deliverable", "app", "landing page"), said("feature", "login", "poster")]);
  expect(r.items).toEqual([]);
});
it("counts real over-promises and lists a mismatched label to check", () => {
  const r = check("My trainer thinks we need an app. I want a website with a noticeboard.", [said("deliverable", "app"), said("deliverable", "website"), said("feature", "forum", "noticeboard"), said("feature", "login", "with login")]);
  const { blocked, check: look } = blockedPromises(r);
  expect(blocked).toEqual(["app", "login"]);
  expect(look.map((d) => d.quote)).toEqual(["noticeboard"]);
});
it("never calls something blocked that is also in the brief", () => {
  const r = check("Need a website with login.", [said("deliverable", "website"), said("feature", "login"), said("feature", "login", "login page")]);
  expect(blockedPromises(r)).toEqual({ blocked: [], check: [] });
});

// Live answers to messages written after the rules above. The site kept none of the second one's items.
it("keeps an item whose quote skips a few of the client's words", () => {
  const r = check("मुझे एक ऐप बनवाना है। ऑनलाइन ऑर्डर और टेबल बुकिंग चाहिए। पेमेंट यूपीआई से। बजट डेढ़ लाख तक।", [
    said("deliverable", "app", "ऐप"), said("feature", "online order", "ऑनलाइन ऑर्डर चाहिए"), said("feature", "table booking", "टेबल बुकिंग चाहिए"), said("feature", "payment via UPI", "पेमेंट यूपीआई से"), said("budget", "डेढ़ लाख", "बजट डेढ़ लाख तक", { qualifier: "at_most" })]);
  expect(short(r)).toEqual(["app", "online order", "table booking", "payment via UPI", "डेढ़ लाख"]);
  expect(blockedPromises(r)).toEqual({ blocked: [], check: [] });
});
it("reads a WordPress blog request that used to come back empty", () => {
  const both = "कॉन्टैक्ट फॉर्म और न्यूज़लेटर चाहिए।";
  const r = check(`वर्डप्रेस पर ब्लॉग बनाना है। कमेंट्स नहीं चाहिए। ${both} दस दिन में हो जाएगा क्या?`, [
    said("deliverable", "blog", "वर्डप्रेस पर ब्लॉग बनाना है।"), said("feature", "comments", "कमेंट्स नहीं चाहिए।", no), said("feature", "contact form", both), said("feature", "newsletter", both),
    said("deadline", "10 days", "दस दिन में हो जाएगा क्या?"), said("platform", "WordPress", "वर्डप्रेस पर ब्लॉग बनाना है।")]);
  expect([...short(r)].sort()).toEqual(["10 days", "WordPress", "blog", "contact form", "newsletter", "no comments"].map((v) => (v === "10 days" ? "? 10 days" : v)).sort());
  expect(r.dropped).toEqual([]);
});
it("matches an English word it has no spelling for by its sound", () => {
  const r = check("वेबसाइट चाहिए, टेस्टिमोनियल्स और स्लाइडर भी", [said("deliverable", "website", "वेबसाइट"), said("feature", "testimonials", "टेस्टिमोनियल्स"), said("feature", "calendar", "स्लाइडर")]);
  expect(short(r)).toEqual(["website", "testimonials"]);
});
it("reads a skipped-word quote in its real place, so a refusal still counts", () => {
  const r = check("Need a website. Online ordering and gallery nahi chahiye. No login for staff.", [said("deliverable", "website"), said("feature", "gallery", "online ordering nahi chahiye gallery"), said("feature", "login", "login staff"), said("feature", "cart", "website gallery")]);
  expect(r.items.filter((i) => i.status === "Confirmed" && i.polarity === "include").map((i) => i.value)).toEqual(["website"]);
  expect(r.items.map((i) => i.value)).not.toContain("cart");
});
