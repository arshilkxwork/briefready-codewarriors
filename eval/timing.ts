import { z } from "zod";

const trial = z.object({
  seconds: z.number().positive().max(180),
  complete: z.boolean(),
  errors: z.number().int().min(0).max(5),
  clarifications: z.number().int().nonnegative(),
}).strict().refine(t => t.complete || t.seconds === 180, "Incomplete trials stop at 180 seconds");

const entries = z.array(z.object({
  id: z.enum(["P1","P2","P3","P4","P5"]),
  consent: z.literal(true),
  open: trial,
  choices: trial,
}).strict()).max(5);

function median(values:number[]) {
  if (!values.length) return null;
  values.sort((a,b)=>a-b);
  const middle = Math.floor(values.length/2);
  return values.length % 2 ? values[middle] : (values[middle-1]+values[middle])/2;
}

export function summarize(input:unknown) {
  const rows = entries.parse(input);
  if (new Set(rows.map(r=>r.id)).size !== rows.length) throw new Error("Duplicate participant ID");
  const mode = (name:"open"|"choices") => {
    const trials = rows.map(r=>r[name]);
    const completed = trials.filter(t=>t.complete);
    return {
      completed: completed.length,
      medianSecondsCompleted: median(completed.map(t=>t.seconds)),
      errorsAllTrials: trials.reduce((n,t)=>n+t.errors,0),
      clarificationsAllTrials: trials.reduce((n,t)=>n+t.clarifications,0),
    };
  };
  const pairs = rows.filter(r=>r.open.complete && r.choices.complete);
  return {
    enrolled:rows.length,
    pending:5-rows.length,
    open:mode("open"), choices:mode("choices"),
    completedPairs:pairs.length,
    medianSecondsSaved:median(pairs.map(r=>r.open.seconds-r.choices.seconds)),
  };
}
