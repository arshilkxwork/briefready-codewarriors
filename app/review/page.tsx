"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { checkLink, CHOICES, getReceipt, readSigned, receiptCode, receiptTitle, stamp, type Failure, type Receipt, type SignedReview } from "@/lib/approval";
import { unlockReview } from "@/lib/recipient";
import { readReview } from "@/lib/share";
import CopyButton from "../components/CopyButton";
import "./review.css";

type Seal = "unsigned" | "checking" | "valid" | Failure;
type Opened = { lines: string[]; signed: SignedReview | null };

const KINDS = [["To confirm · ", "To confirm", "unclear"], ["Proposed · ", "Proposed", "proposed"]] as const;
function split(line: string) {
  const kind = KINDS.find(([start]) => line.startsWith(start));
  return kind ? { chip: kind[1], tone: kind[2], text: line.slice(kind[0].length) } : { chip: "Confirmed", tone: "confirmed", text: line };
}
const UNCHECKED: Seal[] = ["offline", "not_configured", "rate_limited"];

// Unsent answers stay in this tab, so a refresh doesn't lose them. They belong to one link.
type Kept = { answers: Record<number,string>; note: string; receipt: Receipt | null };
const keptKey = (opened: Opened) => "briefready:answers:" + (opened.signed?.id ?? JSON.stringify(opened.lines));
function readKept(opened: Opened): Kept {
  try {
    const kept = JSON.parse(sessionStorage.getItem(keptKey(opened)) ?? "null");
    if (kept) return {
      answers: Object.fromEntries(Object.entries(kept.answers).filter(([i,a]) => opened.lines[Number(i)] && CHOICES.some(c => c === a))) as Kept["answers"],
      note: typeof kept.note === "string" ? kept.note : "",
      receipt: typeof kept.receipt?.sig === "string" && Number.isSafeInteger(kept.receipt.at) ? kept.receipt : null,
    };
  } catch { /* Nothing usable was kept. */ }
  return { answers: {}, note: "", receipt: null };
}

