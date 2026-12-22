import { describe, expect, it } from "vitest";
import { localAnalysis } from "../lib/local";
import { buildAnalysis, prepare } from "../lib/pipeline";
import type { Proposal } from "../lib/schema";

// "+login" is Confirmed, "-login" is ruled out, "?login" is Unclear.
const marks = (items: ReturnType<typeof localAnalysis>["items"]) =>
  items.map((i) => (i.status === "Unclear" ? "?" : i.polarity === "exclude" ? "-" : "+") + i.value.toLowerCase()).sort();
const local = (text: string) => marks(localAnalysis(`Need a website. ${text}`).items);

const KEEP = [
  "mat skip karo", "mat avoid karo", "mat ignore karo", "mat exclude karo", "mat remove karna", "mat hatao", "mat bhoolna", "mat bhulna", "mat chhodna",
  "skip mat karna", "avoid mat karna", "exclude mat karna", "skip na karna", "avoid na karna", "avoid nahi karna", "remove nahi karna", "ko skip mat karna", "ko mat skip karna",
  "nahi skip karna", "na skip karna", "bhoolna mat", "bhoolna nahi", "hatana mat", "hatana nahi", "miss mat karna", "miss na ho", "bhi mat skip karo", "bhi skip mat karna",
  "mt skip kro", "skip mt krna", "mat skip kijiye", "skip mat kijiye", "skip na kare", "dalna mat bhoolna",
];
const DROP = [
  "nahi", "nhi", "bhi nahi", "bhi nhi", "toh nahi", "to nahi", "bhi nahi chahiye", "nahi chahiye", "mat dalo", "bhi mat dalo", "mat rakho", "bhi mat rakhna",
  "skip karo", "bhi skip karo", "hata do", "bhi hata do", "ko bhi hata do", "abhi nahi", "bhi abhi nahi", "rehne do", "bhi rehne do", "cancel karo", "bhi cancel", "avoid karo", "bhi avoid karo",
  "remove karo", "ignore karo", "mt dalo", "nhi chahiye", "mat", "bhi mat", "to bhi nahi", "ko bhi nahi rakhna", "bhi nahi lagana", "dalna mat", "add karna mat", "remove kro",
];

describe("asking to keep a feature", () => {
  it.each(KEEP)("login %s", (words) => {
    expect(local(`Login ${words}.`)).toEqual(["+login", "+website"]);
    expect(local(`Login ${words}, dark mode bhi.`)).toEqual(["+dark mode", "+login", "+website"]);
    expect(local(`Login ${words}, dark mode.`)).toEqual(["+dark mode", "+login", "+website"]);
    expect(local(`Login ${words} aur dark mode bhi chahiye.`)).toEqual(["+dark mode", "+login", "+website"]);
  });
  it.each(["Mat skip karo login, blog bhi.", "Don't avoid login, blog.", "Don't forget login, blog.",
    "Don't exclude login, blog.", "Do not remove login, blog.", "Never exclude login, blog.", "Please don't miss login, blog."])("%s", (text) =>
    expect(local(text)).toEqual(["+blog", "+login", "+website"]));
});

describe("ruling a feature out", () => {
  it.each(DROP)("blog %s", (words) => {
    expect(local(`Blog ${words}.`)).toEqual(["+website", "-blog"]);
    expect(local(`Login skip mat karo, blog ${words}.`)).toEqual(["+login", "+website", "-blog"]);
    expect(local(`Login chahiye, blog ${words}.`)).toEqual(["+login", "+website", "-blog"]);
  });
  it.each(["Blog bhi nahi hai.", "Blog bhi nahi bana."])("doesn't read a fact as a refusal: %s", (text) =>
    expect(local(text)).not.toContain("-blog"));
});

