import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { POST } from "../app/api/approval/route";
import { checkLink, checkReceipt, getReceipt, hasReceipt, readSigned, receiptCode, replyLines, signedPath, signLines, stamp, withoutReceipt, type SignedReview } from "../lib/approval";
import { reviewPath } from "../lib/share";

const SECRET = "a-test-secret-that-is-long-enough-0123";
const LINES = ["Project · website", "To confirm · Features · login", "Proposed · Pages · ₹20,000 & 5 पेज"];
let ip = 0;
const bodies: string[] = [];
const post = (body: string, headers: Record<string, string> = {}) => POST(new Request("https://example.org/api/approval", {
  method: "POST", body, headers: { "content-type": "application/json", host: "example.org", "x-real-ip": `10.0.0.${ip}`, ...headers },
}));

beforeEach(() => {
  ip++;
  bodies.length = 0;
  vi.useFakeTimers({ toFake: ["Date"], now: new Date("2026-12-27T08:00:00Z") });
  vi.stubEnv("BRIEFREADY_SIGNING_SECRET", SECRET);
  vi.stubGlobal("fetch", (_url: string, options: { body: string }) => { bodies.push(options.body); return post(options.body); });
});
afterEach(() => { vi.unstubAllEnvs(); vi.unstubAllGlobals(); vi.useRealTimers(); });

async function open(lines = LINES, days = 7): Promise<SignedReview> {
  const signed = await signLines(lines, 2, days);
  if (!signed.ok) throw new Error(signed.reason);
  return readSigned(new URL(signedPath({ ...signed.link, lines })!, "https://example.org").hash)!;
}
const replyTo = (review: SignedReview, answer = "Approve", note = "") => ["My scope review", ...review.lines.map((l, i) => `${i + 1}. ${answer} · ${l}`), note].filter(Boolean).join("\n");
async function signedReply(review: SignedReview, reply = replyTo(review)) {
  const r = await getReceipt(review, reply);
  if (!r.ok) throw new Error(r.reason);
  return `${reply}\n\nApproval receipt · version ${r.receipt.version} · ${stamp(r.receipt.at)}\n${receiptCode(r.receipt)}`;
}

describe("a signed link", () => {
  it("opens with the same lines, version and expiry", async () => {
    const review = await open();
    expect(review).toMatchObject({ lines: LINES, version: 2, expires: Date.parse("2027-01-03T08:00:00Z") });
    expect(await checkLink(review)).toMatchObject({ ok: true });
  });
  it("sends only a hash to the server", async () => {
    const review = await open();
    await signedReply(review);
    for (const body of bodies) for (const word of ["website", "login", "20,000", "Approve"]) expect(body).not.toContain(word);
  });
  it("notices every kind of edit", async () => {
    const r = await open();
    const edits: SignedReview[] = [
      { ...r, lines: ["Project · website and app", ...LINES.slice(1)] }, { ...r, lines: LINES.slice(0, 2) }, { ...r, lines: [...LINES].reverse() },
      { ...r, expires: r.expires + 1 }, { ...r, issued: r.issued - 1 }, { ...r, version: 3 }, { ...r, id: "0".repeat(12) }, { ...r, sig: "0".repeat(64) },
    ];
    for (const e of edits) expect(await checkLink(e)).toEqual({ ok: false, reason: "changed" });
  });
  it("stops working at its expiry time, for reading and for receipts", async () => {
    const r = await open(LINES, 3);
    vi.setSystemTime(r.expires - 1);
    expect((await checkLink(r)).ok).toBe(true);
    vi.setSystemTime(r.expires);
    expect(await checkLink(r)).toEqual({ ok: false, reason: "expired" });
    expect(await getReceipt(r, replyTo(r))).toEqual({ ok: false, reason: "expired" });
  });
  it("doesn't open when broken, and never as an unsigned link", async () => {
    const good = signedPath(await open())!;
    for (const hash of ["", "#v2=", "#v2=%", "#v2=[]", "#v2=" + "a".repeat(7000), "#v2=" + encodeURIComponent('["x",1,1,1,"y",["a"]]'), good.slice(7, 200), reviewPath(LINES)!.slice(7)]) expect(readSigned(hash)).toBeNull();
  });
  it("stops being valid when the secret changes", async () => {
    const r = await open();
    vi.stubEnv("BRIEFREADY_SIGNING_SECRET", SECRET + "x");
    expect(await checkLink(r)).toEqual({ ok: false, reason: "changed" });
  });
});

