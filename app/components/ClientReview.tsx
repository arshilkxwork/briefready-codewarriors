"use client";

import { useState, type Dispatch, type SetStateAction } from "react";
import type { AnalyzeResponse, ReviewItem } from "@/lib/contracts";
import type { Share } from "@/lib/storedDraft";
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

export function ClientReview({ items, brief, checklist, version, share, onShare, onIssue, onReply }: {
  items: ReviewItem[]; brief: EditableBrief; checklist: EditableChecklist; version: number;
  share: Share; onShare: Dispatch<SetStateAction<Share>>; onIssue: (id: string, protectedLink: boolean) => void; onReply: () => void;
}) {
  const proposals = proposalLines(brief, checklist);
  const lines = [...new Set([...brief.filter(s => !s.edited && s.itemIds.length).map(s => s.label + " · " + s.value),
    ...openLines(items), ...proposals.map(p => "Proposed · " + p)])];
  const { selected, days, locked } = share;
  const [busy,setBusy] = useState(false);
  const [failure,setFailure] = useState("");
  const change = (next: Partial<Share>) => { setFailure(""); onShare(now => ({ ...now, ...next })); };
  const included = lines.filter(line=>selected.includes(line));
  const plain = reviewPath(included);
  // A link belongs to the lines, days and version it was made for.
  const want = JSON.stringify([included, days, version, locked]);
  const link = share.made?.for === want ? share.made : null;
  async function create() {
    if (!plain || busy) return;
    setBusy(true);
    change({ made: null });
    try {
      const signed = await signLines(included, version, days);
      const path = signed.ok ? signedPath({ ...signed.link, lines: included }) : null;
      if (signed.ok && path) {
        const destination = locked ? await protectReview(path) : {path};
        onIssue(signed.link.id, locked);
        change({ made: { for: want, ...destination, expires: signed.link.expires, why: "" } });
      } else if (locked) {
        setFailure("Could not lock this review. No link was created. Try again.");
      } else {
        change({ made: { for: want, path: plain, expires: null, why: (!signed.ok && WHY_UNSIGNED[signed.reason]) || "The signing service couldn't be reached." } });
      }
    } catch {
      setFailure("Could not create this review. Check your connection and try again.");
    } finally { setBusy(false); }
  }
  return <div className="client-preview">
    <h3>Create a client review link</h3>
    <p>Tick the lines to share, then create the link. “To confirm” lines are still unclear, so the client can settle them.</p>
    {lines.length > 1 && <p><button type="button" className="link-btn" onClick={()=>change({ selected: included.length === lines.length ? [] : lines })}>
      {included.length === lines.length ? "Clear all lines" : `Tick all ${lines.length} lines`}</button></p>}
    {lines.map(line=><p key={line}><label><input type="checkbox" checked={selected.includes(line)}
      onChange={e=>change({ selected: e.target.checked ? [...selected,line] : selected.filter(l=>l!==line) })}/> {line}</label></p>)}
    {proposals.length > 0 ? <p><CopyButton label="Copy proposals" getText={() => "Proposed for your review\n" + proposals.join("\n")} /></p>
      : <p className="group-note">Want to suggest something? Edit a brief field or add a checklist line in step 2. It shows up here as “Proposed”, and only the client can approve it.</p>}
    {included.length > 0 && !plain && <p id="link-hint" role="alert">Shorten the selected items or share fewer at once.</p>}
    {lines.length > 0 && <>
      <div className="recipient-option">
        <label><input type="checkbox" checked={locked} disabled={busy}
          onChange={e=>change({ locked: e.target.checked, made: null })}/> Lock the link with a recipient code</label>
        <p className="group-note">The link opens only with its code. Send the code another way, such as a call or SMS to a number you know is the client&apos;s. It shows they can reach both, not who they are.</p>
      </div>
      {failure && <p role="alert">{failure}</p>}
      <div className="row-actions">
        <label htmlFor="link-days">Link works for</label>
        <select id="link-days" value={days} onChange={e=>change({ days: Number(e.target.value) })}>
          {EXPIRY_DAYS.map(d=><option key={d} value={d}>{d} days</option>)}
        </select>
        <button type="button" className="btn btn-primary" disabled={busy || !plain} aria-describedby={plain ? undefined : "link-hint"} onClick={()=>void create()}>{busy ? "Signing…" : "Create signed link"}</button>
        {!included.length && <span id="link-hint" className="group-note">Tick at least one line first.</span>}
      </div>
    </>}
    {link && <div className={`link-made${link.expires ? "" : " link-unsigned"}`}>
      <p role="status">{link.expires ? `Signed link for version ${version}. It stops working on ${stamp(link.expires)}.`
        : `${link.why} This link is unsigned: it doesn't expire, and an edited copy can't be spotted.`}</p>
      {link.code && <div className="recipient-option">
        <strong>Send separately</strong>
        <p>Save the code before you close this tab. We don&apos;t have a copy.</p>
        <code>{link.code}</code> <CopyButton label="Copy recipient code" getText={()=>link.code!}/>
      </div>}
      <div className="row-actions">
        <a href={link.path} target="_blank" rel="noreferrer">Open client view</a>
        <CopyButton key={link.path} label="Copy review link" getText={()=>window.location.origin + link.path}/>
      </div>
      <p>The client copies a reply back into your chat. <button type="button" className="link-btn" onClick={onReply}>Paste it in step 3</button>.</p>
    </div>}
    <p className="group-note">Anyone with the link can read these lines, so leave out private details or lock it with a code. A signed link can&apos;t be edited unnoticed, and it can&apos;t be called back before it expires. Our server only gets a fingerprint (SHA-256) of the lines.</p>
  </div>;
}
