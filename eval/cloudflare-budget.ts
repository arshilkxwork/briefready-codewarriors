// Rates checked 23 Dec 2026 against Cloudflare's Workers AI pricing page.
// These estimates cannot observe other account activity or provider overhead.
export const DAILY_FREE_NEURONS = 10_000;
export const INPUT_PER_MILLION = 18_182;
export const OUTPUT_PER_MILLION = 27_273;
export const MAX_COMPLETION = 3072;
export const RESERVED_NEURONS = 3000; // estimated demo allowance, not a guaranteed call count

export function neurons(input: number, output: number) {
  return Math.ceil((input * INPUT_PER_MILLION + output * OUTPUT_PER_MILLION) / 1e6);
}

export function availableBudget(remaining: number) {
  if (!Number.isSafeInteger(remaining) || remaining > DAILY_FREE_NEURONS || remaining <= RESERVED_NEURONS)
    throw new Error("Enter actual remaining free neurons (3001–10000). Keep 3000 for the demo.");
  return remaining - RESERVED_NEURONS;
}

export function usageNeurons(usage: unknown) {
  if (!usage || typeof usage !== "object") throw new Error("No token usage returned; stopping.");
  const {prompt_tokens,completion_tokens} = usage as Record<string,unknown>;
  if (typeof prompt_tokens !== "number" || !Number.isSafeInteger(prompt_tokens) || prompt_tokens <= 0 ||
      typeof completion_tokens !== "number" || !Number.isSafeInteger(completion_tokens) || completion_tokens < 0)
    throw new Error("Invalid token usage returned; stopping.");
  return neurons(prompt_tokens,completion_tokens);
}

export function requireAllowance(spendable: number, spent: number, nextEstimate: number) {
  if (spent + nextEstimate > spendable) throw new Error("Stopped before the next call to preserve the demo allowance.");
}
