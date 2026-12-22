import { useEffect, useRef, type ReactNode } from "react";

export default function ReviewStep({ title, children }: { title: string; children: ReactNode }) {
  const ref = useRef<HTMLDetailsElement>(null);
  useEffect(() => {
    const small = window.matchMedia("(max-width: 700px)");
    function reset() {
      if (ref.current) ref.current.open = !small.matches;
    }
    reset();
    small.addEventListener("change",reset);
    return () => small.removeEventListener("change",reset);
  },[]);
  return <details ref={ref} className="step review-step">
    <summary>{title}</summary>
    {children}
  </details>;
}
