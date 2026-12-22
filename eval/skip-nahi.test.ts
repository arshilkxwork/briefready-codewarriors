import { describe, expect, it } from "vitest";
import { localAnalysis } from "../lib/local";
import { buildAnalysis, prepare } from "../lib/pipeline";
import type { Proposal } from "../lib/schema";

// "+login" is Confirmed, "-login" is ruled out, "?login" is Unclear.
const marks = (items: ReturnType<typeof localAnalysis>["items"]) =>
  items.map((i) => (i.status === "Unclear" ? "?" : i.polarity === "exclude" ? "-" : "+") + i.value.toLowerCase()).sort();
const local = (text: string) => marks(localAnalysis(`Need a website. ${text}`).items);
const item = (field: string, value: string, polarity: string) => ({ field, value, quote: value, qualifier: "none", polarity, proposedStatus: "Confirmed", supersedes: [], note: "" });
const live = (text: string, polarity: "include" | "exclude") => marks(buildAnalysis(prepare(`Need a website. ${text}`),
  [item("deliverable", "website", "include"), item("feature", "login", polarity)] as Proposal[], { kind: "live", model: "m" }).items).find((m) => m.endsWith("login"));

const VERBS = ["skip", "avoid", "ignore", "cancel", "remove", "delete", "drop", "exclude", "miss"];
const NEGATED = [
  "nahi", "nhi", "nahin", "nai", "na", "naa", "mat", "mt", "nahi karna", "nhi krna", "nahi kijiye", "nahi kr", "nahi hona chahiye", "nahi karna chahiye", "nahi please", "nahi yaar",
  "na jaye", "na ho", "bilkul mat karna", "bilkul nahi", "bilkul bhi nahi", "bhi nahi karna", "bhi mat karna", "to nahi karna", "hi nahi karna", "kabhi mat karna",
  "karna nahi", "karna mat", "karo mat", "krna mt", "karna nahi hai", "karna nahi chahiye", "hone mat dena",
];
const KEEP = [
  ...VERBS.flatMap((verb) => NEGATED.map((words) => `${verb} ${words}`)),
  "mat skip", "bilkul mat skip karna", "na skip karo", "mat bhoolna", "bhoolna mat", "bhool mat jana", "bhool jana mat", "bhoolna bilkul mat", "bhool na jana",
  "hatao mat", "hatana nahi", "hatana bilkul nahi", "hatana nahi chahiye", "nahi hatana", "chhodo mat", "mat chhodo", "nikalo mat", "mat nikalo",
];
const DROP = [
  "skip karo na", "skip kar do na", "skip kardo", "skip kr do", "skip karna hai", "skip karna", "skip kar dena", "skip hi karo", "skip karo nahi chahiye", "skip", "cancel kar do na", "remove kar do", "remove kardo",
  "delete karo", "drop karo", "avoid karna", "hatao", "hatao na", "hata do na", "hatana hai", "hatwa do", "chhod do", "chhodo", "nikal do", "nikalo", "nikal dena", "bhool jao", "bhul jao",
  "bilkul nahi", "bilkul bhi nahi", "bilkul nahi chahiye", "please nahi", "ab nahi", "filhal nahi", "nahi yaar", "nahi please", "na dalo", "na banao", "na chahiye", "nahi banana", "nahi lagega",
  "nahi hona chahiye", "mat lagao", "bilkul mat dalna", "kabhi mat dalna",
];
const EITHER = ["skip nahi chahiye", "nahi skip", "nahi skip karo", "nahi hatao", "hatao nahi", "hata na", "chhod na", "mat karo skip", "na"];

describe("the reported messages", () => {
  it.each(["Login skip nahi.", "Login skip nhi.", "Login skip na."])("%s", (text) => expect(local(text)).toEqual(["+login", "+website"]));
  it("reads each half on its own", () => {
    expect(local("Login skip nahi, dark mode skip karo.")).toEqual(["+login", "+website", "-dark mode"]);
    expect(live("login skip nahi, dark mode skip karo.", "include")).toBe("+login");
  });
});

