import type { Field, ReviewItem } from "./contracts";
import { isServiceTerm } from "./costly";

// The fixed list of decisions every brief needs. Code alone decides what is
// Missing: a field is Missing when no Confirmed item settles it.
export const REQUIRED_FIELDS: Field[] = [
  "deliverable",
  "pages",
  "feature",
  "deadline",
  "contentOwner",
  "definitionOfDone",
  "budget",
];

export function missingFields(items: ReviewItem[], requestType: "project" | "no-clear-deliverable"): Field[] {
  if (requestType === "no-clear-deliverable") return [];
  return REQUIRED_FIELDS.filter(
    // "Hosting included" doesn't say what the site should do.
    (f) => !items.some((i) => i.field === f && i.status === "Confirmed" && i.polarity === "include" && !(f === "feature" && isServiceTerm(i.value))),
  );
}
