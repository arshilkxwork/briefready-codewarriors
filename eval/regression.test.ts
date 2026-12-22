import { expect, it } from "vitest";
import { localAnalysis } from "../lib/local";
import { scoreRequest } from "./score";
import type { EvalRequest } from "./types";
import data from "./synthetic.json";

it.each(data.requests as EvalRequest[])("keeps labelled commitments in $id",r=>{
  const result=localAnalysis(r.text,r.clientName);
  const score=scoreRequest(result.items,r.gold);
  expect(score.falseConfirmed).toBe(0);
  expect(score.correctConfirmed).toBe(score.goldConfirmed);
  for (const i of result.items) expect(r.text.slice(i.sourceStart,i.sourceEnd)).toBe(i.quote);
});
