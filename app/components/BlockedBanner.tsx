"use client";
import type { AnalyzeResponse } from "@/lib/contracts";
import { blockedPromises } from "@/lib/blocked";
import { PromptComparison } from "./ClientReview";

// What the checks took away from the first answer: the reason to use this over a plain prompt.
export default function BlockedBanner({ result, text, live, onShow }: { result: AnalyzeResponse; text: string; live: boolean; onShow: () => void }) {
  const { blocked: names, check } = blockedPromises(result);
  const n = names.length;
  const short = (v: string) => `“${v.length > 40 ? v.slice(0,39) + "…" : v}”`;
  return <section className={`blocked${n ? "" : " blocked-none"}`} aria-label="What the checks changed">
    <p className="blocked-line">
      <strong>{n ? `BriefReady blocked ${n} unconfirmed ${n === 1 ? "promise" : "promises"}` : "No unconfirmed promises to block"}</strong>
      {n > 0 && <span> {names.slice(0,4).map(short).join(", ")}{n > 4 && ` and ${n - 4} more`} looked confirmed at first. {n === 1 ? "It isn’t." : "They aren’t."}</span>}
      {" "}<button type="button" className="link-btn" onClick={onShow}>See before and after</button>
    </p>
    {check.length > 0 && <p className="blocked-check">
      <strong>Check with the client’s message:</strong> the AI’s label didn’t match these words, so they aren’t in the brief: {check.slice(0,4).map(d => short(d.quote.trim() || d.value)).join(", ")}{check.length > 4 && ` and ${check.length - 4} more`}. Add them if they belong.
    </p>}
    {live && <PromptComparison result={result} text={text} />}
  </section>;
}
