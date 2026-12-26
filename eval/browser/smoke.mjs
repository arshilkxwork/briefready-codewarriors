// Checks a running copy of the site over HTTP: node eval/browser/smoke.mjs <url> [--live]
// --live stays under the public limit of five POST requests a minute.
const base = (process.argv[2] ?? "http://localhost:3000").replace(/\/$/, "");
const live = process.argv.includes("--live");
let failed = 0;

async function check(name, path, options, status, includes) {
  try {
    const res = await fetch(base + path, { ...options, signal: AbortSignal.timeout(15_000) });
    const body = await res.text();
    const ok = [status].flat().includes(res.status) && (!includes || body.includes(includes));
    if (!ok) failed++;
    console.log(`${ok ? "PASS" : "FAIL"}  ${name}: HTTP ${res.status}${includes ? `, ${body.includes(includes) ? "has" : "is missing"} "${includes}"` : ""}`);
  } catch (error) {
    failed++;
    console.log(`FAIL  ${name}: ${error.message}`);
  }
}
const post = (body, headers = {}) => ({ method: "POST", headers: { "Content-Type": "application/json", ...headers }, body });

await check("home page", "/", {}, 200, "See what they actually agreed to");
await check("client review page", "/review", {}, 200, "BriefReady");
await check("unknown page", "/not-a-page", {}, 404);
await check("reading the API", "/api/analyze", {}, 405);
await check("empty message", "/api/analyze", post('{"text":"   "}'), 400, '"empty"');
await check("broken JSON", "/api/analyze", post("{not json"), 400, '"bad_request"');
await check("message over the limit", "/api/analyze", post(JSON.stringify({ text: "a".repeat(10_001) })), 413, '"too_long"');
await check("signing with a broken request", "/api/approval", post("{}"), 400);
await check("voice note that isn't audio", "/api/transcribe", { method: "POST", headers: { "Content-Type": "audio/ogg" }, body: "not audio, just text" }, 400, '"bad_audio"');
if (!live) {
  await check("text is not a string", "/api/analyze", post('{"text":42}'), 400);
  await check("wrong content type", "/api/analyze", { method: "POST", headers: { "Content-Type": "text/plain" }, body: "hi" }, 415);
  await check("call from another site", "/api/analyze", post('{"text":"Need a website"}', { Origin: "https://other.example" }), 403);
}
console.log(failed ? `${failed} failed` : "all passed");
process.exit(failed ? 1 : 0);
