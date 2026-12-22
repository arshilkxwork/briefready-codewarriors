// Synthetic inputs only. One request per arm, model pinned, no automatic retries.
import { setTimeout as pause } from "node:timers/promises";
import { callGroqOnce, DEFAULT_GROQ_MODEL } from "../lib/model";
import { buildAnalysis, prepare } from "../lib/pipeline";
import { frozen, raw, report } from "./pairs";

async function main() {
  const requests = frozen();
  const remaining = Number(process.env.FREE_REQUESTS_REMAINING);
  const budget = requests.length * 2;
  if (!Number.isSafeInteger(remaining) || remaining < budget + 20)
    throw new Error("Need 40 free requests plus a 20-request reserve. Check the current daily and token quotas first.");
  const key = process.env.GROQ_API_KEY?.trim();
  if (!key || process.env.CONFIRM_FREE_QUOTA !== "yes")
    throw new Error("Set the key privately and confirm free quota. No provider requests sent.");
  const rows = [];
  let calls = 0;
  for (const [index,request] of requests.entries()) {
    const prep = prepare(request.text);
    const call = async (mode: "briefready" | "baseline") => {
      if (calls++) await pause(32_000);
      const result = await callGroqOnce(key,prep.masked.masked,{mode},DEFAULT_GROQ_MODEL,20_000);
      console.error(request.id,mode,result.ok ? result.model : result.code);
      if (!result.ok || result.model !== DEFAULT_GROQ_MODEL) throw new Error("Stopped on provider error or model mismatch. No retries.");
      return result;
    };
    // Alternate order to reduce model drift and rate-limit order effects.
    const [first, second] = index % 2 ? [await call("baseline"), await call("briefready")]
      : [await call("briefready"),await call("baseline")];
    const [model,plain] = index % 2 ? [second,first] : [first,second];
    const checked = buildAnalysis(prep,model.output.items,{kind:"live",model:model.model},model.rejected);
    rows.push({request, raw:raw(model.output.items), checked:checked.items, plain:raw(plain.output.items)});
  }
  console.log(new Date().toISOString(), DEFAULT_GROQ_MODEL, calls, "requests");
  console.log(report(rows));
}
main().catch(e=>{ console.error(e.message); process.exitCode=1; });
