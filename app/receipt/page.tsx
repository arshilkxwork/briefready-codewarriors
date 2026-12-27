"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { approvalRecord, beforeReview, checkReceipt, hasReceipt, type Failure } from "@/lib/approval";
import ReceiptSheet from "../components/ReceiptSheet";
import "../review/review.css";

type Answer = { ok: true; reply: string; before: string } | { ok: false; title: string; help: string };

const PASTE = "Paste the whole reply, from “My scope review” down to the receipt code.";
const UNCHECKED: Partial<Record<Failure, string>> = {
  not_configured: "Receipts aren't set up on this server.",
  rate_limited: "Too many checks in the last minute. Try again shortly.",
};
const KEY = "briefready:receipt";

export default function ReceiptPage() {
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [answer, setAnswer] = useState<Answer | null>(null);
  useEffect(() => {
    let kept = "";
    try { kept = sessionStorage.getItem(KEY) ?? ""; } catch { /* Storage is off. */ }
    // eslint-disable-next-line react-hooks/set-state-in-effect -- one-time restore from sessionStorage
    setText((now) => now || kept);
  }, []);
  function edit(next: string) {
    setText(next);
    setAnswer(null);
    try { sessionStorage.setItem(KEY, next); } catch { /* The text is still in the box. */ }
  }
  async function check() {
    if (busy) return;
    if (!text.includes("My scope review")) return setAnswer({ ok: false, title: "The start of the reply is missing.", help: PASTE });
    if (!hasReceipt(text)) return setAnswer({ ok: false, title: "There's no receipt code in this reply.", help: PASTE + " A reply sent without a receipt can't be checked." });
    setBusy(true);
    const r = await checkReceipt(text);
    setBusy(false);
    if (r.ok) return setAnswer({ ok: true, reply: approvalRecord(text, r.receipt), before: beforeReview(text) });
    setAnswer(r.reason === "changed"
      ? { ok: false, title: "This reply doesn't match its receipt.", help: "Something was edited, added or cut off after the client answered. Check one reply at a time, copied from the original message." }
      : { ok: false, title: "The receipt couldn't be checked.", help: UNCHECKED[r.reason] ?? "The server couldn't be reached. Check your connection and try again." });
  }
  return <main className="page shared-review">
    <strong>BriefReady · Approval receipt</strong>
    <h1>Check an approval receipt</h1>
    <p>See which version was answered, when, and whether anything was changed since. Client and freelancer can both do this at any time, even after the link has expired.</p>
    <form onSubmit={(e) => { e.preventDefault(); void check(); }}>
      <label>The client&apos;s reply<textarea rows={9} maxLength={20_000} value={text} readOnly={busy} onChange={(e) => edit(e.target.value)}
        placeholder={"My scope review\n1. Approve · Project · website\n…\nApproval receipt · version 1 · …\nReceipt code: …"} /></label>
      <p className="group-note">{PASTE} Only a fingerprint (SHA-256) of the text goes to our server, never the reply.</p>
      <div className="row-actions"><button className="btn btn-primary" disabled={busy || !text.trim()}>{busy ? "Checking…" : "Check this receipt"}</button></div>
    </form>
    {answer && !answer.ok && <section className="receipt-result receipt-bad" role="alert"><strong>{answer.title}</strong> {answer.help}</section>}
    {answer?.ok && <>
      <section className="receipt-result receipt-ok" role="status"><strong>Receipt matches.</strong> The items, answers and date haven&apos;t been changed since the client answered.
        {answer.before && <p className="receipt-before"><strong>Not covered:</strong> this text was above the review: “{answer.before.length > 300 ? answer.before.slice(0, 300) + "…" : answer.before}”.</p>}
      </section>
      <ReceiptSheet reply={answer.reply} />
      <div className="row-actions"><button type="button" className="btn btn-secondary" onClick={() => window.print()}>Print or save as PDF</button></div>
    </>}
    <p><Link href="/">What is BriefReady?</Link></p>
  </main>;
}
