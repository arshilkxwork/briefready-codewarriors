"use client";
import type { ReviewItem } from "@/lib/contracts";
import { budgetLimit, comparePrice, quoteVerdict, statedBudget } from "@/lib/quote";
import { costlyTerms, paymentTerms } from "@/lib/costly";
import { formatValue, NOT_COVERED } from "@/lib/templates";

const SHOWN = 5;

export default function QuoteCheck({ items, text, clientName, left, byAI, onEdit, missing, proposed, stale, price, onPrice }: { items: ReviewItem[]; text: string; clientName?: string | null; left: { requests: string[]; words: string[] }; byAI: boolean; onEdit: () => void; missing: number; proposed: number; stale: boolean; price: string; onPrice: (price: string) => void }) {
  const firm = budgetLimit(items);
  const limit = firm ?? statedBudget(items);
  const budget = items.find(i => i.field === "budget");
  const open = items.find(i => i.status === "Unclear" && (i.field === "feature" || i.field === "deliverable") && !i.rulesApplied.includes("background"));
  const costly = costlyTerms(text);
  const terms = paymentTerms(text, clientName);
  const missed = [...items.filter(i => i.status === "Unclear" && i.rulesApplied.includes(NOT_COVERED)).map(i => ({ words: i.quote, asked: true })),
    ...[...left.requests, ...left.words].map(words => ({ words, asked: false }))];
  // A later exclusion can move the original request into history, leaving
  // no visible Unclear items even though the client reversed a decision.
  const reversal = items.find(i => i.status === "Confirmed" && i.polarity === "exclude"
    && i.history.some(h => h.reason === "superseded" && h.value.trim().toLowerCase() === i.value.trim().toLowerCase()));
  const verdict = quoteVerdict({ reversal: reversal?.value, limit, limitText: budget ? formatValue(budget) : "", price, proposed, missing, stale, missed: left.requests, leftOut: left.words,
    unclear: items.filter(i => i.status === "Unclear").length,
    openEnded: costly.filter(c => c.kind === "open-ended").map(c => c.quote) });
  return <section className={`step quote-check verdict-${verdict.level}`} aria-label="Before quoting">
    <h2>Safe to quote?</h2>
    <p className="verdict" aria-live="polite"><strong>{verdict.word}</strong> <span>{verdict.detail}</span></p>
    {verdict.word === "Safe" && <p className="group-note">Safe for the captured scope only. Review the original for missed requirements before quoting.</p>}
    {missing > 0 && limit && <p className="verdict-missing">{missing} {missing === 1 ? "detail is" : "details are"} still missing from the message.</p>}
    {missed.length > 0 && <div className="maybe-missed">
      <p><strong>{byAI ? "The AI may have missed" : "The brief may be missing"} {missed.length === 1 ? "this" : "these"}</strong></p>
      <ul>{missed.slice(0, SHOWN).map(m => <li key={m.words}>“{m.words.length > 90 ? m.words.slice(0, 89) + "…" : m.words}” · {m.asked ? "added as a question" : "not in the brief"}</li>)}</ul>
      <p>{missed.length > SHOWN && `And ${missed.length - SHOWN} more. `}Ask the client, or <button type="button" className="link-btn" onClick={onEdit}>change {missed.length === 1 ? "it" : "them"} under Edit</button>.</p>
    </div>}
    {limit && budget && <>
      <label htmlFor="quote-price">Your price{limit.tax && ` before ${limit.tax}`} · Client {firm ? "limit" : "budget"} {formatValue(budget)}</label>
      <div className="row-actions">
        <input id="quote-price" inputMode="decimal" autoComplete="off" value={price} maxLength={30}
          placeholder="Your price" onChange={e => onPrice(e.target.value)} />
        <button type="button" className="btn btn-secondary" onClick={()=>onPrice(String(limit.cents/100))}>Try {firm && "exactly "}{limit.currency}{(limit.cents/100).toLocaleString("en-IN")}</button>
      </div>
      <p role="status">{price.trim() ? comparePrice(limit, price) : "Use the same currency as the original request."}</p>
    </>}
    {costly.length > 0 && <div className="costly">
      <p><strong>Can cost more than the price shows</strong></p>
      <ul>{costly.map(c => <li key={c.quote}>“{c.quote}” · {c.advice}</li>)}</ul>
    </div>}
    {terms.length > 0 && <p><strong>How the client wants to pay</strong> · {terms.map(t => `“${t}”`).join(", ")}. The brief doesn’t include this, so agree it with your price.</p>}
    {open && <p><strong>Before you quote</strong> · Including “{open.value}” now could commit you to unapproved work. Ask first.</p>}
  </section>;
}
