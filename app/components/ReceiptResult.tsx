import { useEffect, useRef } from "react";
import { stamp, type Failure, type Receipt } from "@/lib/approval";

export type ReceiptState = { kind: "checking" } | { kind: "different" } | { kind: "repeat" } | { kind: "valid"; receipt: Receipt; protectedLink:boolean; before: string } | { kind: "changed"; reply: string } | { kind: "unchecked"; reason: Failure };

// What the receipt in a pasted client reply does and doesn't show.
export default function ReceiptResult({ state, onAddAnyway }: { state: ReceiptState; onAddAnyway: (reply: string) => void }) {
  const box = useRef<HTMLDivElement>(null);
  // The button can be at the bottom edge of a phone screen.
  useEffect(() => { if (state.kind !== "valid") box.current?.scrollIntoView({ block: "nearest" }); }, [state]);
  return <div ref={box}><Message state={state} onAddAnyway={onAddAnyway} /></div>;
}

function Message({ state, onAddAnyway }: { state: ReceiptState; onAddAnyway: (reply: string) => void }) {
  if (state.kind === "checking") return null;
  if (state.kind === "repeat") return <p role="status" className="receipt-result">You already added this reply, so nothing was added twice.</p>;
  if (state.kind === "different") return <p role="alert" className="receipt-result receipt-bad">Valid receipt for another link or version. Nothing was added. Use the latest link from this tab.</p>;
  if (state.kind === "valid") return <section className="receipt-result receipt-ok" role="status">
    <strong>Receipt matches.</strong> Version {state.receipt.version}, answered {stamp(state.receipt.at)}. The items and answers haven&apos;t been changed since.
    {state.protectedLink && <strong> The recipient used the separate code for this link.</strong>} Keep the client&apos;s message: the receipt can be checked again from it. It doesn&apos;t prove who answered.
    {state.before && <p className="receipt-before"><strong>Not added:</strong> this text was above the review, so the receipt doesn&apos;t cover it: “{state.before.length > 300 ? state.before.slice(0, 300) + "…" : state.before}”. If it matters, ask the client to confirm it, then add it as a separate reply.</p>}
  </section>;
  if (state.kind === "changed") return <section className="receipt-result receipt-bad" role="alert">
    <strong>This reply doesn&apos;t match its receipt, so it wasn&apos;t added.</strong> Something was edited or cut off after the client answered. Ask them to send it again.
    <div className="row-actions"><button type="button" className="btn btn-secondary" onClick={() => onAddAnyway(state.reply)}>Add it without the receipt</button></div>
  </section>;
  return <section className="receipt-result" role="status">
    <strong>Receipt not checked. Reply kept out of the brief.</strong> {state.reason === "not_configured" ? "Receipts aren't set up on this server." : state.reason === "rate_limited" ? "Too many checks in the last minute." : "The server couldn't be reached."} Try again later.
  </section>;
}
