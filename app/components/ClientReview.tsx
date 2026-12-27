"use client";

import { useState } from "react";
import type { AnalyzeResponse, ReviewItem } from "@/lib/contracts";
import { FIELD_LABELS, formatValue, type EditableBrief, type EditableChecklist } from "@/lib/templates";
import { retrySeconds } from "@/lib/http";
import { openLines, proposalLines } from "@/lib/proposals";
import { reviewPath } from "@/lib/share";
import { EXPIRY_DAYS, signedPath, signLines, stamp, type Failure } from "@/lib/approval";
import { protectReview } from "@/lib/recipient";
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
type Link = { for: string; path: string; expires: number | null; why: string; code?: string };

export function ClientReview({ items, brief, checklist, version, onIssue }: { onIssue: (id:string, protectedLink:boolean)=>void; items: ReviewItem[]; brief: EditableBrief; checklist: EditableChecklist; version: number }) {
  const proposals = proposalLines(brief, checklist);
  const [votes, setVotes] = useState<Record<string,string>>({});
  const lines = [...new Set([...brief.filter(s => !s.edited && s.itemIds.length).map(s => s.label + " · " + s.value),
    ...openLines(items), ...proposals.map(p => "Proposed · " + p)])];
  const [selected,setSelected] = useState<string[]>([]);
  const [days,setDays] = useState<number>(7);
  const [busy,setBusy] = useState(false);
  const [privateLink,setPrivateLink] = useState(false);
  const [failure,setFailure] = useState("");
  const [made,setMade] = useState<Link | null>(null);
  const included = lines.filter(line=>selected.includes(line));
  const plain = reviewPath(included);
  // A link belongs to the lines, days and version it was made for.
  const want = JSON.stringify([included, days, version, privateLink]);
  const link = made?.for === want ? made : null;
  async function create() {
    if (!plain || busy) return;
    setBusy(true);
    setMade(null);
    setFailure("");
    try {
      const signed = await signLines(included, version, days);
      const path = signed.ok ? signedPath({ ...signed.link, lines: included }) : null;
      if (signed.ok && path) {
        const destination = privateLink ? await protectReview(path) : {path};
        onIssue(signed.link.id, privateLink);
        setMade({for:want, ...destination, expires:signed.link.expires, why:""});
      } else if (privateLink) {
        setFailure("Could not protect this review. No link was created. Try again.");
      } else {
        setMade({for:want, path:plain, expires:null, why:(!signed.ok && WHY_UNSIGNED[signed.reason]) || "The signing service couldn't be reached."});
      }
    } catch {
      setFailure("Could not create this review. Check your connection and try again.");
    } finally { setBusy(false); }
  }
  return <div className="client-preview">
    <h3>You propose</h3>
    <p className="group-note">Edit a brief field or add a checklist line to suggest a decision. Only the client can approve it.</p>
    {proposals.length > 0 && <><ul>{proposals.map((p,i) => <li key={i}>{p}</li>)}</ul>
      <CopyButton label="Copy proposals" getText={() => "Proposed for your review\n" + proposals.join("\n")} /></>}
    <section className="share-link">
      <h3>Create a client review link</h3>
      <p>Tick the lines to share, then create the link. Lines marked “To confirm” are still unclear, so the client can settle them.</p>
      {lines.length > 1 && <p><button type="button" className="link-btn" onClick={()=>setSelected(included.length === lines.length ? [] : lines)}>
        {included.length === lines.length ? "Clear all lines" : `Tick all ${lines.length} lines`}</button></p>}
      {lines.map(line=><p key={line}><label><input type="checkbox" checked={selected.includes(line)}
        onChange={e=>setSelected(e.target.checked ? [...selected,line] : selected.filter(l=>l!==line))}/> {line}</label></p>)}
      {!lines.length && <p>Add a proposal first.</p>}
      {included.length > 0 && !plain && <p id="link-hint" role="alert">Shorten the selected items or share fewer at once.</p>}
      {lines.length > 0 && <div className="recipient-option">
        <label><input type="checkbox" checked={privateLink} disabled={busy}
          onChange={e=>{ setPrivateLink(e.target.checked); setFailure(""); setMade(null); }}/> Require a separate recipient code</label>
        <p className="group-note">Send the code through a second channel you already trust, such as the client&apos;s known phone number. A forwarded link alone won&apos;t open. This checks access to both channels, not legal identity.</p>
      </div>}
      {failure && <p role="alert">{failure}</p>}
      {lines.length > 0 && <div className="row-actions">
        <label htmlFor="link-days">Link works for</label>
        <select id="link-days" value={days} onChange={e=>setDays(Number(e.target.value))}>
          {EXPIRY_DAYS.map(d=><option key={d} value={d}>{d} days</option>)}
        </select>
        <button type="button" className="btn btn-primary" disabled={busy || !plain} aria-describedby={plain ? undefined : "link-hint"} onClick={()=>void create()}>{busy ? "Signing…" : "Create signed link"}</button>
        {!included.length && <span id="link-hint" className="group-note">Tick at least one line first.</span>}
      </div>}
      {link && <div className={`link-made${link.expires ? "" : " link-unsigned"}`}>
        <p role="status">{link.expires ? `Signed link for version ${version}. It stops working on ${stamp(link.expires)}.`
          : `${link.why} This link is unsigned: it doesn't expire, and an edited copy can't be spotted.`}</p>
        {link.code && <div className="recipient-option">
          <strong>Send separately</strong>
          <p>Save the code before you leave this page. It cannot be recovered.</p>
          <code>{link.code}</code> <CopyButton label="Copy recipient code" getText={()=>link.code!}/>
        </div>}
        <div className="row-actions">
          <a href={link.path} target="_blank" rel="noreferrer">Open client view</a>
          <CopyButton key={link.path} label="Copy review link" getText={()=>window.location.origin + link.path}/>
        </div>
      </div>}
      <p className="group-note">Signing sends a fingerprint (SHA-256) of the chosen lines to our server, never the lines. Anyone with an ordinary link can read the lines. A recipient code encrypts them. Omit private details. A signed link can&apos;t be edited unnoticed, but it can&apos;t be called back before it expires. Only the latest link created in this draft is matched automatically.</p>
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
