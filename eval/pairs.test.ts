import { expect, it } from "vitest";
import { frozen, localPairs, report } from "./pairs";
import { callGroqOnce, DEFAULT_GROQ_MODEL } from "../lib/model";
import { vi } from "vitest";

it("keeps the 20 paired requests distinct with literal evidence",()=>{
  const cases = frozen();
  expect(new Set(cases.map(r=>r.text)).size).toBe(20);
  expect(new Set(cases.map(r=>r.id)).size).toBe(20);
  for(const r of cases) for (const g of r.gold) expect(r.text).toContain(g.quote);
});
it("reports all three arms on the same rows including a silent baseline",()=>{
  const rows = localPairs().map(row=>({...row,plain:[]}));
  const result = report(rows);
  expect(result).toContain("| plain | 20 | 0 / 0 (N/A) | 100.0% | 0.0% |");
  expect(result).toContain("| F20 |");
  expect(()=>report([])).toThrow();
});
it("does not spend a second request or switch models after a 429",async()=>{
  const send = vi.fn(async()=>new Response(null,{status:429}));
  vi.stubGlobal("fetch",send);
  try {
    const result = await callGroqOnce("stand-in","A website",{},DEFAULT_GROQ_MODEL,20000);
    expect(result).toMatchObject({ok:false,code:"rate_limited"});
    expect(send).toHaveBeenCalledTimes(1);
  } finally { vi.unstubAllGlobals(); }
});
