"use client";

import { useMemo, type ReactNode } from "react";
import { Replay, type Playback } from "./VoiceNote";
import type { Field, ReviewItem } from "@/lib/contracts";
import { evidenceIn } from "@/lib/evidence";
import { FIELD_LABELS } from "@/lib/templates";
import { fieldLabel, itemTitle, speakerText, statusLabel } from "./labels";

const MISSING_HINT: Partial<Record<Field, string>> = {
  deliverable: "What is being built",
  pages: "How many pages",
  feature: "What it should do",
  deadline: "A date",
  contentOwner: "Who provides text and images",
  definitionOfDone: "What counts as finished",
  budget: "An amount",
};

function ItemRow({
  item,
  replay,
  selected,
  onSelect,
}: {
  item: ReviewItem;
  replay: ReactNode;
  selected: boolean;
  onSelect: (id: string) => void;
}) {
  const tone = item.status === "Confirmed" ? "confirmed" : "unclear";
  const who = speakerText(item.speaker);
  return (
    <li className={`item item-${tone}${selected ? " item-selected" : ""}`} id={`item-${item.id}`}>
      <button type="button" className="item-main" onClick={() => onSelect(item.id)} aria-pressed={selected}>
        <span className="item-field">{fieldLabel(item)}</span>
        <span className="item-value">{itemTitle(item)}</span>
        <span className={`chip chip-${tone}`}>{statusLabel(item)}</span>
      </button>
      <p className="item-quote">
        <span className="visually-hidden">Client&apos;s words: </span>“{item.quote}”
        {who ? <span className="item-speaker"> ({who})</span> : null}
      </p>
      {replay}
      {item.history.length > 0 ? (
        <ul className="item-history">
          {item.history.map((h) => (
            <li key={`${h.reason}-${h.sourceStart}`}>
              {h.reason === "superseded" ? "Replaced earlier: " : h.reason === "conflict" ? "Also said: " : "Client replied: "}“
              {h.quote}”
            </li>
          ))}
        </ul>
      ) : null}
      {(tone === "unclear" || selected || item.rulesApplied.length > 0) && <p className="item-why">
        <span className="why-label">Why?</span> {item.reason.replace(/^(Confirmed|Unclear):\s*/, "")}
      </p>}
    </li>
  );
}

export default function ReviewList({
  items,
  playbacks, source,
  missing,
  selected,
  isProject,
  onSelect,
}: {
  items: ReviewItem[];
  playbacks: Playback[]; source: string;
  missing: Field[];
  isProject: boolean;
  selected: string | null;
  onSelect: (id: string) => void;
}) {
  const recordings = useMemo(() => playbacks.map((p) => ({ play: p.play, find: evidenceIn(p, source) })), [playbacks, source]);
  function replayFor(item: ReviewItem) {
    if (!item.quote) return null;
    for (const { play, find } of recordings) {
      const moment = find(item.sourceStart, item.sourceEnd);
      if (moment) return <Replay moment={moment} play={play} />;
    }
    return null;
  }
  const confirmed = items.filter((i) => i.status === "Confirmed");
  const unclear = items.filter((i) => i.status === "Unclear");

  return (
    <div className="review-groups">
      <div className="group group-unclear">
        <h3>
          Unclear <span className="count">{unclear.length}</span>
        </h3>
        <p className="group-note">Tentative, vague, a question, someone else&apos;s opinion, or values that disagree.</p>
        {unclear.length === 0 ? (
          <p className="empty">Nothing unclear.</p>
        ) : (
          <ul className="items">
            {unclear.map((i) => (
              <ItemRow key={i.id} item={i} replay={replayFor(i)} selected={selected === i.id} onSelect={onSelect} />
            ))}
          </ul>
        )}
      </div>

      <div className="group group-missing">
        <h3>
          Missing <span className="count">{missing.length}</span>
        </h3>
        <p className="group-note">Decisions every brief needs that the client hasn&apos;t confirmed.</p>
        {missing.length === 0 ? (
          <p className="empty">{isProject ? "Every required decision is confirmed." : "Not checked, because no project was found."}</p>
        ) : (
          <ul className="missing">
            {missing.map((f) => {
              const unclearHere = unclear.filter((i) => i.field === f);
              return (
                <li key={f}>
                  <span className="missing-field">{FIELD_LABELS[f]}</span>
                  <span className="missing-hint">
                    {unclearHere.length > 0
                      ? `Only unclear wording so far: ${unclearHere.map((i) => `“${i.quote}”`).join(", ")}`
                      : MISSING_HINT[f]}
                  </span>
                </li>
              );
            })}
          </ul>
        )}
      </div>

      <div className="group group-confirmed">
        <h3>
          Confirmed <span className="count">{confirmed.length}</span>
        </h3>
        <p className="group-note">The client&apos;s words commit to these, at the precision they used. Select one to see why.</p>
        {confirmed.length === 0 ? (
          <p className="empty">Nothing is confirmed yet.</p>
        ) : (
          <ul className="items">
            {confirmed.map((i) => (
              <ItemRow key={i.id} item={i} replay={replayFor(i)} selected={selected === i.id} onSelect={onSelect} />
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}
