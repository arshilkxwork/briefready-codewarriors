import type { ReviewItem } from "./contracts";
import { hinglish } from "./hindi";
import { CURRENCY, currencyIn } from "./currency";
import { TAX_INCLUDED_RE, TAX_ON_TOP_RE } from "./precision";

const MARK = String.raw`${CURRENCY}(?:\s*${CURRENCY})?`;
const PRICE_RE = new RegExp(String.raw`^(?:(${MARK})\s*)?(\d{1,3}(?:,\d{3})+|\d{1,2}(?:,\d{2})+,\d{3}|\d+)(?:\.(\d{1,2}))?\s*(k|thousand|हज[़]?ार|haz+a+r|haja+r|lakhs?|lacs?|l|crores?|cr)?(?:\s*(${MARK}))?(?:\s*\/-)?$`, "iu");
// Work in hundredths. Reject ranges, unsupported units and ambiguous grouping.
export function amount(text: string) {
  const read = hinglish(text).trim();
  const parts = PRICE_RE.exec(read);
  if (!parts) return null;
  const unit = parts[4]?.toLowerCase();
  const scale = !unit ? 1 : /^cr/.test(unit) ? 1e7 : /^l/.test(unit) ? 1e5 : 1e3;
  const cents = (Number(parts[2].replaceAll(",","")) * 100 + Number((parts[3] ?? "").padEnd(2,"0"))) * scale;
  const currency = currencyIn(read);
  if (currency === "mixed") return null;
  return Number.isSafeInteger(cents) && cents > 0 ? {cents,currency} : null;
}

export const budgetLimit = (items: ReviewItem[]) => readBudget(items, ["below","at_most","above","at_least"]);
// "Budget 40k" and "around 40k" name a figure the client never called a limit.
export const statedBudget = (items: ReviewItem[]) => readBudget(items, ["none","approximate"]);

const ABOUT_RE = /^(?:budget\s+(?:is\s+|of\s+)?)?(?:(?:about|around|approx(?:imately|\.)?|roughly|nearly|lagbhag|kareeb|karib)\s+|~\s*)?/i;
// In "30-40k" the client will go up to 40k.
const RANGE_TOP_RE = new RegExp(String.raw`^(?:${CURRENCY}\s*)?\d[\d,.]*\s*[a-z]*\s*(?:[-–—]|\b(?:to|se)\b)\s*(?=\S*\d)`, "iu");

function readBudget(items: ReviewItem[], allowed: ReviewItem["qualifier"][]) {
  const budgets = items.filter(i => i.field === "budget");
  const b = budgets[0];
  if (budgets.length !== 1 || b.status !== "Confirmed" || b.polarity !== "include"
    || !allowed.includes(b.qualifier)) return null;
  // The AI sometimes keeps the limit word in the value ("under 50k"). The
  // qualifier already holds the limit, so read the amount if there is only one.
  const tax = TAX_ON_TOP_RE.exec(b.value)?.[1];
  const value = b.value.replace(TAX_ON_TOP_RE, "").replace(TAX_INCLUDED_RE, "").trim();
  const figures = hinglish(value).match(new RegExp(String.raw`(?:${MARK}\s*)?\d[\d,.]*\s*(?:k|thousand|haz+a+r|haja+r|lakhs?|lacs?|l|crores?|cr)?(?:\s*${MARK})?(?![\p{L}\p{N}])`, "giu")) ?? [];
  // A stated figure has to be the whole value: "40k for design" isn't the full budget.
  const parsed = isStated(b.qualifier) ? amount(value.trim().replace(ABOUT_RE, "").replace(RANGE_TOP_RE, ""))
    : amount(value) ?? (figures.length === 1 ? amount(figures[0]) : null);
  const quoted = currencyIn(b.quote);
  if (!parsed || quoted === "mixed" || (quoted && parsed.currency && quoted !== parsed.currency)) return null;
  return {...parsed, currency: quoted || parsed.currency, edge:b.qualifier, ...(tax && { tax })};
}