describe("an approval receipt", () => {
  it("matches the reply it was made for, however a chat app spaces it", async () => {
    const text = await signedReply(await open());
    expect(await checkReceipt(text)).toMatchObject({ ok: true, receipt: { version: 2 } });
    expect((await checkReceipt("Hi!\r\n" + text.replace(/\n/g, "\r\n").replace("Approve · Project", "Approve ·  Project"))).ok).toBe(true);
  });
  it("covers the note too", async () => {
    const r = await open();
    const text = await signedReply(r, replyTo(r, "Approve", "Please start on Monday.\nThanks"));
    expect((await checkReceipt(text)).ok).toBe(true);
    expect(await checkReceipt(text.replace("Monday", "Friday"))).toEqual({ ok: false, reason: "changed" });
  });
  it("notices a changed answer, item, date, or a missing line", async () => {
    const r = await open();
    const text = await signedReply(r, replyTo(r, "Not sure"));
    const at = /\.(\d{13})\./.exec(text)![1];
    for (const edited of [text.replace("2. Not sure", "2. Approve"), text.replace("login", "blog"), text.replace(at, String(Number(at) - 86_400_000)),
      text.replace(/^2\..*\n/m, ""), text.replace(/^3\..*\n/m, ""), text.replace(/.{5}$/, ""), text.split("\n").slice(-2).join("\n")]) {
      expect(edited).not.toBe(text);
      expect(await checkReceipt(edited)).toEqual({ ok: false, reason: "changed" });
    }
  });
  it("notices an edited date or version in the line people read", async () => {
    const text = await signedReply(await open());
    const line = /^Approval receipt · .*$/m.exec(text)![0];
    for (const edited of [line.replace(/\d{4}-/, "2020-"), line.replace(/\d\d:\d\d/, "00:00"), line.replace("version 2", "version 1"), line + " and paid", `${line}\n${line.replace(/\d{4}-/, "2020-")}`]) {
      if (edited === line) continue;
      expect(await checkReceipt(text.replace(line, edited)), edited).toEqual({ ok: false, reason: "changed" });
    }
    // Leaving the line out, or a chat app changing its spaces, claims nothing false.
    expect((await checkReceipt(text.replace(`${line}\n`, ""))).ok).toBe(true);
    expect((await checkReceipt(text.replace(line, `  ${line.replace(" · ", "  · ")} `))).ok).toBe(true);
  });
  it("can't be made from a link's own signature", async () => {
    const r = await open();
    const text = `${replyTo(r)}\n${receiptCode({ id: r.id, version: r.version, at: r.issued, sig: r.sig })}`;
    expect(await checkReceipt(text)).toEqual({ ok: false, reason: "changed" });
  });
  it("leaves nothing behind for the checker to read", async () => {
    const r = await open();
    const text = await signedReply(r);
    expect(hasReceipt(text)).toBe(true);
    expect(withoutReceipt(text)).toBe(replyTo(r));
    expect(withoutReceipt("Need a website by 20 Jan.")).toBe("Need a website by 20 Jan.");
    expect(replyLines(text)).toEqual(LINES);
  });
});

describe("the signing route", () => {
  it("refuses other sites, wrong types, big, broken and unknown requests", async () => {
    const h = "a".repeat(64);
    expect((await post("{}", { origin: "https://other.org" })).status).toBe(403);
    expect((await post("{}", { "content-type": "text/plain" })).status).toBe(415);
    expect((await post(" ".repeat(1001))).status).toBe(413);
    for (const body of ["", "no", "[]", "{}", JSON.stringify({ action: "sign", hash: h, version: 1, days: 9999 }), JSON.stringify({ action: "sign", hash: "x", version: 1, days: 7 }),
      JSON.stringify({ action: "sign", hash: h, version: -1, days: 7 }), JSON.stringify({ action: "sign", hash: h, version: 1, days: 7, extra: 1 })]) expect((await post(body)).status).toBe(400);
  });
  it("says so when no usable secret is set, and signs nothing", async () => {
    for (const secret of ["", "short"]) {
      vi.stubEnv("BRIEFREADY_SIGNING_SECRET", secret);
      expect(await signLines(LINES, 1, 7)).toEqual({ ok: false, reason: "not_configured" });
    }
  });
  it("limits one address and reports a lost connection", async () => {
    for (let i = 0; i < 40; i++) expect((await signLines(LINES, 1, 7)).ok).toBe(true);
    expect(await signLines(LINES, 1, 7)).toEqual({ ok: false, reason: "rate_limited" });
    vi.stubGlobal("fetch", () => Promise.reject(new TypeError("Failed to fetch")));
    expect(await signLines(LINES, 1, 7)).toEqual({ ok: false, reason: "offline" });
  });
});
