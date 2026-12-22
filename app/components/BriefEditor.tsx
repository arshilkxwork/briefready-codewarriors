"use client";

import { useRef } from "react";
import { TBC, type EditableBrief, type EditableChecklist } from "@/lib/templates";

export default function BriefEditor({
  brief,
  original,
  checklist,
  onBriefChange,
  onBriefReset,
  onChecklistChange,
}: {
  brief: EditableBrief;
  original: EditableBrief;
  checklist: EditableChecklist;
  onBriefChange: (key: string, value: string) => void;
  onBriefReset: (key: string) => void;
  onChecklistChange: (next: EditableChecklist) => void;
}) {
  // A newly added checklist line gets the cursor, so typing goes into it.
  const pendingFocus = useRef<string | null>(null);

  return (
    <div className="brief-editor">
      <div className="brief-fields">
        {brief.map((s) => {
          const tbc = !s.edited && s.value === TBC;
          const generated = original.find((o) => o.key === s.key)?.value ?? TBC;
          return (
            <div className={`brief-row${s.edited ? " is-edited" : ""}${tbc ? " is-tbc" : ""}`} key={s.key}>
              <label htmlFor={`brief-${s.key}`}>{s.label}</label>
              <div className="brief-input-wrap">
                <input
                  id={`brief-${s.key}`}
                  value={s.value}
                  onChange={(e) => onBriefChange(s.key, e.target.value)}
                  onFocus={(e) => {
                    if (e.target.value === TBC) e.target.select();
                  }}
                />
                {s.edited ? (
                  <span className="edited">
                    Edited by you
                    <button type="button" className="link-btn" onClick={() => onBriefReset(s.key)}>
                      Undo (was “{generated}”)
                    </button>
                  </span>
                ) : null}
              </div>
            </div>
          );
        })}
      </div>

      <div className="checklist">
        <h3>Deliverables checklist</h3>
        <p className="group-note">Built from Confirmed items only. Lines you add or change are copied as Proposed.</p>
        {checklist.length === 0 ? <p className="empty">{TBC}</p> : null}
        <ul>
          {checklist.map((c, n) => (
            <li key={c.id} className={c.edited ? "is-edited" : ""}>
              <span className="box" aria-hidden="true" />
              <label className="visually-hidden" htmlFor={`check-${c.id}`}>
                Checklist line {n + 1}
              </label>
              <input
                id={`check-${c.id}`}
                ref={(el) => {
                  if (el && pendingFocus.current === c.id) {
                    pendingFocus.current = null;
                    el.focus();
                  }
                }}
                placeholder="Describe a deliverable"
                value={c.text}
                onChange={(e) =>
                  onChecklistChange(checklist.map((x) => (x.id === c.id ? { ...x, text: e.target.value, edited: true } : x)))
                }
              />
              {c.edited ? <span className="edited">Edited by you</span> : null}
              <button
                type="button"
                className="link-btn"
                aria-label={`Remove “${c.text}”`}
                onClick={(e) => {
                  // The button goes away with its line, so keep the keyboard nearby.
                  e.currentTarget.closest(".checklist")?.querySelector<HTMLButtonElement>(".add-line")?.focus();
                  onChecklistChange(checklist.filter((x) => x.id !== c.id));
                }}
              >
                Remove
              </button>
            </li>
          ))}
        </ul>
        <button
          type="button"
          className="add-line btn btn-quiet"
          onClick={() => {
            const id = `custom-${crypto.randomUUID()}`;
            pendingFocus.current = id;
            onChecklistChange([...checklist, { id, text: "", edited: true }]);
          }}
        >
          Add a line
        </button>
      </div>
    </div>
  );
}
