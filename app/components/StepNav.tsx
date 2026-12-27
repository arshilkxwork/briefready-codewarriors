"use client";

export type StepLink = { id: string; label: string; count?: number };

// Opens the step if it's folded, then goes to it, or to one box in it. Links still work without the script.
export function openStep(id: string, box?: string) {
  const step = document.getElementById(id);
  if (!step) return;
  if (step instanceof HTMLDetailsElement) step.open = true;
  const target = (box && document.getElementById(box)) || step;
  target.scrollIntoView({ behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth", block: box ? "center" : "start" });
  (box ? target : step.querySelector("summary") ?? step).focus({ preventScroll: true });
}

export default function StepNav({ steps }: { steps: StepLink[] }) {
  return <nav className="step-nav" aria-label="Steps">
    <ul>{steps.map(s => <li key={s.id}><a href={`#${s.id}`} onClick={e => { e.preventDefault(); openStep(s.id); }}>
      {s.label}{s.count ? <span className="pill-count"> {s.count}</span> : null}</a></li>)}</ul>
  </nav>;
}
