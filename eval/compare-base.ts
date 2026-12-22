// Runs the same messages through two checkouts and lists every result that differs.
//   node --import tsx eval/compare-base.ts <folder with the original code>
// The messages come from the original code's own tests and samples. It fails if an
// item became Confirmed, or switched between wanted and ruled out, and that change
// isn't listed in eval/accepted-changes.json.
import { appendFileSync, readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

type Item = { field: string; value: string; status: string; polarity: string; qualifier: string };
type Reader = (text: string) => { items: Item[] };

const here = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const base = path.resolve(process.argv[2] ?? "");
if (!process.argv[2] || base === here) throw new Error("Give the folder that holds the original code.");

const load = async (root: string) =>
  ((await import(pathToFileURL(path.join(root, "lib/local.ts")).href)) as { localAnalysis: Reader }).localAnalysis;

async function main() {
  const messages = new Set<string>();
  const synthetic = JSON.parse(readFileSync(path.join(base, "eval/synthetic.json"), "utf8")) as { requests?: { text: string }[] };
  for (const r of synthetic.requests ?? []) messages.add(r.text);
  for (const file of readdirSync(path.join(base, "eval")).filter((f) => f.endsWith(".test.ts"))) {
    for (const m of readFileSync(path.join(base, "eval", file), "utf8").matchAll(/"((?:[^"\\\n]|\\.){14,})"/g)) {
      try {
        messages.add(JSON.parse(`"${m[1]}"`) as string);
      } catch { /* not a JSON string */ }
    }
  }
  if (messages.size < 500) throw new Error(`Only ${messages.size} messages found, so this comparison proves nothing.`);

  const accepted = JSON.parse(readFileSync(path.join(here, "eval/accepted-changes.json"), "utf8")) as { text: string; now: string[] }[];
  const [before, after] = [await load(base), await load(here)];
  const show = (i: Item) => [i.status, i.field, i.value, i.polarity, i.qualifier].join(" | ");
  const firm = (i: Item) => i.status === "Confirmed";
  const id = (i: Item) => `${i.field}|${i.value.toLowerCase()}`;

  const report: string[] = [];
  let unsafe = 0;
  let changed = 0;
  for (const text of messages) {
    const [a, b] = [before(text).items, after(text).items];
    const [was, now] = [a.map(show), b.map(show)];
    if (was.join("\n") === now.join("\n")) continue;
    changed++;
    const risky = b.some((i) => firm(i) && !a.some((o) => id(o) === id(i) && firm(o) && o.polarity === i.polarity));
    const known = accepted.some((c) => c.text === text && c.now.join("\n") === now.join("\n"));
    if (risky && !known) unsafe++;
    report.push(`${risky ? (known ? "ACCEPTED" : "UNSAFE") : "changed"}: ${JSON.stringify(text)}`,
      ...was.filter((x) => !now.includes(x)).map((x) => `  - ${x}`), ...now.filter((x) => !was.includes(x)).map((x) => `  + ${x}`));
  }
  report.push(`${messages.size} messages compared, ${changed} changed, ${unsafe} unsafe`);
  console.log(report.join("\n"));
  if (process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY, "### Original behaviour\n```\n" + report.join("\n") + "\n```\n");
  process.exit(unsafe ? 1 : 0);
}

void main();
