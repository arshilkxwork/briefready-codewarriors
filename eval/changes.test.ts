import { describe, expect, it } from "vitest";
import { changeOrderText, compareScope, laterMessage, nextVersion, saveVersion, scopeLine, unmatched, type Baseline } from "../lib/changes";
import { localAnalysis } from "../lib/local";

const v1 = saveVersion(localAnalysis("Need a website, 5 pages, with login and online orders. No blog. Budget under 50k. Maybe a chat button later.").items)!;
function diff(message: string, base: Baseline = v1) {
  const later = laterMessage(base, message);
  const d = compareScope(base, localAnalysis(later.text, later.clientName), later.text, later.start);
  return {
    raw: d,
    added: d.added.map((a) => scopeLine(a.item)),
    changed: d.changed.map((c) => `${scopeLine(c.before)} > ${scopeLine(c.after)}`),
    dropped: d.dropped.map((x) => scopeLine(x.before)),
    open: d.open.filter((o) => o.from === "new message").map((o) => scopeLine(o.item)),
    stillOpen: d.open.filter((o) => o.from === "saved version").map((o) => scopeLine(o.item)),
    same: d.same.map(scopeLine),
  };
}

describe("saving a version", () => {
  it("keeps only what the client confirmed, and lists the rest as open", () => {
    expect(v1.items.map(scopeLine).sort()).toEqual(["Budget · under 50k", "Deliverable · website", "Features · login", "Features · online orders", "Not included · blog", "Pages · 5 pages"]);
    expect(v1.open.map(scopeLine)).toEqual(["Features · chat button"]);
  });
  it("can't be saved before the client confirms what is being built", () => {
    expect(saveVersion(localAnalysis("Maybe a website later.").items)).toBeNull();
    expect(saveVersion([])).toBeNull();
  });
});

describe("a later message", () => {
  it("sorts additions, changes and drops", () => {
    const d = diff("Please also add a gallery. Drop the login. Make it 7 pages now.");
    expect(d).toMatchObject({ added: ["Features · gallery"], changed: ["Pages · 5 pages > Pages · 7 pages"], dropped: ["Features · login"], open: [], stillOpen: ["Features · chat button"] });
  });
  it("keeps a maybe, a question and an opinion open", () => {
    const d = diff("Maybe a gallery later. Can you do it by 20 Jan? My brother thinks we need an app.");
    expect(d).toMatchObject({ added: [], changed: [], dropped: [] });
    expect(d.open.join()).toMatch(/gallery.*20 Jan.*app/i);
  });
  it("reads Hinglish", () => {
    expect(diff("Gallery bhi chahiye, login nahi chahiye.")).toMatchObject({ added: ["Features · Gallery"], dropped: ["Features · login"] });
  });
  it("brings back something that was ruled out as a change", () => {
    expect(diff("We want the blog now.").changed).toEqual(["Not included · blog > Features · blog"]);
  });
  it("sees a new limit on the same number as a change", () => {
    expect(diff("Budget is 50k minimum.").changed).toEqual(["Budget · under 50k > Budget · at least 50k"]);
    expect(diff("Budget is under 50k.")).toMatchObject({ changed: [], same: ["Budget · under 50k"] });
  });
  it("doesn't read a drop to a smaller number as an addition or a refusal", () => {
    for (const text of ["Drop the pages to 3 pages.", "Add a gallery and drop the pages to 3 pages."]) {
      const d = diff(text);
      expect(d.added.join()).not.toMatch(/pages/);
      expect(d.dropped).toEqual([]);
      expect([...d.open, ...d.changed].join()).toContain("3 pages");
    }
  });
  it("lists a corrected number once", () => {
    expect(diff("Not 5 pages, 8 pages.")).toMatchObject({ changed: ["Pages · 5 pages > Pages · 8 pages"], open: [] });
  });
  it("quotes a chat without its names and times", () => {
    for (const line of ["[27/12/26, 10:00] Priya: Add a gallery", "27/12/26, 10:00 - Priya: Add a gallery", "Priya: Add a gallery"]) {
      expect(diff(line + "\nPriya: thanks").raw.added.map((a) => a.item.quote)).toEqual(["Add a gallery"]);
    }
  });
  it("points at words it couldn't match", () => {
    const later = laterMessage(v1, "No budget limit now. Add a gallery.");
    expect(unmatched(localAnalysis(later.text), later.text, later.start).join(" ")).toMatch(/budget limit/);
    const covered = laterMessage(v1, "Please also add a gallery. Drop the login now.");
    expect(unmatched(localAnalysis(covered.text), covered.text, covered.start)).toEqual([]);
    const unknown = laterMessage(v1, "Add a gallery and a loyalty card.");
    expect(unmatched(localAnalysis(unknown.text), unknown.text, unknown.start).join(" ")).toMatch(/loyalty card/);
  });
  it("settles an item that was open", () => {
    expect(diff("Add the chat button.")).toMatchObject({ added: ["Features · chat button"], stillOpen: [] });
  });
  it("asks when a refusal only resembles a saved item", () => {
    const d = diff("No online ordering.");
    expect(d.dropped).toEqual([]);
    expect(d.raw.open[0].why).toContain("online orders");
  });
  it("drops the project only when the client says so", () => {
    expect(diff("Make it an app instead.")).toMatchObject({ added: [], open: ["Deliverable · app"] });
    expect(diff("No website, just an app.")).toMatchObject({ added: ["Deliverable · app"], dropped: ["Deliverable · website"] });
    expect(diff("Maybe we don't need the website.")).toMatchObject({ added: [], dropped: [] });
  });
  it("ignores our own side of a chat", () => {
    const d = diff("Priya: Add a gallery please.\nMe: I suggest a cart too.");
    expect(d.added).toEqual(["Features · gallery"]);
    expect(d.dropped).toEqual([]);
  });
  it("quotes the client's yes, not our suggestion", () => {
    const { raw } = diff("Priya: Add a gallery please.\nMe: I suggest a cart too.\nPriya: ok thanks");
    expect(raw.added.map((a) => [a.item.value, a.item.quote])).toEqual([["gallery", "Add a gallery please"], ["cart", "ok thanks"]]);
  });
  it("finds nothing in small talk, an empty message or HTML", () => {
    for (const text of ["Thanks, looks great!", "", "   ", "<img src=x onerror=alert(1)>"]) {
      expect(diff(text)).toMatchObject({ added: [], changed: [], dropped: [], open: [], stillOpen: ["Features · chat button"] });
    }
  });
  it("quotes only words from the message", () => {
    const message = "Please also add a gallery. Drop the login. Make it 7 pages now. Maybe a cart.";
    const { raw } = diff(message);
    for (const q of [...raw.added.map((a) => a.item.quote), ...raw.changed.map((c) => c.after.quote), ...raw.dropped.map((d) => d.quote),
      ...raw.open.filter((o) => o.from === "new message").map((o) => o.item.quote)]) expect(message).toContain(q);
  });
});

