import { it, expect } from "vitest";
import { summarize } from "./timing";

const trial = {seconds:35,complete:true,errors:0,clarifications:0};
const row = {id:"P1",consent:true,open:trial,choices:{...trial,seconds:31}};
it("does not infer an effect when nobody has participated",()=>{
  expect(summarize([])).toMatchObject({pending:5,completedPairs:0,medianSecondsSaved:null});
});
it("keeps timeouts in error totals but excludes them from paired times",()=>{
  const timeout = {...trial,seconds:180,complete:false,errors:2,clarifications:1};
  expect(summarize([row,{...row,id:"P2",choices:timeout}])).toMatchObject({
    completedPairs:1,medianSecondsSaved:4,choices:{completed:1,errorsAllTrials:2,clarificationsAllTrials:1}
  });
});
it("keeps negative differences and uses paired medians",()=>{
  const data = [50,10,31,23,60].map((seconds,i)=>({...row,id:"P"+(i+1),choices:{...trial,seconds}}));
  expect(summarize(data)).toMatchObject({pending:0,completedPairs:5,medianSecondsSaved:4});
  expect(summarize(data.slice(0,1)).medianSecondsSaved).toBe(-15);
  expect(summarize(data.slice(0,2)).medianSecondsSaved).toBe(5);
});
it("rejects duplicates, missing consent, invalid time, and unexpected personal data",()=>{
  for(const input of [[row,row],[{...row,consent:false}],[{...row,name:"sample"}],
    [{...row,open:{...trial,seconds:181}}],[{...row,open:{...trial,complete:false}}]]) {
    expect(()=>summarize(input)).toThrow();
  }
});
