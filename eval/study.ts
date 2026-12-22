import { readFileSync } from "node:fs";
import { localAnalysis } from "../lib/local";
import { formatOpenQuestions, formatWhatsApp, TOP_QUESTIONS } from "../lib/templates";
import { summarize } from "./timing";

const mode = process.argv[2];
const questions = localAnalysis("Need a website.").questions.slice(0,TOP_QUESTIONS);
if (mode === "open") console.log(formatOpenQuestions(questions));
else if (mode === "choices") console.log(formatWhatsApp(questions));
else if (mode === "score") {
  try {
    const input = process.argv[3] ? JSON.parse(readFileSync(process.argv[3],"utf8")) : [];
    console.log(JSON.stringify(summarize(input),null,2));
  } catch {
    console.error("Invalid study data. Check the file, consent, unique IDs and timing rules in docs/study.md.");
    process.exitCode = 1;
  }
} else {
  console.error("Usage — node --import tsx eval/study.ts open | choices | score [private-file.json]");
  process.exitCode=1;
}
