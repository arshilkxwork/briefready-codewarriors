// Server only. HMAC signatures for review links and approval receipts.
import { createHmac, randomBytes, timingSafeEqual } from "node:crypto";

export const MIN_SECRET = 32;

export function signingSecret(): string | null {
  const secret = process.env.BRIEFREADY_SIGNING_SECRET?.trim() ?? "";
  return secret.length >= MIN_SECRET ? secret : null;
}

export type LinkClaims = { id: string; version: number; hash: string; issued: number; expires: number };
export type ReceiptClaims = { id: string; version: number; hash: string; answers: string; at: number };

// The first line keeps a link's signature from ever being accepted as a receipt's.
const mac = (secret: string, parts: (string | number)[]) => createHmac("sha256", secret).update(parts.join("\n")).digest("hex");

export const newId = () => randomBytes(6).toString("hex");
export const signLink = (secret: string, c: LinkClaims) => mac(secret, ["briefready link 2", c.id, c.version, c.hash, c.issued, c.expires]);
export const signReceipt = (secret: string, c: ReceiptClaims) => mac(secret, ["briefready receipt 1", c.id, c.version, c.hash, c.answers, c.at]);

export function matches(given: string, expected: string): boolean {
  const a = Buffer.from(given);
  const b = Buffer.from(expected);
  return a.length === b.length && timingSafeEqual(a, b);
}
