"use client";
import type { AnalyzeResponse } from "@/lib/contracts";
import { blockedPromises } from "@/lib/blocked";
import { missedRequests } from "@/lib/local";
import { PromptComparison } from "./ClientReview";

// What the checks took away from the first answer: the reason to use this over a plain prompt.
export default function BlockedBanner({ result, text, live, onShow }: { result: AnalyzeResponse; text: string; live: boolean; onShow: () => void }) {
  const { blocked: names, check } = blockedPromises(result);
  const n = names.length;
  const missed = missedRequests(text, result.items, result.thread.clientName)
    .filter((s) => !check.some((d) => d.quote.trim() && s.includes(d.quote.trim())));
  const open = result.items.filter((i) => i.status === "Unclear").map((i) => i.value);
  const short = (v: string) => `“${v.length > 40 ? v.slice(0,39) + "…" : v}”`;
  return <section className={`blocked${n ? "" : " blocked-none"}`} aria-label="What the checks changed">
    <p className="blocked-line">
      <strong>{n ? `${n} ${n === 1 ? "item" : "items"} held back until the client agrees`
        : open.length ? `${open.length} ${open.length === 1 ? "item needs" : "items need"} the client’s answer` : "Nothing had to be held back"}</strong>
      {n > 0 && <span> {names.slice(0,4).map(short).join(", ")}{n > 4 && ` and ${n - 4} more`} looked confirmed at first. The client’s words don’t confirm {n === 1 ? "it" : "them"}.</span>}
      {!n && open.length > 0 && <span> {open.slice(0,4).map(short).join(", ")}{open.length > 4 && ` and ${open.length - 4} more`} {open.length === 1 ? "is" : "are"} marked Unclear and left out of the brief.</span>}
      {" "}<button type="button" className="link-btn" onClick={onShow}>See before and after</button>
    </p>
    {check.length > 0 && <p className="blocked-check">
      <strong>Check with the client’s message:</strong> the AI’s label didn’t match these words, so they aren’t in the brief: {check.slice(0,4).map(d => short(d.quote.trim() || d.value)).join(", ")}{check.length > 4 && ` and ${check.length - 4} more`}. Add them if they belong.
    </p>}
    {missed.length > 0 && <p className="blocked-check">
      <strong>Not in the brief:</strong> {missed.slice(0,4).map((s) => s.replace(/[.।]+$/, "")).map((s) => `“${s.length > 90 ? s.slice(0,89) + "…" : s}”`).join(", ")}{missed.length > 4 && ` and ${missed.length - 4} more`}. Check with the client whether {missed.length === 1 ? "this is" : "these are"} part of the work.
    </p>}
    {live && <PromptComparison result={result} text={text} />}
  </section>;
}
