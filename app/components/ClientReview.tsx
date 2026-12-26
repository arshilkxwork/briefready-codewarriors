"use client";

import { useState } from "react";
import type { AnalyzeResponse, ReviewItem } from "@/lib/contracts";
import { FIELD_LABELS, formatValue, type EditableBrief, type EditableChecklist } from "@/lib/templates";
import { retrySeconds } from "@/lib/http";
import { openLines, proposalLines } from "@/lib/proposals";
import { reviewPath } from "@/lib/share";
import { EXPIRY_DAYS, signedPath, signLines, stamp, type Failure } from "@/lib/approval";
import CopyButton from "./CopyButton";

type Comparison = { model: string; lines: string[]; invented?: number[] };

export function PromptComparison({ result, text }: { result: AnalyzeResponse; text: string }) {
  const [comparison, setComparison] = useState<Comparison | null>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  async function compare() {
    setBusy(true);
    setMessage("");
    try {
      const res = await fetch("/api/analyze", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ text, clientName: result.thread.clientName, mode: "baseline" }),
        signal: AbortSignal.timeout(55000),
      });
      if (res.status === 429) {
        const delay = retrySeconds(res.headers.get("retry-after")) ?? 60;
        setMessage("Comparison limit reached. Try again in " + delay + " seconds.");
        return;
      }
      const data = await res.json();
      if (!res.ok || !Array.isArray(data.lines)) throw new Error();
      setComparison(data);
    } catch {
      setMessage("Comparison unavailable. Your checked brief is unchanged.");
    } finally {
      setBusy(false);
    }
  }
  const checked = result.items.map(i => [FIELD_LABELS[i.field], i.status,
    i.polarity === "exclude" ? "Exclude" : "", formatValue(i)].filter(Boolean).join(" · "));
  return <div className="prompt-compare">
    <h3>Would a plain prompt agree?</h3>
    <p className="group-note">This uses one more of the five AI requests per minute shared by your IP address. The comparison stays out of your brief.</p>
    {!comparison && <button type="button" disabled={busy} className="btn btn-secondary" onClick={compare}>
      {busy ? "Comparing…" : "Compare with a plain prompt"}
    </button>}
    <p role="status">{message}</p>
    {comparison && <div className="pair">
      {[{ label: "Plain prompt", model: comparison.model, lines: comparison.lines, invented: comparison.invented ?? [] },
        { label: "BriefReady", model: result.source.model, lines: checked, invented: [] as number[] }].map(side =>
        <section key={side.label}><h4>{side.label}</h4><p>{side.model}</p>
          {side.lines.length ? <ul>{side.lines.map((line,n) => <li key={n}>{line}{side.invented.includes(n) && <strong> · not in the message</strong>}</li>)}</ul> : <p>No items returned.</p>}
        </section>)}
    </div>}
  </div>;
}

const WHY_UNSIGNED: Partial<Record<Failure, string>> = {
  not_configured: "Signed links aren't set up on this server.",
  rate_limited: "Too many links were signed in the last minute.",
};
type Link = { for: string; path: string; expires: number | null; why: string };

export function ClientReview({ items, brief, checklist, version }: { items: ReviewItem[]; brief: EditableBrief; checklist: EditableChecklist; version: number }) {
  const proposals = proposalLines(brief, checklist);
  const [votes, setVotes] = useState<Record<string,string>>({});
  const lines = [...new Set([...brief.filter(s => !s.edited && s.itemIds.length).map(s => s.label + " · " + s.value),
    ...openLines(items), ...proposals.map(p => "Proposed · " + p)])];
  const [selected,setSelected] = useState<string[]>([]);
  const [days,setDays] = useState<number>(7);
  const [busy,setBusy] = useState(false);
  const [made,setMade] = useState<Link | null>(null);
  const included = lines.filter(line=>selected.includes(line));
  const plain = reviewPath(included);
  // A link belongs to the lines, days and version it was made for.
  const want = JSON.stringify([included, days, version]);
  const link = made?.for === want ? made : null;
  async function create() {
    if (!plain) return;
    setBusy(true);
    const signed = await signLines(included, version, days);
    const path = signed.ok ? signedPath({ ...signed.link, lines: included }) : null;
    setMade(signed.ok && path ? { for: want, path, expires: signed.link.expires, why: "" }
      : { for: want, path: plain, expires: null, why: (!signed.ok && WHY_UNSIGNED[signed.reason]) || "The signing service couldn't be reached." });
    setBusy(false);
  }
  return <div className="client-preview">
    <h3>You propose</h3>
    <p className="group-note">Edit a brief field or add a checklist line to suggest a decision. Only the client can approve it.</p>
    {proposals.length > 0 && <><ul>{proposals.map((p,i) => <li key={i}>{p}</li>)}</ul>
      <CopyButton label="Copy proposals" getText={() => "Proposed for your review\n" + proposals.join("\n")} /></>}
    <section className="share-link">
      <h3>Create a client review link</h3>
      <p>Choose what to share. Lines marked “To confirm” are still unclear, so the client can settle them.</p>
      {lines.map(line=><p key={line}><label><input type="checkbox" checked={selected.includes(line)}
        onChange={e=>setSelected(e.target.checked ? [...selected,line] : selected.filter(l=>l!==line))}/> {line}</label></p>)}
      {!lines.length && <p>Add a proposal first.</p>}
      {included.length > 0 && !plain && <p>Shorten the selected items or share fewer at once.</p>}
      {plain && <div className="row-actions">
        <label htmlFor="link-days">Link works for</label>
        <select id="link-days" value={days} onChange={e=>setDays(Number(e.target.value))}>
          {EXPIRY_DAYS.map(d=><option key={d} value={d}>{d} days</option>)}
        </select>
        <button type="button" className="btn btn-primary" disabled={busy} onClick={()=>void create()}>{busy ? "Signing…" : "Create signed link"}</button>
      </div>}
      {link && <div className={`link-made${link.expires ? "" : " link-unsigned"}`}>
        <p role="status">{link.expires ? `Signed link for version ${version}. It stops working on ${stamp(link.expires)}.`
          : `${link.why} This link is unsigned: it doesn't expire, and an edited copy can't be spotted.`}</p>
        <div className="row-actions">
          <a href={link.path} target="_blank" rel="noreferrer">Open client view</a>
          <CopyButton key={link.path} label="Copy review link" getText={()=>window.location.origin + link.path}/>
        </div>
      </div>}
      <p className="group-note">Signing sends a fingerprint (SHA-256) of the chosen lines to our server, never the lines. The lines travel inside the link, so anyone with the link can read them: leave out private details. A signed link can&apos;t be edited unnoticed, but it can&apos;t be called back before it expires, and nothing here checks who the client is.</p>
    </section>
    <details>
      <summary>Preview client approval</summary>
      <p>Local simulation. Choices stay on this screen. No link is sent and the brief stays unchanged.</p>
      {lines.length === 0 && <p>Add a proposal to try the preview.</p>}
      {lines.map(line => <fieldset key={line}>
        <legend>{line}</legend>
        {["Approve", "Change", "Not sure"].map(choice =>
          <button key={choice} type="button" className="btn btn-secondary" aria-pressed={votes[line] === choice}
            onClick={() => setVotes(v => ({...v, [line]: choice}))}>{choice}</button>)}
      </fieldset>)}
      <p role="status">{lines.filter(l => votes[l] === "Approve").length} of {lines.length} approved in this preview</p>
    </details>
  </div>;
}
