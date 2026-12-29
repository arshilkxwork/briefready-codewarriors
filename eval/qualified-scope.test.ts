import { expect, it } from "vitest";
import { localAnalysis } from "../lib/local";
import { withMissed } from "../lib/notInBrief";
import { buildAnalysis, prepare } from "../lib/pipeline";
import { openLines } from "../lib/proposals";
import { conflictingScope } from "../lib/rejection";

const intro = "Need a website with a contact form. ";
function readings(sentence: string) {
  const text = intro + sentence;
  const results = [withMissed(text, localAnalysis(text))];
  for (const quote of [sentence, /login/i.exec(sentence)![0]]) {
    const proposals = ["website", "login"].map(value => ({
      field: value === "website" ? "deliverable" as const : "feature" as const,
      value, quote: value === "website" ? value : quote, polarity: "include" as const,
      qualifier: "none" as const, proposedStatus: "Confirmed" as const, note: "", supersedes: [],
    }));
    results.push(buildAnalysis(prepare(text), proposals, {kind:"live", model:"fixture"}));
  }
  return results;
}

it.each(["Login only for admins", "Login for staff only", "Admin-only login",
  "Login only for admins and staff", "Login for members", "Login sirf staff ke liye"])
("keeps the entire audience in a single review decision for %s", phrase => {
  for (const result of readings(phrase + ".")) {
    const item = result.items.find(i => /login/i.test(i.value))!;
    expect(item).toMatchObject({status:"Unclear", quote:phrase});
    expect(openLines(result.items)).toEqual(["To confirm · Features · " + phrase]);
    expect(conflictingScope(intro + phrase + ".", [{...item, value:"login", status:"Confirmed"}])).toBeTruthy();
  }
});

it.each(["We had login on the previous site.", "Our old app had login.", "Login existed on our old website.",
  "Leave out login issues.", "We don't want login bugs.", "No need for login problems.",
  "We don't need to drop login.", "We didn't agree to exclude login.", "We decided not to leave out login.",
  "We haven't agreed to skip login.", "Login only for invited contractors."])
("does not offer a standalone login decision for %s", phrase => {
  for (const result of readings(phrase)) {
    const item = result.items.find(i => /login/i.test(i.value))!;
    expect(item.status).toBe("Unclear");
    expect(openLines(result.items)).not.toContain("To confirm · Features · " + item.value);
    expect(conflictingScope(intro + phrase, [{...item, status:"Confirmed"}])).toBeTruthy();
  }
});
it.each(["Don't forget to leave out login.", "Do not include login.", "Drop login."])
("preserves real exclusions in %s", phrase => {
  expect(localAnalysis(intro + phrase).items.find(i => i.value === "login")).toMatchObject({status:"Confirmed", polarity:"exclude"});
});
it("keeps conditional amounts out of features without hiding conditional work", () => {
  for (const condition of ["its really good", "you add a gallery"]) {
    const text = intro + "We can spend ₹2.5L, ₹3L if " + condition + ".";
    const items = withMissed(text,localAnalysis(text)).items;
    expect(items.filter(i => i.field === "budget")).toMatchObject([{value:"₹2.5L", reason:expect.stringContaining("₹3L")}]);
    expect(items.filter(i => i.field === "feature").map(i => i.value)).toEqual(condition.includes("gallery") ? ["contact form","gallery"] : ["contact form"]);
  }
});

it("keeps the restriction when a client approves the exact line", () => {
  const source = intro + "Login only for admins.\nMy scope review\n1. Approve · To confirm · Features · ";
  const feature = (reply:string) => localAnalysis(source + reply).items.find(i => /login/i.test(i.value));
  expect(feature("Login only for admins")).toMatchObject({status:"Confirmed", value:"Login only for admins"});
  expect(feature("Login")?.status).toBe("Unclear");
});
it("holds the entire negated removal list for review", () => {
  const items = localAnalysis(intro + "We don't need to drop login and blog. Add gallery.").items;
  expect(items.slice(2).map(i => [i.value,i.status])).toEqual([["login","Unclear"],["blog","Unclear"],["gallery","Confirmed"]]);
});
it("does not sign contradictory access decisions", () => {
  const items = localAnalysis(intro + "Login only for admins. No login.").items;
  expect(items.filter(i => /login/i.test(i.value) && i.status === "Confirmed")).toEqual([]);
  expect(openLines(items)).toEqual([]);
});
it("keeps a neighbouring request separate", () => {
  const text = intro + "Login only for admins and gallery.";
  const items = withMissed(text,localAnalysis(text)).items;
  expect(openLines(items)).toEqual(["To confirm · Features · Login only for admins"]);
  expect(items.find(i => i.value === "gallery")?.status).toBe("Confirmed");
});
it("holds both access groups when the client gives incompatible limits", () => {
  const result = localAnalysis(intro + "Login only for admins. Login only for members.");
  expect(openLines(result.items)).toEqual([]);
  expect(result.items.find(i => i.value === "Login")).toMatchObject({status:"Unclear", qualifier:"conflict"});
  expect(JSON.stringify(result.questions)).toContain("Login only for members");
});
it.each(["We had login and blog on the previous site.", "Our old app had login and blog."])
("keeps history across a list but stops at new work in %s", sentence => {
  const items = localAnalysis(intro + sentence + " Add a gallery.").items;
  for (const value of ["login","blog"]) expect(items.find(i => i.value === value)?.status).toBe("Unclear");
  expect(items.find(i => i.value === "gallery")?.status).toBe("Confirmed");
});
