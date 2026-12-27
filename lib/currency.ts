// Explicit currencies only; an unqualified number is not silently INR. Any currency can be
// read, but nothing is converted, and "CAD $500" is never treated as US dollars.
import { hinglish } from "./hindi";

const DOLLARS = "CAD|AUD|SGD|NZD|HKD|TWD";
const RUPEES = "PKR|NPR|LKR";
const CODES = `${DOLLARS}|${RUPEES}|AED|SAR|QAR|OMR|KWD|BHD|JPY|CNY|RMB|CHF|SEK|NOK|DKK|ZAR|NGN|KES|GHS|BDT|MYR|THB|IDR|VND|KRW|BRL|MXN|PLN|ILS|EGP|RUB`;
const PLACES: Record<string, string> = {
  canadian: "CAD", australian: "AUD", singapore: "SGD", "new zealand": "NZD", "hong kong": "HKD",
  pakistani: "PKR", nepali: "NPR", nepalese: "NPR", "sri lankan": "LKR",
};
const SIGNS: Record<string, string> = { c: "CAD", ca: "CAD", can: "CAD", a: "AUD", au: "AUD", s: "SGD", sg: "SGD", nz: "NZD", hk: "HKD", r: "BRL", us: "$" };
const WORDS: Record<string, string> = { dirham: "AED", riyal: "SAR", yen: "JPY", "¥": "JPY", yuan: "CNY", franc: "CHF", rand: "ZAR", naira: "NGN", taka: "BDT", ringgit: "MYR", baht: "THB", ruble: "RUB" };

const PLACE = String.raw`(?:${Object.keys(PLACES).join("|")}|US)`;
// "C$500", "CAD 500", "500 CAD" and "500 Canadian dollars". A code only counts beside an amount.
const SCALE = String.raw`(?:k|thousand|haz+a+r|lakhs?|lacs?|million|crores?|cr)`;
const FOREIGN = String.raw`(?:(?<![\p{L}])(?:CAN?|C|AU?|SG?|NZ|HK|US|R)\$|\b(?:${CODES})(?=\s{0,9}(?:[$₹]|rs\.?\s?)?\s{0,9}\d)|(?<=\d\s{0,9}(?:${SCALE}\s{0,9})?)(?:${CODES})\b|\b${PLACE}\s+(?:dollars?|rupees?)\b|(?<=\d\s{0,9}(?:${SCALE}\s{0,9})?)(?:canadian|australian)\b|¥|(?<=\d\s{0,9}(?:${SCALE}\s{0,9})?)(?:dirhams?|riyals?|yen|yuan|francs?|rand|naira|taka|ringgit|baht|rubles?)\b)`;
export const CURRENCY = String.raw`(?:${FOREIGN}|₹|[$€£]|(?:(?<!\p{L})|(?<=\d\s{0,9}(?:${SCALE}|l)))(?:(?:INR|USD|EUR|GBP|rupees?|dollars?|euros?|pounds?)(?!\p{L})|Rs(?!\p{L})\.?))`;

function nameOf(raw: string): string {
  const word = raw.toLowerCase().replace(/\s+/g, " ").trim();
  if (/^(?:₹|inr|rs\.?|rupees?)$/.test(word)) return "₹";
  if (/^(?:\$|usd|dollars?|us dollars?)$/.test(word)) return "$";
  if (/^(?:€|eur|euros?)$/.test(word)) return "€";
  if (/^(?:£|gbp|pounds?)$/.test(word)) return "£";
  const sign = /^([a-z]+)\$$/.exec(word);
  const code = sign ? SIGNS[sign[1]] : PLACES[word.replace(/ (?:dollar|rupee)s?$/, "")] ?? WORDS[word] ?? WORDS[word.replace(/s$/, "")] ?? word.toUpperCase();
  return code === "$" ? code : `${code} `;
}
const oneOf = (codes: string, name: string) => codes.split("|").includes(name.trim());

// "" for none, "mixed" for more than one, "₹", or a code with its space: "CAD ".
export function currencyIn(text: string): string {
  const read = hinglish(text);
  const found = [...read.matchAll(new RegExp(CURRENCY, "giu"))].map(([raw]) => ({ raw, name: nameOf(raw) }));
  // The "$" in "CAD $500" and the "Rs" in "PKR Rs 500" belong to the code beside them.
  const names = found.filter(({ raw, name }) => !(name === "$" && /^(?:\$|dollars?)$/i.test(raw) && found.some((f) => oneOf(DOLLARS, f.name)))
    && !(name === "₹" && /^(?:rs\.?|rupees?)$/i.test(raw) && found.some((f) => oneOf(RUPEES, f.name)))).map((f) => f.name);
  const distinct = [...new Set(names)];
  return distinct.length > 1 ? "mixed" : distinct[0] ?? "";
}

const AMOUNT = String.raw`\d[\d,.]*\s*${SCALE}?`;
const CODE_BEFORE_RE = new RegExp(String.raw`(?:(?<![\p{L}])(?:CAN?|C|AU?|SG?|NZ|HK|US|R)|\b(?:${CODES})\s*)$`, "iu");
const CODE_AFTER_RE = new RegExp(String.raw`^\s*(?:${CODES}|(?:canadian|australian|singapore|pakistani|nepali|sri\s+lankan)(?:\s+(?:dollars?|rupees?))?|dirhams?|riyals?|yen|yuan|francs?|naira|taka|ringgit|baht)(?!\p{L})`, "iu");

// A quote of "$500" can leave out the code beside it: "CAD $500", "C$500", "$500 CAD".
export function codeBeside(text: string, start: number, end: number): { before: string; after: string } {
  const quote = text.slice(start, end);
  const before = /^\s*(?:[$₹]|rs\.?|\d)/i.test(quote) ? CODE_BEFORE_RE.exec(text.slice(Math.max(0, start - 12), start))?.[0] ?? "" : "";
  const after = new RegExp(String.raw`${AMOUNT}(?:\s*(?:dollars?|rupees?))?$`, "i").test(quote) ? CODE_AFTER_RE.exec(text.slice(end, end + 30))?.[0] ?? "" : "";
  // "Plan A 500" isn't Australian dollars: a single letter needs the "$".
  return { before: /^[a-z]{1,3}$/i.test(before) && !new RegExp(`^(?:${CODES})$`, "i").test(before) && !quote.startsWith("$") ? "" : before, after };
}
// "R$" and other foreign signs, for reading a typed price.
export const isForeign = (currency: string) => /^[A-Z]{3} $/.test(currency);
export const CURRENCY_CODES = CODES;
