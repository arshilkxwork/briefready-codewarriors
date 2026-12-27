import { describe, expect, it } from "vitest";
import { localAnalysis } from "@/lib/local";

const read = (text: string) => localAnalysis(text).items.map((i) => `${i.status === "Unclear" ? "? " : ""}${i.polarity === "exclude" ? "no " : ""}${i.value}`).join("; ");

describe("A client who changes their mind mid-message", () => {
  it.each([
    ["Need a website with a gallery. Wait, no, blog.", "website; ? gallery; blog"],
    ["Need a website with login and a gallery. Wait no, just a blog.", "website; ? login; ? gallery; blog"],
    ["Need a website with login. Wait, no, remove it.", "website; ? login"],
    ["Need an app. Wait, no, a website.", "website"],
  ])("puts the earlier item in doubt: %s", (text, want) => expect(read(text)).toBe(want));

  it.each([
    ["Need a website with a gallery. No wait time please.", "website; gallery"],
    ["Need a website with a gallery. Wait, no blog.", "website; gallery; no blog"],
    ["Need a website with a gallery. Wait, no, also a blog.", "website; gallery; blog"],
    ["Need a website with a gallery. Wait, no, the colour should be blue.", "website; gallery"],
  ])("leaves everything else alone: %s", (text, want) => expect(read(text)).toBe(want));

  it("quotes the words the client used", () => {
    expect(localAnalysis("Need a website with a gallery. Wait, no, blog.").items[1].reason).toContain("“wait, no, blog”");
  });

  it("stays quick on a long message", () => {
    const start = performance.now();
    localAnalysis("Need a gallery. " + "wait no ".repeat(700));
    expect(performance.now() - start).toBeLessThan(1500);
  });
});

describe("Features the offline check now names", () => {
  it.each([
    ["Need a website with an enquiry form and Instagram feed.", "website; enquiry form; Instagram feed"],
    ["Need a school website with a results page.", "website; results page"],
    ["Need an app. Light and dark mode both.", "app; Light and dark mode"],
    ["Need a website. No enquiry form.", "website; no enquiry form"],
  ])("%s", (text, want) => expect(read(text)).toBe(want));
});
