// Replaces the hand-written sample proposals with real model output, so the
// "Try to break it" buttons show what the AI actually proposed. Synthetic
// sample text only. Spaced to stay under 8 calls a minute.
//
//   npm run samples:record

import { writeFileSync } from "node:fs";
import { callModel } from "../lib/model";
import { clientToken, prepare } from "../lib/pipeline";
import { SAMPLES } from "../lib/samples";

async function main() {
  const out: Record<string, { model: string; recordedAt: string; items: unknown[] }> = {};
  let first = true;
  for (const s of SAMPLES) {
    if (s.inputOnly) continue;
    if (!first) await new Promise((r) => setTimeout(r, 7_500));
    first = false;
    const prep = prepare(s.text, s.clientName ?? null);
    const res = await callModel(prep.masked.masked, { isThread: prep.thread.isThread, clientToken: clientToken(prep) });
    if (!res.ok) {
      console.error(`${s.id}: ${res.code} ${res.message}`);
      process.exit(1);
    }
    out[s.id] = { model: res.model, recordedAt: new Date().toISOString(), items: res.output.items };
    console.error(`${s.id}: ${res.output.items.length} proposals`);
  }
  writeFileSync("lib/samples.recorded.json", JSON.stringify(out, null, 2) + "\n");
  console.log("Wrote lib/samples.recorded.json");
}

main();
