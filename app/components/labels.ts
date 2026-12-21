import type { ReviewItem, Speaker } from "@/lib/contracts";
import { FIELD_LABELS, formatValue } from "@/lib/templates";

export function statusLabel(item: ReviewItem): string {
  if (item.status === "Unclear") return "Unclear";
  if (item.polarity === "exclude") return "Confirmed, excluded";
  if (item.qualifier === "approximate") return "Confirmed, approximate";
  if (["at_most", "below"].includes(item.qualifier)) return "Confirmed, upper limit";
  if (["at_least", "above"].includes(item.qualifier)) return "Confirmed, lower limit";
  return "Confirmed";
}

export function itemTitle(item: ReviewItem): string {
  if (item.qualifier === "conflict") {
    const others = item.history.filter((h) => h.reason === "conflict").map((h) => h.value);
    const all = [...new Set([...others, item.value])];
    const pages = item.field === "pages" && all.every((x) => /^\d+$/.test(x));
    return pages ? `${all.join(" or ")} pages` : all.join(" or ");
  }
  const v = formatValue(item);
  if (item.polarity === "exclude") return /^(?:no|not|without)\b/i.test(v) ? v.charAt(0).toUpperCase() + v.slice(1) : `No ${v}`;
  return v;
}

export function fieldLabel(item: ReviewItem): string {
  return FIELD_LABELS[item.field];
}

export function speakerText(speaker: Speaker): string | null {
  switch (speaker) {
    case "builder":
      return "suggested by the builder";
    case "other":
      return "said by someone other than the client";
    case "unknown":
      return "speaker unknown";
    default:
      return null;
  }
}
