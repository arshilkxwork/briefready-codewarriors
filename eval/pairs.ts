// The labels never enter the extractor. Freeze them before running the scorer.
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { localProposals } from "../lib/local";
import { buildAnalysis, prepare } from "../lib/pipeline";
import { add, emptyScore, formatRow, scoreRequest, TABLE_HEADER } from "./score";
import type { EvalFile, Prediction } from "./types";
import type { Proposal } from "../lib/schema";

export function frozen() {
  const input = readFileSync(new URL("./frozen.json",import.meta.url));
  if (createHash("sha256").update(input).digest("hex") !== "f9641933cb0c320a019606cbc315397e4c9a419dc4b478a83b7ec3910ee77f2c")
    throw new Error("The frozen inputs or labels have changed.");
  return (JSON.parse(input.toString()) as EvalFile).requests;
}

export function raw(items: Proposal[]): Prediction[] {
  return items.map(i => ({...i, status:i.proposedStatus}));
}

export function localPairs() {
  return frozen().map(r => {
    const prep = prepare(r.text);
    const items = localProposals(prep);
    return {request:r, raw:raw(items), checked:buildAnalysis(prep,items,{kind:"local",model:null}).items};
  });
}

export function report(rows: {request:EvalFile["requests"][number], raw:Prediction[], checked:Prediction[], plain?:Prediction[]}[]) {
  if (!rows.length) throw new Error("No complete pairs.");
  const methods = rows.every(r => r.plain) ? ["raw","checked","plain"] as const : ["raw","checked"] as const;
  const scores = rows.map(row => methods.map(m => scoreRequest(row[m]!,row.request.gold)));
  const lines = [TABLE_HEADER, ...methods.map((m,i)=>formatRow(m,scores.reduce((s,row)=>add(s,row[i]),emptyScore()),rows.length)),
    "", "Each cell shows false confirmations / correct confirmations. The last column counts reference commitments.",
    "", ["| ID",...methods,"Gold |"].join(" | "), "|"+"---|".repeat(methods.length+2)];
  scores.forEach((s,n)=>lines.push(["| "+rows[n].request.id,...s.map(x=>x.falseConfirmed+" / "+x.correctConfirmed),s[0].goldConfirmed+" |"].join(" | ")));
  return lines.join("\n");
}