export default function ClientPage() {
  const [locked,setLocked] = useState("");
  const [code,setCode] = useState("");
  const [opened,setOpened] = useState<Opened | null>(null);
  const [seal,setSeal] = useState<Seal>("checking");
  const [answers,setAnswers] = useState<Record<number,string>>({});
  const [note,setNote] = useState("");
  const [receipt,setReceipt] = useState<Receipt | null>(null);
  const [busy,setBusy] = useState(false);
  const [problem,setProblem] = useState("");
  const [attempt,setAttempt] = useState(0);
  function open(next: Opened) {
    const kept = readKept(next);
    setOpened(next);
    setSeal(next.signed ? "checking" : "unsigned");
    setAnswers(kept.answers);
    setNote(kept.note);
    setReceipt(kept.receipt);
    setProblem("");
  }
  useEffect(() => {
    function read() {
      setLocked(window.location.hash.startsWith("#private=") ? window.location.hash : "");
      setCode("");
      const signed = readSigned(window.location.hash);
      open({ signed, lines: signed ? signed.lines : readReview(window.location.hash) });
    }
    read();
    window.addEventListener("hashchange",read);
    return () => window.removeEventListener("hashchange",read);
  },[]);
  useEffect(() => {
    if (!opened) return;
    try {
      if (note || Object.keys(answers).length) sessionStorage.setItem(keptKey(opened), JSON.stringify({ answers, note, receipt }));
      else sessionStorage.removeItem(keptKey(opened));
    } catch { /* Storage is full or off: the answers are still on the page. */ }
  },[opened, answers, note, receipt]);
  const signed = opened?.signed ?? null;
  useEffect(() => {
    if (!signed) return;
    let current = true;
    void checkLink(signed).then((r) => { if (current) setSeal(r.ok ? "valid" : r.reason); });
    return () => { current = false; };
  },[signed, attempt]);

  async function unlock() {
    if (busy) return;
    setBusy(true);
    const review = await unlockReview(locked, code);
    setBusy(false);
    if (window.location.hash !== locked) return;
    if (!review) return setProblem("Check your code and link with the sender. Nothing was opened.");
    setCode("");
    open({signed:review, lines:review.lines});
    setLocked("");
  }
  if (locked) return <main className="page shared-review">
    <strong>BriefReady · Private review</strong>
    <h1>Enter your recipient code</h1>
    <p>Ask the sender for the separate code. This browser uses it to open your review.</p>
    <form onSubmit={e=>{e.preventDefault(); void unlock();}}>
      <label>Recipient code<input type="password" autoComplete="off" value={code} maxLength={48} onChange={e=>setCode(e.target.value)}/></label>
      <button className="btn btn-primary" disabled={busy || !code.trim()}>Open review</button>
    </form>
    {problem && <p role="alert">{problem}</p>}
  </main>;

  if (!opened) return <main className="page">Opening review…</main>;
  const { lines } = opened;
  if (!lines.length) return <main className="page shared-review">
    <strong>BriefReady · Client review</strong>
    <h1>This link is incomplete</h1>
    <p>Part of it may have been cut off when it was copied. Ask the sender for a fresh review link.</p>
    <p><Link href="/">What is BriefReady?</Link></p>
  </main>;
  if (seal === "changed") return <main className="page shared-review">
    <strong>BriefReady · Client review</strong>
    <h1>This link was changed</h1>
    <p>Its contents don&apos;t match its signature, so BriefReady won&apos;t show them. Ask the sender for a fresh review link.</p>
    <p><Link href="/">What is BriefReady?</Link></p>
  </main>;

  const closed = !!signed && seal !== "valid";
  const count = lines.filter((_,i)=>answers[i]).length;
  const done = count === lines.length;
  const reply = ["My scope review", ...lines.map((line,i)=> (i+1) + ". " + answers[i] + " · " + line), note.trim()].filter(Boolean).join("\n");
  const full = receipt ? `${reply}\n\n${receiptTitle(receipt)}\n${receiptCode(receipt)}` : reply;
  // A receipt covers these exact answers, so a new answer needs a new one.
  const edit = (change: () => void) => { change(); setReceipt(null); setProblem(""); };

  // The answers are locked meanwhile, so a receipt never appears next to newer answers.
  async function makeReceipt() {
    if (!signed) return;
    setBusy(true);
    const current = window.location.hash;
    const r = await getReceipt(signed, reply);
    setBusy(false);
    if (window.location.hash !== current) return;
    if (r.ok) return setReceipt(r.receipt);
    if (r.reason === "expired" || r.reason === "changed") return setSeal(r.reason);
    setProblem((r.reason === "rate_limited" ? "Too many receipts in the last minute." : "The receipt service couldn't be reached.") + " Try again, or copy your reply without a receipt.");
  }
  function print() {
    const title = document.title;
    document.title = "Approval receipt";
    window.addEventListener("afterprint", () => { document.title = title; }, { once: true });
    window.print();
  }

  return <main className="page shared-review">
    <strong>BriefReady · Client review</strong>
    <h1>What should go ahead?</h1>
    <p className="seal" role="status">
      {seal === "valid" && signed && <><span className="chip chip-confirmed">Signed</span> <span className="chip chip-expiry">Expires {stamp(signed.expires)}</span> Version {signed.version}. These items haven&apos;t been edited since the sender signed them.</>}
      {seal === "checking" && <>Checking this link&apos;s signature…</>}
      {seal === "expired" && signed && <><span className="chip chip-expired">Expired {stamp(signed.expires)}</span> You can read the items, but not answer. Ask the sender for a fresh link.</>}
      {seal === "unsigned" && <><span className="chip chip-unclear">Unsigned</span> These items came from a shared link that anyone could have edited. Verify them with the sender.</>}
      {UNCHECKED.includes(seal) && <><span className="chip chip-unclear">Not checked</span> The signature couldn&apos;t be checked right now. Verify the items with the sender. <button type="button" className="link-btn" onClick={()=>{ setSeal("checking"); setAttempt(n=>n+1); }}>Check again</button></>}
    </p>
    {!closed && <p>Your choices stay here until you copy and send your reply.</p>}
    {lines.map((line,i)=>{ const { chip, tone, text } = split(line); return <fieldset className="step" key={i} disabled={closed || busy}>
      <legend><span className={`chip chip-${tone}`}>{chip}</span> {i+1}. {text}</legend>
      <div className="row-actions">{CHOICES.map(choice=>
        <label key={choice}><input type="radio" name={"line"+i} checked={choice===answers[i]}
          onChange={()=>edit(()=>setAnswers(prev=>({...prev,[i]:choice})))}/> {choice}</label>)}</div>
    </fieldset>; })}
    {!closed && <>
      <label>Changes or questions<textarea maxLength={1200} disabled={busy} value={note} onChange={e=>edit(()=>setNote(e.target.value))}/></label>
      <p role="status">{count} of {lines.length} reviewed.{!done && " Answer every item to get your reply."}</p>
    </>}
    {!closed && done && <>
      {signed && !receipt && <div className="row-actions">
        <button type="button" className="btn btn-primary" disabled={busy} onClick={()=>void makeReceipt()}>{busy ? "Creating…" : "Create my approval receipt"}</button>
        <span className="group-note">Adds the date and a code that shows your answers weren&apos;t changed later.</span>
      </div>}
      {problem && <p role="alert" className="voice-error">{problem}</p>}
      {receipt && signed && <section className="print-sheet receipt" aria-label="Approval receipt">
        <h2>Approval receipt</h2>
        <dl>
          <div><dt>Answered</dt><dd>{stamp(receipt.at)}</dd></div>
          <div><dt>Brief version</dt><dd>{receipt.version}</dd></div>
          <div><dt>Link ID</dt><dd>{receipt.id}</dd></div>
        </dl>
        <ol>{lines.map((line,i)=><li key={i}><strong>{answers[i]}</strong> · {line}</li>)}</ol>
        {note.trim() && <p className="receipt-note">{note.trim()}</p>}
        <p className="receipt-code">{receiptCode(receipt)}</p>
        <p className="receipt-limits">Shows which items were on the link, the answers given and when. It isn&apos;t an e-signature: BriefReady doesn&apos;t check who answered.</p>
      </section>}
      {!receipt && <pre>{reply}</pre>}
      <div className="row-actions">
        <CopyButton variant={signed && !receipt ? "secondary" : "primary"} label="Copy my reply" getText={()=>full}/>
        {receipt && <button type="button" className="btn btn-secondary" onClick={print}>Print or save as PDF</button>}
      </div>
      <p>Paste this in your conversation. No message was sent automatically.</p>
    </>}
  </main>;
}
