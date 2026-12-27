// Deliver the random key over an independently known client channel. The
// encrypted fragment carries the regular signed review, including its link ID.
import { readSigned } from "./approval";

const encode = (bytes: Uint8Array) => btoa(String.fromCharCode(...bytes))
  .replaceAll("+", "-").replaceAll("/", "_").replace(/=+$/, "");
const decode = (s: string) => Uint8Array.from(atob(s.replaceAll("-", "+").replaceAll("_", "/")), c => c.charCodeAt(0));

export async function protectReview(path: string) {
  if (!path.startsWith("/review#v2=")) throw new Error("A signed review is required.");
  const key = await crypto.subtle.generateKey({name:"AES-GCM", length:128}, true, ["encrypt"]);
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const bytes = new TextEncoder().encode(path.slice("/review".length));
  const encrypted = await crypto.subtle.encrypt({name:"AES-GCM", iv}, key, bytes);
  return {
    path: "/review#private=" + encode(iv) + "." + encode(new Uint8Array(encrypted)),
    code: encode(new Uint8Array(await crypto.subtle.exportKey("raw",key))),
  };
}

export async function unlockReview(fragment: string, code: string) {
  const parts = /^#private=([\w-]{16})\.([\w-]{1,9000})$/.exec(fragment);
  if (!parts || !/^[\w-]{22}$/.test(code.trim())) return null;
  try {
    const raw = decode(code.trim());
    if (encode(raw) !== code.trim()) return null;
    const key = await crypto.subtle.importKey("raw", raw, "AES-GCM", false, ["decrypt"]);
    const clear = await crypto.subtle.decrypt({name:"AES-GCM", iv:decode(parts[1])},key,decode(parts[2]));
    return readSigned(new TextDecoder().decode(clear));
  } catch { return null; }
}
