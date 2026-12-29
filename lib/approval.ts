// Signed review links and approval receipts, the part that runs in the browser.
//
// A link carries the chosen lines in its fragment, which browsers never send to
// a server. Only a SHA-256 hash of those lines goes to /api/approval, which signs
// it with the version, an ID and an expiry time. Changing a single letter in the
// link changes the hash, so the signature no longer fits.
//
// This proves the text and the time. It doesn't prove who opened the link.

import { cleanLines, reviewPath } from "./share";

export type LinkFacts = { id: string; version: number; issued: number; expires: number; sig: string };
export type SignedReview = LinkFacts & { lines: string[] };
export type Receipt = { id: string; version: number; at: number; sig: string };
export const EXPIRY_DAYS = [3, 7, 14, 30] as const;
export const CHOICES = ["Approve", "Change", "Not sure"] as const;

const HEX64 = /^[0-9a-f]{64}$/;
const ID = /^[0-9a-f]{12}$/;
const whole = (n: unknown): n is number => typeof n === "number" && Number.isSafeInteger(n) && n > 0;

export async function sha256(text: string): Promise<string> {
  const bytes = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text.normalize("NFC")));
  return [...new Uint8Array(bytes)].map((b) => b.toString(16).padStart(2, "0")).join("");
}
// Chat apps can collapse spaces, so a run of spaces counts as one.
export const linesHash = (lines: string[]) => sha256(JSON.stringify(cleanLines(lines).map((l) => l.replace(/\s+/g, " "))));

export function signedPath(review: SignedReview): string | null {
  const lines = cleanLines(review.lines);
  if (!reviewPath(lines)) return null;
  const { id, version, issued, expires, sig } = review;
  return "/review#v2=" + encodeURIComponent(JSON.stringify([id, version, issued, expires, sig, lines]));
}

export function readSigned(hash: string): SignedReview | null {
  if (!hash.startsWith("#v2=") || hash.length > 6400) return null;
  try {
    const data: unknown = JSON.parse(decodeURIComponent(hash.slice(4)));
    if (!Array.isArray(data) || data.length !== 6) return null;
    const [id, version, issued, expires, sig, lines] = data;
    if (!ID.test(id) || !HEX64.test(sig) || !whole(version) || !whole(issued) || !whole(expires)) return null;
    if (!Array.isArray(lines) || !lines.every((l) => typeof l === "string") || !reviewPath(lines)) return null;
    return { id, version, issued, expires, sig, lines: cleanLines(lines) };
  } catch {
    return null;
  }
}

// ------------------------------------------------------------ receipts

const START = "My scope review";
const CODE = /^Receipt code: br1\.([0-9a-f]{12})\.(\d{1,6})\.(\d{13})\.([0-9a-f]{64})$/i;
const TITLE = /^Approval receipt · /i;
const NAME = /^Answered by · (\S.{0,59})$/;
// Only lines BriefReady writes. "Receipt code: 4471 is my bank slip" and
// "Receipt code: br1.deadbeef" are the client's own notes, not signed codes.
const RECEIPT_LINES = /^[ \t]*(?:Receipt code: br1\.[0-9a-f]{12}\.\d{1,6}\.\d{13}\.[0-9a-f]+|Approval receipt[ \t]+·[ \t]+version \d+[ \t]+·[ \t]+[\d-]+ [\d:]+ UTC)[ \t]*(?:\r?\n|$)/gim;

// The line people read, above the code that proves it.
export const receiptTitle = (r: Receipt) => `Approval receipt · version ${r.version} · ${stamp(r.at)}`;
// A client note line starting with "Answered by · " would look like the signer line.
export const safeNote = (note: string) =>
  note.trim().split(/\r?\n/).map((l) => (NAME.test(l.replace(/\s+/g, " ").trim()) ? `Note: ${l}` : l)).join("\n");
// The client types the name. The receipt shows it wasn't changed later, not that it is true.
export const withName = (reply: string, name: string) => {
  const typed = cleanLines([name])[0].replace(/\s+/g, " ").slice(0, 60).trim();
  return typed ? `${reply}\nAnswered by · ${typed}` : reply;
};
export const receiptCode = (r: Receipt) => `Receipt code: br1.${r.id}.${r.version}.${r.at}.${r.sig}`;

// Dates read the same for both sides, whatever their time zone.
export function stamp(ms: number): string {
  return new Date(ms).toISOString().slice(0, 16).replace("T", " ") + " UTC";
}

// Copying from a printed brief breaks the long code over lines.
const each = (one: string, times: number | string) => `((?:${one}\\s*){${times}})`;
const WRAPPED_CODE = new RegExp(`Receipt code:\\s*br1\\.\\s*${each("[0-9a-f]", 12)}\\.\\s*${each("\\d", "1,6")}\\.\\s*${each("\\d", 13)}\\.\\s*${each("[0-9a-f]", 64)}`, "gi");
const unwrap = (text: string) => text.replace(WRAPPED_CODE, (_, ...parts: string[]) => `Receipt code: br1.${parts.slice(0, 4).map((p) => p.replace(/\s/g, "")).join(".")}\n`);

// The reply as the client's chat app may have changed it: spaces and blank lines don't count.
const tidy = (text: string) => unwrap(text).split("\n").map((l) => l.replace(/\s+/g, " ").trim()).filter(Boolean);

