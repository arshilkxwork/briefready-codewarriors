import type { Field, ReviewItem } from "./contracts";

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
    (f) => !items.some((i) => i.field === f && i.status === "Confirmed" && i.polarity === "include"),
  );
}
