import type { ReviewItem } from "@/lib/contracts";
import { FIELD_LABELS, formatValue, TBC, type EditableBrief, type EditableChecklist } from "@/lib/templates";

// Only printed: the page itself is hidden on paper and this takes its place.
export default function PrintBrief({ brief, checklist, items, original, approvals }: { brief: EditableBrief; checklist: EditableChecklist; items: ReviewItem[]; original: string; approvals: string[] }) {
  const lines = checklist.filter((c) => c.text.trim());
  const unclear = items.filter((i) => i.status === "Unclear");
  return <article className="print-sheet print-only" aria-hidden="true">
    <h1>Project brief (draft)</h1>
    <table><tbody>{brief.map((s) => <tr key={s.key}><th scope="row">{s.label}</th><td>{s.value.trim() || TBC}{s.edited && <em> (Proposed)</em>}</td></tr>)}</tbody></table>
    <h2>Deliverables checklist</h2>
    <ul className="print-checks">{lines.length ? lines.map((c) => <li key={c.id}>{c.text.trim()}{c.edited && <em> (Proposed)</em>}</li>) : <li>{TBC}</li>}</ul>
    {unclear.length > 0 && <><h2>Still unclear, not agreed</h2>
      <ul>{unclear.map((i) => <li key={i.id}>{FIELD_LABELS[i.field]} · {formatValue(i)}</li>)}</ul></>}
    <h2>Original request</h2>
    <p className="print-original">{original.trim()}</p>
    {approvals.length > 0 && <><h2>Client approvals</h2>
      <p>To check one, paste it at {window.location.origin}/receipt</p>
      {approvals.map((a) => <p key={a} className="print-original">{a}</p>)}</>}
    <p className="print-foot">Made with BriefReady. “Proposed” lines still need the client&apos;s approval.</p>
  </article>;
}