// The receipt is the last code and the title right above it. Every other line is
// part of the signed answers, so an added or edited one no longer fits the code.
function readReply(reply: string): { before: string; body: string; title: string | null; receipt: Receipt | null } {
  const from = reply.indexOf(START);
  if (from < 0) return { before: reply.trim(), body: "", title: null, receipt: null };
  const lines = tidy(reply.slice(from));
  const at = lines.map((l) => CODE.test(l)).lastIndexOf(true);
  const m = at < 0 ? null : CODE.exec(lines[at])!;
  const title = at > 0 && TITLE.test(lines[at - 1]) ? lines[at - 1] : null;
  return {
    before: reply.slice(0, from).trim(),
    body: (m ? [...lines.slice(0, title ? at - 1 : at), ...lines.slice(at + 1)] : lines).join("\n"),
    title,
    receipt: m && { id: m[1], version: Number(m[2]), at: Number(m[3]), sig: m[4] },
  };
}
export const replyBody = (reply: string) => readReply(reply).body;
// Anything above the review wasn't signed. The app shows it and leaves it out.
export const beforeReview = (reply: string) => readReply(reply).before;
// What the client was shown and answered, read back out of their reply.
export function readAnswers(reply: string) {
  const { body, receipt } = readReply(reply);
  const rest = body.split("\n").slice(1);
  const rows: { choice: string; line: string }[] = [];
  for (let m; (m = /^(\d+)\. (Approve|Change|Not sure) · (.+)$/.exec(rest[0] ?? "")) && Number(m[1]) === rows.length + 1; rest.shift())
    rows.push({ choice: m[2], line: m[3] });
  const name = NAME.exec(rest.at(-1) ?? "")?.[1] ?? "";
  return { rows, note: (name ? rest.slice(0, -1) : rest).join("\n"), name, receipt };
}
export const replyLines = (reply: string) => readAnswers(reply).rows.map((r) => r.line);
// The signed part of a reply on its own, worded so that it can still be checked.
export const approvalRecord = (reply: string, r: Receipt) => `${replyBody(reply)}\n\n${receiptTitle(r)}\n${receiptCode(r)}`;
// For the end of an exported brief. A fence longer than any in the text keeps Markdown from changing it.
export function approvalsText(records: string[], site: string, markdown = false): string {
  if (!records.length) return "";
  const fence = "`".repeat(Math.max(3, ...records.flatMap((r) => (r.match(/`+/g) ?? []).map((run) => run.length + 1))));
  return [markdown ? "## Client approvals" : "CLIENT APPROVALS", `To check one, paste it at ${site}/receipt`,
    ...records.map((r) => (markdown ? `${fence}text\n${r}\n${fence}` : r))].join("\n\n");
}
const stripTrailingName = (text: string) => {
  const lines = text.split("\n");
  return (NAME.test(lines.at(-1)?.trim() ?? "") ? lines.slice(0, -1) : lines).join("\n").trimEnd();
};
export const hasReceipt = (reply: string) => /^[ \t]*Receipt code:/im.test(reply);
// A receipt's date, code and signer line aren't requirements, so they never reach the checker.
export function withoutReceipt(reply: string): string {
  const unwrapped = unwrap(reply);
  const stripped = unwrapped.replace(RECEIPT_LINES, "").trimEnd();
  return hasReceipt(unwrapped) ? stripTrailingName(stripped) : stripped;
}
export const answersForChecker = (reply: string) => stripTrailingName(replyBody(reply).replace(RECEIPT_LINES, "").trimEnd());

// --------------------------------------------------------------- calls

export type Failure = "expired" | "changed" | "not_configured" | "rate_limited" | "offline";
type Reply<T> = ({ ok: true } & T) | { ok: false; reason: Failure };

async function call<T>(body: object): Promise<Reply<T>> {
  try {
    const res = await fetch("/api/approval", {
      method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body), signal: AbortSignal.timeout(12_000),
    });
    const data = await res.json();
    if (res.ok && data?.ok === true) return data;
    const reason = data?.reason;
    return { ok: false, reason: res.status === 429 ? "rate_limited" : ["expired", "changed", "not_configured"].includes(reason) ? reason : "offline" };
  } catch {
    return { ok: false, reason: "offline" };
  }
}

export async function signLines(lines: string[], version: number, days: number): Promise<Reply<{ link: LinkFacts }>> {
  // crypto.subtle is missing on plain http pages.
  const hash = await linesHash(lines).catch(() => null);
  return hash ? call({ action: "sign", hash, version, days }) : { ok: false, reason: "offline" };
}
const facts = ({ id, version, issued, expires, sig }: LinkFacts) => ({ id, version, issued, expires, sig });

export async function checkLink(review: SignedReview): Promise<Reply<object>> {
  const hash = await linesHash(review.lines).catch(() => null);
  return hash ? call({ action: "check", hash, ...facts(review) }) : { ok: false, reason: "offline" };
}
export async function getReceipt(review: SignedReview, reply: string): Promise<Reply<{ receipt: Receipt }>> {
  const [hash, answers] = await Promise.all([linesHash(review.lines), sha256(tidy(reply).join("\n"))]).catch(() => []);
  return hash && answers ? call({ action: "receipt", hash, answers, ...facts(review) }) : { ok: false, reason: "offline" };
}
export async function checkReceipt(reply: string): Promise<Reply<{ receipt: Receipt }>> {
  const { before, title, receipt } = readReply(reply);
  const lines = replyLines(reply);
  if (!receipt || !lines.length) return { ok: false, reason: "changed" };
  // Only the code is signed, so the date and version people read have to agree with it.
  if (title && title !== receiptTitle(receipt)) return { ok: false, reason: "changed" };
  // A second receipt above the review could be mistaken for the real one.
  if (tidy(before).some((l) => TITLE.test(l) || hasReceipt(l))) return { ok: false, reason: "changed" };
  const [hash, answers] = await Promise.all([linesHash(lines), sha256(replyBody(reply))]).catch(() => []);
  if (!hash || !answers) return { ok: false, reason: "offline" };
  const res = await call<object>({ action: "check-receipt", hash, answers, ...receipt });
  return res.ok ? { ok: true, receipt } : res;
}
