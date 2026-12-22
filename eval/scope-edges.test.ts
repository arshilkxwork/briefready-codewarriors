import { describe, expect, it } from "vitest";
import { localAnalysis } from "../lib/local";
import { mask } from "../lib/mask";
import { buildAnalysis, prepare } from "../lib/pipeline";
import type { Proposal } from "../lib/schema";

// "+website" is Confirmed, "-login" is ruled out, "?app" is Unclear.
const marks = (items: ReturnType<typeof localAnalysis>["items"]) =>
  items.map((i) => (i.status === "Unclear" ? "?" : i.polarity === "exclude" ? "-" : "+") + i.value.toLowerCase()).sort();
const local = (text: string) => marks(localAnalysis(text).items);
const live = (text: string, list: Partial<Proposal>[]) => {
  const prep = prepare(text);
  return marks(buildAnalysis(prep, list.map((p) => ({ qualifier: "none", polarity: "include", proposedStatus: "Confirmed", supersedes: [], note: "", quote: p.value, ...p })) as Proposal[],
    { kind: "live", model: "m" }).items);
};

describe("asking not to skip something", () => {
  it.each([
    ["Login skip mat karna, dark mode bhi.", ["+dark mode", "+login", "+website"]],
    ["Login skip mat karna, dark mode.", ["+dark mode", "+login", "+website"]],
    ["Login skip mat karna aur blog bhi chahiye.", ["+blog", "+login", "+website"]],
    ["Login skip na karna, blog.", ["+blog", "+login", "+website"]],
    ["Login avoid mat karna, blog.", ["+blog", "+login", "+website"]],
    ["Don't skip login, blog.", ["+blog", "+login", "+website"]],
    ["Do not skip login.", ["+login", "+website"]],
    ["Never skip login.", ["+login", "+website"]],
    ["No need to skip login.", ["+login", "+website"]],
    ["Skip nahi karna login.", ["+login", "+website"]],
    ["Without delay, blog.", ["+blog", "+website"]],
    ["Skip login, blog.", ["+website", "-blog", "-login"]],
    ["Login skip karo.", ["+website", "-login"]],
  ])("%s", (text, want) => expect(local(`Need a website. ${text}`)).toEqual(want));
});

describe("a list after 'without' or 'no'", () => {
  it.each([
    ["Without login and blog.", ["+website", "-blog", "-login"]],
    ["No login or blog is required.", ["+website", "-blog", "-login"]],
    ["Without login or blog.", ["+website", "-blog", "-login"]],
    ["Without login, blog.", ["+website", "-blog", "-login"]],
    ["Without login, blog and gallery.", ["+website", "-blog", "-gallery", "-login"]],
    ["Without login and blog, 5 pages.", ["+5", "+website", "-blog", "-login"]],
    ["Without login, 5 pages.", ["+5", "+website", "-login"]],
    ["Skip login, 5 pages.", ["+5", "+website", "-login"]],
    ["No login, 5 pages.", ["+5", "+website", "-login"]],
    ["No login, budget 30k.", ["+30k", "+website", "-login"]],
    ["No login, blog is required.", ["+blog", "+website", "-login"]],
    ["No login, blog chahiye.", ["+blog", "+website", "-login"]],
    ["Without login, contact form is needed.", ["+contact form", "+website", "-login"]],
  ])("%s", (text, want) => expect(local(`Need a website. ${text}`)).toEqual(want));
  it("covers a list inside the request", () => {
    expect(local("Need a website without login, blog and gallery.")).toEqual(["+website", "-blog", "-gallery", "-login"]);
    expect(local("Need a website without login and blog.")).toEqual(["+website", "-blog", "-login"]);
  });
  it.each([
    ["Need a website. No login, blog.", "?blog"],
    ["Need a website. No login, blog is a distraction.", "?blog"],
    ["Need a website without login, gallery.", "?gallery"],
    ["Need a website. Without login, 5 pages, blog.", "?blog"],
    ["Need a website. Without login and blog is required.", "?blog"],
    ["Need a logo. Without login, website.", "?website"],
  ])("asks when it could go either way: %s", (text, want) => expect(local(text)).toContain(want));
  it("does the same for the AI's items", () => {
    const base = [{ field: "deliverable", value: "website" }, { field: "feature", value: "login", polarity: "exclude", quote: "Without login" }] as Partial<Proposal>[];
    expect(live("Need a website. Without login and blog, 5 pages.", [...base, { field: "feature", value: "blog", polarity: "exclude" }, { field: "pages", value: "5 pages" }]))
      .toEqual(["+5 pages", "+website", "-blog", "-login"]);
    // Wrongly proposed as wanted, so it stays a question.
    expect(live("Need a website. Without login and blog.", [...base, { field: "feature", value: "blog" }])).toContain("?blog");
  });
});

describe("a request line under a 'not needed' heading", () => {
  it.each([
    ["Don't want:\nblog\nWebsite chahiye", ["+website", "-blog"]],
    ["Not needed:\nblog\nlogin\nNeed a website", ["+website", "-blog", "-login"]],
    ["Not needed:\n- blog\n- login\nWe need a website\nwith gallery", ["+gallery", "+website", "-blog", "-login"]],
    ["Don't want:\nblog\nPlease make a website", ["+website", "-blog"]],
  ])("%j", (text, want) => expect(local(text)).toEqual(want));
  it.each([
    ["Need a website\nNot needed:\nblog\nlogin", ["+website", "-blog", "-login"]],
    ["Need a website\nDon't want:\nblog\nlogin nahi chahiye\ngallery", ["+website", "-blog", "-gallery", "-login"]],
    ["Need a website\nDon't want:\nuser accounts\nlogin", ["+website", "-login", "-user accounts"]],
    ["Phase 2:\nApp chahiye", ["?app"]],
    ["Need a website\nMaybe:\nblog\nlogin", ["+website", "?blog", "?login"]],
  ])("still applies the heading in %j", (text, want) => expect(local(text)).toEqual(want));
});

describe("masking addresses", () => {
  it.each(["Need 5 login block", "Need 50 users login road", "Need 1000 word blog post road", "Need 5 Login block", "Need 3 pricing block", "Need 2 hero image block"])(
    "leaves scope alone: %s", (text) => expect(mask(text).masked).toBe(text));
  it.each(["sector 5, noida", "Sector 5, Noida", "sector 14 gurgaon", "Sector 62, greater noida", "sector 17, chandigarh", "42 mg road", "12 church gate road", "10 school lane",
    "9 post office road", "221 Baker Street", "5 c block", "7 Lake view road", "3 Gandhi Nagar"])(
    "masks all of %s", (place) => expect(mask(`Need a website in ${place}.`).masked).toBe("Need a website in [ADDRESS_1]."));
  it("doesn't mask the request after a sector", () => {
    expect(mask("Shop in sector 5, need 5 pages").masked).toBe("Shop in [ADDRESS_1], need 5 pages");
    expect(mask("Shop in Sector 5, Website chahiye").masked).toBe("Shop in [ADDRESS_1], Website chahiye");
  });
  it("still reads the login", () => expect(local("Need a website. Need 5 login block.")).toContain("+login"));
});
