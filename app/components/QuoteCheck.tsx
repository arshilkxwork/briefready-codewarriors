"use client";
import { useState } from "react";
import type { ReviewItem } from "@/lib/contracts";
import { budgetLimit, comparePrice, quoteVerdict } from "@/lib/quote";
import { formatValue } from "@/lib/templates";

export default function QuoteCheck({ items, missing, proposed, stale }: { items: ReviewItem[]; missing: number; proposed: number; stale: boolean }) {
  const [price, setPrice] = useState("");
  const limit = budgetLimit(items);
  const budget = items.find(i => i.field === "budget");
  const open = items.find(i => i.status === "Unclear" && (i.field === "feature" || i.field === "deliverable"));
  const verdict = quoteVerdict({ limit, limitText: budget ? formatValue(budget) : "", price, proposed, missing, stale,
    unclear: items.filter(i => i.status === "Unclear").length });
  return <section className={`step quote-check verdict-${verdict.level}`} aria-label="Before quoting">
    <h2>Safe to quote?</h2>
    <p className="verdict" aria-live="polite"><strong>{verdict.word}</strong> <span>{verdict.detail}</span></p>
    {verdict.word === "Safe" && <p className="group-note">Safe for the captured scope only. Review the original for missed requirements before quoting.</p>}
    {missing > 0 && limit && <p className="verdict-missing">{missing} {missing === 1 ? "detail is" : "details are"} still missing from the message.</p>}
    {limit && budget && <>
      <label htmlFor="quote-price">Your price · Client limit {formatValue(budget)}</label>
      <div className="row-actions">
        <input id="quote-price" inputMode="decimal" autoComplete="off" value={price} maxLength={30}
          placeholder="Your price" onChange={e => setPrice(e.target.value)} />
        <button type="button" className="btn btn-secondary" onClick={()=>setPrice(String(limit.cents/100))}>Try the boundary</button>
      </div>
      <p role="status">{price.trim() ? comparePrice(limit, price) : "Use the same currency as the original request."}</p>
    </>}
    {open && <p><strong>Before you quote</strong> · Including “{open.value}” now could commit you to unapproved work. Ask first.</p>}
  </section>;
}
