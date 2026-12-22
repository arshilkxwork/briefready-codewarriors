"use client";

import type { ReviewItem } from "@/lib/contracts";

type Mark = { start: number; end: number; itemId: string; tone: "confirmed" | "unclear" | "history" | "accepted" };

// The original request with every quoted span highlighted. Clicking a
// highlight selects its review item; selecting an item outlines its quote.
export default function SourceText({
  text,
  items,
  gaps,
  selected,
  onSelect,
}: {
  text: string;
  items: ReviewItem[];
  gaps: { start: number; end: number }[];
  selected: string | null;
  onSelect: (id: string) => void;
}) {
  const marks: Mark[] = [];
  for (const it of items) {
    marks.push({
      start: it.sourceStart,
      end: it.sourceEnd,
      itemId: it.id,
      tone: it.status === "Confirmed" ? "confirmed" : "unclear",
    });
    for (const h of it.history) {
      const tone = h.reason === "conflict" ? "unclear" : h.reason === "accepted" ? "accepted" : "history";
      marks.push({ start: h.sourceStart, end: h.sourceEnd, itemId: it.id, tone });
    }
  }

  const cuts = new Set<number>([0, text.length]);
  for (const m of marks) {
    cuts.add(Math.max(0, Math.min(text.length, m.start)));
    cuts.add(Math.max(0, Math.min(text.length, m.end)));
  }
  for (const gap of gaps) { cuts.add(gap.start); cuts.add(gap.end); }
  const points = [...cuts].sort((a, b) => a - b);

  const pieces: React.ReactNode[] = [];
  for (let i = 0; i < points.length - 1; i++) {
    const a = points[i];
    const b = points[i + 1];
    const chunk = text.slice(a, b);
    if (gaps.some(g => g.start <= a && g.end >= b)) {
      pieces.push(<mark key={a} className="scope-gap" title="Compare this phrase with the brief">{chunk}</mark>);
      continue;
    }
    const covering = marks.filter((m) => m.start <= a && m.end >= b);
    if (covering.length === 0) {
      pieces.push(<span key={a}>{chunk}</span>);
      continue;
    }
    // Prefer the selected item's mark, then a main quote over history.
    const mark =
      covering.find((m) => m.itemId === selected) ??
      covering.find((m) => m.tone !== "history" && m.tone !== "accepted") ??
      covering[0];
    const isSelected = mark.itemId === selected;
    pieces.push(
      <mark
        key={a}
        className={`hl hl-${mark.tone}${isSelected ? " hl-selected" : ""}`}
        onClick={() => onSelect(mark.itemId)}
        onKeyDown={(e) => {
          if (e.key === "Enter" || e.key === " ") {
            e.preventDefault();
            onSelect(mark.itemId);
          }
        }}
        role="button"
        tabIndex={0}
        aria-pressed={isSelected}
        data-item={mark.itemId}
      >
        {chunk}
      </mark>,
    );
  }

  return <div className="source-text">{pieces}</div>;
}
