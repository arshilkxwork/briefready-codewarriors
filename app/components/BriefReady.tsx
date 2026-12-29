"use client";

import { NEW_SHARE, sameRequest, StoredDraft, type Share, type Stored, type FollowUp } from "@/lib/storedDraft";
import Approvals from "./Approvals";
import QuoteCheck from "./QuoteCheck";
import BlockedBanner from "./BlockedBanner";
import PrintBrief from "./PrintBrief";
import ReceiptResult, { type ReceiptState } from "./ReceiptResult";
import ScopeChanges from "./ScopeChanges";
import StepNav, { openStep } from "./StepNav";
import type { Playback } from "./VoiceNote";
import VoiceNote from "./VoiceNote";
import { approvalRecord, approvalsText, beforeReview, checkReceipt, hasReceipt, readAnswers, replyBody, withoutReceipt, type Receipt } from "@/lib/approval";
import { leftOut, withMissed } from "@/lib/notInBrief";
import { versionDraft } from "@/lib/versionDraft";
import type { Baseline } from "@/lib/changes";
import { conflictingScope } from "@/lib/rejection";
import { proposalLines } from "@/lib/proposals";
import { addPrices, clientCurrency, extraProblem } from "@/lib/quote";
import { useEffect, useMemo, useRef, useState } from "react";
import type { AnalyzeError, AnalyzeResponse, Question } from "@/lib/contracts";
import { MAX_INPUT_CHARS } from "@/lib/contracts";
import { buildAnalysis, prepare } from "@/lib/pipeline";
import { proposalsFor, SAMPLES, type Sample } from "@/lib/samples";
import { savedAnswer } from "@/lib/savedAnswers";
import {
  buildBrief,
  buildChecklist,
  expandReply,
  formatBriefMarkdown,
  formatBriefText,
  formatWhatsApp,
  TBC,
  TOP_QUESTIONS,
  type EditableBrief,
  type EditableChecklist,
} from "@/lib/templates";
import ReviewStep from "./ReviewStep";
import { defaultClient, parseThread } from "@/lib/threads";
import { FIRST_WAIT_MS, FULL_WAIT_MS, readAnalysis } from "@/lib/http";
import { scopeCoverage } from "@/lib/coverage";
import { addTranscript, takeTranscriptReply } from "@/lib/transcriptLink";
import { forgetVoice } from "@/lib/voiceStore";
import { SKIPPED_RULE } from "@/lib/skipped";
import { localAnalysis } from "@/lib/local";
import { replyHint, formatValue, FIELD_LABELS } from "@/lib/templates";
import { validateInput } from "@/lib/validate";
import { ClientReview } from "./ClientReview";
import "./review.css";
import BriefEditor from "./BriefEditor";
import ChecksView from "./ChecksView";
import CopyButton from "./CopyButton";
import QuestionsPanel from "./QuestionsPanel";
import ReviewList from "./ReviewList";
import SourceText from "./SourceText";

type Phase = "idle" | "loading" | "done" | "error";
type Origin = { kind: "local" } | { kind: "live"; model: string | null } | { kind: "sample"; origin: "recorded" | "fixture"; model: string | null } | { kind: "saved"; model: string | null };

function changes(result: AnalyzeResponse) {
  return result.dropped.length + result.items.filter(i => i.status !== i.proposedStatus ||
    i.rulesApplied.some(r => ["limit","approximate","correction-verified","duplicate-merged",SKIPPED_RULE].includes(r))).length;
}

const STEPS = [
  "Masking emails, phone numbers and some names",
  "Reading the request",
  "Checking every quote against your text",
  "Building the brief and questions",
];

const STORE_KEY = "briefready:v2";
// A request that hasn't been checked yet, so there is no draft to keep it in.
const TYPED_KEY = "briefready:typed";
const ISSUED_KEY = "briefready:issued";
const FIRST_SAMPLES = 4;

function waitText(seconds: number): string {
  return "in " + seconds + (seconds === 1 ? " second" : " seconds");
}

function freshBrief(result: AnalyzeResponse): EditableBrief {
  return buildBrief(result.items).map((s) => ({ ...s, edited: false }));
}

function freshChecklist(result: AnalyzeResponse): EditableChecklist {
  return buildChecklist(result.items).map((c) => ({ id: c.id, text: c.text, edited: false }));
}

