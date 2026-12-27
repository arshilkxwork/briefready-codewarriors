import { useLayoutEffect, useRef, useState, type ReactNode } from "react";

export default function ReviewStep({ id, title, startOpen = false, children }: { id: string; title: string; startOpen?: boolean; children: ReactNode }) {
  const ref = useRef<HTMLDetailsElement>(null);
  // Later edits mustn't fold a step someone is working in.
  const [open] = useState(startOpen);
  useLayoutEffect(() => {
    const small = window.matchMedia("(max-width: 700px)");
    function reset() {
      if (ref.current) ref.current.open = open && !small.matches;
    }
    reset();
    small.addEventListener("change",reset);
    return () => small.removeEventListener("change",reset);
  },[open]);
  return <details ref={ref} id={id} className="step review-step">
    <summary>{title}</summary>
    {children}
  </details>;
}