describe("the message to send, and the next version", () => {
  it("asks for confirmation and quotes the client", () => {
    const { raw } = diff("Please also add a gallery. Drop the login. Make it 7 pages now.");
    expect(changeOrderText(v1, raw)).toBe(["Change request for version 1 of the brief", "",
      "ADDED", '1. Features · gallery (you wrote: "Please also add a gallery")', "",
      "CHANGED", '2. Pages · 5 pages becomes Pages · 7 pages (you wrote: "Make it 7 pages now")', "",
      "DROPPED", '3. Features · login (you wrote: "Drop the login")', "",
      "STILL OPEN", "4. Features · chat button", "",
      "These changes aren't part of the agreed scope yet. Please confirm the numbered lines, and I'll tell you if the price or date changes."].join("\n"));
  });
  it("applies the changes once", () => {
    const { raw } = diff("Please also add a gallery. Drop the login. Make it 7 pages now.");
    const v2 = nextVersion(v1, raw);
    expect(v2.version).toBe(2);
    expect(v2.items.map(scopeLine)).toEqual(expect.arrayContaining(["Features · gallery", "Pages · 7 pages", "Not included · login"]));
    expect(v2.items.map(scopeLine)).not.toContain("Features · login");
    expect(diff("Please also add a gallery. Drop the login. Make it 7 pages now.", v2)).toMatchObject({ added: [], changed: [], dropped: [] });
  });
});

describe("more ways to replace or narrow agreed work", () => {
  const saved = saveVersion(localAnalysis("Need a website with login, checkout and a gallery. 5 pages.").items)!;
  const said = (message: string) => {
    const later = laterMessage(saved, message);
    const d = compareScope(saved, localAnalysis(later.text), later.text, later.start);
    return [...d.changed.map((c) => `${c.before.value} > ${c.after.value}`), ...d.added.map((a) => `+ ${a.item.value}`), ...d.dropped.map((x) => `- ${x.before.value}`), ...d.open.map((o) => `? ${o.item.value.toLowerCase()}`)];
  };
  it.each([
    ["Use a contact form in place of checkout.", ["checkout > contact form"]], ["In place of checkout, use a contact form.", ["checkout > contact form"]],
    ["Rather than checkout, add a contact form.", ["checkout > contact form"]], ["A blog in lieu of the gallery please.", ["gallery > blog"]],
    ["Make the page count 8 instead.", ["5 > 8"]], ["Page count should now be 8.", ["5 > 8"]], ["Change the number of pages to 7.", ["5 > 7"]], ["The page count stays 5.", []],
    ["Keep login only for staff.", ["? login"]], ["Restrict login to staff.", ["? login"]], ["Only staff should have login.", ["? login"]], ["Login sirf staff ke liye rakho.", ["? login"]],
    ["Keep the login.", []], ["Just keep login and gallery.", []], ["Only add a blog.", ["+ blog"]], ["Maybe a blog in place of the gallery.", ["? blog", "? gallery"]],
  ])("%s", (message, expected) => {
    expect(said(message)).toEqual(expected);
  });
  it("doesn't drop the gallery when the client refuses to swap it", () => {
    for (const words of ["instead of", "in place of", "rather than"]) expect(said(`Don't use a blog ${words} the gallery.`)).toEqual(["+ blog", "? gallery"]);
  });
});
