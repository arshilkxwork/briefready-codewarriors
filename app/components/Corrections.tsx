import type { Correction } from "@/lib/evidence";

const SHOWN = 8;

// The words a reviewer changed, so a swapped number or a lost "no" stands out.
export default function Corrections({ list, empty }: { list: Correction[]; empty?: string }) {
  if (!list.length) return empty ? <p className="group-note" role="status">{empty}</p> : null;
  return <div className="corrections" role="status">
    <strong>{list.length} {list.length === 1 ? "correction" : "corrections"}</strong>
    <ul>{list.slice(0, SHOWN).map(({ heard, now }, i) => <li key={i}>
      {heard && now ? <>“{heard}” is now “{now}”</> : now ? <>“{now}” added</> : <>“{heard}” removed</>}</li>)}</ul>
    {list.length > SHOWN && <p>and {list.length - SHOWN} more</p>}
  </div>;
}
