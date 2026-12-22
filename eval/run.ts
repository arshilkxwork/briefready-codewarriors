// Runs the evaluation and prints the reliability tables.
//
//   npm run eval -- --set holdout
//   npm run eval -- --set synthetic-holdout --no-baseline
//
// Per request: one BriefReady call (scored twice: raw proposals and checked
// output), plus one single-prompt baseline call unless --no-baseline. The
// code-only "mark everything Missing" baseline needs no call. Calls are spaced
// to stay at or under 8 a minute. Request text is never printed or saved.

import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { unmaskString } from "../lib/mask";
import { callModel } from "../lib/model";
import { buildAnalysis, clientToken, prepare } from "../lib/pipeline";
import type { Proposal } from "../lib/schema";
import { add, emptyScore, formatRow, scoreRequest, TABLE_HEADER, type Score } from "./score";
import type { EvalFile, EvalRequest, Prediction } from "./types";

const args = process.argv.slice(2);
const opt = (name: string, fallback: string) => {
  const i = args.indexOf(`--${name}`);
  return i === -1 ? fallback : args[i + 1];
};
const file = opt("file", "eval/requests.json");
const set = opt("set", "holdout");
const withBaseline = !args.includes("--no-baseline");
const GAP_MS = 7_500;

type Baseline = "BriefReady (checked)" | "Same AI, without checks (raw proposals)" | "Single-prompt baseline" | "Code only: everything Missing";
type Tally = Record<Baseline, { score: Score; requests: number; failures: number }>;

const newTally = (): Tally => ({
  "BriefReady (checked)": { score: emptyScore(), requests: 0, failures: 0 },
  "Same AI, without checks (raw proposals)": { score: emptyScore(), requests: 0, failures: 0 },
  "Single-prompt baseline": { score: emptyScore(), requests: 0, failures: 0 },
  "Code only: everything Missing": { score: emptyScore(), requests: 0, failures: 0 },
});

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

function fromProposals(proposals: Proposal[], unmask: (s: string) => string): Prediction[] {
  return proposals.map((p) => ({
    field: p.field,
    value: unmask(p.value),
    qualifier: p.qualifier,
    polarity: p.polarity,
    status: p.proposedStatus,
  }));
}

function record(t: Tally, name: Baseline, preds: Prediction[] | null, req: EvalRequest) {
  const row = t[name];
  row.requests += 1;
  if (preds === null) {
    // A failed call shows nothing Confirmed (the app's safe failure).
    row.failures += 1;
    row.score = add(row.score, scoreRequest([], req.gold));
    return;
  }
  row.score = add(row.score, scoreRequest(preds, req.gold));
}

async function main() {
  const data = JSON.parse(readFileSync(file, "utf8")) as EvalFile;
  const language = opt("language", "all");
  const requests = data.requests.filter((r) => (set === "all" || r.set === set) &&
    (language === "all" || r.language === language));
  if (requests.length === 0) {
    console.error(`No requests in set "${set}" in ${file}.`);
    process.exit(1);
  }
  const tallies: Record<"real" | "synthetic", Tally> = { real: newTally(), synthetic: newTally() };
  let model = "";
  let calls = 0;

  for (const [n, req] of requests.entries()) {
    const t = tallies[req.source];
    const prep = prepare(req.text, req.clientName);
    const unmask = (s: string) => unmaskString(prep.masked, s);

    if (calls > 0) await sleep(GAP_MS);
    const res = await callModel(prep.masked.masked, { isThread: prep.thread.isThread, clientToken: clientToken(prep) });
    calls += 1;
    if (res.ok) {
      model = res.model;
      const checked = buildAnalysis(prep, res.output.items, { kind: "live", model: res.model });
      record(t, "BriefReady (checked)", checked.items.map((i) => ({ ...i })), req);
      record(t, "Same AI, without checks (raw proposals)", fromProposals(res.output.items, unmask), req);
    } else {
      record(t, "BriefReady (checked)", null, req);
      record(t, "Same AI, without checks (raw proposals)", null, req);
    }

    if (withBaseline) {
      await sleep(GAP_MS);
      const base = await callModel(prep.masked.masked, { mode: "baseline" });
      calls += 1;
      record(t, "Single-prompt baseline", base.ok ? fromProposals(base.output.items, unmask) : null, req);
    }

    record(t, "Code only: everything Missing", [], req);
    console.error(`[${n + 1}/${requests.length}] ${req.id} ${res.ok ? "ok" : res.code}`);
  }

  const lines: string[] = [`# Evaluation: set "${set}"`, "", `Model: ${model || "(no successful call)"}. Run: ${new Date().toISOString()}.`, ""];
  for (const source of ["real", "synthetic"] as const) {
    const t = tallies[source];
    const total = t["Code only: everything Missing"].requests;
    if (total === 0) continue;
    lines.push(`## ${source === "real" ? "Real" : "Synthetic"} requests (${total})`, "", TABLE_HEADER);
    for (const [name, row] of Object.entries(t) as Array<[Baseline, Tally[Baseline]]>) {
      if (row.requests === 0) continue;
      lines.push(formatRow(name, row.score, row.requests) + (row.failures ? ` (${row.failures} failed calls)` : ""));
    }
    lines.push("");
  }
  lines.push(
    "False confirmations: Confirmed predictions with no matching gold Confirmed item (or a lost qualifier/polarity) ÷ all predicted Confirmed.",
    "Over-flag rate: gold Confirmed items omitted or not output as Confirmed ÷ all gold Confirmed. Confirmed coverage: correct Confirmed ÷ all gold Confirmed.",
  );

  const report = lines.join("\n");
  console.log(report);
  mkdirSync("eval/results", { recursive: true });
  const stamp = new Date().toISOString().replace(/[:.]/g, "-");
  writeFileSync(`eval/results/${set}-${stamp}.md`, report + "\n");
}

main().catch((err) => {
  console.error(err instanceof Error ? err.message : err);
  process.exit(1);
});
