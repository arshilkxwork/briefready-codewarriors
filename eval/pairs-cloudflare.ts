// Live synthetic comparison, directly against the same Workers AI model in both arms.
import { setTimeout as pause } from "node:timers/promises";
import { callWorkersAI, WORKERS_AI_MODEL } from "../lib/model";
import { baselinePrompt, briefReadyPrompt, userMessage } from "../lib/prompt";
import { MODEL_OUTPUT_JSON_SCHEMA } from "../lib/schema";
import { buildAnalysis, prepare } from "../lib/pipeline";
import { frozen, raw, report } from "./pairs";
import { availableBudget, neurons, usageNeurons, requireAllowance, MAX_COMPLETION, RESERVED_NEURONS } from "./cloudflare-budget";

function estimate(text:string, mode:"briefready"|"baseline") {
  // A conservative UTF-8 byte proxy for input tokens, plus template overhead.
  const prompt = mode === "baseline" ? baselinePrompt() : briefReadyPrompt({isThread:false,clientToken:null});
  const bytes = Buffer.byteLength(prompt + userMessage(text) + JSON.stringify(MODEL_OUTPUT_JSON_SCHEMA));
  return neurons(bytes + 1024, MAX_COMPLETION);
}

async function main() {
  const requests = frozen();
  if (process.argv.includes("--dry-run")) {
    const input = requests.map(r=>prepare(r.text).masked.masked);
    console.log(WORKERS_AI_MODEL, requests.length * 2, "calls, no retries");
    console.log("Conservative preflight estimate for all calls:",input.reduce((n,t)=>n+estimate(t,"briefready")+estimate(t,"baseline"),0),"neurons");
    console.log("Reserve:",RESERVED_NEURONS,"neurons; no calls sent.");
    return;
  }
  const spendable = availableBudget(Number(process.env.CLOUDFLARE_FREE_NEURONS_REMAINING));
  if (process.env.CONFIRM_FREE_QUOTA !== "yes" || !/^[a-f0-9]{32}$/i.test(process.env.CLOUDFLARE_ACCOUNT_ID?.trim() ?? "") ||
      !process.env.CLOUDFLARE_AI_TOKEN?.trim()) throw new Error("Confirm Workers Free allowance and configure both Cloudflare secrets privately. No calls sent.");
  const rows = [];
  let calls = 0, spent = 0;
  for (const [index,request] of requests.entries()) {
    const prep = prepare(request.text);
    const call = async (mode: "briefready"|"baseline") => {
      requireAllowance(spendable,spent,estimate(prep.masked.masked,mode));
      if (calls++) await pause(32_000);
      const result = await callWorkersAI(prep.masked.masked,{mode},Date.now()+20_000,MAX_COMPLETION);
      if (!result?.ok || result.model !== WORKERS_AI_MODEL) throw new Error("Cloudflare failed or returned an unusable result; stopping without retries.");
      spent += usageNeurons(result.usage);
      console.error(request.id,mode,result.model,"estimated cumulative neurons:",spent);
      requireAllowance(spendable,spent,0);
      return result;
    };
    const [first, second] = index % 2 ? [await call("baseline"),await call("briefready")] : [await call("briefready"),await call("baseline")];
    const [model,plain] = index % 2 ? [second,first] : [first,second];
    const checked = buildAnalysis(prep,model.output.items,{kind:"live",model:model.model},model.rejected);
    rows.push({request,raw:raw(model.output.items),checked:checked.items,plain:raw(plain.output.items)});
  }
  console.log(new Date().toISOString(),WORKERS_AI_MODEL,calls,"requests",spent,"estimated neurons");
  console.log(report(rows));
}
main().catch(e=>{console.error(e.message);process.exitCode=1;});
