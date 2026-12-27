// Explicit currencies only; an unqualified number is not silently INR.
import { hinglish } from "./hindi";
export const CURRENCY = String.raw`(?:₹|[$€£]|\b(?:INR|USD|EUR|GBP|Rs\.?|rupees?|dollars?|euros?|pounds?)\b)`;
export function currencyIn(text: string): string {
  const names = [...hinglish(text).matchAll(new RegExp(CURRENCY, "gi"))].map(([raw]) => {
    const word = raw.toLowerCase();
    if (/^(?:₹|inr|rs\.?|rupees?)$/.test(word)) return "₹";
    if (/^(?:\$|usd|dollars?)$/.test(word)) return "$";
    if (/^(?:€|eur|euros?)$/.test(word)) return "€";
    return "£";
  });
  const distinct = [...new Set(names)];
  return distinct.length > 1 ? "mixed" : distinct[0] ?? "";
}
