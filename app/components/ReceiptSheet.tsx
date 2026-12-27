import Link from "next/link";
import { readAnswers, receiptCode, stamp } from "@/lib/approval";

// The same record for the client who answered and for anyone who checks it later.
export default function ReceiptSheet({ reply }: { reply: string }) {
  const { rows, note, name, receipt } = readAnswers(reply);
  if (!receipt) return null;
  return <section className="print-sheet receipt" aria-label="Approval receipt">
    <h2>Approval receipt</h2>
    <dl>
      <div><dt>Answered</dt><dd>{stamp(receipt.at)}</dd></div>
      {name && <div><dt>Name, as typed</dt><dd>{name}</dd></div>}
      <div><dt>Brief version</dt><dd>{receipt.version}</dd></div>
      <div><dt>Link ID</dt><dd>{receipt.id}</dd></div>
    </dl>
    <ol>{rows.map((r, i) => <li key={i}><strong>{r.choice}</strong> · {r.line}</li>)}</ol>
    {note && <p className="receipt-note">{note}</p>}
    <p className="receipt-code">{receiptCode(receipt)}</p>
    <p className="receipt-limits">Shows which items were on the link, the answers given and when. It isn&apos;t an e-signature: BriefReady doesn&apos;t check who answered.
      Either side can check the full reply again at <Link href="/receipt">{window.location.host}/receipt</Link>.</p>
  </section>;
}
