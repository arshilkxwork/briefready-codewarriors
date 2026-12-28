"use client";

import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import type { FollowUp } from "@/lib/storedDraft";
import type { ReviewItem } from "@/lib/contracts";
import { changeCount, changeOrderText, compareScope, laterMessage, nextVersion, pendingRemoval, saveVersion, scopeLine, scopeText, unmatched, type Baseline, type ScopeDiff } from "@/lib/changes";
import { MAX_INPUT_CHARS } from "@/lib/contracts";
import { budgetLimit, checkExtra, clientCurrency, extraProblem, priceLabel, statedBudget } from "@/lib/quote";
import { FIRST_WAIT_MS, FULL_WAIT_MS, readAnalysis } from "@/lib/http";
import { localAnalysis } from "@/lib/local";
import { withMissed } from "@/lib/notInBrief";
import { addTranscript } from "@/lib/transcriptLink";
import { clock, evidenceIn } from "@/lib/evidence";
import CopyButton from "./CopyButton";
import VoiceNote, { Replay, type Playback } from "./VoiceNote";

// The project line added to the message needs some room under the length limit.
const MAX_LATER = MAX_INPUT_CHARS - 500;
type Compared = { diff: ScopeDiff; by: "ai" | "local"; message: string; clientName: string | null; note: string; rest: string[] };

