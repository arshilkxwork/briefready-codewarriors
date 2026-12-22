import data from "./synthetic.json";
import type { EvalRequest } from "./types";
import { add, emptyScore, formatRow, scoreRequest, TABLE_HEADER } from "./score";
import { localProposals } from "../lib/local";
import { buildAnalysis, prepare } from "../lib/pipeline";
import { expandReply, replyHint } from "../lib/templates";
import { SAMPLES, proposalsFor } from "../lib/samples";

const requests = data.requests as (EvalRequest & {language:string})[];
for(const set of ["dev","challenge","fresh"]) {
  for(const language of ["all","en","hi-en"]) {
    const rows = requests.filter(r=>r.set===set && (language==="all"||r.language===language));
    let raw=emptyScore(),checked=emptyScore(),missing=emptyScore(),threads=emptyScore();
    let n=0, conflicts=0,caught=0, hints=0, parsed=0;
    for(const r of rows) {
      const prep=prepare(r.text,r.clientName);
      const proposals=localProposals(prep);
      const result=buildAnalysis(prep,proposals,{kind:"local",model:null});
      const score=scoreRequest(result.items,r.gold);
      raw=add(raw,scoreRequest(proposals.map(p=>({...p,status:p.proposedStatus})),r.gold));
      checked=add(checked,score);
      missing=add(missing,scoreRequest([],r.gold));
      if(prep.thread.isThread) {
        n++;
        threads=add(threads,score);
        if(r.gold.some(g=>g.qualifier==="conflict")) {
          conflicts++;
          if(result.items.some(i=>i.status==="Unclear" && i.qualifier==="conflict" && i.history.some(h=>h.reason==="conflict"))) caught++;
        }
      }
      const qs=result.questions.slice(0,5);
      if(qs.length) {
        hints++;
        const expanded=expandReply(replyHint(qs).replace("Reply like: ",""),qs);
        if(qs.slice(0,2).every(q=>expanded.includes("Q: "+q.text+"\nA: "))) parsed++;
      }
      if(language==="all" && (score.falseConfirmed || score.overFlagged)) console.error(r.id,score);
    }
    console.log("\n## "+set+" / "+language+"\n\n"+TABLE_HEADER);
    for(const [label,score] of [["Local candidates",raw],["Checked",checked],["Everything Missing",missing]] as const) {
      console.log(formatRow(label,score,rows.length));
    }
    console.log(formatRow("Checked threads",threads,n));
    console.log("\nConflicts caught "+caught+"/"+conflicts+". Generated reply hints parsed "+parsed+"/"+hints+".");
  }
}
for(const replay of [false,true]) {
  let lowered=0,dropped=0,n=0;
  for(const s of SAMPLES.filter(s=>!s.inputOnly)) {
    const p=proposalsFor(s,replay);
    if(replay && p.origin!=="recorded") continue;
    const r=buildAnalysis(prepare(s.text,s.clientName),p.items,{kind:"sample",model:p.model});
    n++;
    lowered+=r.items.filter(i=>i.proposedStatus!==i.status).length;
    dropped+=r.dropped.length;
  }
  console.log("\n"+(replay?"Recorded":"Handwritten")+" examples ("+n+"). Lowered "+lowered+", removed "+dropped+".");
}
