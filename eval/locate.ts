// Adds sourceStart/sourceEnd to every gold item by finding its exact quote in
// the request text. Stops with an error if a quote isn't found exactly once.
//
//   npm run eval:locate -- eval/requests.json

import { readFileSync, writeFileSync } from "node:fs";
import type { EvalFile } from "./types";

function occurrences(text: string, quote: string): number[] {
  const out: number[] = [];
  let i = text.indexOf(quote);
  while (i !== -1) {
    out.push(i);
    i = text.indexOf(quote, i + 1);
  }
  return out;
}

const path = process.argv[2];
if (!path || path === "--help") {
  console.log("Usage: npm run eval:locate -- <file.json>\nUpdates quote offsets in place. Copy eval/requests.example.json to a working file first.");
  process.exit(0);
}
const data = JSON.parse(readFileSync(path, "utf8")) as EvalFile;
const errors: string[] = [];

for (const req of data.requests) {
  req.gold.forEach((g, n) => {
    const hits = occurrences(req.text, g.quote);
    if (hits.length !== 1) {
      errors.push(
        `${req.id} gold #${n + 1} (${g.field}): quote ${JSON.stringify(g.quote)} found ${hits.length} times; it must appear exactly once. Lengthen it or fix the typo.`,
      );
      return;
    }
    g.sourceStart = hits[0];
    g.sourceEnd = hits[0] + g.quote.length;
  });
}

if (errors.length > 0) {
  console.error(errors.join("\n"));
  process.exit(1);
}
writeFileSync(path, JSON.stringify(data, null, 2) + "\n");
console.log(`Located ${data.requests.reduce((n, r) => n + r.gold.length, 0)} quotes in ${data.requests.length} requests.`);
