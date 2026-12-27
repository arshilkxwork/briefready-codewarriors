import { useEffect, useRef } from "react";
import { readAnswers, stamp, type Failure, type Receipt } from "@/lib/approval";

export type ReceiptState = { kind: "checking" } | { kind: "repeat" } | { kind: "transcript" }
  | { kind: "valid"; record: string; protectedLink: boolean; before: string }
  | { kind: "older"; version: number; now: number }
  | { kind: "unknown"; reply: string; receipt: Receipt }
  | { kind: "changed"; reply: string } | { kind: "unchecked"; reason: Failure; reply: string };

const WHY: Partial<Record<Failure, string>> = {
  not_configured: "Receipts aren't set up on this server.",
  rate_limited: "Too many checks in the last minute.",
};
function answered(reply: string) {
  const { receipt, name } = readAnswers(reply);
  return receipt && `Version ${receipt.version}, answered ${stamp(receipt.at)}${name && ` by “${name}” (name as typed)`}.`;
}

type Props = { state: ReceiptState; onAddSigned: (reply: string, receipt: Receipt) => void; onAddAnyway: (reply: string) => void };

// What the receipt in a pasted client reply does and doesn't show.
export default function ReceiptResult(props: Props) {
  const { state } = props;
  const box = useRef<HTMLDivElement>(null);
  // The button can be at the bottom edge of a phone screen.
  useEffect(() => { if (state.kind !== "valid") box.current?.scrollIntoView({ block: "nearest" }); }, [state]);
  return <div ref={box}><Message {...props} /></div>;
}

function Message({ state, onAddSigned, onAddAnyway }: Props) {
  const without = (reply: string) => <div className="row-actions"><button type="button" className="btn btn-secondary" onClick={() => onAddAnyway(reply)}>Add it without the receipt</button></div>;
  if (state.kind === "checking") return null;
  if (state.kind === "repeat") return <p role="status" className="receipt-result">You already added this reply, so nothing was added twice.</p>;
  if (state.kind === "transcript") return <p role="alert" className="receipt-result">
    <strong>This is a corrected voice note, so it should replace the old words.</strong> Nothing was added. Select “Correct the transcript” beside the recording and paste it there. If the recording is gone, paste it over the old words in the request.</p>;
  if (state.kind === "older") return <p role="alert" className="receipt-result receipt-bad">
    <strong>This reply is for version {state.version}, and the brief is now version {state.now}.</strong> Nothing was added. Send the client a new link, or use Changes for what they asked since.</p>;
  if (state.kind === "unknown") return <section className="receipt-result" role="alert">
    <strong>The receipt is real, but this tab didn&apos;t make its link.</strong> {answered(state.reply)} That happens if you closed the tab in between, or if the reply is for another project. Nothing was added yet.
    <div className="row-actions"><button type="button" className="btn btn-secondary" onClick={() => onAddSigned(state.reply, state.receipt)}>It&apos;s for this project, add it</button></div>
  </section>;
  if (state.kind === "valid") return <section className="receipt-result receipt-ok" role="status">
    <strong>Receipt matches.</strong> {answered(state.record)} The items and answers haven&apos;t been changed since.
    {state.protectedLink && <strong> The recipient used the separate code for this link.</strong>} It&apos;s kept with your brief under “Share and approve”. It doesn&apos;t prove who answered.
    {state.before && <p className="receipt-before"><strong>Not added:</strong> this text was above the review, so the receipt doesn&apos;t cover it: “{state.before.length > 300 ? state.before.slice(0, 300) + "…" : state.before}”. If it matters, ask the client to confirm it, then add it as a separate reply.</p>}
  </section>;
  if (state.kind === "changed") return <section className="receipt-result receipt-bad" role="alert">
    <strong>This reply doesn&apos;t match its receipt, so it wasn&apos;t added.</strong> Something was edited or cut off after the client answered. Ask them to send it again.
    {without(state.reply)}
  </section>;
  return <section className="receipt-result" role="status">
    <strong>Receipt not checked. Reply kept out of the brief.</strong> {WHY[state.reason] ?? "The server couldn't be reached."} Try again in a minute.
    {without(state.reply)}
  </section>;
}
