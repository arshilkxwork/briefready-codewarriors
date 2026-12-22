"use client";
import { useState } from "react";
import type { ReviewItem } from "@/lib/contracts";
import { budgetLimit, comparePrice } from "@/lib/quote";
import { formatValue } from "@/lib/templates";

export default function QuoteCheck({ items }: { items: ReviewItem[] }) {
  const [price, setPrice] = useState("");
  const limit = budgetLimit(items);
  const budget = items.find(i => i.field === "budget");
  const open = items.find(i => i.status === "Unclear" && (i.field === "feature" || i.field === "deliverable"));
  if (!limit && !open) return null;
  return <section className="step quote-check" aria-label="Before quoting">
    {limit && budget && <>
      <h2>Check your quote</h2>
      <label htmlFor="quote-price">Client limit · {formatValue(budget)}</label>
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
