import { useLayoutEffect, useRef, useState, type ReactNode } from "react";

export default function ReviewStep({ id, title, startOpen = false, children }: { id: string; title: string; startOpen?: boolean; children: ReactNode }) {
  const ref = useRef<HTMLDetailsElement>(null);
  // Later edits, or turning a phone sideways, mustn't fold a step someone is working in.
  const [open] = useState(startOpen);
  useLayoutEffect(() => {
    if (ref.current) ref.current.open = open && !window.matchMedia("(max-width: 700px)").matches;
  }, [open]);
  return <details ref={ref} id={id} className="step review-step">
    <summary>{title}</summary>
    {children}
  </details>;
}
