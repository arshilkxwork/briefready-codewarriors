import { stamp, type Failure, type Receipt } from "@/lib/approval";

export type ReceiptState = { kind: "checking" } | { kind: "valid"; receipt: Receipt } | { kind: "changed"; reply: string } | { kind: "unchecked"; reason: Failure };

// What the receipt in a pasted client reply does and doesn't show.
export default function ReceiptResult({ state, onAddAnyway }: { state: ReceiptState; onAddAnyway: (reply: string) => void }) {
  if (state.kind === "checking") return null;
  if (state.kind === "valid") return <section className="receipt-result receipt-ok" role="status">
    <strong>Receipt matches.</strong> Version {state.receipt.version}, answered {stamp(state.receipt.at)}. The items and answers haven&apos;t been changed since.
    Keep the client&apos;s message: the receipt can be checked again from it. It doesn&apos;t prove who answered.
  </section>;
  if (state.kind === "changed") return <section className="receipt-result receipt-bad" role="alert">
    <strong>This reply doesn&apos;t match its receipt, so it wasn&apos;t added.</strong> Something was edited or cut off after the client answered. Ask them to send it again.
    <div className="row-actions"><button type="button" className="btn btn-secondary" onClick={() => onAddAnyway(state.reply)}>Add it without the receipt</button></div>
  </section>;
  return <section className="receipt-result" role="status">
    <strong>Reply added, receipt not checked.</strong> {state.reason === "not_configured" ? "Receipts aren't set up on this server." : state.reason === "rate_limited" ? "Too many checks in the last minute." : "The server couldn't be reached."} Paste the reply again later to check it.
  </section>;
}
