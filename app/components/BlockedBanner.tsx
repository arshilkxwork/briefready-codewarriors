"use client";
import type { AnalyzeResponse } from "@/lib/contracts";
import { PromptComparison } from "./ClientReview";

// What the checks took away from the first answer: the reason to use this over a plain prompt.
export default function BlockedBanner({ result, text, live, onShow }: { result: AnalyzeResponse; text: string; live: boolean; onShow: () => void }) {
  const names = [
    ...result.items.filter(i => i.proposedStatus === "Confirmed" && i.status === "Unclear").map(i => i.value),
    ...result.dropped.filter(d => d.proposedStatus === "Confirmed").map(d => d.value),
  ].map(v => v.trim()).filter(Boolean);
  const n = names.length;
  return <section className={`blocked${n ? "" : " blocked-none"}`} aria-label="What the checks changed">
    <p className="blocked-line">
      <strong>{n ? `BriefReady blocked ${n} unconfirmed ${n === 1 ? "promise" : "promises"}` : "No unconfirmed promises to block"}</strong>
      {n > 0 && <span> {names.slice(0,4).map(v => `“${v.length > 40 ? v.slice(0,39) + "…" : v}”`).join(", ")}{n > 4 && ` and ${n - 4} more`} looked confirmed at first. {n === 1 ? "It isn’t." : "They aren’t."}</span>}
      {" "}<button type="button" className="link-btn" onClick={onShow}>See before and after</button>
    </p>
    {live && <PromptComparison result={result} text={text} />}
  </section>;
}
