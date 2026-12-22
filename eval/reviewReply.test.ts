import { describe, expect, it } from "vitest";
import { buildAnalysis, prepare } from "../lib/pipeline";
import { withReviewReply } from "../lib/reviewReply";
import type { Proposal } from "../lib/schema";
import { addSkipped } from "../lib/skipped";

const text = "Need a website. Budget under 50k. Need 5 pages minimum. My trainer thinks we need an app. Maybe add login later.";

describe("a client review when the AI only quotes the first message", () => {
  const ai = (field: Proposal["field"], value: string, polarity: Proposal["polarity"] = "include"): Proposal =>
    ({ field, value, quote: value, qualifier: "none", polarity, proposedStatus: "Confirmed", supersedes: [], note: "" });
  const seen = [ai("deliverable", "website"), ai("budget", "50k"), ai("pages", "5 pages"), ai("feature", "login")];
  const live = (message: string, list = seen) => {
    const prep = prepare(message);
    const items = addSkipped(prep, buildAnalysis(prep, withReviewReply(prep, list), { kind: "live", model: "m" })).items;
    return items.map((i) => (i.status === "Unclear" ? "?" : i.polarity === "exclude" ? "-" : "+") + i.value.toLowerCase()).sort();
  };
  const review = (...lines: string[]) => `${text}\n\nClient's reply : My scope review\n${lines.map((l, i) => `${i + 1}. ${l}`).join("\n")}`;
  it("still settles what the client approved", () => {
    expect(live(review("Approve · Project · website", "Approve · To confirm · Features · login", "Not sure · To confirm · Project · app")))
      .toEqual(["+5 pages", "+50k", "+login", "+website", "?app"]);
  });
  it("reopens what the client wants changed", () => {
    expect(live(review("Approve · Project · website", "Change · Pages · at least 5 pages"))).toEqual(["+50k", "+website", "?5 pages", "?app", "?login"]);
    expect(live(review("Not sure · Budget · under 50k"))).toContain("?50k");
  });
  it("lets the latest review win", () => {
    const first = review("Approve · To confirm · Features · login");
    expect(live(`${first}\n\nClient's reply : My scope review\n1. Change · Features · login`)).toContain("?login");
    expect(live(`${review("Not sure · To confirm · Features · login")}\n\nClient's reply : My scope review\n1. Approve · To confirm · Features · login`)).toContain("+login");
  });
  it("reads several features on one line", () => {
    const cafe = "Website for my cafe with menu and table reservation. Maybe add hamper builder. No blog.\n\nClient's reply : My scope review\n1. Change · Features · menu, table reservation\n2. Approve · To confirm · Features · hamper builder\n3. Approve · Not included · blog";
    expect(live(cafe, [ai("deliverable", "Website"), ai("feature", "menu"), ai("feature", "table reservation"), ai("feature", "hamper builder"), ai("feature", "blog", "exclude")]))
      .toEqual(["+hamper builder", "+website", "-blog", "?menu", "?table reservation"]);
  });
  it("only counts the client's review in a chat", () => {
    const chat = (who: string) => `Priya: I need a website. Maybe login\nYou: ok\n${who}: My scope review\n1. Approve · To confirm · Features · login`;
    expect(live(chat("Priya"), [ai("deliverable", "website"), ai("feature", "login")])).toEqual(["+login", "+website"]);
    expect(live(chat("You"), [ai("deliverable", "website"), ai("feature", "login")])).toEqual(["+website", "?login"]);
  });
  it("changes nothing without a review", () => expect(withReviewReply(prepare(text), seen)).toBe(seen));
});
