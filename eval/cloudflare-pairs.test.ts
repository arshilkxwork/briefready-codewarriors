import { expect, it, vi } from "vitest";
import { callWorkersAI, WORKERS_AI_MODEL } from "../lib/model";
import { baselinePrompt } from "../lib/prompt";
import { availableBudget, neurons, usageNeurons, requireAllowance, MAX_COMPLETION } from "./cloudflare-budget";

it("uses the published neuron rates and reserves part of the remaining allowance",()=>{
  expect(availableBudget(10000)).toBe(7000);
  expect(neurons(2000,1000)).toBe(64);
  for(const x of [NaN,0,3000,10001,6000.5]) expect(()=>availableBudget(x)).toThrow();
  expect(()=>requireAllowance(7000,6800,201)).toThrow();
  expect(()=>requireAllowance(7000,6800,200)).not.toThrow();
  expect(usageNeurons({prompt_tokens:2000,completion_tokens:1000})).toBe(64);
  for(const x of [undefined,{}, {prompt_tokens:1,completion_tokens:-1}]) expect(()=>usageNeurons(x)).toThrow();
});

it("uses the same masked input and model in both arms, and never retries a failed request",async()=>{
  vi.stubEnv("CLOUDFLARE_ACCOUNT_ID","a".repeat(32));
  vi.stubEnv("CLOUDFLARE_AI_TOKEN","stand-in");
  const success = ()=>Response.json({choices:[{finish_reason:"stop",message:{content:JSON.stringify({items:[]})}}],usage:{prompt_tokens:2000,completion_tokens:1000}});
  const send=vi.fn<typeof fetch>().mockResolvedValueOnce(success()).mockResolvedValueOnce(success()).mockResolvedValueOnce(new Response("",{status:429}));
  vi.stubGlobal("fetch",send);
  try {
    for (const mode of ["briefready","baseline"] as const) {
      const result=await callWorkersAI("Need a website for [PERSON_1]",{mode},Date.now()+20000,MAX_COMPLETION);
      expect(result).toMatchObject({ok:true,model:WORKERS_AI_MODEL});
    }
    const [a,b]=send.mock.calls.map(([,opts])=>JSON.parse(String(opts?.body)));
    expect(a.model).toBe(b.model);
    expect(a.messages[1]).toEqual(b.messages[1]);
    expect(b.messages[0].content).toBe(baselinePrompt());
    expect(a.messages[0].content).not.toBe(b.messages[0].content);
    expect(a.max_tokens).toBe(MAX_COMPLETION);
    expect(a.temperature).toBe(0);
    expect(b.response_format).toEqual(a.response_format);
    expect(await callWorkersAI("Need a website",{},Date.now()+20000)).toBeNull();
    expect(send).toHaveBeenCalledTimes(3);
    expect(JSON.parse(String(send.mock.calls[2][1]?.body)).max_tokens).toBe(8192);
  } finally {vi.unstubAllEnvs();vi.unstubAllGlobals();}
});