it.each(KEEP)("keeps it: login %s", (words) => {
  expect(local(`Login ${words}.`)).toEqual(["+login", "+website"]);
  expect(local(`Login ${words}, dark mode bhi.`)).toEqual(["+dark mode", "+login", "+website"]);
  expect(local(`Avoid blog, login ${words}.`)).toEqual(["+login", "+website", "-blog"]);
  expect(live(`login ${words}.`, "include")).toBe("+login");
  expect(live(`login ${words}.`, "exclude")).toBe("?login");
  expect(live(`Avoid blog, login ${words}.`, "include")).toBe("+login");
  expect(live(`Avoid blog, login ${words}.`, "exclude")).toBe("?login");
});

it.each(DROP)("drops it: login %s", (words) => {
  expect(local(`Login ${words}.`)).toEqual(["+website", "-login"]);
  expect(local(`Dark mode skip nahi, login ${words}.`)).toEqual(["+dark mode", "+website", "-login"]);
  expect(live(`login ${words}.`, "exclude")).toBe("-login");
  expect(live(`login ${words}.`, "include")).toBe("?login");
});

it.each(EITHER)("asks instead of guessing: login %s", (words) => {
  expect(local(`Login ${words}.`)).toEqual(["+website", "?login"]);
  expect(local(`Login ${words}, dark mode chahiye.`)).toEqual(["+dark mode", "+website", "?login"]);
  expect(live(`login ${words}.`, "include")).toBe("?login");
  expect(live(`login ${words}.`, "exclude")).toBe("?login");
});

it.each(["Login aur blog skip nahi.", "Login aur blog hatana nahi.", "Login aur blog delete nahi.", "Login aur blog bhoolna nahi."])("keeps both: %s", (text) =>
  expect(local(text)).toEqual(["+blog", "+login", "+website"]));

describe("a refused item comes first and the AI gets the next one wrong", () => {
  it.each(["login chahiye", "login bhi chahiye", "login add karo", "login zaroor rakhna", "we need login", "login is needed", "login is a must"])("Avoid blog, %s", (words) => {
    expect(live(`Avoid blog, ${words}.`, "exclude")).toBe("?login");
    expect(live(`No blog, ${words}.`, "exclude")).toBe("?login");
  });
  it.each(["Avoid blog, login.", "No blog, login.", "Avoid blog, gallery, login.", "Avoid blog, login nahi chahiye.", "No blog, login skip karo."])("still ruled out: %s", (text) =>
    expect(live(text, "exclude")).toBe("-login"));
});

describe("a Hindi request after a refused item", () => {
  const words = ["add karo", "add kar do", "add krdo", "bhi add karna", "zaroor rakhna", "rakhna", "dalna", "daal do", "banana", "laga do"];
  it.each(words)("wants the login: %s", (w) => {
    expect(local(`Avoid blog, login ${w}.`)).toEqual(["+login", "+website", "-blog"]);
    expect(local(`No blog, login ${w}.`)).not.toContain("-login");
    expect(live(`No blog, login ${w}.`, "exclude")).toBe("?login");
  });
  it.each(["add mat karo", "add nahi karna", "rakhna mat", "dalna nahi", "mat dalna", "nahi banana", "add karna nahi"])("doesn't want it: %s", (w) => {
    expect(local(`Avoid blog, login ${w}.`)).toEqual(["+website", "-blog", "-login"]);
    expect(live(`Avoid blog, login ${w}.`, "include")).toBe("?login");
  });
});

it("never confirms the wrong way round, for every keep and drop wording together", () => {
  const wrong: string[] = [];
  let read = 0;
  for (const keep of KEEP) for (const drop of DROP) {
    for (const [text, kept, dropped] of [
      [`Login ${keep}, blog ${drop}.`, "login", "blog"],
      [`Login ${drop}, blog ${keep}.`, "blog", "login"],
      [`login ${keep} lekin blog ${drop}`, "login", "blog"],
    ]) {
      const seen = local(text);
      read++;
      if (seen.includes(`-${kept}`) || seen.includes(`+${dropped}`)) wrong.push(text);
    }
  }
  expect(wrong).toEqual([]);
  expect(read).toBeGreaterThan(30_000);
}, 60_000);