const isStated = (edge: ReviewItem["qualifier"]) => edge === "none" || edge === "approximate";
type Limit = Omit<NonNullable<ReturnType<typeof budgetLimit>>, "tax"> & { tax?: string };

export function checkPrice(limit: Limit, text: string): { fits: boolean | null; price: string; message: string; over?: true } {
  const price = amount(text);
  if (!price) return { fits: null, price: "", message: "Enter one positive amount, such as 50000 or 50k." };
  if (limit.currency && price.currency && price.currency !== limit.currency) return { fits: null, price: "", message: WRONG_CURRENCY };
  const d = price.cents - limit.cents;
  const stated = isStated(limit.edge);
  const fits = stated ? d <= 0 : limit.edge === "below" ? d < 0 : limit.edge === "at_most" ? d <= 0 : limit.edge === "above" ? d > 0 : d >= 0;
  const label = (limit.currency || price.currency) + (price.cents/100).toLocaleString("en-IN",{maximumFractionDigits:2});
  if (stated && !fits) return { fits: null, over: true, price: label, message: label + " is above the budget the client gave. They didn’t call it a maximum, so ask first." };
  const strict = !d && !fits ? " The boundary itself is excluded." : "";
  return { fits, price: label, message: label + (fits ? ` fits this ${stated ? "budget" : "limit"}.` : " breaks this limit.") + strict + (!limit.currency && price.currency ? " Confirm the currency with the client." : "") };
}
export const comparePrice = (limit: Limit, text: string) => checkPrice(limit, text).message;

// "8k" as the client will read it, in their own currency if they named one.
export function priceLabel(text: string, currency = ""): string | null {
  const price = amount(text);
  return price && (price.currency || currency) + (price.cents / 100).toLocaleString("en-IN", { maximumFractionDigits: 2 });
}
// Null when the two amounts can't be one total. A plain number is in the client's currency.
export function addPrices(price: string, extra: string, currency = ""): string | null {
  const a = amount(price), b = amount(extra);
  if (!a || !b) return null;
  const named = new Set([currency, a.currency, b.currency].filter(Boolean));
  return named.size > 1 ? null : priceLabel(String((a.cents + b.cents) / 100), [...named][0]);
}

// The currency of the budget the client wrote, even while its amount is still open.
export function clientCurrency(items: Pick<ReviewItem, "field" | "quote" | "value">[]): string {
  const named = new Set(items.filter((i) => i.field === "budget").map((i) => currencyIn(i.quote) || currencyIn(i.value)).filter(Boolean));
  const [only] = named;
  return named.size === 1 && only !== "mixed" ? only : "";
}

const WRONG_CURRENCY = "Use the client’s currency. No conversion is applied.";
// Why an extra price can't go into the change order or the saved total. Null when it can, or when there is none.
export function extraProblem(price: string, text: string, currency = ""): string | null {
  if (!text.trim()) return null;
  const extra = amount(text);
  if (!extra) return "Enter one positive amount, such as 8000 or 8k.";
  if (currency && extra.currency && extra.currency !== currency) return WRONG_CURRENCY;
  return price.trim() && !addPrices(price, text, currency) ? "Your price under “Safe to quote?” can’t be added to this. Check both amounts." : null;
}

// What an extra price for changed work does to the limit the client gave.
export function checkExtra(at: { limit: Limit | null; limitText: string; price: string; extra: string; currency?: string }): { problem: boolean; text: string } {
  if (!at.extra.trim()) return { problem: false, text: "Optional. The client then agrees to the work and its price together." };
  const currency = at.limit?.currency || at.currency;
  const wrong = extraProblem(at.price, at.extra, currency);
  if (wrong) return { problem: true, text: wrong };
  if (!at.limit) return { problem: false, text: "The client gave no single limit to check this against." };
  const kind = isStated(at.limit.edge) ? "budget" : "limit";
  const total = addPrices(at.price, at.extra, currency);
  if (!total) return { problem: false, text: `Enter your price under “Safe to quote?” to check the new total against the client’s ${kind} (${at.limitText}).` };
  const { fits, over } = checkPrice(at.limit, total);
  return fits ? { problem: false, text: `Your new total is ${total}. It fits the client’s ${kind} (${at.limitText}).` }
    : { problem: true, text: `Your new total is ${total}. It ${over ? "is above" : "breaks"} the client’s ${kind} (${at.limitText}). Agree a new one before you start.` };
}

