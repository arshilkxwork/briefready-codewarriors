"use client";

import { useState } from "react";
import type { AnalyzeResponse, ReviewItem } from "@/lib/contracts";
import { FIELD_LABELS, formatValue, type EditableBrief, type EditableChecklist } from "@/lib/templates";
import { retrySeconds } from "@/lib/http";
import { openLines, proposalLines } from "@/lib/proposals";
import { reviewPath } from "@/lib/share";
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

export function ClientReview({ items, brief, checklist }: { items: ReviewItem[]; brief: EditableBrief; checklist: EditableChecklist }) {
  const proposals = proposalLines(brief, checklist);
  const [votes, setVotes] = useState<Record<string,string>>({});
  const lines = [...new Set([...brief.filter(s => !s.edited && s.itemIds.length).map(s => s.label + " · " + s.value),
    ...openLines(items), ...proposals.map(p => "Proposed · " + p)])];
  const [selected,setSelected] = useState<string[]>([]);
  const included = lines.filter(line=>selected.includes(line));
  const path = reviewPath(included);
  return <div className="client-preview">
    <h3>You propose</h3>
    <p className="group-note">Edit a brief field or add a checklist line to suggest a decision. Only the client can approve it.</p>
    {proposals.length > 0 && <><ul>{proposals.map((p,i) => <li key={i}>{p}</li>)}</ul>
      <CopyButton label="Copy proposals" getText={() => "Proposed for your review\n" + proposals.join("\n")} /></>}
    <details>
      <summary>Create a client review link</summary>
      <p>Choose what to share. Lines marked “To confirm” are still unclear, so the client can settle them. Anyone with the link can read or change its contents. Leave out private details. Links can appear in browser history and cannot be revoked.</p>
      {lines.map(line=><p key={line}><label><input type="checkbox" checked={selected.includes(line)}
        onChange={e=>setSelected(e.target.checked ? [...selected,line] : selected.filter(l=>l!==line))}/> {line}</label></p>)}
      {!lines.length && <p>Add a proposal first.</p>}
      {path ? <div className="row-actions">
        <a href={path} target="_blank" rel="noreferrer">Open client view</a>
        <CopyButton key={path} label="Copy review link" getText={()=>window.location.origin + path}/>
      </div> : included.length > 0 && <p>Shorten the selected items or share fewer at once.</p>}
      <p>The client can copy their choices back into your chat. No identity verification or automatic updates.</p>
    </details>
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
