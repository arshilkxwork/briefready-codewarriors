import type { ReviewItem } from "./contracts";

// Work in hundredths. Reject ranges, unsupported units and ambiguous grouping.
export function amount(text: string) {
  const parts = /^(?:(₹|inr|rs\.?|[$€£])\s*)?(\d{1,3}(?:,\d{3})+|\d{1,2}(?:,\d{2})+,\d{3}|\d+)(?:\.(\d{1,2}))?\s*(k|thousand|हज[़]?ार|haz+a+r|haja+r|lakhs?|lacs?|l|crores?|cr)?(?:\s*\/-)?$/i.exec(text.trim());
  if (!parts) return null;
  const unit = parts[4]?.toLowerCase();
  const scale = !unit ? 1 : /^cr/.test(unit) ? 1e7 : /^l/.test(unit) ? 1e5 : 1e3;
  const cents = (Number(parts[2].replaceAll(",","")) * 100 + Number((parts[3] ?? "").padEnd(2,"0"))) * scale;
  const currency = parts[1]?.replace(/^(inr|rs\.?)$/i,"₹") ?? "";
  return Number.isSafeInteger(cents) && cents > 0 ? {cents,currency} : null;
}

export function budgetLimit(items: ReviewItem[]) {
  const budgets = items.filter(i => i.field === "budget");
  const b = budgets[0];
  if (budgets.length !== 1 || b.status !== "Confirmed" || b.polarity !== "include"
    || !["below","at_most","above","at_least"].includes(b.qualifier)) return null;
  // The AI sometimes keeps the limit word in the value ("under 50k"). The
  // qualifier already holds the limit, so read the amount if there is only one.
  const figures = b.value.match(/(?:(?:₹|inr|rs\.?|[$€£])\s*)?\d[\d,.]*\s*(?:k|thousand|हज[़]?ार|haz+a+r|haja+r|lakhs?|lacs?|l|crores?|cr)?(?![\p{L}\p{N}])/giu) ?? [];
  const parsed = amount(b.value) ?? (figures.length === 1 ? amount(figures[0]) : null);
  return parsed && {...parsed, edge:b.qualifier};
}

export function comparePrice(limit: NonNullable<ReturnType<typeof budgetLimit>>, text:string) {
  const price = amount(text);
  if (!price) return "Enter one positive amount, such as 50000 or 50k.";
  if (limit.currency && price.currency && price.currency !== limit.currency) return "Use the client’s currency. No conversion is applied.";
  const d = price.cents - limit.cents;
  const fits = limit.edge === "below" ? d < 0 : limit.edge === "at_most" ? d <= 0 : limit.edge === "above" ? d > 0 : d >= 0;
  const label = (limit.currency || price.currency) + (price.cents/100).toLocaleString("en-IN",{maximumFractionDigits:2});
  const strict = !d && !fits ? " The boundary itself is excluded." : "";
  return label + (fits ? " fits this limit." : " breaks this limit.") + strict + (!limit.currency && price.currency ? " Confirm the currency with the client." : "");
}

// For the plain-prompt comparison: a value the client never wrote, such as
// "$50,000" for "50k" or "Web" as a platform.
export function notInMessage(value: string, message: string): boolean {
  const text = message.toLowerCase();
  if ([...value].some((c) => "₹$€£".includes(c) && !text.includes(c))) return true;
  const words = (s: string) => s.toLowerCase().match(/\p{L}[\p{L}\p{M}]{2,}|\d[\d,.]*\d|\d/gu) ?? [];
  const known = new Set(words(text));
  const own = words(value);
  return own.length > 0 && !own.some((w) => known.has(w));
}
