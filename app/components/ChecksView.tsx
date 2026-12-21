"use client";

import type { AnalyzeResponse } from "@/lib/contracts";
import { FIELD_LABELS, formatValue } from "@/lib/templates";

// "Same AI, without BriefReady's checks": the model's own proposals beside the
// checked result, from the same call. No extra AI call is made.
export default function ChecksView({ result }: { result: AnalyzeResponse }) {
  const lowered = result.items.filter((i) => i.status !== i.proposedStatus);
  const revised = result.items.filter(i => i.status === i.proposedStatus && i.rulesApplied.some(r =>
    ["limit","approximate","correction-verified","duplicate-merged"].includes(r)));
  const kept = result.items.filter((i) => i.status === i.proposedStatus && !revised.includes(i));

  return (
    <div className="checks">
      <p className="group-note">
        Compare the original proposals and the checked draft. Code can lower a status or throw a proposal
        away. It never raises one.
      </p>
      <table className="checks-table">
        <thead>
          <tr>
            <th scope="col">Item</th>
            <th scope="col">Proposed</th>
            <th scope="col">After checks</th>
          </tr>
        </thead>
        <tbody>
          {[...lowered, ...revised, ...kept].map((i) => (
            <tr key={i.id} className={i.status !== i.proposedStatus ? "is-lowered" : ""}>
              <td>
                <span className="cell-field">{FIELD_LABELS[i.field]}</span> {i.value}
              </td>
              <td>{i.proposedStatus}</td>
              <td>
                {i.status} · {formatValue(i)}
                <span className="drop-reason">{i.reason}</span>
                {i.status !== i.proposedStatus ? <span className="lowered-tag">lowered</span> : null}
              </td>
            </tr>
          ))}
          {result.dropped.map((d, n) => (
            <tr key={`d${n}`} className="is-dropped">
              <td>
                <span className="cell-field">{FIELD_LABELS[d.field as keyof typeof FIELD_LABELS] ?? d.field}</span> {d.value}
              </td>
              <td>{d.proposedStatus}</td>
              <td>
                Removed <span className="drop-reason">{d.reason}</span>
              </td>
            </tr>
          ))}
          {result.items.length === 0 && result.dropped.length === 0 ? (
            <tr>
              <td colSpan={3}>No proposals.</td>
            </tr>
          ) : null}
        </tbody>
      </table>
      <p className="checks-summary">
        {lowered.length} lowered, {revised.length} revised, {result.dropped.length} removed, {kept.length} unchanged.
      </p>
    </div>
  );
}
