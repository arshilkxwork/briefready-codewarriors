// Run with node --import tsx eval/opinion-audit.ts in either checkout.
import { localAnalysis } from "../lib/local";

const speakers = ["My trainer", "Our customers", "Our staff", "My teacher", "The consultant",
  "Rahul", "Neha", "A visitor", "The board", "Our sales lead", "His architect", "The client",
  "Their accountant", "My partner", "The developers", "Our subscribers", "राहुल"];

const results = speakers.map(who => {
  const verb = /customers|staff|developers|subscribers/.test(who) ? "think" : "thinks";
  const text = who + " " + verb + " we need an app";
  const app = localAnalysis(text).items.find(item => item.value === "app");
  return { text, status: app?.status ?? "Missed" };
});
console.table(results);
for (const status of ["Confirmed","Unclear","Missed"]) {
  console.log(status, results.filter(r => r.status === status).length);
}
