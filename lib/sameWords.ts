// The AI often files the client's words under a more general name: "website" for
// "online store", "payment gateway" for "razorpay". That isn't an invented item,
// so it stays, shown in the client's own words.

const PAY = String.raw`razorpay|stripe|paypal|paytm|phonepe|phone pe|gpay|google pay|upi|(?:online|card) payments?`;

// What the AI may call it, and what the client may have written.
const SAME: [RegExp, RegExp][] = [
  [/^(?:e-?commerce |online |business |shopping )?(?:web ?site|site|store|web ?shop)$/i, /\b(?:online|web|e-?commerce|shopify|woocommerce)[ -]?(?:store|shop|site|portal|dukaa?n)\b|\blanding page\b|\bweb ?page\b|\be-?commerce\b/i],
  [/^(?:(?:online )?payment (?:gateway|integration|method|option|system)s?|online payments?|payments?)$/i, new RegExp(String.raw`\b(?:${PAY})\b`, "i")],
  [/^(?:user )?(?:login|log in|sign in|authentication)$/i, /\b(?:log|sign)[ -]?in\b/i],
  [/^(?:registration|sign ?up)$/i, /\b(?:sign[ -]?up|registration|register)\b/i],
  [/^(?:cod|cash on delivery)$/i, /\b(?:cod|cash on delivery)\b/i],
  [/^(?:online )?(?:booking|appointment booking|booking system)$/i, /\b(?:appointments?|reservations?)\b/i],
  [/^(?:mobile |web )?app(?:lication)?$/i, /\b(?:android|ios|iphone|mobile|web) app(?:lication)?\b/i],
];

export function clientWording(value: string, quote: string): string | null {
  const name = value.trim().replace(/^(?:an?|the)\s+/i, "");
  for (const [general, own] of SAME) {
    const hit = general.test(name) ? own.exec(quote) : null;
    if (hit) return hit[0];
  }
  return null;
}