describe("dropping one feature and keeping the next", () => {
  for (const drop of ["Skip login", "Avoid login", "No login", "Without login", "Don't want login", "Login skip karo", "Login nahi chahiye"]) {
    it.each(KEEP)(`${drop}, blog %s`, (words) => expect(local(`${drop}, blog ${words}.`)).toEqual(["+blog", "+website", "-login"]));
    it.each(DROP)(`${drop}, blog %s`, (words) => expect(local(`${drop}, blog ${words}.`)).toEqual(["+website", "-blog", "-login"]));
  }
  it.each(["blog chahiye", "blog zaroor chahiye", "blog zaroor dalna", "blog is a must"])("Skip login, %s", (rest) =>
    expect(local(`Skip login, ${rest}.`)).toEqual(["+blog", "+website", "-login"]));
  it.each(["Remove login.", "Please remove login.", "Drop login.", "Exclude login."])("%s", (text) => expect(local(text)).toEqual(["+website", "-login"]));
  it.each(["Remove login, blog.", "Exclude login, blog.", "Please delete login and blog."])("%s", (text) => expect(local(text)).toEqual(["+website", "-blog", "-login"]));
  it.each(["Remove login, blog mat bhoolna.", "Avoid login aur blog mat bhoolna.", "Skip login but blog mat bhoolna."])("%s", (text) =>
    expect(local(text)).toEqual(["+blog", "+website", "-login"]));
  it("keeps the rest of the list open after a request inside it", () => {
    expect(local("Skip login, blog mat bhoolna, gallery.")).toEqual(["+blog", "+website", "-login", "?gallery"]);
    expect(local("Avoid login, blog chahiye, gallery.")).toEqual(["+blog", "+website", "-login", "?gallery"]);
  });
  it.each(["Login aur blog nahi.", "Login aur blog bhi nahi.", "Login and blog nahi.", "Login aur blog nhi chahiye.", "Login aur blog mat dalo.", "Login aur blog skip karo.", "Login aur blog hata do."])("never confirms either: %s", (text) => {
    expect(local(text)).not.toContain("+login");
    expect(local(text)).toContain("-blog");
  });
  it.each(["Login aur blog skip mat karna.", "Login aur blog mat hatao.", "Login aur blog mat skip karo.", "Login aur blog mat bhoolna."])("keeps both: %s", (text) =>
    expect(local(text)).toEqual(["+blog", "+login", "+website"]));
  it("reads a request before the refusal on its own", () =>
    expect(local("Login chahiye aur blog nahi.")).toEqual(["+login", "+website", "-blog"]));
  it("quotes the client's own spelling", () => {
    for (const words of ["mt dalo", "nhi chahiye", "bhi nhi"]) {
      const blog = localAnalysis(`Need a website. Blog ${words}.`).items.find((i) => i.value.toLowerCase() === "blog");
      expect(blog?.polarity).toBe("exclude");
    }
  });
  it("still covers a plain list", () => {
    expect(local("Skip login, blog.")).toEqual(["+website", "-blog", "-login"]);
    expect(local("Avoid login, blog and gallery.")).toEqual(["+website", "-blog", "-gallery", "-login"]);
  });
});

describe("the AI gets the direction wrong", () => {
  const live = (text: string, polarity: "include" | "exclude") => {
    const p = (field: string, value: string, pol: string) => ({ field, value, quote: value, qualifier: "none", polarity: pol, proposedStatus: "Confirmed", supersedes: [], note: "" });
    return marks(buildAnalysis(prepare(`Need a website. ${text}`), [p("deliverable", "website", "include"), p("feature", "blog", polarity)] as Proposal[], { kind: "live", model: "m" }).items);
  };
  it.each(DROP)("never confirms the blog as wanted: blog %s", (words) => {
    expect(live(`Blog ${words}.`.replace("Blog", "blog"), "include")).not.toContain("+blog");
    expect(live(`Login skip mat karo, blog ${words}.`, "include")).not.toContain("+blog");
  });
  it.each(KEEP)("never confirms the blog as unwanted: blog %s", (words) => {
    expect(live(`blog ${words}.`, "exclude")).not.toContain("-blog");
    expect(live(`Avoid login, blog ${words}.`, "exclude")).not.toContain("-blog");
  });
});

// Mixes the wordings above at random. The seed is fixed, so a failure repeats.
it("never turns a random message the wrong way round", () => {
  const keep = ["chahiye", "bhi chahiye", "zaroor chahiye", ...KEEP], drop = DROP;
  let seed = 7;
  const pick = (n: number) => { seed = (seed * 1103515245 + 12345) & 0x7fffffff; return (seed >> 8) % n; };
  const wrong: string[] = [];
  for (let i = 0; i < 2000; i++) {
    const parts = ["login", "blog", "gallery", "dark mode", "contact form"].filter(() => pick(5) > 1)
      .map((name) => { const wanted = pick(2) === 1, list = wanted ? keep : drop; return { name, wanted, words: list[pick(list.length)] }; });
    const text = parts.map((p) => `${p.name} ${p.words}`).join([", ", ". ", "\n"][pick(3)]);
    const got = local(`${text}.`);
    for (const p of parts) if (!got.includes((p.wanted ? "+" : "-") + p.name)) wrong.push(`${p.name} in ${JSON.stringify(text)}: ${got.join(" ")}`);
  }
  expect(wrong).toEqual([]);
});
