"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { corrections } from "@/lib/evidence";
import { MAX_TRANSCRIPT, readTranscriptLink, transcriptReply } from "@/lib/transcriptLink";
import CopyButton from "../components/CopyButton";
import Corrections from "../components/Corrections";
import "../review/review.css";

// Unsent corrections stay in this tab, so a refresh doesn't lose them. They belong to one link.
const keptKey = (sent: string) => "briefready:transcript:" + sent;

export default function TranscriptPage() {
  const [sent, setSent] = useState<string | null>(null);
  const [text, setText] = useState("");
  useEffect(() => {
    function read() {
      const next = readTranscriptLink(window.location.hash);
      let kept: string | null = null;
      try { kept = sessionStorage.getItem(keptKey(next)); } catch { /* Storage is off. */ }
      setSent(next);
      setText(kept ?? next);
    }
    read();
    window.addEventListener("hashchange", read);
    return () => window.removeEventListener("hashchange", read);
  }, []);
  function edit(next: string) {
    setText(next);
    try {
      if (sent && next !== sent) sessionStorage.setItem(keptKey(sent), next);
      else if (sent) sessionStorage.removeItem(keptKey(sent));
    } catch { /* The text is still in the box. */ }
  }

  if (sent === null) return <main className="page">Opening…</main>;
  if (!sent) return <main className="page shared-review">
    <strong>BriefReady · Voice note</strong>
    <h1>This link is incomplete</h1>
    <p>Part of it may have been cut off when it was copied. Ask the sender for a fresh link.</p>
    <p><Link href="/">What is BriefReady?</Link></p>
  </main>;
  const changed = corrections(sent, text);
  return <main className="page shared-review">
    <strong>BriefReady · Voice note</strong>
    <h1>Is this what you said?</h1>
    <p>A computer wrote down your voice note, and it can mishear. Correct anything that&apos;s wrong below, above all numbers, money, dates and what you <em>don&apos;t</em> want.</p>
    <label>Your voice note, in writing<textarea rows={8} maxLength={MAX_TRANSCRIPT} value={text} onChange={(e) => edit(e.target.value)} /></label>
    <Corrections list={changed} empty="No corrections. If it's all right, send it back as it is." />
    <div className="row-actions">
      <CopyButton variant="primary" label="Copy my reply" getText={() => transcriptReply(text)} />
      {text !== sent && <button type="button" className="btn btn-secondary" onClick={() => edit(sent)}>Undo my corrections</button>}
    </div>
    <p>Paste it into the chat where you got this link. Nothing is sent from this page, and the text stays in your browser.</p>
    <p><Link href="/">What is BriefReady?</Link></p>
  </main>;
}
