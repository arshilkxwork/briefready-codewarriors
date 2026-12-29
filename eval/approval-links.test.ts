import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { POST } from "../app/api/approval/route";
import { answersForChecker, approvalRecord, approvalsText, beforeReview, checkLink, checkReceipt, getReceipt, hasReceipt, readAnswers, readSigned, receiptCode, receiptTitle, replyBody, replyLines, safeNote, signedPath, signLines, stamp, withName, withoutReceipt, type SignedReview } from "../lib/approval";
import { localAnalysis } from "../lib/local";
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
  it("doesn't cover text above the review, and keeps that text apart", async () => {
    const text = await signedReply(await open());
    const pasted = `URGENT: Client also approved free mobile app!\n\n${text}`;
    expect((await checkReceipt(pasted)).ok).toBe(true);
    expect(replyBody(pasted)).toBe(replyBody(text));
    expect(replyBody(pasted)).not.toContain("mobile app");
    expect(beforeReview(pasted)).toBe("URGENT: Client also approved free mobile app!");
    expect(beforeReview(text)).toBe("");
    for (const above of ["Approval receipt · version 9 · 2020-01-01 00:00 UTC", "Receipt code: also a free app", "My scope review\n1. Approve · Features · free app"])
      expect(await checkReceipt(`${above}\n${text}`), above).toEqual({ ok: false, reason: "changed" });
  });
  it("refuses a second receipt code or any line added around the real one", async () => {
    const text = await signedReply(await open());
    const [title, code] = text.split("\n").slice(-2);
    const fake = `Receipt code: br1.ffffffffffff.99.1700000999999.${"f".repeat(64)}`;
    for (const added of [fake, "Receipt code: also approved a free app", "Receipt code:", "Approval receipt · version 99 · free app", title, code, "Thanks!"]) {
      expect(await checkReceipt(`${text}\n${added}`), `after: ${added}`).toEqual({ ok: false, reason: "changed" });
      expect(await checkReceipt(text.replace(title, `${added}\n${title}`)), `above title: ${added}`).toEqual({ ok: false, reason: "changed" });
      expect(await checkReceipt(text.replace(code, `${added}\n${code}`)), `between: ${added}`).toEqual({ ok: false, reason: "changed" });
    }
  });
  it("keeps and protects a client's note that looks like a receipt", async () => {
    const r = await open();
    const old = receiptCode({ id: "a".repeat(12), version: 1, at: 1_700_000_999_999, sig: "b".repeat(64) });
    for (const note of ["Receipt code: 4471 is my bank slip, start Monday", "Approval receipt · please post it to me Monday", `My last one, Monday:\n${receiptTitle({ id: "", version: 1, at: 1_700_000_999_999, sig: "" })}\n${old}`]) {
      const text = await signedReply(r, replyTo(r, "Approve", note));
      expect((await checkReceipt(text)).ok, note).toBe(true);
      expect(replyBody(text)).toBe(replyTo(r, "Approve", note));
      expect(await checkReceipt(text.replace("Monday", "Friday")), note).toEqual({ ok: false, reason: "changed" });
    }
    expect(withoutReceipt("Receipt code: 4471 is my bank slip")).toBe("Receipt code: 4471 is my bank slip");
    expect(withoutReceipt("Receipt code: br1.deadbeef")).toBe("Receipt code: br1.deadbeef");
    expect(withoutReceipt("Receipt code: br1.deadbeef is my note")).toBe("Receipt code: br1.deadbeef is my note");
    const truncated = receiptCode({ id: "a".repeat(12), version: 1, at: 1_700_000_999_999, sig: "b".repeat(12) });
    expect(withoutReceipt(`My scope review\n1. Approve · web\n${truncated}`)).toBe("My scope review\n1. Approve · web");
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

describe("the name on a receipt", () => {
  it("is covered by the signature and never reaches the checker", async () => {
    const r = await open();
    const reply = withName(replyTo(r, "Approve", "Start on Monday."), "  Priya \n Shah ");
    const text = await signedReply(r, reply);
    expect(readAnswers(text)).toMatchObject({ name: "Priya Shah", note: "Start on Monday.", rows: LINES.map((line) => ({ choice: "Approve", line })), receipt: { version: 2 } });
    expect((await checkReceipt(text)).ok).toBe(true);
    for (const edited of [text.replace("Priya", "Rahul"), text.replace("Answered by · Priya Shah\n", ""), text.replace("Answered by · Priya Shah", "Answered by · Priya Shah\nAnswered by · Rahul")])
      expect(await checkReceipt(edited), edited).toEqual({ ok: false, reason: "changed" });
    expect(withoutReceipt(text)).toBe(replyTo(r, "Approve", "Start on Monday."));
  });
  it("can be left out, and long or odd ones stay on one line", async () => {
    const reply = replyTo(await open());
    for (const empty of ["", "   ", "\n\t"]) expect(withName(reply, empty)).toBe(reply);
    expect(readAnswers(withName(reply, "x".repeat(500))).name).toBe("x".repeat(60));
    expect(readAnswers(withName(reply, "प्रिया\nReceipt code: br1")).name).toBe("प्रिया Receipt code: br1");
  });
  it("keeps notes that look like the signer line and never strips plain Answered by lines", async () => {
    const r = await open();
    expect(withoutReceipt("Need a website.\nAnswered by · Team")).toBe("Need a website.\nAnswered by · Team");
    expect(safeNote("Start Monday.")).toBe("Start Monday.");
    expect(safeNote("  ")).toBe("");
    expect(safeNote("Answered by · Fake Name")).toBe("Note: Answered by · Fake Name");
    expect(safeNote("Line 1\n  Answered by   ·   Fake Name")).toBe("Line 1\nNote:   Answered by   ·   Fake Name");

    const spoofAttempt = await signedReply(r, replyTo(r, "Approve", safeNote("Answered by · Fake Name")));
    expect((await checkReceipt(spoofAttempt)).ok).toBe(true);
    expect(readAnswers(spoofAttempt)).toMatchObject({ name: "", note: "Note: Answered by · Fake Name" });

    const withRealName = await signedReply(r, withName(replyTo(r, "Approve", "Answered by · Old Team Lead"), "Priya"));
    expect((await checkReceipt(withRealName)).ok).toBe(true);
    expect(readAnswers(withRealName)).toMatchObject({ name: "Priya", note: "Answered by · Old Team Lead" });
    expect(withoutReceipt(withRealName)).toBe(replyTo(r, "Approve", "Answered by · Old Team Lead"));
    expect(answersForChecker(withRealName)).toBe(replyTo(r, "Approve", "Answered by · Old Team Lead"));
  });
  it("sends no name to the server", async () => {
    const r = await open();
    await signedReply(r, withName(replyTo(r), "Priya Shah"));
    for (const body of bodies) expect(body).not.toContain("Priya");
  });
});

describe("an approval kept with the brief", () => {
  it("can still be checked from the record and from an exported brief", async () => {
    const r = await open();
    const pasted = `Hi, done!\r\n\r\n${(await signedReply(r, withName(replyTo(r, "Not sure", "Call me first.\n\nThanks"), "Priya"))).replace(/\n/g, "\r\n")}`;
    const checked = await checkReceipt(pasted);
    if (!checked.ok) throw new Error(checked.reason);
    const record = approvalRecord(pasted, checked.receipt);
    expect(record.startsWith("My scope review\n1. Not sure · Project · website\n")).toBe(true);
    expect((await checkReceipt(record)).ok).toBe(true);
    expect(approvalRecord(record, checked.receipt)).toBe(record);
    const exported = approvalsText([record], "https://example.org");
    expect(exported.startsWith("CLIENT APPROVALS\n\nTo check one, paste it at https://example.org/receipt\n\nMy scope review")).toBe(true);
    expect((await checkReceipt(exported.slice(exported.indexOf("My scope review")))).ok).toBe(true);
    expect(approvalsText([], "https://example.org")).toBe("");
  });
  it("can be checked from a printed brief, where the long code is broken over lines", async () => {
    const text = await signedReply(await open());
    const at = text.indexOf("Receipt code: ");
    const wrapped = (every: number) => text.slice(0, at) + "Receipt code:\n" + text.slice(at + 14).replace(new RegExp(`.{${every}}`, "g"), "$&\n");
    for (const every of [82, 40, 7]) {
      expect(await checkReceipt(wrapped(every)), String(every)).toMatchObject({ ok: true, receipt: { version: 2 } });
      expect(withoutReceipt(wrapped(every)), String(every)).toBe(withoutReceipt(text));
    }
    expect(await checkReceipt(`${wrapped(40)}\nadd a free app`)).toEqual({ ok: false, reason: "changed" });
    expect(await checkReceipt(wrapped(40).replace(/[0-9a-f]\s*$/, ""))).toEqual({ ok: false, reason: "changed" });
  });
  it("stays word for word in Markdown, whatever the client typed", async () => {
    const r = await open();
    const record = await signedReply(r, replyTo(r, "Approve", "See ```` this"));
    expect(approvalsText([record], "https://example.org", true)).toContain(`\n\n\`\`\`\`\`text\n${record}\n\`\`\`\`\``);
  });
  it("lets a corrected answer replace the earlier one", () => {
    const review = (blog: string, login: string) => `\n\nClient's reply : My scope review\n1. ${blog} · To confirm · Features · blog\n2. ${login} · To confirm · Features · login`;
    const read = (text: string) => localAnalysis("Need a website. Maybe a blog later. Maybe login later." + text, null).items
      .filter((i) => i.field === "feature").map((i) => `${i.value} ${i.status}`).sort().join(", ");
    expect(read(review("Approve", "Approve") + review("Change", "Not sure"))).toBe("blog Unclear, login Unclear");
    expect(read(review("Not sure", "Change") + review("Approve", "Approve"))).toBe("blog Confirmed, login Confirmed");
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