export type Verdict = { level: "stop" | "ask" | "go"; word: string; detail: string };
const count = (n: number, one: string, many = one + "s") => `${n} ${n === 1 ? one : many}`;

const inShort = (words: string) => { const w = words.replace(/[.।\s]+$/, ""); return w.length > 90 ? w.slice(0, 89).trimEnd() + "…" : w; };

// "Safe" needs a price that fits, nothing left for the client to decide and every part of the message in the brief.
export function quoteVerdict(at: { reversal?: string; limit: Limit | null; limitText: string; price: string; unclear: number; proposed: number; missing: number; stale: boolean; missed?: string[]; leftOut?: string[]; openEnded?: string[] }): Verdict {
  if (at.stale) return { level: "ask", word: "Not yet", detail: "The request changed. Check it again first." };
  const checked = at.limit && at.price.trim() ? checkPrice(at.limit, at.price) : null;
  if (checked?.fits === false) return { level: "stop", word: "Blocked", detail: `${checked.price} breaks the client’s limit (${at.limitText})` };
  if (checked?.over) return { level: "ask", word: "Ask first", detail: `${checked.price} is above the client’s budget (${at.limitText})` };
  if (at.reversal) return { level: "ask", word: "Ask first", detail: `“${inShort(at.reversal)}” was requested and then excluded. Confirm the final decision before quoting.` };
  const waiting = [at.unclear && count(at.unclear, "unclear item"), at.proposed && count(at.proposed, "unapproved proposal")].filter(Boolean).join(" and ");
  if (waiting) return { level: "ask", word: "Ask first", detail: `${checked?.fits ? `${checked.price} fits, but ` : ""}${waiting} could change the work` };
  if (at.missed?.length) return { level: "ask", word: "Ask first", detail: `${checked?.fits ? `${checked.price} fits, but ` : ""}the brief doesn’t cover “${inShort(at.missed[0])}”. Ask the client first` };
  if (at.openEnded?.length) return { level: "ask", word: "Ask first", detail: `${checked?.fits ? `${checked.price} fits, but ` : ""}“${at.openEnded[0]}” has no limit. Agree one before you quote` };
  if (at.missing && checked?.fits) return { level: "ask", word: "Ask first", detail: `${checked.price} fits, but ${count(at.missing, "detail is", "details are")} missing` };
  if (checked?.fits && !at.limit?.currency) return { level: "ask", word: "Ask first", detail: "The amount fits numerically. Confirm the client’s currency first." };
  const [first, ...more] = at.leftOut ?? [];
  const leftOut = first && `the brief leaves out “${inShort(first)}”${more.length ? ` and ${more.length} more` : ""}. Check whether that is part of the work`;
  if (checked?.fits && leftOut) return { level: "ask", word: "Check first", detail: `${checked.price} fits, but ${leftOut}` };
  if (checked?.fits) return { level: "go", word: "Safe", detail: `${checked.price} fits (${at.limitText}) and 0 unapproved items` };
  if (checked && amount(at.price)) return { level: "ask", word: "Enter your price", detail: `in the client’s currency (${at.limitText}). No conversion is applied` };
  if (at.limit) return { level: "ask", word: "Enter your price", detail: `to check it against the client’s ${isStated(at.limit.edge) ? "budget" : "limit"} (${at.limitText})` };
  if (at.missing) return { level: "ask", word: "Ask first", detail: `Nothing is unclear, but ${count(at.missing, "detail is", "details are")} missing and there is no price limit to check` };
  if (leftOut) return { level: "ask", word: "Check first", detail: `Nothing is unclear, but ${leftOut}` };
  return { level: "go", word: "Nothing unclear", detail: "0 unapproved items. No single confirmed price limit to check against" };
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