export default function BriefReady() {
  const [replay, setReplay] = useState(false);
  const [playback,setPlayback] = useState<Playback | null>(null);
  // The voice note added under "Track scope changes". Its words join the request once agreed.
  const [laterPlayback,setLaterPlayback] = useState<Playback | null>(null);
  const playbacks = useMemo(() => [playback, laterPlayback].filter((p) => p !== null), [playback, laterPlayback]);
  const [audioReset,setAudioReset] = useState(0);
  function clearAudio() { forgetVoice("request-voice"); setPlayback(null); setAudioReset(n=>n+1); }
  const [text, setText] = useState("");
  const [clientChoice, setClientChoice] = useState<string | null>(null);
  const [phase, setPhase] = useState<Phase>("idle");
  const [step, setStep] = useState(0);
  const [result, setResult] = useState<AnalyzeResponse | null>(null);
  const [analyzedText, setAnalyzedText] = useState("");
  const [origin, setOrigin] = useState<Origin | null>(null);
  const [error, setError] = useState<AnalyzeError["error"] | null>(null);
  const [selected, setSelected] = useState<string | null>(null);
  const [brief, setBrief] = useState<EditableBrief>([]);
  const [generatedBrief, setGeneratedBrief] = useState<EditableBrief>([]);
  const [checklist, setChecklist] = useState<EditableChecklist>([]);
  const [reply, setReply] = useState("");
  const [price, setPrice] = useState("");
  const [sentQuestions, setSentQuestions] = useState<Question[]>([]);
  const [showMasked, setShowMasked] = useState(false);
  const [followUp, setFollowUp] = useState<FollowUp>({message:""});
  const [baseline, setBaseline] = useState<Baseline | null>(null);
  const [share, setShare] = useState<Share>(NEW_SHARE);
  // Signed replies added to this project.
  const [approvals, setApprovals] = useState<string[]>([]);
  // Every link made for this project, and whether it needs a code. The client may answer
  // an earlier one, or correct an answer after the first reply was added.
  const issued = useRef(new Map<string, boolean>());
  function trackIssue(id: string, protectedLink: boolean) {
    issued.current.set(id, protectedLink);
    try { sessionStorage.setItem(ISSUED_KEY, JSON.stringify([...issued.current])); } catch {}
  }
  function forgetApprovals() {
    setApprovals([]);
    issued.current.clear();
    try { sessionStorage.removeItem(ISSUED_KEY); } catch {}
  }
  const [receipt, setReceipt] = useState<ReceiptState | null>(null);
  // Goes up when the draft changes, so a slow receipt check can't bring an old one back.
  const draft = useRef(0);
  // Set when a reply moved the draft from an AI answer to local rules.
  const [fellToLocal, setFellToLocal] = useState(false);
  const resultsRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const restored = useRef(false);
  // Blocks a second request while one is in flight, even between renders.
  const pending = useRef<AbortController | null>(null);
  const inFlight = useRef(false);
  // The message whose first AI try was too slow. Trying it again waits longer.
  const slow = useRef<string | null>(null);
  // AI answers from this visit. Asking again about the same message spends the shared
  // limit, and a failed try would replace a good answer with local rules.
  const answered = useRef(new Map<string, { res: AnalyzeResponse; text: string }>());
  const [repeated, setRepeated] = useState(false);

  const thread = useMemo(() => parseThread(text), [text]);
  const clientName = thread.isThread
    ? clientChoice && thread.speakers.includes(clientChoice)
      ? clientChoice
      : defaultClient(thread.speakers)
    : null;

  // null: follow the text. Edits stay for the same request, not for a new project.
  const [preserve, setPreserve] = useState<boolean | null>(null);
  const sameClient = !!result && clientName === result.thread.clientName;
  const conflict = useMemo(() => result && conflictingScope(analyzedText,result.items), [result,analyzedText]);
  const stale = !!result && (!!conflict || text.trim() !== analyzedText.trim() || !sameClient);
  const removed = useMemo(() => result ? freshChecklist(result).filter(line =>
    !checklist.some(c => c.id === line.id)) : [], [result, checklist]);
  const hasEdits = brief.some(s => s.edited) || checklist.some(c => c.edited) || removed.length > 0;
  const keepChecked = preserve ?? sameRequest(analyzedText, text);
  const keepEdits = sameClient && keepChecked;
  const preview = useMemo(() => text.trim() && text.length <= 1200 && text.trim() !== analyzedText.trim()
    ? localAnalysis(text, clientName) : null, [text, clientName, analyzedText]);
  const coverage = useMemo(() => scopeCoverage(analyzedText, result?.items ?? []), [result, analyzedText]);
  const left = useMemo(() => result ? leftOut(analyzedText, result) : { requests: [], words: [] }, [result, analyzedText]);
  const [wait, setWait] = useState(0);
  useEffect(() => {
    if (!wait) return;
    const timer = window.setTimeout(() => setWait(n => Math.max(n - 1, 0)), 1000);
    return () => window.clearTimeout(timer);
  }, [wait]);

  // Restore the last result and edits for this browser tab.
  useEffect(() => {
    if (restored.current) return;
    restored.current = true;
    try {
      const raw = sessionStorage.getItem(STORE_KEY);
      // Read now: the save below runs before an updater might, and clears it.
      const typed = sessionStorage.getItem(TYPED_KEY) ?? "";
      // eslint-disable-next-line react-hooks/set-state-in-effect -- one-time restore from sessionStorage
      if (!raw) return setText((now) => now || typed);
      const s = StoredDraft.parse(JSON.parse(raw));
      setText(s.text);
      setClientChoice(s.clientName);
      setAnalyzedText(s.analyzedText);
      setResult(s.result);
      setOrigin(s.origin);
      setBrief(s.brief);
      setGeneratedBrief(s.generatedBrief);
      setChecklist(s.checklist);
      setBaseline(s.baseline ?? null);
      setFollowUp(s.followUp ?? {message:""});
      setReply(s.reply ?? "");
      setPrice(s.price ?? "");
      setApprovals((s.approvals ?? []).filter((r) => readAnswers(r).receipt));
      setShare(s.share ?? NEW_SHARE);
      setPhase("done");
      try {
        const links = JSON.parse(sessionStorage.getItem(ISSUED_KEY) ?? "[]");
        for (const [id, protectedLink] of links) if (typeof id === "string") issued.current.set(id, protectedLink === true);
      } catch { /* An unknown link asks before its reply is added. */ }
    } catch {
      try { sessionStorage.removeItem(STORE_KEY); } catch {}
    }
  }, []);

  useEffect(() => {
    if (phase !== "done" || !result || !origin) return;
    const s: Stored = { text, analyzedText, clientName, result, origin, brief, generatedBrief, checklist, baseline, followUp, reply, price, approvals, share };
    try {
      sessionStorage.setItem(STORE_KEY, JSON.stringify(s));
    } catch {
      // storage full or disabled: edits still live in memory
    }
  }, [phase, text, analyzedText, clientName, result, origin, brief, generatedBrief, checklist, baseline, followUp, reply, price, approvals, share]);

  useEffect(() => {
    try {
      if (text && !result) sessionStorage.setItem(TYPED_KEY, text);
      else sessionStorage.removeItem(TYPED_KEY);
    } catch {
      // storage full or disabled: the text is still in the box
    }
  }, [text, result]);

  useEffect(() => {
    if (phase !== "loading") return;
    const id = window.setInterval(() => setStep((s) => Math.min(s + 1, STEPS.length - 1)), 1100);
    return () => window.clearInterval(id);
  }, [phase]);

  function applyResult(found: AnalyzeResponse, src: string, from: Origin, keepEdits: boolean) {
    const res = withMissed(src, found);
    const gen = freshBrief(res);
    let nextBrief = gen;
    let nextChecklist = freshChecklist(res);
    if (keepEdits) {
      nextBrief = gen.map((s) => {
        const prev = brief.find((b) => b.key === s.key);
        return prev?.edited ? { ...s, value: prev.value, edited: true } : s;
      });
      // A newly generated line can reuse a deleted line's positional ID.
      nextChecklist = nextChecklist.filter(c => !removed.some(old => old.text === c.text));
      const editedPrev = checklist.filter((c) => c.edited);
      nextChecklist = [
        ...nextChecklist.map((c) => editedPrev.find((p) => p.id === c.id) ?? c),
        ...editedPrev.filter((p) => !nextChecklist.some((c) => c.id === p.id)),
      ];
    }
    draft.current++;
    // A saved version, a price and approvals belong to one project. Only a new project clears them.
    if ((!keepEdits && !sameRequest(analyzedText, src)) || (result && result.thread.clientName !== res.thread.clientName)) {
      setBaseline(null);
      setFollowUp({message:""});
      forgetVoice("later-voice");
      setPrice("");
      forgetApprovals();
    }
    if (!keepEdits) setReceipt(null);
    if (src !== analyzedText || result?.thread.clientName !== res.thread.clientName) setShare(NEW_SHARE);
    setFellToLocal(false);
    setPreserve(null);
    setSentQuestions(res.questions.slice(0, TOP_QUESTIONS));
    if (src !== analyzedText) setReply("");
    setRepeated(false);
    setShowMasked(false);
    setResult(res);
    setAnalyzedText(src);
    setOrigin(from);
    setGeneratedBrief(gen);
    setBrief(nextBrief);
    setChecklist(nextChecklist);
    setSelected(null);
    setError(null);
    setPhase("done");
    window.requestAnimationFrame(() => {
      resultsRef.current?.focus({ preventScroll: true });
      resultsRef.current?.scrollIntoView({ block: "start" });
    });
  }

  function saveScope(next: Baseline | null, message?: string, extra = "") {
    if (next && message && result) {
      const currency = clientCurrency(next.items) || clientCurrency(result.items);
      // A total in two currencies would be a wrong price in the agreed version.
      if (extraProblem(price, extra, currency)) return;
      const updated = versionDraft(next, result, analyzedText, message);
      // Keep unaccepted manual edits as proposals, never as agreed scope.
      const proposals = proposalLines(brief, checklist);
      setText(updated.text);
      setClientChoice(updated.result.thread.clientName);
      applyResult(updated.result, updated.text, {kind:"local"}, false);
      setChecklist([...freshChecklist(updated.result), ...proposals.map((text, i) =>
        ({id:`proposal-${next.version}-${i}`, text, edited:true}))]);
      // The agreed extra is part of the price from now on.
      setPrice(addPrices(price, extra, currency) ?? price);
    }
    setBaseline(next);
    setFollowUp({message:""});
    if (!next) forgetVoice("later-voice");
  }

  function failWith(err: AnalyzeError["error"]) {
    // Safe failure: no Confirmed items are shown after an error.
    setResult(null);
    setOrigin(null);
    setError(err);
    setPhase("error");
    try {
      try { sessionStorage.removeItem(STORE_KEY); } catch {}
    } catch {}
  }

  // A receipt's date and code aren't part of the request.
  function requestText(src: string) {
    if (!hasReceipt(src)) return src;
    const without = withoutReceipt(src);
    setText(without);
    return without;
  }

  // Accepted versions are a human-confirmed snapshot, not a fresh set of
  // guesses. Rechecking identical source must not undo a saved calculation.
  function keepAgreedSnapshot(src: string) {
    if (!baseline || baseline.version < 2 || !result || !sameClient || src.trim() !== analyzedText.trim()) return false;
    resultsRef.current?.focus({preventScroll:true});
    resultsRef.current?.scrollIntoView({block:"start"});
    return true;
  }

  async function analyze(src: string, opts: { keepEdits?: boolean } = {}) {
    // An emptied box shouldn't wipe a finished draft. Clear does that.
    if (inFlight.current || wait > 0 || (!src.trim() && result) || keepAgreedSnapshot(src)) return;
    const check = validateInput(src);
    if (!check.ok) {
      failWith({ code: check.code, message: check.message, retryAfterSeconds: null });
      return;
    }
    const t = parseThread(src);
    const client = t.isThread
      ? clientChoice && t.speakers.includes(clientChoice)
        ? clientChoice
        : defaultClient(t.speakers)
      : null;
    const same = JSON.stringify([client, src.trim()]);
    const known = origin?.kind === "live" && result && sameClient && src.trim() === analyzedText.trim()
      ? { res: result, text: analyzedText } : answered.current.get(same);
    if (known) {
      applyResult(known.res, known.text, { kind: "live", model: known.res.source.model }, !!opts.keepEdits);
      setRepeated(true);
      return;
    }
    inFlight.current = true;
    const controller = new AbortController();
    pending.current = controller;
    const first = slow.current !== src;
    const timeout = window.setTimeout(() => controller.abort("timeout"), first ? FIRST_WAIT_MS : FULL_WAIT_MS);
    setPhase("loading");
    setStep(0);
    setError(null);
    function fallback(reason: AnalyzeError["error"]) {
      const saved = savedAnswer(src, client, reason.code);
      if (saved) applyResult(saved, src, { kind: "saved", model: saved.source.model }, !!opts.keepEdits);
      else applyResult(localAnalysis(src, client), src, {kind: "local"}, !!opts.keepEdits);
      setError(reason);
      // A daily limit can take hours, but the backup may answer sooner.
      if (reason.code === "rate_limited") setWait(Math.min(reason.retryAfterSeconds || 60, 60));
    }
    try {
      const res = await fetch("/api/analyze", {
        method: "POST",
        signal: controller.signal,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ text: src, clientName: client }),
      });
      const json = await readAnalysis(res);
      if (controller.signal.aborted) throw controller.signal.reason;
      if ("error" in json) {
        if (["empty", "too_long", "bad_request"].includes(json.error.code)) failWith(json.error);
        else fallback(json.error);
        return;
      }
      slow.current = null;
      answered.current.set(same, { res: json, text: src });
      applyResult(json, src, { kind: "live", model: json.source.model }, !!opts.keepEdits);
    } catch (err) {
      if (controller.signal.reason === "local") {
        applyResult(localAnalysis(src, client), src, {kind:"local"}, !!opts.keepEdits);
        return;
      }
      if (controller.signal.reason === "timeout" && first) slow.current = src;
      const timedOut = controller.signal.reason === "timeout" || (err instanceof Error && err.name === "TimeoutError");
      fallback({
        code: timedOut ? "timeout" : "provider_error",
        message: timedOut ? first ? `No answer after ${FIRST_WAIT_MS / 1000} seconds. Recheck with AI to wait longer.` : "Still no answer after a longer wait. Try again later." : "Couldn't reach BriefReady's server. Check your connection and try again.",
        retryAfterSeconds: null,
      });
    } finally {
      window.clearTimeout(timeout);
      pending.current = null;
      inFlight.current = false;
    }
  }

  function runLocal(src: string, keep = false) {
    if ((!src.trim() && result) || keepAgreedSnapshot(src)) return;
    const check = validateInput(src);
    if (!check.ok) return failWith({code: check.code, message: check.message, retryAfterSeconds: null});
    applyResult(localAnalysis(src, clientName), src, {kind:"local"}, keep);
  }

  function runSample(s: Sample) {
    clearAudio();
    setText(s.text);
    setClientChoice(s.clientName ?? null);
    setReply("");
    if (s.inputOnly) {
      const check = validateInput(s.text);
      if (!check.ok) failWith({ code: check.code, message: check.message, retryAfterSeconds: null });
      window.requestAnimationFrame(() => inputRef.current?.focus());
      return;
    }
    const prop = proposalsFor(s, replay);
    const prep = prepare(s.text, s.clientName ?? null);
    const res = buildAnalysis(prep, prop.items, { kind: "sample", model: prop.model });
    applyResult(res, s.text, { kind: "sample", origin: prop.origin, model: prop.model }, false);
  }

  // A reply with a receipt is checked before it can confirm anything.
  async function submitReply() {
    if (!reply.trim() || receipt?.kind === "checking") return;
    if (takeTranscriptReply(reply)) return setReceipt({ kind: "transcript" });
    if (!hasReceipt(reply)) {
      setReceipt(null);
      return addReply(reply);
    }
    setReceipt({ kind: "checking" });
    const from = draft.current;
    const checked = await checkReceipt(reply);
    if (from !== draft.current) return setReceipt(null);
    if (!checked.ok && checked.reason === "changed") return setReceipt({ kind: "changed", reply });
    if (!checked.ok) return setReceipt({ kind:"unchecked", reason:checked.reason, reply });
    const { id, version } = checked.receipt;
    const answers = withoutReceipt(replyBody(reply));
    if (analyzedText.trimEnd().endsWith(answers)) return setReceipt({kind:"repeat"});
    const known = issued.current.has(id);
    const now = baseline?.version ?? 1;
    // An agreed version is a snapshot. Answers about another one would undo it.
    if (version !== now && (baseline || known)) return setReceipt({kind:"older", version, now});
    if (!known) return setReceipt({kind:"unknown", reply, receipt:checked.receipt});
    addSigned(reply, checked.receipt);
  }
  function addSigned(reply: string, signed: Receipt) {
    addReply(withoutReceipt(replyBody(reply)));
    const record = approvalRecord(reply, signed);
    setApprovals((all) => [...all, record]);
    setReceipt({kind:"valid", record, before:beforeReview(reply), protectedLink:issued.current.get(signed.id) === true});
  }

  function addReply(reply: string) {
    if (!reply.trim()) return;
    const asked = sentQuestions.length > 0 ? sentQuestions : (result?.questions.slice(0, TOP_QUESTIONS) ?? []);
    const r = expandReply(reply, asked);
    const t = parseThread(analyzedText || text);
    const line = t.isThread
      ? `\n${clientName ?? "Client"}: ${r}`
      : `\n\nClient's reply ${r.startsWith("(") ? r : `: ${r}`}`;
    if ((analyzedText || text).endsWith(line)) return setReceipt({ kind: "repeat" });
    const appended = (analyzedText || text) + line;
    setText(appended);
    setReply("");
    if (origin?.kind !== "live") {
      runLocal(appended, true);
      setFellToLocal(origin?.kind === "sample" || origin?.kind === "saved");
      return;
    }
    void analyze(appended, { keepEdits: true });
  }

  // The print sheet replaces the page, so "Save as PDF" gives a clean document.
  function printBrief() {
    const title = document.title;
    document.title = "Project brief";
    window.addEventListener("afterprint", () => { document.title = title; }, { once: true });
    window.print();
  }

  const withApprovals = (text: string, markdown = false) =>
    [text, approvalsText(approvals, window.location.origin, markdown)].filter(Boolean).join("\n\n");
  const briefText = () => withApprovals(formatBriefText(brief, checklist, analyzedText));

  function downloadBrief() {
    const content = briefText();
    const blob = new Blob([content], { type: "text/plain;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = "project-brief.txt";
    document.body.appendChild(link);
    link.click();
    link.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  function selectItem(id: string, from: "source" | "list") {
    setSelected((cur) => (cur === id ? null : id));
    const target =
      from === "source" ? document.getElementById(`item-${id}`) : document.querySelector(`[data-item="${id}"]`);
    const panel = target?.closest("details");
    if (panel) panel.open = true;
    target?.scrollIntoView({ behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth", block: "nearest" });
  }

  const overLimit = text.length > MAX_INPUT_CHARS;
  const topQuestions = result ? result.questions.slice(0, TOP_QUESTIONS) : [];
  const unclear = result ? result.items.filter(i => i.status === "Unclear").length : 0;
  const proposed = proposalLines(brief, checklist).length;
  // An added reply scrolls to the top, where the result is shown. A refused one
  // leaves the page where it is, so its reason belongs beside the reply.
  const receiptResult = receipt && <ReceiptResult state={receipt} onAddSigned={addSigned}
    onAddAnyway={(r) => { setReceipt(null); addReply(withoutReceipt(r)); }} />;
  const recheckWithAI = <button type="button" className="btn btn-secondary btn-small" disabled={phase === "loading" || wait > 0}
    onClick={() => void analyze(text, { keepEdits })}>{wait ? "Recheck with AI " + waitText(wait) : "Recheck with AI"}</button>;

  const sampleButton = (s: Sample) => <li key={s.id}>
    <button type="button" className="sample" disabled={phase === "loading"} onClick={() => runSample(s)}>
      <span className="sample-label">{s.label}</span>
      <span className="sample-hint">{s.hint}</span>
    </button>
  </li>;

  return (
    <main className="page">
      <header className="masthead">
        <p className="wordmark">
          Brief<span>Ready</span>
        </p>
        <p className="masthead-note">For freelancers and small studios, before you quote.</p>
      </header>

      <section className="intake" aria-labelledby="intake-title">
        <h1 id="intake-title"><span>Paste the client&apos;s message.</span> <span>See what they actually agreed to.</span></h1>
        <p className="lede">
          Start with text or a voice note. Check what’s confirmed or missing, send a signed link for approval, then compare later requests in <strong>Changes</strong>.
        </p>

        <form
          className="intake-form"
          onSubmit={(e) => {
            e.preventDefault();
            void analyze(requestText(text), { keepEdits });
          }}
        >
          <label htmlFor="request" className="field-label">
            Client&apos;s request
          </label>
          <textarea
            id="request"
            disabled={phase === "loading"}
            ref={inputRef}
            value={text}
            onChange={(e) => {
              setText(e.target.value);
              // Typing answers "Paste a client request".
              if (phase === "error" && error && ["empty", "too_long"].includes(error.code)) {
                setError(null);
                setPhase("idle");
              }
            }}
            onKeyDown={(e) => {
              if (e.key === "Enter" && (e.ctrlKey || e.metaKey) && !e.nativeEvent.isComposing) {
                e.preventDefault();
                e.currentTarget.form?.requestSubmit();
              }
            }}
            placeholder={"Email, DM or WhatsApp chat, like:\nNeed a bakery website, about 5 pages. Maybe orders later. No login."}
            rows={4}
            aria-describedby="request-meta privacy-note"
            spellCheck={false}
          />
          <div className="intake-meta" id="request-meta">
            <span className={overLimit ? "count over" : "count"}>
              {text.length.toLocaleString("en-IN")} / {MAX_INPUT_CHARS.toLocaleString("en-IN")} characters
            </span>
            {thread.isThread ? (
              <span className="thread-pick">
                Chat with {thread.speakers.length} {thread.speakers.length === 1 ? "person" : "people"}.{" "}
                <label htmlFor="client-pick">Who is the client?</label>{" "}
                <select id="client-pick" disabled={phase === "loading"} value={clientName ?? ""} onChange={(e) => setClientChoice(e.target.value)}>
                  {thread.speakers.map((s) => (
                    <option key={s} value={s}>
                      {s}
                    </option>
                  ))}
                </select>
              </span>
            ) : (
              <span className="thread-tip">Chats work too: one “Name: message” per line.</span>
            )}
          </div>
          {result && hasEdits && sameClient && (
            <label className="group-note">
              <input type="checkbox" checked={keepChecked} onChange={e => setPreserve(e.target.checked)} />
              Keep my brief and checklist edits when rechecking. Use Clear for a new project.
            </label>
          )}
          <div className="intake-actions">
            <button type="submit" className="btn btn-primary" disabled={phase === "loading" || wait > 0}>
              {phase === "loading" ? "Checking…" : wait ? "Try again " + waitText(wait) : "Check with AI"}
            </button>
            <button type="button" className="btn btn-secondary" disabled={phase === "loading"} onClick={() => runLocal(requestText(text), keepEdits)}>Check locally</button>
            {text && phase !== "loading" ? (
              <button
                type="button"
                className="btn btn-quiet"
                onClick={() => {
                  draft.current++;
                  clearAudio();
                  setText("");
                  setReply("");
                  setPrice("");
                  setAnalyzedText("");
                  setClientChoice(null);
                  setBrief([]);
                  setGeneratedBrief([]);
                  setChecklist([]);
                  setSentQuestions([]);
                  setOrigin(null);
                  setBaseline(null);
                  setFollowUp({message:""});
                  forgetVoice("later-voice");
                  setReceipt(null);
                  setShare(NEW_SHARE);
                  forgetApprovals();
                  answered.current.clear();
                  setFellToLocal(false);
                  setResult(null);
                  setError(null);
                  setPhase("idle");
                  try {
                    sessionStorage.removeItem(STORE_KEY);
                  } catch {}
                  inputRef.current?.focus();
                }}
              >
                Clear
              </button>
            ) : null}
          </div>
          {phase === "loading" ? (
            <section className="progress" aria-live="polite">
              <ol>
                {STEPS.map((s, i) => (
                  <li key={s} className={i < step ? "done" : i === step ? "current" : ""}>
                    {s}
                  </li>
                ))}
              </ol>
              {step >= 2 && <button type="button" className="btn btn-secondary" onClick={()=>pending.current?.abort("local")}>
                Stop waiting and use local results
              </button>}
            </section>
          ) : null}

          {phase === "error" && error ? (
            <section className="error-box" role="alert">
              <h2>
                {error.code === "empty"
                  ? "Paste a client request"
                  : error.code === "too_long"
                    ? "That's over the length limit"
                    : "Nothing was confirmed"}
              </h2>
              <p>{error.message}</p>
              {validateInput(text).ok && <button type="button" className="btn btn-secondary" onClick={() => runLocal(text, keepEdits)}>Check locally instead</button>}
              {!["empty", "too_long", "bad_request", "not_configured"].includes(error.code) ? (
                <div className="row-actions">
                  <button type="button" className="btn btn-primary" disabled={wait > 0} onClick={() => void analyze(text, { keepEdits })}>
                    {wait ? "Try again " + waitText(wait) : "Try again"}
                  </button>
                </div>
              ) : null}
            </section>
          ) : null}
          {preview && preview.items.length > 0 && <div className="preview" aria-live="polite" aria-atomic="true">
            <strong>As you type · Local rules</strong>
            {preview.items.slice(0,4).map(i => <span key={i.id}>
              {FIELD_LABELS[i.field]} · {i.polarity === "exclude" ? "Exclude " : ""}{formatValue(i)} · {i.status}
            </span>)}
          </div>}
          <VoiceNote key={audioReset} onPlayback={setPlayback} id="request-voice" sample disabled={phase === "loading"} onText={(t, before) => {
            setText((old) => addTranscript(old, t, before));
            if (phase === "error") { setError(null); setPhase("idle"); }
            inputRef.current?.focus();
          }} />
          <p className="privacy" id="privacy-note">
            <strong>Check with AI</strong> understands more wording. Your text goes to our server, which masks likely identifiers before an
            AI reads it. Masking can miss some, so remove anything sensitive first. <strong>Check locally</strong> is instant and stays in this
            tab, but knows common terms only.
          </p>
          <details className="privacy">
            <summary>More about privacy</summary>
            <p>Groq reads the masked text. If it is busy or unavailable, Cloudflare may receive the same masked text. A voice note goes to Groq
              unmasked, only to be written down. Drafts and voice notes stay in this tab until you clear them or close it.</p>
          </details>
        </form>

        <div className="samples" aria-labelledby="samples-title">
          <h2 id="samples-title">No message handy? Try an example</h2>
          <p className="group-note">Each starts with mistakes we planted, so you can watch the checks catch them.</p>
          <ul>{SAMPLES.slice(0, FIRST_SAMPLES).map(sampleButton)}</ul>
          <details className="more-samples">
            <summary>{SAMPLES.length - FIRST_SAMPLES} more, including chats and bad input</summary>
            <ul>{SAMPLES.slice(FIRST_SAMPLES).map(sampleButton)}</ul>
          </details>
          <label><input type="checkbox" checked={replay} onChange={e => setReplay(e.target.checked)} /> Use a saved AI answer instead, where we have one</label>
        </div>
      </section>

      {phase === "done" && result && origin ? (
        <div className="results" ref={resultsRef} tabIndex={-1} aria-label="Checked draft" role="region">
          {baseline && baseline.version > 1 && <p role="status" className="group-note">Agreed scope saved as version {baseline.version}. The brief, quote check and sharing use the updated decisions. Rechecking the unchanged request keeps this agreed version. Use Changes for a later request or Clear for a new project. Manual proposals are listed separately.</p>}
          {stale && <p className="unread" role="status">
            {conflict && <strong>Conflicting scope for “{conflict}”. </strong>}
            <strong>Previous draft.</strong> Recheck the updated request before sharing or adding a reply.
            {!sameClient && " The client changed. Rechecking will discard the previous edits."}
          </p>}
          {error && (origin.kind === "local" || origin.kind === "saved") && <p className="unread" role="status">
            <strong>{error.code === "timeout" ? "AI is slow right now." : "AI unavailable."} {origin.kind === "saved" ? "Showing a saved AI answer for this example." : "Showing a local draft."}</strong> {error.message}
          </p>}
          <p className={`source-banner source-${origin.kind}`}>
            {origin.kind === "live" ? "Live analysis · " + origin.model + " · Checked against the original text." +
              (repeated ? " This message already had its AI answer, so it wasn't sent again." : "")
              : origin.kind === "local" ? "Local rules · Review the original for missed details."
              : origin.kind === "saved" ? "Saved AI answer · " + origin.model + " · From an earlier check of this same message, not a new one."
              : origin.origin === "recorded" ? "Saved AI answer · " + origin.model + " · Checked again in this tab."
              : "Example · We planted the mistakes. The checks are the real ones."}
          </p>
          {(origin.kind === "local" || (origin.kind === "saved" && error?.code === "timeout")) && !stale && !(baseline && baseline.version > 1) && <div className={`recheck${fellToLocal ? " unread" : ""}`}>
            {fellToLocal && <p role="status"><strong>This recheck used local rules, not AI.</strong> The example&apos;s answer was saved earlier and doesn&apos;t cover the new reply. Local rules can miss unusual wording.</p>}
            {recheckWithAI}
          </div>}
          {receipt?.kind === "valid" && receiptResult}

          {result.requestType === "project" && <>
            <QuoteCheck price={price} onPrice={setPrice} items={result.items} text={analyzedText} clientName={result.thread.clientName} left={left} byAI={origin.kind !== "local"} onEdit={() => openStep("step-edit")} missing={result.missingFields.length} proposed={proposed} stale={stale} />
            {!stale && <p className="next-action">
              {result.questions.length > 0
                ? <button type="button" className="btn btn-primary" onClick={() => openStep("step-ask")}>Next: ask the client {result.questions.length} {result.questions.length === 1 ? "question" : "questions"}</button>
                : <button type="button" className="btn btn-primary" onClick={() => openStep("step-share")}>Next: get the client&apos;s approval</button>}
            </p>}
            <BlockedBanner key={analyzedText + clientName + origin.kind} result={result} text={analyzedText} live={origin.kind === "live" && !stale} onShow={() => openStep("step-checks")} />
            <StepNav steps={[
              { id: "step-decisions", label: "Decisions", count: unclear },
              { id: "step-edit", label: "Edit", count: proposed },
              ...(stale ? [] : [{ id: "step-ask", label: "Ask", count: result.questions.length }, { id: "step-share", label: "Share" }, { id: "step-changes", label: "Changes" }]),
            ]} />
          </>}

          {result.requestType === "no-clear-deliverable" ? (
            <section className="no-deliverable" role="status">
              <h2>This doesn&apos;t look like a project request</h2>
              <p>
                No clear project deliverable found, so nothing is marked Confirmed. Paste a message that says what
                should be built, such as a website, an app or a logo.
              </p>
            </section>
          ) : null}

          <div className="workspace">
            <aside className="source-pane" aria-labelledby="source-title">
              <div className="source-sticky">
                <h2 id="source-title">Client&apos;s words</h2>
                <p className="legend">
                  <span className="hl hl-confirmed">Confirmed</span> <span className="hl hl-unclear">Unclear</span>{" "}
                  <span className="hl hl-history">Replaced</span> Select a highlight to find its item.
                </p>
                <SourceText
                  gaps={coverage.gaps}
                  text={analyzedText}
                  items={result.items}
                  selected={selected}
                  onSelect={(id) => selectItem(id, "source")}
                />
                {coverage.gaps.length > 0 && <p className="scope-report">
                  Underlined words may add context or scope. Check them against the brief.
                </p>}
                <button type="button" aria-expanded={showMasked} className="link-btn masked-toggle" onClick={() => setShowMasked((v) => !v)}>
                  {showMasked ? "Hide masking preview" : "Show masking preview"}
                </button>
                {showMasked ? (
                  <pre className="masked-text" aria-label="Masked text">
                    {result.maskedText}
                  </pre>
                ) : null}
              </div>
            </aside>

            <div className="work-pane">
              <ReviewStep id="step-decisions" title="1 · Review decisions" startOpen>
                <ReviewList
                  items={result.items}
                  playbacks={playbacks}
                  source={analyzedText}
                  missing={result.missingFields}
                  isProject={result.requestType === "project"}
                  selected={selected}
                  onSelect={(id) => selectItem(id, "list")}
                />
              </ReviewStep>

              <details id="step-checks" className="step checks-step">
                <summary>
                  <span className="summary-title">Before and after checks</span>
                  <span className="summary-note">{changes(result)} {changes(result) === 1 ? "proposal" : "proposals"} changed, added or removed</span>
                </summary>
                <ChecksView result={result} />
              </details>
              {result.requestType === "project" ? (
                <>
                  <ReviewStep id="step-edit" title="2 · Edit the brief" startOpen={proposed > 0}>
                    <p className="group-note">
                      Filled from Confirmed items only. Everything else reads “{TBC}”. Your changes are marked and
                      copied as Proposed, never as the client&apos;s words.
                    </p>
                    <BriefEditor
                      brief={brief}
                      original={generatedBrief}
                      checklist={checklist}
                      onBriefChange={(key, value) =>
                        setBrief((b) => b.map((s) => (s.key === key ? { ...s, value, edited: true } : s)))
                      }
                      onBriefReset={(key) =>
                        setBrief((b) =>
                          b.map((s) =>
                            s.key === key ? { ...(generatedBrief.find((g) => g.key === key) ?? s), edited: false } : s,
                          ),
                        )
                      }
                      onChecklistChange={setChecklist}
                    />
                  </ReviewStep>

                  {!stale && (<>
                  <ReviewStep id="step-ask" title="3 · Ask the client">
                    <QuestionsPanel key={analyzedText + clientName + origin.kind} questions={result.questions} onChosenChange={setSentQuestions} />
                    <div className="reply">
                      <label htmlFor="reply" className="field-label">
                        Got an answer? Add the client&apos;s reply and check again
                      </label>
                      <textarea
                        id="reply"
                        rows={3}
                        value={reply}
                        onChange={(e) => {
                          setReply(e.target.value);
                          // The reason belongs to the reply that was refused.
                          if (receipt?.kind !== "valid" && receipt?.kind !== "checking") setReceipt(null);
                        }}
                        placeholder={replyHint(sentQuestions.length ? sentQuestions : topQuestions)}
                      />
                      <div className="row-actions">
                        <button type="button" className="btn btn-secondary" onClick={() => void submitReply()} disabled={!reply.trim() || phase !== "done" || receipt?.kind === "checking"}>
                          {receipt?.kind === "checking" ? "Checking the receipt…" : "Add reply and check again"}
                        </button>
                        <span className="group-note">Edits are kept. {origin.kind === "live" ? "Rechecks with AI." : origin.kind === "local" ? "Rechecks locally using common phrases."
                          : "This example's answer is saved, so the recheck uses local rules. You can recheck with AI after that."} An approval receipt in the reply is checked first.</span>
                      </div>
                      {receipt?.kind !== "valid" && receiptResult}
                    </div>
                  </ReviewStep>

                  <ReviewStep id="step-share" title="4 · Share and approve">
                    <ClientReview key={analyzedText + clientName} items={result.items} brief={brief} checklist={checklist} version={baseline?.version ?? 1}
                      share={share} onShare={setShare} onIssue={trackIssue} onReply={() => openStep("step-ask", "reply")} />
                    <Approvals records={approvals} />
                    <h3>Take the brief with you</h3>
                    <p className="group-note">Every copy, download and PDF includes the original, unmasked request. Review it before sharing.</p>
                    <div className="row-actions">
                      <CopyButton
                        variant="primary"
                        label="Copy brief and checklist"
                        getText={briefText}
                      />
                      <CopyButton label="Copy as Markdown" getText={() => withApprovals(formatBriefMarkdown(brief, checklist, analyzedText), true)} />
                      <button type="button" className="btn btn-secondary" onClick={printBrief}>
                        Export PDF
                      </button>
                      <button type="button" className="btn btn-secondary" onClick={downloadBrief}>
                        Download brief
                      </button>
                      <CopyButton
                        label="Copy everything"
                        getText={() =>
                          `${briefText()}\n\nQUESTIONS FOR THE CLIENT\n${formatWhatsApp(sentQuestions.length ? sentQuestions : topQuestions)}`
                        }
                      />
                    </div>
                    <p className="group-note">Export PDF opens your print window. Choose “Save as PDF” there.</p>
                  </ReviewStep>

                  <ReviewStep id="step-changes" title="5 · Track scope changes" startOpen={!!baseline || !!followUp.message}>
                    <ScopeChanges items={result.items} price={price} proposed={proposed} baseline={baseline} onBaseline={saveScope} followUp={followUp} onFollowUp={setFollowUp}
                      playback={laterPlayback} onPlayback={setLaterPlayback} />
                  </ReviewStep>
                  </>)}
                </>
              ) : null}


            </div>
          </div>
        </div>
      ) : null}

      {phase === "done" && result && result.requestType === "project" && <PrintBrief brief={brief} checklist={checklist} items={result.items} original={analyzedText} approvals={approvals} />}

      <footer className="foot">
        <p>
          BriefReady doesn&apos;t set prices, estimate or schedule work. It checks your price only against the limit the client wrote. Built for
          CodeWarriors India 2026.
        </p>
        <p><a href="/receipt">Check an approval receipt</a> · <a href="https://github.com/arshilkxwork/briefready-codewarriors">Source code and documentation</a></p>
      </footer>
    </main>
  );
}