export default function ScopeChanges({ items, price, proposed, baseline, onBaseline, followUp, onFollowUp, playback, onPlayback }: {
  items: ReviewItem[]; price: string; proposed: number; baseline: Baseline | null; onBaseline: (next: Baseline | null, message?: string, extra?: string) => void;
  followUp: FollowUp; onFollowUp: (change: FollowUp) => void;
  playback: Playback | null; onPlayback: (next: Playback | null) => void;
}) {
  const {message, comparison, price: extra = "", time = ""} = followUp;
  // Recompute the diff from the stored analysis. This restores object identity
  // for changed/dropped items and never repeats a provider call on reload.
  const seen = useMemo<Compared | null>(() => {
    if (!baseline || !comparison) return null;
    const later = laterMessage(baseline, message);
    const {result, note} = comparison;
    return {diff: compareScope(baseline, result, later.text, later.start),
      by: result.source.kind === "local" ? "local" : "ai", message, note, clientName: later.clientName,
      rest: unmatched(result, later.text, later.start)};
  }, [baseline, comparison, message]);
  const heard = useMemo(() => playback && evidenceIn(playback, message), [playback, message]);
  const momentOf = (quote: string) => {
    // The client may have typed the same words as well. Use the place where they were spoken.
    for (let at = quote ? message.indexOf(quote) : -1; heard && at >= 0; at = message.indexOf(quote, at + 1)) {
      const moment = heard(at, at + quote.length);
      if (moment) return moment;
    }
    return null;
  };
  const replay = (quote?: string) => {
    const moment = quote && momentOf(quote);
    return playback && moment ? <Replay moment={moment} play={playback.play} /> : null;
  };
  const setMessage = (message: string) => { setRepeated(false); onFollowUp({message}); };
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState("");
  const [repeated, setRepeated] = useState(false);
  // The message whose first AI try was too slow. Trying it again waits longer.
  const [slow, setSlow] = useState<string | null>(null);
  const running = useRef<AbortController | null>(null);
  useEffect(() => () => running.current?.abort(), []);

  if (!baseline) {
    const ready = saveVersion(items);
    return <div className="changes">
      <p className="group-note">When the client has agreed to this brief, save it. Later messages are then compared with it, so extra work doesn&apos;t slip in unpriced.</p>
      {ready ? <>
        <button type="button" className="btn btn-primary" onClick={() => onBaseline(saveVersion(items))}>Save as version 1</button>
        <p className="group-note">Saves {ready.items.length} confirmed {ready.items.length === 1 ? "item" : "items"}{ready.open.length ? ` and lists ${ready.open.length} as still open` : ""}.
          {proposed > 0 && ` Your ${proposed === 1 ? "proposal isn't" : `${proposed} proposals aren't`} saved until the client confirms ${proposed === 1 ? "it" : "them"}.`}</p>
      </> : <p className="empty">Nothing to save yet. The client first has to confirm what is being built.</p>}
    </div>;
  }

  async function compare(how: "ai" | "local") {
    if (!baseline || (running.current && how === "ai")) return;
    // Asking again spends the shared limit, and a failed try would lose this answer.
    if (how === "ai" && seen?.by === "ai") return setRepeated(true);
    setRepeated(false);
    // Choosing local rules stops waiting for the AI.
    running.current?.abort();
    running.current = null;
    setBusy(false);
    const first = slow !== message;
    // Local results stay up while the AI gets a longer second try.
    if (first || how === "local") onFollowUp({message, price:extra, time});
    if (!message.trim()) return setProblem("Paste the client's later message first.");
    if (message.trim().length > MAX_LATER) return setProblem(`That message is over ${MAX_LATER.toLocaleString("en-IN")} characters. Paste the part that changes the work.`);
    setProblem("");
    const later = laterMessage(baseline, message);
    const show = (result: ReturnType<typeof localAnalysis>, note = "") =>
      onFollowUp({message, price:extra, time, comparison:{result: withMissed(later.text, result), note}});
    if (how === "local") return show(localAnalysis(later.text, later.clientName));
    const controller = new AbortController();
    running.current = controller;
    const late = AbortSignal.timeout(first ? FIRST_WAIT_MS : FULL_WAIT_MS);
    setBusy(true);
    try {
      const res = await fetch("/api/analyze", {
        method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ text: later.text, clientName: later.clientName }),
        signal: AbortSignal.any([controller.signal, late]),
      });
      const data = await readAnalysis(res);
      if (controller.signal.aborted) return;
      if (late.aborted) throw late.reason;
      if ("error" in data) show(localAnalysis(later.text, later.clientName), `AI unavailable, so local rules compared this. ${data.error.message}`);
      else {
        setSlow(null);
        show(data);
      }
    } catch {
      if (controller.signal.aborted) return;
      if (late.aborted) setSlow(message);
      show(localAnalysis(later.text, later.clientName), !late.aborted ? "Couldn't reach BriefReady's server, so local rules compared this."
        : first ? `AI is slow right now. No answer after ${FIRST_WAIT_MS / 1000} seconds, so local rules compared this. Try AI again to wait longer.`
        : "AI still gave no answer after a longer wait, so local rules compared this.");
    } finally {
      if (running.current === controller) {
        running.current = null;
        setBusy(false);
      }
    }
  }

  const diff = seen?.diff;
  const unresolved = diff && pendingRemoval(baseline, diff);
  const n = diff ? changeCount(diff) : 0;
  // The new message can move the limit too, so read it from the version that would be saved.
  const next = diff && n > 0 ? nextVersion(baseline, diff).items.map((i) => ({ ...i, status: "Confirmed" }) as ReviewItem) : [];
  const limit = budgetLimit(next) ?? statedBudget(next);
  const budget = next.find((i) => i.field === "budget");
  const currency = clientCurrency(next) || clientCurrency(items);
  const extraCheck = checkExtra({ limit, limitText: budget ? scopeText(budget) : "", price, extra, currency });
  // An amount that can't be added to the price is never sent or saved.
  const wrongExtra = extraProblem(price, extra, currency) !== null;
  const terms = { price: (!wrongExtra && priceLabel(extra, currency)) || "", time: time.trim() };

  const group = (title: string, kind: string, rows: { text: string; quote?: string; note?: ReactNode }[]) => rows.length > 0 && <section className={`change-group change-${kind}`}>
    <h3>{title} <span className="count">{rows.length}</span></h3>
    <ul>{rows.map((r, i) => <li key={i}><strong>{r.text}</strong>{r.quote && <q>{r.quote}</q>}{replay(r.quote)}{r.note && <span className="group-note">{r.note}</span>}</li>)}</ul>
  </section>;

  return <div className="changes">
    <details className="saved-version">
      <summary>Version {baseline.version} saved {new Date(baseline.savedAt).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" })} · {baseline.items.length} agreed {baseline.items.length === 1 ? "item" : "items"}</summary>
      <ul>{baseline.items.map((i, k) => <li key={k}>{scopeLine(i)}</li>)}</ul>
      {baseline.extras?.map((e) => <p key={e.version}>Agreed for version {e.version}: {[e.price && `${e.price} extra`, e.time].filter(Boolean).join(", ")}</p>)}
      <button type="button" className="link-btn" onClick={() => { running.current?.abort(); onBaseline(null); }}>Forget version {baseline.version}</button>
    </details>
    <VoiceNote id="later-voice" disabled={busy} onPlayback={onPlayback} onText={(t, before) => setMessage(addTranscript(message, t, before))} />
    <label htmlFor="later" className="field-label">Client&apos;s later message</label>
    <textarea id="later" rows={4} value={message} disabled={busy} onChange={(e) => setMessage(e.target.value)}
      placeholder={"For example: Please also add a gallery, drop the login, and make it 7 pages."} />
    <div className="row-actions">
      <button type="button" className="btn btn-primary" disabled={busy} onClick={() => void compare("ai")}>{busy ? "Comparing…" : slow === message && message ? "Try AI again" : "Find changes with AI"}</button>
      <button type="button" className="btn btn-secondary" onClick={() => void compare("local")}>Find changes locally</button>
    </div>
    <p role="status" className={problem ? "voice-error" : undefined}>{problem || (busy ? "Reading the message and checking every quote…"
      : diff ? (n ? `${n} ${n === 1 ? "change" : "changes"} to version ${baseline.version}.` : `No decided change to version ${baseline.version}.`) : "")}</p>
    {seen && diff && <div className="change-list">
      <p className="group-note">{seen.note || (seen.by === "ai" ? `Read by AI, then checked against the client's words.${repeated ? " This message already had its AI answer, so it wasn't sent again." : ""}` : "Read by local rules. They can miss unusual wording, so read the message too.")}
        {seen.clientName && ` Client in this chat: ${seen.clientName}.`}</p>
      {group("Added", "added", diff.added.map((a) => ({ text: scopeLine(a.item), quote: a.item.quote, note: a.near && `Looks close to “${a.near}” in version ${baseline.version}. Check it isn't the same thing.` })))}
      {group("Changed", "changed", diff.changed.map((c) => ({ text: `${scopeLine(c.before)} → ${scopeLine(c.after)}`, quote: c.after.quote })))}
      {group("Dropped", "dropped", diff.dropped.map((d) => ({ text: scopeLine(d.before), quote: d.quote })))}
      {group("Still open", "open", diff.open.map((o) => ({ text: scopeLine(o.item), quote: o.from === "new message" ? o.item.quote : undefined, note: o.why })))}
      {seen.rest.length > 0 && <p className="group-note">Words not matched to any item: {seen.rest.slice(0, 8).map((w) => `“${w}”`).join(", ")}{seen.rest.length > 8 && ` and ${seen.rest.length - 8} more`}. Check they don&apos;t ask for something.</p>}
      {diff.same.length > 0 && <p className="group-note">Already in version {baseline.version}: {diff.same.map(scopeLine).join(", ")}</p>}
      {n > 0 && <section className="change-price">
        <h3>Price these changes</h3>
        <div className="row-actions">
          <label>Extra price <input inputMode="decimal" autoComplete="off" value={extra} maxLength={30} placeholder="8000 or 8k" aria-describedby="extra-check"
            onChange={(e) => onFollowUp({ ...followUp, price: e.target.value })} /></label>
          <label>Extra time <input autoComplete="off" value={time} maxLength={40} placeholder="3 days"
            onChange={(e) => onFollowUp({ ...followUp, time: e.target.value })} /></label>
        </div>
        <p id="extra-check" role="status" className={extraCheck.problem ? "extra-problem" : "group-note"}>{extraCheck.text}</p>
      </section>}
      {unresolved && <p role="status" className="group-note">Before saving, confirm whether to remove “{scopeText(unresolved)}”. Use its full name in the later message and check again.</p>}
      {(n > 0 || diff.open.length > 0) && <div className="row-actions">
        <CopyButton variant="primary" disabled={n > 0 && wrongExtra} label="Copy change-order message" getText={() => changeOrderText(baseline, diff, terms, (quote) => { const moment = momentOf(quote); return moment && clock(moment.start); })} />
        {n > 0 && <button type="button" className="btn btn-secondary" disabled={wrongExtra || !!unresolved} onClick={() => { onBaseline(nextVersion(baseline, diff, new Date(), terms), message, terms.price); }}>
          Client agreed: save version {baseline.version + 1}</button>}
      </div>}
    </div>}
  </div>;
}
