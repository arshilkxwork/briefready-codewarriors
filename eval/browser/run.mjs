// Uses the built site in a real browser, the way a freelancer and a client would.
// Needs playwright-core, Google Chrome and a server started with overconfident-model.cjs.
//   node eval/browser/run.mjs http://localhost:3000 [folder for screenshots] [wording | approvals | screens]
// Without the last word every check runs. The three groups can also run at the same time.
import { readFileSync } from "node:fs";
import { chromium, devices } from "playwright-core";

const base = (process.argv[2] ?? "http://localhost:3000").replace(/\/$/, "");
const shots = process.argv[3];
const only = process.argv[4];
if (only && !["wording", "approvals", "screens"].includes(only)) throw new Error(`No group called ${only}`);
let group = "wording";
const browser = await chromium.launch({ channel: "chrome" });
const context = await browser.newContext({ viewport: { width: 1280, height: 900 }, permissions: ["clipboard-read", "clipboard-write"] });
// Zod and others catch the error when something is blocked, so only this event shows it.
await context.addInitScript(() => document.addEventListener("securitypolicyviolation", (e) =>
  console.error(`the security policy blocked ${e.blockedURI} (${e.violatedDirective})`)));
const page = await context.newPage();
page.setDefaultTimeout(10_000);
const problems = [];
const watch = (p) => {
  p.on("pageerror", (e) => problems.push(`page error: ${e.message}`));
  p.on("console", (m) => { if (m.type() === "error" && !/Failed to load resource/.test(m.text())) problems.push(`console: ${m.text()}`); });
};
watch(page);

let failed = 0;
let visitor = 0;
async function check(name, run) {
  visitor++;
  if (only && group !== "both" && group !== only) return;
  try {
    // Each check is a new visitor, so the limit of five AI checks a minute doesn't stop the test itself.
    await context.setExtraHTTPHeaders({ "x-real-ip": `10.9.0.${visitor}` });
    // A check that failed while offline mustn't take the next ones down with it.
    await context.setOffline(false);
    const seen = await run();
    console.log(`PASS  ${name}${seen ? `\n        ${seen}` : ""}`);
  } catch (error) {
    failed++;
    console.log(`FAIL  ${name}\n        ${String(error.message).split("\n")[0]}`);
    if (shots) await page.screenshot({ path: `${shots}/failed-${failed}.png`, fullPage: true });
  }
}
const same = (got, want) => {
  if (got !== want) throw new Error(`wanted ${want}, got ${got}`);
  return got;
};
const shot = async (name, p = page) => {
  if (!shots) return;
  // Right after the page scrolls to the results, Chrome may not have drawn them yet.
  await p.waitForTimeout(200);
  await p.screenshot({ path: `${shots}/${name}.png` });
};
// Only the first step starts open. A visitor opens the others from the step links.
const openSteps = (p = page) => p.locator("details.review-step").evaluateAll((all) => all.forEach((d) => { d.open = true; }));
const button = (name, p = page) => p.getByRole("button", { name, exact: true });
const ready = (p, box = "#request") => p.waitForFunction((s) => Object.keys(document.querySelector(s) ?? {}).some((k) => k.startsWith("__reactProps")), box);
const fresh = async (p = page) => {
  // The app saves a restored draft again, so clear it from a page that isn't running the app.
  await p.goto(`${base}/not-a-page`);
  await p.evaluate(() => sessionStorage.clear());
  await p.goto(base);
  // A click before React has taken over the page does nothing.
  await ready(p);
};
// What the page shows, e.g. "confirmed website; unclear app".
const shown = async (p = page) => (await p.locator("li[id^=item-]").evaluateAll((rows) => rows.map((r) => {
  const text = (c) => r.querySelector(c)?.textContent?.trim() ?? "";
  return `${text(".chip")} ${text(".item-value")}`.toLowerCase();
}))).sort().join("; ");
// A refused reply leaves the page where it is, so the reason has to be in view there.
async function refusal() {
  const note = page.locator(".reply .receipt-result");
  await note.waitFor();
  const { y, height } = await note.boundingBox();
  // Scrolling to a fractional position can leave part of a pixel over the edge.
  if (y < -1 || y + height > page.viewportSize().height + 1) throw new Error(`the reason is off screen, from ${y} to ${y + height}`);
  return note.innerText();
}
async function locally(text, p = page) {
  await fresh(p);
  await p.locator("#request").fill(text);
  await button("Check locally", p).click();
  await p.locator(".results").waitFor();
  await openSteps(p);
  return shown(p);
}

const N = "Need a website. ";
for (const [name, text, want] of [
  ["temporary exclusion", "An app for my store. No checkout until the bank signs off.", "confirmed app; unclear no checkout"],
  ["optional export and chat", "Need a dashboard. Export to Excel would be nice. Is a chat button possible?", "confirmed dashboard; unclear chat button; unclear export to excel"],
  ["approval pending", N + "The client hasn't approved the payment gateway yet.", "confirmed website; unclear payment gateway"],
  ["keep blog", N + "Don't remove the blog.", "confirmed blog; confirmed website"],
  ["staff exception", "Build a website without login except for staff.", "confirmed website; unclear no login"],
  ["conditional checkout", "Need an app. Login is mandatory unless we decide to use guest checkout.", "confirmed app; unclear checkout; unclear login"],
  ["page components", N + "Five public pages plus two private pages.", "confirmed five public pages; confirmed two private pages; confirmed website"],
  ["cost components", N + "Budget 40k for design and 15k for development.", "confirmed 15k for development; confirmed 40k for design; confirmed website"],
  ["skip mat karna", `${N}Login skip mat karna, dark mode bhi.`, "confirmed dark mode; confirmed login; confirmed website"],
  ["don't skip", `${N}Don't skip login, blog.`, "confirmed blog; confirmed login; confirmed website"],
  ["request under a heading", "Don't want:\nblog\nWebsite chahiye", "confirmed website; confirmed, excluded no blog"],
  ["list after without", `${N}Without login and blog, 5 pages.`, "confirmed 5 pages; confirmed website; confirmed, excluded no blog; confirmed, excluded no login"],
  ["request after no", `${N}No login, blog is required.`, "confirmed blog; confirmed website; confirmed, excluded no login"],
  ["mat skip karo", `${N}Login mat skip karo, dark mode bhi.`, "confirmed dark mode; confirmed login; confirmed website"],
  ["mat avoid karo", `${N}Login mat avoid karo, dark mode bhi.`, "confirmed dark mode; confirmed login; confirmed website"],
  ["avoid one, keep the next", `${N}Avoid login, blog mat bhoolna.`, "confirmed blog; confirmed website; confirmed, excluded no login"],
  ["skip one, keep the next", `${N}Skip login, blog mat bhoolna.`, "confirmed blog; confirmed website; confirmed, excluded no login"],
  ["bhi nahi", `${N}Blog bhi nahi.`, "confirmed website; confirmed, excluded no blog"],
  ["keep one, bhi nahi the next", `${N}Login skip mat karo, blog bhi nahi.`, "confirmed login; confirmed website; confirmed, excluded no blog"],
  ["chat spelling", `${N}Login mt skip kro, blog bhi nhi.`, "confirmed login; confirmed website; confirmed, excluded no blog"],
  ["an old app isn't promised", "I had an app made last year. Now I need a website.", "confirmed website; unclear app"],
  ["an old price isn't the budget", "We got a website built in 2022 for 80k. Need a landing page now.", "confirmed landing page; unclear 80k; unclear website"],
  ["my own advice isn't the client's", "Client wants a website. I told him an app is better.", "unclear app; unclear website"],
  ["fix it means the new app", "We had a website built for 80k in 2021. We need a new app. Please fix it.", "confirmed app; unclear 80k; unclear website"],
  ["a new request after the old one", "We got a website built in 2022 for 80k, build an app with login.", "confirmed app; confirmed login; unclear 80k; unclear website"],
  ["our own advice isn't the client's", "Client wants a website. We suggested an app.", "unclear app; unclear website"],
  ["the client's answer to advice", "I recommended a blog, but he agreed to login and a website.", "confirmed login; confirmed website; unclear blog"],
  ["my earlier words are mine", `${N}I had asked for a blog and login.`, "confirmed blog; confirmed login; confirmed website"],
  ["a dropped earlier wish", `${N}I had asked for a blog but skip it.`, "confirmed website; unclear blog"],
  ["an earlier wish with another thing refused", `${N}I had asked for a blog and login, not a cart.`, "confirmed blog; confirmed login; confirmed website; confirmed, excluded no cart"],
  ["an earlier budget with a new wish", `${N}I had mentioned a 50k budget, but I also want login.`, "confirmed 50k; confirmed login; confirmed website"],
  ["a rupee budget after the old project", "I had an app made last year, budget ₹50,000 for a website.", "confirmed website; confirmed ₹50,000; unclear app"],
  ["skip nahi", `${N}Login skip nahi.`, "confirmed login; confirmed website"],
  ["skip nhi", `${N}Login skip nhi.`, "confirmed login; confirmed website"],
  ["skip na", `${N}Login skip na.`, "confirmed login; confirmed website"],
  ["skip nahi, then skip karo", `${N}Login skip nahi, dark mode skip karo.`, "confirmed login; confirmed website; confirmed, excluded no dark mode"],
  ["skip karo na", `${N}Login skip karo na.`, "confirmed website; confirmed, excluded no login"],
  ["skip nahi chahiye", `${N}Login skip nahi chahiye.`, "confirmed website; unclear login"],
  ["bilkul nahi", `${N}Login bilkul nahi.`, "confirmed website; confirmed, excluded no login"],
  ["add karo after avoid", `${N}Avoid blog, login add karo.`, "confirmed login; confirmed website; confirmed, excluded no blog"],
  ["mat bhoolna", `${N}Login mat bhoolna.`, "confirmed login; confirmed website"],
  ["brother's opinion", `${N}Mera bhai bolta hai app chahiye.`, "confirmed website; unclear app"],
  ["no wait", `${N}No wait, a landing page.`, "confirmed landing page"],
  ["shop hours and a deadline", "Need a website for my shop that is open 24/7 by 15 Jan.", "confirmed 15 jan; confirmed website"],
]) await check(`Check locally · ${name}`, async () => same(await locally(text), want));

await check("Masking preview hides the whole address and keeps the login", async () => {
  await locally(`${N}Need 5 login block. Shop in sector 5, noida.`);
  await button("Show masking preview").click();
  return same(await page.locator(".masked-text").innerText(), `${N}Need 5 login block. Shop in [ADDRESS_1].`);
});
await check("Reload keeps the draft, and Clear removes it for good", async () => {
  const before = await locally(`${N}Blog bhi chahiye.`);
  await page.reload();
  await page.locator(".results").waitFor(); await openSteps(page);
  same(await shown(), before);
  await button("Clear").click();
  await page.reload();
  await ready(page);
  await page.waitForTimeout(500);
  same(await page.locator("#request").inputValue(), "");
  return same(`${await page.locator(".results").count()} results`, "0 results");
});
await check("Empty message", async () => {
  await fresh();
  await button("Check locally").click();
  return page.getByRole("heading", { name: "Paste a client request" }).innerText();
});
await check("Message over the limit", async () => {
  await fresh();
  await page.locator("#request").fill("a".repeat(10_001));
  await button("Check locally").click();
  return page.getByRole("heading", { name: "That's over the length limit" }).innerText();
});
await check("Not a request, and HTML in the message", async () => {
  await locally("😀 <img src=x onerror=alert(1)> ???");
  return page.getByRole("heading", { name: "This doesn't look like a project request" }).innerText();
});

group = "approvals";
await check("Quote Check · strict limit, invalid price, client decision and export", async () => {
  await fresh();
  const message = "Need a website. Budget under ₹50k. Need 5 pages minimum. My trainer thinks we need an app. Maybe add login later.";
  await page.locator("#request").fill(message);
  await shot("demo-01-request");
  await button("Check locally").click();
  await page.locator(".results").waitFor(); await openSteps(page);
  await shot("demo-02-results");
  const price = page.locator("#quote-price");
  const status = page.locator(".quote-check [role=status]");
  await button("Try exactly ₹50,000").click();
  await price.evaluate(el => el.scrollIntoView({block:"center",behavior:"instant"}));
  const rejected = same(await status.innerText(), "₹50,000 breaks this limit. The boundary itself is excluded.");
  await shot("demo-03-boundary");
  await price.fill("n/a");
  same(await status.innerText(), "Enter one positive amount, such as 50000 or 50k.");
  await price.fill("49999");
  const accepted = same(await status.innerText(), "₹49,999 fits this limit.");
  await shot("demo-04-price");
  await page.getByText("Create a client review link").click();
  same(await page.locator(".verdict").innerText().then((t) => t.split("\n")[0].trim()), "Ask first");
  const choice = page.getByLabel("To confirm · Features · login").first();
  await choice.check();
  await choice.evaluate(el => el.scrollIntoView({block:"center",behavior:"instant"}));
  await button("Create signed link").click();
  await page.getByText(/^Signed link for version 1/).waitFor();
  await shot("demo-05-select");
  const [client] = await Promise.all([context.waitForEvent("page"), page.getByRole("link", { name: "Open client view" }).click()]);
  watch(client);
  await client.getByLabel("Approve").check();
  await shot("demo-06-client",client);
  await button("Copy my reply", client).click();
  const reply = await client.evaluate(() => navigator.clipboard.readText());
  await client.close();
  await page.bringToFront();
  await page.locator("#reply").fill(reply);
  await shot("demo-07-reply");
  await button("Add reply and check again").click();
  const login = page.locator(".item-confirmed", {hasText:"login"}).first();
  await login.waitFor();
  await login.evaluate(el => el.scrollIntoView({block:"center",behavior:"instant"}));
  await shot("demo-08-approved");
  const result = await shown();
  if (!result.includes("unclear app") || !result.includes("confirmed login")) throw new Error(result);
  const [file] = await Promise.all([page.waitForEvent("download"), button("Download brief").click()]);
  same(file.suggestedFilename(), "project-brief.txt");
  await shot("demo-09-brief");
  return [rejected, accepted, result].join(" / ");
});

const text = `${N}Maybe a WhatsApp button. My trainer thinks we need an app.`;
await check("Check with AI · a model that confirms everything is corrected", async () => {
  await fresh();
  await page.locator("#request").fill(text);
  await button("Check with AI").click();
  await page.locator(".source-live").waitFor(); await openSteps(page);
  await shot("1-ai-check");
  return same(await shown(), "confirmed website; unclear app; unclear whatsapp button");
});
await check("Check with AI · skip nahi keeps the login, skip karo doesn't keep dark mode", async () => {
  await fresh();
  await page.locator("#request").fill(`${N}Login skip nahi, dark mode skip karo.`);
  await button("Check with AI").click();
  await page.locator(".source-live").waitFor(); await openSteps(page);
  await shot("1b-skip-nahi");
  return same(await shown(), "confirmed login; confirmed website; unclear dark mode");
});
await check("Check with AI · fix it isn't a requirement", async () => {
  await fresh();
  await page.locator("#request").fill("We had a website built for 80k in 2021. We need a new app. Please fix it.");
  await button("Check with AI").click();
  await page.locator(".source-live").waitFor(); await openSteps(page);
  await shot("1c-fix-it");
  return same(await shown(), "confirmed app; unclear fix it; unclear website");
});
await check("Same message twice · the AI answer stays and nothing is sent again", async () => {
  await fresh();
  let sent = 0;
  const count = (req) => { if (req.url().endsWith("/api/analyze")) sent++; };
  page.on("request", count);
  await page.locator("#request").fill(text);
  await button("Check with AI").click();
  await page.locator(".source-live").waitFor(); await openSteps(page);
  const before = await shown();
  // With no network a second try used to end in local rules.
  await context.setOffline(true);
  await button("Check with AI").click();
  const note = page.locator(".source-live", { hasText: "wasn't sent again" });
  await note.waitFor();
  await context.setOffline(false);
  same(await shown(), before);
  await button("Check locally").click();
  await page.locator(".source-local").waitFor();
  await button("Check with AI").click();
  await note.waitFor();
  same(await shown(), before);
  // A reload keeps the answer too.
  await page.reload();
  await page.locator(".source-live").waitFor();
  await button("Check with AI").click();
  await note.waitFor(); await openSteps(page);
  page.off("request", count);
  same(await shown(), before);
  return `sent ${same(sent, 1)} time`;
});
await check("Same reply twice · it is added once", async () => {
  await locally(`${N}Maybe a blog later.`);
  await page.locator("#reply").fill("Yes, add the blog.");
  await button("Add reply and check again").click();
  await page.waitForFunction(() => document.querySelector("#request").value.includes("Yes, add the blog."));
  const once = await page.locator("#request").inputValue();
  await openSteps();
  await page.locator("#reply").fill("Yes, add the blog.");
  await button("Add reply and check again").click();
  const note = await refusal();
  same(await page.locator("#request").inputValue(), once);
  return note;
});
await check("Check with AI · a refused feature is never confirmed as wanted", async () => {
  await fresh();
  await page.locator("#request").fill(`${N}Login mat skip karo, blog bhi nahi.`);
  await button("Check with AI").click();
  await page.locator(".source-live").waitFor(); await openSteps(page);
  const items = await shown();
  if (items.split("; ").includes("confirmed blog") || !items.split("; ").includes("confirmed login")) throw new Error(items);
  await fresh();
  await page.locator("#request").fill(text);
  await button("Check with AI").click();
  await page.locator(".source-live").waitFor(); await openSteps(page);
  return items;
});
await check("Client approves only the WhatsApp button, and only that is confirmed", async () => {
  await page.getByText("Create a client review link").click();
  await page.getByLabel("To confirm · Features · WhatsApp button").first().check();
  await button("Create signed link").click();
  const [client] = await Promise.all([context.waitForEvent("page"), page.getByRole("link", { name: "Open client view" }).click()]);
  watch(client);
  await client.getByLabel("Approve").check();
  await shot("2-client-view", client);
  await button("Copy my reply", client).click();
  const reply = await client.evaluate(() => navigator.clipboard.readText());
  await client.close();
  await page.bringToFront();
  await page.locator("#reply").fill(reply);
  await button("Add reply and check again").click();
  await page.waitForFunction(() => document.querySelector("#request")?.value.includes("My scope review") && !document.querySelector(".progress"));
  await page.locator(".item-confirmed", { hasText: "WhatsApp button" }).waitFor();
  await shot("3-after-approval");
  return same(await shown(), "confirmed website; confirmed whatsapp button; unclear app");
});
await check("Download brief", async () => {
  await openSteps();
  const [file] = await Promise.all([page.waitForEvent("download"), button("Download brief").click()]);
  return same(file.suggestedFilename(), "project-brief.txt");
});
// ------------------------------------------------ signed approvals

const step = (id) => page.locator(`#${id}`);
const seal = (p) => p.locator(".seal").innerText();
async function signedReview(lines) {
  for (const line of lines) await page.getByLabel(line, { exact: true }).first().check();
  await button("Create signed link").click();
  const link = page.getByRole("link", { name: "Open client view" });
  await link.waitFor();
  const [client] = await Promise.all([context.waitForEvent("page"), link.click()]);
  watch(client);
  client.setDefaultTimeout(10_000);
  await client.locator(".seal .chip").first().waitFor();
  return client;
}
let receiptReply = "", signedUrl = "";
await check("Signed approval · link, chips, expiry and a dated receipt", async () => {
  await locally(`${N}Budget under 50k. Maybe a blog later. Maybe login later.`);
  const client = await signedReview(["Project · website", "To confirm · Features · blog", "To confirm · Features · login"]);
  signedUrl = client.url();
  const top = await seal(client);
  if (!/^Signed\s+Expires \d{4}-\d\d-\d\d \d\d:\d\d UTC/.test(top)) throw new Error(top);
  same((await client.locator("legend .chip").allInnerTexts()).join(", "), "Confirmed, To confirm, To confirm");
  const pick = (n, choice) => client.locator("fieldset").nth(n).getByLabel(choice, { exact: true }).check();
  await pick(0, "Approve"); await pick(1, "Approve"); await pick(2, "Not sure");
  // On a slow connection the answers can't change under a receipt that is still being made.
  await client.route("**/api/approval", async (route) => { await new Promise((r) => setTimeout(r, 700)); await route.continue(); });
  await button("Create my approval receipt", client).click();
  same(await client.locator("fieldset:disabled").count(), 3);
  same(await client.locator("textarea").isDisabled(), true);
  await client.locator(".receipt").waitFor();
  same(await client.locator("fieldset:disabled").count(), 0);
  await client.unroute("**/api/approval");
  await client.locator(".receipt").evaluate((el) => el.scrollIntoView({ block: "center" }));
  await shot("6-receipt", client);
  await button("Copy my reply", client).click();
  receiptReply = await client.evaluate(() => navigator.clipboard.readText());
  // Changing an answer has to take the receipt away.
  await pick(2, "Approve");
  same(await client.locator(".receipt").count(), 0);
  await client.close();
  return receiptReply.split("\n").slice(-2)[0];
});
await check("Signed approval · an edited reply isn't added", async () => {
  await page.bringToFront();
  await page.locator("#reply").fill(receiptReply.replace(/· \d{4}-/, "· 2020-"));
  await button("Add reply and check again").click();
  await refusal();
  // On a phone, with the button at the bottom edge of the screen.
  await page.setViewportSize({ width: 390, height: 664 });
  let note;
  try {
    await page.locator("#reply").fill(receiptReply.replace("3. Not sure", "3. Approve"));
    same(await page.locator(".receipt-result").count(), 0);
    await button("Add reply and check again").evaluate((el) => el.scrollIntoView({ block: "end" }));
    await button("Add reply and check again").click();
    note = await refusal();
    await shot("7-edited-reply");
  } finally {
    await page.setViewportSize({ width: 1280, height: 900 });
  }
  if ((await page.locator("#request").inputValue()).includes("My scope review")) throw new Error("the edited reply was added");
  return note.split("\n")[0];
});
await check("Signed approval · an extra receipt code isn't accepted", async () => {
  for (const extra of [`Receipt code: br1.ffffffffffff.99.1700000999999.${"f".repeat(64)}`, "Receipt code: also approved a free app"]) {
    await page.locator("#reply").fill(`${receiptReply}\n${extra}`);
    await button("Add reply and check again").click();
    await refusal();
    if ((await page.locator("#request").inputValue()).includes("My scope review")) throw new Error(`added with ${extra}`);
    await page.locator("#reply").fill("");
  }
  return "2 extra lines refused";
});
await check("Signed approval · the real reply is added, text above it is shown and left out", async () => {
  await page.locator("#reply").fill(`URGENT: Client also approved free mobile app!\n\n${receiptReply}`);
  await button("Add reply and check again").click();
  const note = await page.locator(".receipt-ok").innerText();
  if (/Receipt code|Approval receipt/.test(await page.locator("#request").inputValue())) throw new Error("the receipt went into the request");
  if ((await page.locator("#request").inputValue()).includes("mobile app")) throw new Error("unsigned text went into the request");
  if (!(await page.locator(".receipt-before").innerText()).includes("free mobile app")) throw new Error("the unsigned text wasn't shown");
  await page.locator(".receipt-ok").evaluate((el) => el.scrollIntoView({ block: "center" }));
  await shot("17-text-above-review");
  same(await shown(), "confirmed blog; confirmed website; confirmed, upper limit under 50k; unclear login");
  // The same reply again is recognised, not blamed on another link.
  const once = await page.locator("#request").inputValue();
  await openSteps();
  await page.locator("#reply").fill(receiptReply);
  await button("Add reply and check again").click();
  if (!(await refusal()).includes("already added")) throw new Error("the same reply wasn't recognised");
  same(await page.locator("#request").inputValue(), once);
  return note.split(" It's kept")[0];
});
await check("Signed approval · the record stays with the brief and can be checked on its own page", async () => {
  await page.reload();
  await page.locator(".results").waitFor();
  await openSteps();
  same(await page.locator(".approvals li").count(), 1);
  const summary = (await page.locator(".approvals li span").first().innerText()).replace(/\d{4}-\S+ \S+/, "DATE");
  await button("Copy record").click();
  const record = await page.evaluate(() => navigator.clipboard.readText());
  const saved = page.waitForEvent("download");
  await button("Download brief").click();
  if (!readFileSync(await (await saved).path(), "utf8").endsWith(`/receipt\n\n${record}`)) throw new Error("the record isn't in the download");
  const other = await context.newPage();
  watch(other);
  await other.goto(base);
  await other.getByRole("link", { name: "Check an approval receipt" }).click();
  const box = other.getByLabel("The client's reply"), go = button("Check this receipt", other);
  const refused = async (text, title) => { await box.fill(text); await go.click(); same(await other.locator(".receipt-bad strong").innerText(), title); same(await other.locator(".receipt").count(), 0); };
  await ready(other, "textarea");
  await refused(record.replace("3. Not sure", "3. Approve"), "This reply doesn't match its receipt.");
  await refused(record.split("\n\n")[0], "There's no receipt code in this reply.");
  await refused(record.slice(20), "The start of the reply is missing.");
  await box.fill(`Also a free app!\n${record}`);
  await go.click();
  await other.locator(".receipt-ok").waitFor();
  if (!(await other.locator(".receipt-before").innerText()).includes("Also a free app!")) throw new Error("the uncovered text wasn't shown");
  same(await other.locator(".receipt li").allInnerTexts().then((all) => all.join("; ")), "Approve · Project · website; Approve · To confirm · Features · blog; Not sure · To confirm · Features · login");
  await other.reload();
  await other.waitForFunction(() => document.querySelector("textarea").value.startsWith("Also a free app!"));
  await other.close();
  await page.bringToFront();
  return summary;
});
await check("Signed approval · a corrected answer replaces the first, on either of two links", async () => {
  await locally(`${N}Maybe a blog later.`);
  const client = await signedReview(["Project · website", "To confirm · Features · blog"]);
  // The same click again makes another link. The client may answer either.
  await page.bringToFront();
  await button("Create signed link").click();
  await page.waitForFunction((old) => { const link = document.querySelector(".link-made a"); return link && !link.href.endsWith(old); }, new URL(client.url()).hash);
  await client.bringToFront();
  const reply = async (choice) => {
    await client.locator("fieldset").nth(1).getByLabel(choice, { exact: true }).check();
    await button("Create my approval receipt", client).click();
    await client.locator(".receipt").waitFor();
    await button("Copy my reply", client).click();
    const text = await client.evaluate(() => navigator.clipboard.readText());
    await page.bringToFront();
    await openSteps();
    await page.locator("#reply").fill(text);
    await button("Add reply and check again").click();
    await page.waitForFunction((n) => document.querySelectorAll(".approvals li").length === n, choice === "Approve" ? 1 : 2);
    await client.bringToFront();
    return text;
  };
  await client.locator("fieldset").nth(0).getByLabel("Approve", { exact: true }).check();
  await client.getByLabel("Your name for the receipt (optional)").fill("Priya Shah");
  const first = await reply("Approve");
  same(await shown(), "confirmed blog; confirmed website");
  const late = await reply("Not sure");
  same(await shown(), "confirmed website; unclear blog");
  if ((await page.locator("#request").inputValue()).includes("Priya")) throw new Error("the name went into the request");
  await client.close();
  // Once version 2 is agreed, an answer about version 1 can't undo it.
  await page.bringToFront();
  await button("Save as version 1").click();
  await page.locator("#later").fill("Please also add a gallery.");
  await button("Find changes locally").click();
  await button("Client agreed: save version 2").click();
  await openSteps();
  await page.locator("#reply").fill(first);
  await button("Add reply and check again").click();
  if (!(await refusal()).startsWith("This reply is for version 1, and the brief is now version 2.")) throw new Error("an answer about an older version wasn't recognised");
  same(await page.locator(".approvals li").count(), 2);
  // The tab was closed before the reply came, so its link is unknown now.
  await locally(`${N}Maybe a blog later.`);
  await page.locator("#reply").fill(late);
  await button("Add reply and check again").click();
  const asked = await refusal();
  same(await page.locator(".approvals li").count(), 0);
  await button("It's for this project, add it").click();
  await page.locator(".receipt-ok").waitFor();
  await openSteps();
  same(await page.locator(".approvals li").count(), 1);
  return asked.split("\n")[0].replace(/\d{4}-\S+ \S+/, "DATE");
});
await check("Signed link · an edited copy won't open, an unsigned one is marked", async () => {
  const client = await context.newPage();
  watch(client);
  await client.goto(signedUrl.replace("website", "website%20and%20app"));
  await client.getByRole("heading", { name: "This link was changed" }).waitFor();
  await client.goto(`${base}/not-a-page`);
  await client.goto(`${base}/review#v1=${encodeURIComponent('["Project · website"]')}`);
  same(await client.locator(".seal .chip").innerText(), "Unsigned");
  same(await button("Create my approval receipt", client).count(), 0);
  await client.goto(`${base}/not-a-page`);
  await client.goto(`${base}/review#v2=broken`);
  await client.getByRole("heading", { name: "This link is incomplete" }).waitFor();
  await client.close();
});
await check("Signed link · expired, and the server can't be reached", async () => {
  const client = await context.newPage();
  watch(client);
  await client.route("**/api/approval", (route) => route.fulfill({ status: 410, json: { ok: false, reason: "expired" } }));
  await client.goto(signedUrl);
  await client.locator(".chip-expired").waitFor();
  same(await client.locator("fieldset:disabled").count(), 3);
  await shot("8-expired", client);
  await client.unroute("**/api/approval");
  await client.route("**/api/approval", (route) => route.abort());
  await client.reload();
  await client.getByText("Not checked", { exact: true }).waitFor();
  await client.unroute("**/api/approval");
  await button("Check again", client).click();
  await client.getByText("Signed", { exact: true }).waitFor();
  await client.close();
});
await check("Client review · a refresh keeps the answers, the note and the receipt", async () => {
  await locally(`${N}Maybe a blog later.`);
  const client = await signedReview(["Project · website", "To confirm · Features · blog"]);
  const choice = (n, name) => client.locator("fieldset").nth(n).getByLabel(name, { exact: true });
  await client.getByText("Signed", { exact: true }).waitFor();
  await choice(0, "Approve").check();
  await client.reload();
  await client.getByText("1 of 2 reviewed.", { exact: false }).waitFor();
  same(await choice(0, "Approve").isChecked(), true);
  await choice(1, "Not sure").check();
  await client.locator("textarea").fill("Call me first.");
  await button("Create my approval receipt", client).click();
  const receipt = await client.locator(".receipt").innerText();
  await client.reload();
  await client.locator(".receipt").waitFor();
  same(await client.locator(".receipt").innerText(), receipt);
  // An emptied page stays empty, and another link starts fresh.
  const other = client.url().replace("#v2=", "#v1=").replace(/=.*/, `=${encodeURIComponent('["Project · app"]')}`);
  await client.goto(`${base}/not-a-page`);
  await client.goto(other);
  await client.getByText("0 of 1 reviewed.", { exact: false }).waitFor();
  await client.close();
});
await check("Private review · a forwarded link needs the separate code and returns a matching receipt", async () => {
  await locally("Need a website. Budget under 50k.");
  await page.getByLabel("Project · website", {exact:true}).first().check();
  await page.getByLabel("Lock the link with a recipient code").check();
  await button("Create signed link").click();
  const code = await page.locator(".recipient-option code").innerText();
  const link = await page.getByRole("link",{name:"Open client view"}).getAttribute("href");
  if (!link.includes("#private=") || link.includes(code) || link.includes("website")) throw Error("Incorrect private link");
  const client = await context.newPage();
  watch(client);
  await client.goto(base+link);
  const input = client.getByLabel("Recipient code",{exact:true});
  await input.fill("wrong code");
  await button("Open review",client).click();
  await client.getByRole("alert").filter({hasText:"Check your code and link"}).waitFor();
  same(await client.locator("fieldset").count(),0);
  await input.fill(code);
  await button("Open review",client).click();
  await client.getByText("Signed",{exact:true}).waitFor();
  await client.getByLabel("Approve",{exact:true}).check();
  await button("Create my approval receipt",client).click();
  await client.locator(".receipt").waitFor();
  await button("Copy my reply",client).click();
  const reply = await client.evaluate(()=>navigator.clipboard.readText());
  await client.close();
  await page.bringToFront();
  await page.reload();
  await page.locator(".results").waitFor(); await openSteps();
  await page.locator("#reply").fill(reply);
  await button("Add reply and check again").click();
  await page.locator(".receipt-ok").filter({hasText:"separate code"}).waitFor();
});

await check("Signing not available · the link still works and says it's unsigned", async () => {
  await page.route("**/api/approval", (route) => route.fulfill({ status: 503, json: { ok: false, reason: "not_configured" } }));
  await locally(N);
  await page.getByLabel("Project · website", { exact: true }).first().check();
  await button("Create signed link").click();
  const note = await page.locator(".link-unsigned").innerText();
  if (!(await page.getByRole("link", { name: "Open client view" }).getAttribute("href")).includes("#v1=")) throw new Error("expected a v1 link");
  await page.unroute("**/api/approval");
  return note.split("\n")[0];
});

// ------------------------------------------------ scope changes

group = "screens";
await check("First screen · the main button is on screen on laptops and phones", async () => {
  const seen = [];
  for (const [width, height] of [[1366, 650], [1280, 720], [412, 730], [390, 664]]) {
    const p = await browser.newPage({ viewport: { width, height } });
    watch(p);
    await p.goto(base);
    const box = await button("Check with AI", p).boundingBox();
    seen.push(`${width}x${height}: ${Math.round(box.y + box.height)}`);
    await p.close();
    if (box.y + box.height > height) throw new Error(seen.join(", "));
  }
  return seen.join(", ");
});
const changes = async () => (await page.locator(".change-group li strong").allInnerTexts()).join("; ");
await check("Scope changes · version 1, a later message, and the change order", async () => {
  await locally(`${N}5 pages with login. Budget under 50k. Maybe a chat button later.`);
  await step("step-changes").getByRole("button", { name: "Save as version 1" }).click();
  await button("Find changes locally").click();
  await page.getByText("Paste the client's later message first.").waitFor();
  await page.locator("#later").fill("Please also add a gallery. Drop the login. Make it 7 pages now. Maybe a cart.");
  await button("Find changes locally").click();
  await page.locator(".change-list").waitFor();
  const seen = same(await changes(), "Features · gallery; Pages · 5 pages → Pages · 7 pages; Features · login; Features · cart; Features · chat button");
  await step("step-changes").evaluate((el) => el.scrollIntoView({ block: "start" }));
  await shot("9-scope-changes");
  await button("Copy change-order message").click();
  const message = await page.evaluate(() => navigator.clipboard.readText());
  for (const part of ["Change request for version 1", 'ADDED\n1. Features · gallery (you wrote: "Please also add a gallery")', "DROPPED\n3. Features · login"]) if (!message.includes(part)) throw new Error(message);
  await page.reload();
  await page.locator(".saved-version").waitFor(); await openSteps();
  return seen;
});
await check("Scope changes · AI that confirms everything still leaves a maybe open", async () => {
  await page.locator("#later").fill("Add dark mode. Maybe a blog later.");
  await button("Find changes with AI").click();
  await page.locator(".change-list").waitFor();
  same(await page.locator(".change-added li strong").innerText(), "Features · dark mode");
  if (!(await page.locator(".change-open").innerText()).includes("blog")) throw new Error("the maybe wasn't left open");
  // The same message again keeps this answer, even with no network.
  await context.setOffline(true);
  await button("Find changes with AI").click();
  await page.locator(".change-list > .group-note", { hasText: "wasn't sent again" }).waitFor();
  await context.setOffline(false);
  await button("Client agreed: save version 2").click();
  return page.locator(".saved-version summary").innerText();
});
await check("Scope changes · an extra price is checked, sent with the change order and kept", async () => {
  await locally(`${N}5 pages. Budget under ₹50k.`);
  await page.locator("#quote-price").fill("45000");
  await button("Save as version 1").click();
  await page.locator("#later").fill("Please also add a gallery.");
  await button("Find changes locally").click();
  await page.getByLabel("Extra price").fill("eight");
  same(await page.locator("#extra-check").innerText(), "Enter one positive amount, such as 8000 or 8k.");
  await page.getByLabel("Extra price").fill("8k");
  await page.getByLabel("Extra time").fill("3 days");
  const warning = await page.locator("#extra-check").innerText();
  await page.locator(".change-price").evaluate((el) => el.scrollIntoView({ block: "center" }));
  await shot("9b-price-a-change");
  await button("Copy change-order message").click();
  const sent = await page.evaluate(() => navigator.clipboard.readText());
  if (!sent.includes("Extra price for these changes: ₹8,000\nExtra time: 3 days\n")) throw new Error(sent);
  await page.reload();
  await page.locator(".change-price").waitFor();
  same(await page.getByLabel("Extra price").inputValue(), "8k");
  await button("Client agreed: save version 2").click();
  await page.locator(".saved-version summary", { hasText: "Version 2" }).waitFor();
  await page.locator(".saved-version summary").click();
  same(await page.locator(".saved-version p").innerText(), "Agreed for version 2: ₹8,000 extra, 3 days");
  // The new total is the price from now on.
  same(await page.locator("#quote-price").inputValue(), "₹53,000");
  same(await page.locator(".verdict strong").innerText(), "Blocked");
  same(await page.locator("#later").inputValue(), "");
  return warning;
});
await check("Scope changes · local rules can take over from a slow AI", async () => {
  await locally("Need a website. 5 pages with login. Budget under 50k.");
  await button("Save as version 1").click();
  let answer;
  await page.route("**/api/analyze", async (route) => { await new Promise((done) => { answer = done; }); await route.fulfill({ status: 500, json: {} }).catch(() => {}); });
  await page.locator("#later").fill("Add a gallery. Drop the login.");
  await button("Find changes with AI").click();
  await page.getByRole("button", { name: "Comparing…" }).waitFor();
  await button("Find changes locally").click();
  await page.locator(".change-list").waitFor();
  await button("Find changes with AI").waitFor();
  const before = await page.locator(".change-list").innerText();
  answer();
  await page.waitForTimeout(300);
  await page.unroute("**/api/analyze");
  if (!before.includes("Read by local rules.")) throw new Error(before);
  same(await page.locator(".change-list").innerText(), before);
  return changes();
});
await check("Scope changes · a slow AI gives way to local rules, then gets a longer try", async () => {
  await locally("Need a website. 5 pages with login. Budget under 50k.");
  await button("Save as version 1").click();
  await page.route("**/api/analyze", () => {});
  await page.locator("#later").fill("Add a gallery. Drop the login.");
  await button("Find changes with AI").click();
  const note = page.locator(".change-list > .group-note").first();
  await note.waitFor({ timeout: 12_000 });
  const seen = await note.innerText();
  if (!seen.startsWith("AI is slow right now.")) throw new Error(seen);
  same(await page.locator(".change-added li strong").innerText(), "Features · gallery");
  await page.unroute("**/api/analyze");
  await button("Try AI again").click();
  await note.filter({ hasText: "Read by AI" }).waitFor();
  await button("Find changes with AI").waitFor();
  return seen;
});
await check("Scope changes · no network falls back to local rules and says so", async () => {
  await page.locator("#later").fill("Add a gallery.");
  await context.setOffline(true);
  await button("Find changes with AI").click();
  const note = await page.locator(".change-list > .group-note").first().innerText();
  await context.setOffline(false);
  same(await page.locator(".change-added li strong").innerText(), "Features · gallery");
  return note;
});

await check("Booking form · confirm exact removal across modes, refresh and repeat", async () => {
  await fresh();
  await page.locator("#request").fill("Need a website with a booking form.");
  await button("Check with AI").click();
  await page.locator(".results").waitFor();
  await openSteps();
  await button("Save as version 1").click();
  await page.locator("#later").fill("Add a gallery. Drop booking.");
  await button("Find changes locally").click();
  const save = button("Client agreed: save version 2");
  await page.getByText(/Before saving, confirm whether to remove/).waitFor();
  same(await save.isDisabled(), true);
  const follow = "Add a gallery. Drop the booking form. Maybe add login later.";
  await page.locator("#later").fill(follow);
  await button("Find changes locally").click();
  await page.locator(".change-dropped").waitFor();
  same(await page.locator(".change-dropped li strong").innerText(), "Features · booking form");
  await save.click();
  await page.locator(".saved-version summary").filter({hasText:"Version 2"}).waitFor();
  await page.reload();
  await page.locator(".saved-version").waitFor();
  await openSteps();
  const share = (await page.locator(".client-preview label").allTextContents()).map(s => s.trim());
  for (const line of ["Features · gallery", "Not included · booking form", "To confirm · Features · login"])
    same(share.includes(line), true);
  same(share.some(s => s.startsWith("Features ·") && s.includes("booking")), false);
  await page.locator("#later").fill(follow);
  await button("Find changes locally").click();
  await page.getByText("No decided change to version 2.").waitFor();
  return share.join(" / ");
});

await check("Agreed changes survive refresh, update the share lines and print the same brief", async () => {
  await locally("Need a website. 5 pages with login. Budget under 50k.");
  await button("Save as version 1").click();
  const message = "Please also add a gallery. Drop the login. Make it 7 pages now. Maybe a cart.";
  await page.locator("#later").fill(message);
  await button("Find changes locally").click();
  await page.locator(".change-list").waitFor();
  await page.reload();
  await page.locator(".change-list").waitFor();
  same(await page.locator("#later").inputValue(), message);
  await button("Client agreed: save version 2").click();
  await page.locator(".saved-version summary").filter({hasText:"Version 2"}).waitFor();
  await page.reload();
  await page.locator(".saved-version").waitFor(); await openSteps();
  const share = await page.locator(".client-preview label").allTextContents();
  for (const expected of ["Pages · 7 pages","Features · gallery","Not included · login","To confirm · Features · cart"])
    if (!share.some(s=>s.trim() === expected)) throw Error(share.join(" / "));
  same((await page.locator(".print-checks li").allTextContents()).join("|"),"Website|7 pages|Gallery|Not included: login");
  await button("Copy as Markdown").click();
  const md = await page.evaluate(() => navigator.clipboard.readText());
  if (!md.includes("7 pages") || !md.includes("gallery") || !md.includes("Not included")) throw Error(md);
  await page.locator("#later").fill(message);
  await button("Find changes locally").click();
  await page.getByText("No decided change to version 2.").waitFor();
  same(await button("Client agreed: save version 3").count(),0);
  await shot("updated-scope");
  return share.join(" / ");
});

await check("Restricted access survives reload and a signed client review", async () => {
  await locally("Need a website with a contact form. Login only for admins.");
  await page.reload();
  await page.locator(".results").waitFor();
  await openSteps();
  same(await page.getByLabel("Features · Login", {exact:true}).count(), 0);
  const client = await signedReview(["To confirm · Features · Login only for admins"]);
  same(await client.locator("legend .chip").innerText(), "To confirm");
  await client.getByText("Features · Login only for admins", {exact:false}).first().waitFor();
  await client.getByLabel("Approve", {exact:true}).check();
  await client.close();
  return "one restricted line, no unrestricted login";
});

await check("Previous work, issue reports and negated removals stay out of signed decisions", async () => {
  for (const phrase of ["We had login on the previous site.", "Leave out login issues.", "We don't need to drop login."]) {
    await locally("Need a website with a contact form. " + phrase);
    await page.getByLabel("Features · contact form", {exact:true}).waitFor();
    for (const prefix of ["Features", "Not included", "To confirm · Features"]) {
      same(await page.getByLabel(prefix + " · login", {exact:true}).count(), 0);
    }
  }
  return "three unsafe login decisions blocked";
});

await check("Two omitted features stay out of approval, including after a refresh", async () => {
  await locally("Need a website with a contact form. Leave out login and blog. 5 pages by 20 February. I will supply the text and photos. Done when live on my domain. Budget under ₹50k.");
  await page.locator("#quote-price").fill("49000");
  await page.reload();
  await page.locator(".results").waitFor();
  await openSteps();
  for (const name of ["login","blog"]) {
    await page.getByLabel("Not included · " + name,{exact:true}).waitFor();
    same(await page.getByLabel("Features · " + name,{exact:true}).count(),0);
  }
  await page.getByLabel("Features · contact form",{exact:true}).waitFor();
  return "login and blog both excluded";
});

await check("Two more pages with two removals survives save, reload and numeric replay", async () => {
  await locally("Need a website with a contact form. Add a gallery. 5 pages.");
  await button("Save as version 1").click();
  await page.locator("#later").fill("Two more pages. Leave out gallery and contact form.");
  await button("Find changes locally").click();
  await page.locator(".change-changed").waitFor();
  same(await page.locator(".change-changed li strong").innerText(),"Pages · 5 pages → Pages · 7 pages");
  same(await page.locator(".change-dropped li strong").count(),2);
  await button("Client agreed: save version 2").click();
  await page.reload();
  await page.locator(".saved-version").waitFor();
  await openSteps();
  await page.locator("#step-decisions .item-why").filter({hasText:"5 + 2 = 7 pages"}).waitFor();
  for (const name of ["gallery","contact form"]) {
    await page.getByLabel("Not included · " + name,{exact:true}).waitFor();
    same(await page.getByLabel("Features · " + name,{exact:true}).count(),0);
  }
  await page.locator("#later").fill("2 more pages.");
  await button("Find changes locally").click();
  await page.getByText(/This relative message already set/).waitFor();
  same(await button("Client agreed: save version 3").count(),0);
  return "5 + 2 = 7, two removals, replay blocked";
});

await check("Scope changes · relative total, replay and explicit exception", async () => {
  await locally("Need a website. 5 pages with login and checkout. Budget under ₹50k.");
  await button("Save as version 1").click();
  await page.locator("#later").fill("We want 2 more pages.");
  await button("Find changes locally").click();
  await page.locator(".change-changed").waitFor();
  same(await page.locator(".change-changed li strong").innerText(),"Pages · 5 pages → Pages · 7 pages");
  await button("Client agreed: save version 2").click();
  await page.reload();
  await page.locator(".saved-version").waitFor(); await openSteps();
  // The print sheet also contains the calculation. Assert the visible
  // decision row specifically, and confirm no model request is started.
  const calculation = page.locator("#step-decisions .item-why").filter({hasText:"5 + 2 = 7 pages"});
  await calculation.waitFor();
  let modelCalls = 0;
  const count = req => { if (req.url().endsWith("/api/analyze")) modelCalls++; };
  page.on("request",count);
  await button("Check locally").click();
  await calculation.waitFor();
  await button("Check with AI").click();
  await calculation.waitFor();
  same(modelCalls,0);
  page.off("request",count);
  same((await page.locator(".print-checks li").allTextContents()).includes("7 pages"),true);
  await page.locator("#later").fill("We want 2 more pages.");
  await button("Find changes locally").click();
  await page.getByText(/This relative message already set/).waitFor();
  same(await button("Client agreed: save version 3").count(),0);
  await page.locator("#later").fill("Keep everything except guest checkout.");
  await button("Find changes locally").click();
  await page.locator(".change-dropped").waitFor();
  same(await page.locator(".change-dropped li strong").innerText(),"Features · checkout");
  await shot("scope-relative-replay");
  return changes();
});

// ------------------------------------------------ voice notes

// One second of a quiet tone, as a real .wav file.
function wav(volume = 3000) {
  const rate = 8000, data = Buffer.alloc(rate * 2);
  for (let i = 0; i < rate; i++) data.writeInt16LE(Math.round(volume * Math.sin(i / 3)), i * 2);
  const head = Buffer.alloc(44);
  head.write("RIFF", 0); head.writeUInt32LE(36 + data.length, 4); head.write("WAVEfmt ", 8); head.writeUInt32LE(16, 16); head.writeUInt16LE(1, 20); head.writeUInt16LE(1, 22);
  head.writeUInt32LE(rate, 24); head.writeUInt32LE(rate * 2, 28); head.writeUInt16LE(2, 32); head.writeUInt16LE(16, 34); head.write("data", 36); head.writeUInt32LE(data.length, 40);
  return Buffer.concat([head, data]);
}
const replay = (value) => page.locator(".item").filter({ has: page.locator(".item-value", { hasText: new RegExp(`^${value}$`) }) }).getByRole("button", { name: /^Replay/ });
const voice = (name, buffer) => page.locator("#request-voice").setInputFiles({ name, mimeType: "audio/wav", buffer });
await check("Hindi and Hinglish · recheck amounts and exclusions after edits", async () => {
  // Replay the 29 December production transcripts without sending any audio.
  for (const [text, correction] of [
    ["मुझे साथ पेज की मेब साइट चाहे, लोग नहीं चाहे, बज़त 40 फ़गार रूप यहे.", "मुझे सात पेज की वेबसाइट चाहिए। लॉगिन नहीं चाहिए। बजट चालीस हजार रुपये है।"],
    ["मुझे एक मेब साइट चाहे विद अ कंटक्ट फॉर्म अबी लॉगिन मतलगादा 5 पेज़ेस प्लीज", "मुझे एक वेबसाइट चाहिए with a contact form. अभी लॉगिन मत लगाना। Five pages please."],
  ]) {
    await fresh();
    await page.route("**/api/transcribe", route=>route.fulfill({json:{ok:true,text,unsure:false,cues:[]}}),{times:1});
    await voice("note.wav",wav());
    await page.getByLabel("Spoken language").selectOption("hi");
    await button("I have permission, transcribe").click();
    const verify = page.getByLabel(/I checked the numbers/);
    const use = button("Use reviewed transcript");
    await verify.waitFor();
    const warning = page.getByText(/may contain a negative|has no clear page count/);
    await warning.waitFor();
    await shot(text.includes("साथ") ? "hindi-warning" : "hinglish-warning");
    same(await use.isDisabled(),true);
    await verify.check();
    same(await use.isEnabled(),true);
    await page.getByLabel("Review transcript").fill(correction);
    same(await warning.count(),0);
    same(await use.isDisabled(),true);
    await verify.check();
    await use.click();
    same(await page.locator("#request").inputValue(),correction);
    await button("Correct the transcript").click();
    same(await use.isDisabled(),true);
  }
  return "2 corrected transcripts, edits reset verification";
});

await check("Voice note · transcript goes in the box, can be edited, then checked", async () => {
  await fresh();
  await voice("note.wav", wav());
  await page.getByLabel("Spoken language").selectOption("hi");
  same(await page.getByText(/Hindi and Hinglish can lose numbers/).isVisible(), true);
  same(await page.locator("#request").inputValue(), "");
  await button("I have permission, transcribe").click();
  await page.locator(".voice-done").waitFor();
  same((await page.locator(".voice-done").innerText()).includes("amounts in rupees"),true);
  same(await page.locator("#request").inputValue(), "");
  await page.locator(".voice-cue").last().click();
  await button("Use reviewed transcript").click();
  same(await page.locator("#request").inputValue(), "Website chahiye with login. Maybe blog later.");
  await page.waitForFunction(() => document.querySelector(".voice audio")?.duration > 0.9);
  await shot("10-voice-note");
  await page.locator("#request").fill("Website chahiye with login. Maybe blog later. 5 pages.");
  await button("Check locally").click();
  // Typed words have no moment in the recording. Spoken ones play from theirs.
  same(await replay("5 pages").count(), 0);
  await replay("blog").click();
  await page.waitForFunction(() => document.querySelector(".voice audio").currentTime >= 0.5);
  return same(await shown(), "confirmed 5 pages; confirmed login; confirmed website; unclear blog");
});
await check("Voice note · a later note is compared, and each change plays its own moment", async () => {
  await locally(`${N}5 pages.`);
  await button("Save as version 1").click();
  const changes = step("step-changes");
  await page.locator("#later-voice").setInputFiles({ name: "later.wav", mimeType: "audio/wav", buffer: wav() });
  await button("I have permission, transcribe").click();
  await changes.getByLabel("Review transcript").fill("Website chahiye with login and gallery. Maybe blog later.");
  await button("Use reviewed transcript").click();
  await button("Find changes locally").click();
  await page.locator(".change-list").waitFor();
  const row = (text) => page.locator(".change-group li", { hasText: text }).getByRole("button", { name: /^Replay/ });
  same(await row("Features · gallery").innerText(), "Replay 0:00 in the voice note · corrected in the transcript");
  await row("Features · blog").click();
  await page.waitForFunction(() => document.querySelector("#step-changes audio").currentTime >= 0.5);
  await changes.evaluate((el) => el.scrollIntoView({ block: "start" }));
  await shot("voice-changes");
  await button("Copy change-order message").click();
  const order = await page.evaluate(() => navigator.clipboard.readText());
  if (!order.includes('Features · gallery (your voice note, 0:00: "Website chahiye with login and gallery")')) throw new Error(order);
  // Agreed changes keep their evidence in the decisions, until the recording is discarded.
  await button("Client agreed: save version 2").click();
  await page.locator(".saved-version summary").filter({ hasText: "Version 2" }).waitFor(); await openSteps();
  same(await replay("gallery").count(), 1);
  same(await replay("5 pages").count(), 0);
  await changes.getByRole("button", { name: "Discard recording" }).click();
  same(await page.getByRole("button", { name: /^Replay/ }).count(), 0);
  return order.split("\n")[3];
});
await check("Voice note · cancel keeps the recording local, corrections reach the draft", async () => {
  await fresh();
  let uploads = 0;
  const count = req => { if (req.url().endsWith("/api/transcribe")) uploads++; };
  page.on("request",count);
  await voice("note.wav",wav());
  await button("Discard recording").click();
  same(uploads,0);
  await voice("note.wav",wav());
  await button("I have permission, transcribe").click();
  // Too long for a link, so the text itself is offered.
  await page.getByLabel("Review transcript").fill("Website chahiye with login. ".repeat(250));
  await button("Copy transcript as text").click();
  const transcript = await page.evaluate(()=>navigator.clipboard.readText());
  if (!transcript.includes("Website chahiye with login.") || !transcript.includes("Reply with the corrected text")) throw Error(transcript);
  await page.getByLabel("Review transcript").fill("Website with no login.");
  await button("Use reviewed transcript").click();
  same(await page.locator("#request").inputValue(),"Website with no login.");
  same(uploads,1);
  page.off("request",count);
});
await check("Voice note · the client corrects the transcript on their own page", async () => {
  await fresh();
  await page.locator("#request").fill("From our call:");
  await voice("note.wav", wav());
  await button("I have permission, transcribe").click();
  await page.locator(".voice-done").waitFor();
  const [client] = await Promise.all([context.waitForEvent("page"), page.getByRole("link", { name: "Open the client's page" }).click()]);
  watch(client);
  const box = client.getByLabel("Your voice note, in writing");
  same(await box.inputValue(), "Website chahiye with login. Maybe blog later.");
  await client.getByText("No corrections.", { exact: false }).waitFor();
  await box.fill("Website chahiye, no login. Maybe blog later.");
  await client.reload();
  same(await box.inputValue(), "Website chahiye, no login. Maybe blog later.");
  const seen = same(await client.locator(".corrections").innerText(), "1 correction\n“with” is now “no”");
  await shot("client-transcript", client);
  await button("Copy my reply", client).click();
  const reply = await client.evaluate(() => navigator.clipboard.readText());
  await client.close();
  await page.bringToFront();
  await page.getByLabel("Review transcript").click();
  await page.keyboard.press("ControlOrMeta+v");
  same(await page.getByLabel("Review transcript").inputValue(), "Website chahiye, no login. Maybe blog later.");
  await page.getByText("This is the text your client sent back.").waitFor();
  await page.locator(".voice").scrollIntoViewIfNeeded();
  await shot("voice-corrected");
  await button("Use reviewed transcript").click();
  same(await page.locator("#request").inputValue(), "From our call:\nWebsite chahiye, no login. Maybe blog later.");
  // A second correction replaces the first text.
  await button("Correct the transcript").click();
  await page.getByLabel("Review transcript").fill("Website chahiye, no login. Maybe gallery later.");
  await button("Use reviewed transcript").click();
  same(await page.locator("#request").inputValue(), "From our call:\nWebsite chahiye, no login. Maybe gallery later.");
  await button("Check locally").click();
  await page.locator(".results").waitFor(); await openSteps();
  same(await shown(), "confirmed website; confirmed, excluded no login; unclear gallery");
  same(await replay("gallery").innerText(), "Replay 0:00 in the voice note · corrected in the transcript");
  // The same reply isn't an extra message from the client.
  await page.locator("#reply").fill(reply);
  await button("Add reply and check again").click();
  await page.getByText("This is a corrected voice note", { exact: false }).waitFor();
  same((await page.locator("#request").inputValue()).split("\n").length, 2);
  return seen.replace("\n", ": ");
});
await check("Voice note · a cut transcript link opens nothing", async () => {
  await page.goto(`${base}/transcript#t1=%%%`);
  await page.getByRole("heading", { name: "This link is incomplete" }).waitFor();
  await page.goto(`${base}/transcript#t1=V2Vic2l0ZQ`);
  same(await page.getByLabel("Your voice note, in writing").inputValue(), "Website");
});
const stored = () => page.evaluate(() => Object.keys(sessionStorage).filter((k) => k.startsWith("briefready:voice")).length);
await check("Voice note · a refresh keeps the recording, the transcript and its replay buttons", async () => {
  await fresh();
  await voice("note.wav", wav());
  await page.getByLabel("Spoken language").selectOption("hi");
  await page.waitForFunction(() => sessionStorage.getItem("briefready:voice:request-voice:audio"));
  await page.reload();
  same(await page.getByLabel("Spoken language").inputValue(), "hi");
  await button("I have permission, transcribe").click();
  await page.getByLabel("Review transcript").fill("Website chahiye with login. Maybe gallery later.");
  await page.reload();
  same(await page.getByLabel("Review transcript").inputValue(), "Website chahiye with login. Maybe gallery later.");
  same(await page.locator(".corrections li").innerText(), "“blog” is now “gallery”");
  await button("Use reviewed transcript").click();
  await button("Check locally").click();
  await page.locator(".results").waitFor();
  await page.reload();
  await page.locator(".results").waitFor(); await openSteps();
  await replay("gallery").click();
  await page.waitForFunction(() => document.querySelector(".voice audio").currentTime >= 0.5);
  same(await stored(), 2);
  await button("Clear").click();
  await page.reload();
  same([await stored(), await page.locator(".voice audio").count()].join(), "0,0");
});
await check("Voice note · a later note survives a refresh and an edited request, but not a new project", async () => {
  await locally(`${N}5 pages.`);
  await button("Save as version 1").click();
  await page.locator("#later-voice").setInputFiles({ name: "later.wav", mimeType: "audio/wav", buffer: wav() });
  await button("I have permission, transcribe").click();
  await button("Use reviewed transcript").click();
  await button("Find changes locally").click();
  await page.locator(".change-list").waitFor();
  await page.reload();
  await page.locator(".change-list").waitFor(); await openSteps();
  same(await page.locator(".change-group .replay").count(), 2);
  // Editing the request folds the later steps away until it is checked again.
  await page.locator("#request").fill(`${N}5 pages. Thanks.`);
  same(await page.locator("#later-voice").count(), 0);
  await button("Check locally").click();
  await page.locator("#step-changes audio").waitFor({ state: "attached" });
  same(await stored(), 2);
  await locally("Need a logo. Budget 5k.");
  same(await stored(), 0);
});
await check("Voice note · a recording too big to keep says so", async () => {
  await fresh();
  await voice("long.wav", Buffer.concat([wav(), Buffer.alloc(3_000_000)]));
  await page.getByText("This recording is too big to survive a refresh.", { exact: false }).waitFor();
  same(await stored(), 0);
  await page.reload();
  same([await stored(), await page.locator(".voice audio").count()].join(), "0,0");
});
await check("Voice note · the sample recording plays and is transcribed without a file", async () => {
  await fresh();
  await button("Try a sample recording").click();
  await page.waitForFunction(() => document.querySelector(".voice audio")?.duration > 5);
  same(await page.getByLabel("Spoken language").inputValue(), "en");
  same(await button("I have permission, transcribe").count(), 0);
  await shot("10-sample-voice");
  await button("Transcribe the sample").click();
  await page.locator(".voice-done").waitFor();
  await button("Use reviewed transcript").click();
  same(await page.locator("#request").inputValue(), "Website chahiye with login. Maybe blog later.");
  await button("Discard recording").click();
  await button("Try a sample recording").waitFor();
  // A real recording still asks for the speaker's permission.
  await voice("note.wav", wav());
  await button("I have permission, transcribe").waitFor();
  same(await button("Try a sample recording").count(), 0);
  return page.locator(".voice-row p").innerText();
});
await check("Voice note · silence isn't turned into words", async () => {
  await fresh();
  await voice("silence.wav", wav(0));
  await button("I have permission, transcribe").click();
  const error = page.locator(".intake .voice-error");
  await error.filter({ hasText: "No speech was heard" }).waitFor();
  same(await page.getByLabel("Review transcript").count(), 0);
  same(await page.locator("#request").inputValue(), "");
  await shot("12-silent-recording");
  return error.innerText();
});
await check("Voice note · wrong, empty and oversized files, and no network", async () => {
  await fresh();
  const seen = [];
  const error = page.locator(".intake .voice-error");
  for (const [name, buffer, want] of [["photo.ogg", Buffer.from("\x89PNG not audio at all"), "isn't an audio file"], ["empty.ogg", Buffer.alloc(0), "empty"], ["long.wav", Buffer.concat([wav(), Buffer.alloc(4_000_000)]), "4 MB"]]) {
    await voice(name, buffer);
    await error.filter({ hasText: want }).waitFor();
    seen.push(await error.innerText());
  }
  await context.setOffline(true);
  await voice("note.wav", wav());
  await button("I have permission, transcribe").click();
  await error.filter({ hasText: "Couldn't reach" }).waitFor();
  await context.setOffline(false);
  same(await page.locator("#request").inputValue(), "");
  return seen.join(" / ");
});

// ------------------------------------------------ page layout and exports

await check("A reversed feature blocks Safe even with a complete brief", async () => {
  await locally("Need a website with a contact form. Add login. No login. 5 pages by 20 February. I will supply the text and photos. Done when live on my domain. Budget under ₹50k.");
  await page.locator("#quote-price").fill("49000");
  const verdict = await page.locator(".verdict").innerText();
  same(verdict.startsWith("Ask first"),true);
  same(verdict.includes("requested and then excluded"),true);
  return verdict;
});
await check("Rejections stay excluded in the price check and after reload", async () => {
  const request = "Need a website with a contact form. Keep login out of this build. 5 pages by 20 February. I will supply the text and photos. Done when live on my domain. Budget under ₹50k.";
  await locally(request);
  await page.locator("#quote-price").fill("49000");
  await page.reload();
  await page.locator(".results").waitFor();
  await openSteps();
  same(await page.getByLabel("Not included · login",{exact:true}).count(),1);
  same(await page.getByLabel("Features · contact form",{exact:true}).count(),1);
  same(await page.getByLabel("Features · login",{exact:true}).count(),0);
  // Simulate a draft saved by an older deployment with inverted polarity.
  await page.evaluate(()=>{
    const saved = JSON.parse(sessionStorage.getItem("briefready:v2"));
    saved.result.items.find(i=>i.value==="login").polarity="include";
    sessionStorage.setItem("briefready:v2", JSON.stringify(saved));
  });
  await page.reload();
  await page.getByText(/Conflicting scope for/).waitFor();
  same((await page.locator(".verdict").innerText()).startsWith("Not yet"),true);
  same(await button("Create signed link").count(),0);
  await button("Check locally").click();
  await openSteps();
  await page.getByLabel("Not included · login",{exact:true}).waitFor();
  return "old draft blocked, recheck restores exclusion";
});

await check("Client can approve one feature and change another independently", async () => {
  await locally("Need a website. Add a contact form and gallery. No login or blog.");
  const tick = name=>page.getByLabel(name,{exact:true});
  await tick("Features · contact form").check();
  await tick("Features · gallery").check();
  await tick("Not included · login").check();
  same(await tick("Not included · blog").isChecked(),false);
  await shot("independent-features");
  await button("Create signed link").click();
  const [client] = await Promise.all([context.waitForEvent("page"), page.getByRole("link",{name:"Open client view"}).click()]);
  watch(client);
  const row = name=>client.locator("fieldset").filter({hasText:name});
  await row("Features · contact form").getByLabel("Approve").check();
  await row("Features · gallery").getByLabel("Change",{exact:true}).check();
  await row("Not included · login").getByLabel("Approve").check();
  same(await client.locator("legend").count(),3);
  await shot("independent-decisions",client);
  await button("Copy my reply",client).click();
  const reply=await client.evaluate(()=>navigator.clipboard.readText());
  for(const line of ["Approve · Features · contact form","Change · Features · gallery","Approve · Not included · login"]) same(reply.includes(line),true);
  await client.close();
  await page.bringToFront();
  await page.locator("#reply").fill(reply);
  await button("Add reply and check again").click();
  await page.locator(".item-unclear",{hasText:"gallery"}).first().waitFor();
  const results = await shown();
  same(results.includes("confirmed contact form"),true);
  same(results.includes("unclear gallery"),true);
  return results;
});

await check("Deferred work is only offered as a question after refresh", async () => {
  await locally("Need a website. We postponed login.");
  await page.reload();
  await page.locator(".results").waitFor();
  await openSteps();
  await page.getByText("Create a client review link").click();
  const pending = page.getByLabel("To confirm · Features · login", {exact:true});
  same(await pending.isChecked(), false);
  same(await page.getByLabel("Features · login", {exact:true}).count(), 0);
  await pending.check();
  await button("Create signed link").click();
  const [client] = await Promise.all([context.waitForEvent("page"), page.getByRole("link",{name:"Open client view"}).click()]);
  watch(client);
  const legend = client.locator("legend").filter({hasText:"Features · login"});
  await legend.waitFor();
  same(await legend.locator(".chip").innerText(),"To confirm");
  same(await client.locator("legend").count(),1);
  await client.close();
  return "To confirm · Features · login";
});

await check("Historical and withdrawn features cannot pass the price check", async () => {
  const messages = [
    ["Login was in the old quote.", "login"],
    ["We have decided to postpone login.", "login"],
    ["We postponed login.", "login"],
    ["The previous proposal included a blog.", "blog"],
    ["We used to need a cart.", "cart"],
    ["We discussed adding login.", "login"],
    ["We wanted a blog before, not now.", "blog"],
    ["We wanted a cart last time.", "cart"],
    ["Our customers keep asking for an app but we have no plans to build one.", "app"],
    ["We need a cart. That's no longer the case.", "cart"],
  ];
  const seen = [];
  for (const [message, value] of messages) {
    const items = await locally(`Need a website with a contact form. ${message} 5 pages by 20 February. I will supply the text and photos. Done when live on my domain. Budget under ₹50k.`);
    same(items.includes("unclear " + value), true);
    same(items.includes("confirmed " + value), false);
    await page.locator("#quote-price").fill("49000");
    const verdict = await page.locator(".verdict").innerText();
    same(verdict.startsWith("Ask first"), true);
    seen.push(value + " · " + verdict.replace(/\s+/g, " "));
  }
  return seen.join(" / ");
});

await check("No more than includes the boundary and separates the advance", async () => {
  await locally("Need a website. No more than ₹50,000 including GST. 50% advance.");
  const price = page.locator("#quote-price");
  await price.fill("50000");
  same((await page.locator(".quote-check").innerText()).includes("at most ₹50,000 including GST"), true);
  same(await page.locator(".maybe-missed").count(), 0);
  const at = await page.locator(".verdict").innerText();
  same(at.includes("₹50,000 fits"), true);
  same((await page.locator(".quote-check").innerText()).includes("50% advance"), true);
  await price.fill("50001");
  const over = await page.locator(".verdict").innerText();
  same(over.startsWith("Blocked"), true);
  return [at, over].join(" / ");
});

await check("A request the rules missed is listed before the price", async () => {
  await locally(`${N}Donation page is a must. We run a dental clinic.`);
  const list = page.locator(".quote-check .maybe-missed");
  const line = (await list.innerText()).replace(/\s+/g, " ");
  same(line, "The brief may be missing this “Donation page is a must” · added as a question Ask the client, or change it under Edit.");
  await shot("missed-request");
  await list.getByRole("button").click();
  same(await page.locator("#step-edit").getAttribute("open") !== null, true);
  await locally(`${N}Under 50k. Free returns page, 3 design options.`);
  same(await list.locator("li").allInnerTexts().then((t) => t.join()), "“Free returns page” · added as a question,“3 design options” · added as a question");
  same(await page.evaluate(() => !!(document.querySelector(".maybe-missed").compareDocumentPosition(document.querySelector("#quote-price")) & 4)), true);
  await page.locator("#quote-price").fill("49000");
  same(/^Ask first/.test(await page.locator(".verdict").innerText()), true);
  await locally(`${N}Login is a must. We run a dental clinic.`);
  same(await list.count(), 0);
  return line;
});
await check("Step pills open and reach each step", async () => {
  await locally(`${N}Maybe login later.`);
  const pills = page.getByRole("navigation", { name: "Steps" }).getByRole("link");
  const names = await pills.allInnerTexts();
  for (const [i, id] of ["step-decisions", "step-edit", "step-ask", "step-share", "step-changes"].entries()) {
    await step(id).evaluate((el) => { el.open = false; });
    await pills.nth(i).click();
    await page.waitForFunction((id) => { const el = document.getElementById(id), r = el.getBoundingClientRect(); return el.open && r.top >= 0 && r.top < innerHeight - 40; }, id);
  }
  return names.map((n) => n.replace(/\s+/g, " ")).join(" | ");
});
await check("A refresh keeps the typed request, the price and an unsent reply, and Clear removes them", async () => {
  const request = `${N}Budget under 50k. Maybe a blog later.`;
  const holds = (selector, value) => page.waitForFunction(([s, v]) => document.querySelector(s)?.value === v, [selector, value]);
  await fresh();
  await page.locator("#request").fill(request);
  await page.reload();
  await holds("#request", request);
  await button("Check locally").click();
  await page.locator("#quote-price").fill("45000");
  await openSteps();
  await page.locator("#reply").fill("Yes, add the blog.");
  await page.reload();
  await holds("#quote-price", "45000");
  await holds("#reply", "Yes, add the blog.");
  // The client's answer belongs to the same project, so the price stays.
  await openSteps();
  await button("Add reply and check again").click();
  await page.waitForFunction(() => document.querySelector("#request").value.includes("Yes, add the blog."));
  const verdict = await page.locator(".verdict").innerText();
  await holds("#quote-price", "45000");
  await button("Clear").click();
  await page.reload();
  await ready(page);
  await holds("#request", "");
  same(await page.locator(".results").count(), 0);
  return verdict.replace(/\s+/g, " ");
});
await check("Turning a phone sideways keeps the open step and what was typed in it", async () => {
  try {
    await page.setViewportSize({ width: 844, height: 390 });
    await locally(`${N}Maybe a blog later.`);
    await page.locator("#reply").fill("Yes, add the blog.");
    for (const [width, height] of [[390, 844], [844, 390]]) {
      await page.setViewportSize({ width, height });
      await page.waitForTimeout(100);
      same(await page.locator("#reply").isVisible(), true);
    }
    return same(await page.locator("#reply").inputValue(), "Yes, add the blog.");
  } finally {
    await page.setViewportSize({ width: 1280, height: 900 });
  }
});
await check("Results open short, with one next action and work in progress left open", async () => {
  const opened = () => page.locator("details.review-step[open]").evaluateAll((all) => all.map((d) => d.id).join());
  await fresh();
  await page.locator("#request").fill(`${N}Contact form. 5 pages. Budget under ₹50k. Maybe a blog.`);
  await button("Check locally").click();
  await page.locator(".results").waitFor();
  same(await opened(), "step-decisions");
  same(await page.locator("#step-decisions h3").allInnerTexts().then((all) => all.map((t) => t.split(/\s/)[0]).join()), "Unclear,Missing,Confirmed");
  const row = page.locator(".group-confirmed .item").first();
  same(await row.locator(".item-why").count(), 0);
  await row.locator(".item-main").click();
  same(await row.locator(".item-why").count(), 1);
  const screens = await page.locator(".results").evaluate((el) => el.getBoundingClientRect().height / innerHeight);
  await page.evaluate(() => window.scrollTo(0, document.querySelector(".results").offsetTop));
  await shot("17-short-results");
  await page.locator(".next-action button").click();
  await page.locator("#step-ask #reply").waitFor();
  same(await opened(), "step-decisions,step-ask");
  await page.locator(".step-nav a", { hasText: "Changes" }).click();
  await button("Save as version 1").click();
  await page.reload();
  await page.locator(".saved-version").waitFor();
  same(await opened(), "step-decisions,step-changes");
  return `${screens.toFixed(1)} screens`;
});
await check("What the checks blocked is shown at the top", async () => {
  await fresh();
  await page.locator("#request").fill(text);
  await button("Check with AI").click();
  await page.locator(".source-live").waitFor(); await openSteps(page);
  const line = await page.locator(".blocked-line > strong").innerText();
  await button("Compare with a plain prompt").waitFor();
  await button("See before and after").click();
  await page.locator(".checks-table").waitFor();
  await page.evaluate(() => window.scrollTo(0, document.querySelector(".results").offsetTop));
  await shot("11-top-of-results");
  return same(line, "2 items held back until the client agrees");
});
await check("The banner never boasts about something the client asked for", async () => {
  const ask = async (words) => {
    await fresh();
    await page.locator("#request").fill(words);
    await button("Check with AI").click();
    await page.locator(".source-live").waitFor(); await openSteps(page);
    return page.locator(".blocked-line > strong").innerText();
  };
  same(await ask("Bhai ek online store banana hai sarees ke liye, razorpay chahiye"), "Nothing had to be held back");
  same(await shown(), "confirmed online store; confirmed razorpay");
  await page.evaluate(() => window.scrollTo(0, document.querySelector(".results").offsetTop));
  await shot("13-online-store");
  // The AI gave the noticeboard a name that doesn't fit, so the client is asked about it.
  same(await ask("Need a website with a noticeboard."), "1 item needs the client’s answer");
  same(await shown(), "confirmed website; unclear noticeboard");
  const look = (await page.locator(".maybe-missed li").allInnerTexts()).join();
  same(look, "“noticeboard” · added as a question");
  await shot("14-check-label");
  return look;
});
await check("The banner agrees with the verdict when something is unclear", async () => {
  // The app is weighed but not counted as held back, because the client was describing an old one.
  await locally("I had an app made last year. Now I need a website.");
  same((await page.locator(".verdict span").innerText()).trim(), "1 unclear item could change the work");
  same(await page.locator(".blocked-line > strong").innerText(), "1 item needs the client’s answer");
  await shot("14-banner-agrees");
  return page.locator(".blocked-line > span").innerText();
});
await check("A Hindi request keeps the website, gallery, budget and “no login”", async () => {
  await fresh();
  await page.locator("#request").fill("दुकान के लिए एक वेब साइट चाहिए विद गैलरी, बजट 20,000 रुपए है, लोगिन नहीं चाहिए।");
  await button("Check with AI").click();
  await page.locator(".source-live").waitFor(); await openSteps(page);
  const live = same(await shown(), "confirmed 20,000 रुपए; confirmed gallery; confirmed website; confirmed, excluded no login");
  await page.evaluate(() => window.scrollTo(0, document.querySelector(".results").offsetTop));
  await shot("15-hindi");
  await button("Check locally").click();
  await page.locator(".source-local").waitFor(); await openSteps(page);
  return `${live} / ${await shown()}`;
});
await check("Create signed link is visible before a line is ticked", async () => {
  await locally(`${N}Maybe login later.`);
  await page.getByText("Create a client review link").click();
  const create = button("Create signed link");
  await create.scrollIntoViewIfNeeded();
  same(await create.isDisabled(), true);
  same(await page.locator("#link-hint").innerText(), "Tick at least one line first.");
  same(await page.getByLabel("Lock the link with a recipient code").isVisible(), true);
  await shot("16-link-before-ticking");
  await page.getByRole("button", { name: /^Tick all \d+ lines$/ }).click();
  same(await create.isDisabled(), false);
  same(await page.locator("#link-hint").count(), 0);
  await button("Clear all lines").click();
  same(await create.isDisabled(), true);
  await page.getByRole("button", { name: /^Tick all/ }).click();
  await create.click();
  return page.getByText(/^Signed link for version 1/).innerText();
});
await check("Share · ticks and the link survive a refresh, and a new project starts clean", async () => {
  await locally(`${N}Maybe login later.`);
  const tick = (name) => page.getByLabel(name, { exact: true }).first();
  same(await page.getByText("Want to suggest something?").count(), 1);
  await tick("Project · website").check();
  await tick("Lock the link with a recipient code").check();
  await page.locator("#link-days").selectOption("14");
  await button("Create signed link").click();
  const made = await page.locator(".link-made").innerText();
  const href = await page.locator(".link-made a").getAttribute("href");
  await page.reload();
  await page.locator(".results").waitFor(); await openSteps();
  same(await page.locator(".link-made").innerText(), made);
  same(await page.locator(".link-made a").getAttribute("href"), href);
  same([await tick("Project · website").isChecked(), await tick("To confirm · Features · login").isChecked(), await page.locator("#link-days").inputValue()].join(), "true,false,14");
  await button("Paste it in step 3").click();
  same(await page.evaluate(() => document.activeElement.id), "reply");
  // Another choice of lines needs another link.
  await tick("To confirm · Features · login").check();
  same(await page.locator(".link-made").count(), 0);
  await locally("Need a logo. Budget 5k.");
  same(await page.locator(".client-preview input:checked").count(), 0);
  return made.split("\n")[0];
});
await check("Quote verdict · missing details prevent a Safe verdict", async () => {
  await locally(`${N}Budget under ₹50k.`);
  await page.locator("#quote-price").fill("49999");
  const incomplete = (await page.locator(".verdict").innerText()).replace(/\s+/g," ");
  if (!incomplete.startsWith("Ask first") || !incomplete.includes("missing")) throw Error(incomplete);
  await shot("quote-ask-missing");
  await page.locator("#quote-price").fill("50000");
  same((await page.locator(".verdict").innerText()).replace(/\s+/g," "), "Blocked ₹50,000 breaks the client’s limit (under ₹50k)");
  await shot("quote-missing");
  return incomplete;
});
await check("Quote verdict · explicit USD rejects a rupee quote", async () => {
  await locally(`${N}Budget under USD 500.`);
  await page.locator("#quote-price").fill("₹499");
  await page.getByText("Use the client’s currency. No conversion is applied.").waitFor();
  if ((await page.locator(".verdict").innerText()).includes("Safe")) throw Error("wrong currency called safe");
  return page.locator(".quote-check [role=status]").innerText();
});
await check("Quote verdict · a plain budget gets a price check that asks and never blocks", async () => {
  await locally(`${N}Budget 40k + GST.`);
  same((await page.locator("label[for=quote-price]").innerText()).trim(), "Your price before GST · Client budget 40k + GST");
  await button("Try 40,000").click();
  same(await page.locator("#quote-price").inputValue(), "40000");
  await page.locator("#quote-price").fill("45000");
  await shot("quote-plain-budget");
  return same((await page.locator(".verdict").innerText()).replace(/\s+/g, " "), "Ask first 45,000 is above the client’s budget (40k + GST)");
});
await check("Quote verdict · blocked, ask first, safe", async () => {
  await locally(`${N}5 pages by 20 February. Contact form. I will supply the photos and text. Done when live on my domain. Budget under ₹50k.`);
  const seen = [];
  for (const price of ["", "50000", "49999"]) { await page.locator("#quote-price").fill(price); seen.push((await page.locator(".verdict").innerText()).replace(/\s+/g, " ")); }
  await shot("12-safe");
  return same(seen.join(" / "), "Enter your price to check it against the client’s limit (under ₹50k) / Blocked ₹50,000 breaks the client’s limit (under ₹50k) / Safe ₹49,999 fits (under ₹50k) and 0 unapproved items");
});
await check("Markdown copy and the print sheet", async () => {
  await button("Copy as Markdown").click();
  const md = await page.evaluate(() => navigator.clipboard.readText());
  if (!md.startsWith("# Project brief (draft)") || !md.includes("- **Budget:** under ₹50k")) throw new Error(md);
  await page.evaluate(() => { window.printed = 0; window.print = () => { window.printed++; }; });
  await button("Export PDF").click();
  same(await page.evaluate(() => window.printed), 1);
  await page.emulateMedia({ media: "print" });
  const visible = await page.evaluate(() => [...document.querySelector("main").children].filter((el) => getComputedStyle(el).display !== "none").map((el) => el.className).join());
  if (shots) await page.pdf({ path: `${shots}/project-brief.pdf`, format: "A4" });
  await page.emulateMedia({ media: null });
  return same(visible, "print-sheet print-only");
});
await check("A reply to an example says it used local rules and offers AI", async () => {
  await fresh();
  await page.locator(".sample").first().click();
  await page.locator(".results").waitFor(); await openSteps(page);
  await page.locator("#reply").fill("Please add a gallery.");
  await button("Add reply and check again").click();
  const note = await page.locator(".recheck p").innerText();
  await shot("13-recheck-notice");
  await button("Recheck with AI").click();
  await page.locator(".source-live").waitFor(); await openSteps(page);
  same(await page.locator(".recheck").count(), 0);
  return note;
});
await check("Broken review link", async () => {
  await page.goto(`${base}/review#v1=%7Bbroken`);
  return page.getByRole("heading", { name: "This link is incomplete" }).innerText();
});
await check("No network · Check with AI falls back to a local draft", async () => {
  await fresh();
  await page.locator("#request").fill(`${N}Login skip mat karna, dark mode.`);
  await context.setOffline(true);
  await button("Check with AI").click();
  const note = await page.locator(".results .unread").first().innerText();
  await shot("4-no-network");
  const items = await shown();
  await context.setOffline(false);
  same(items, "confirmed dark mode; confirmed login; confirmed website");
  return note;
});
await check("Slow AI · a local draft appears, and trying again waits longer", async () => {
  await fresh();
  let tries = 0;
  await page.route("**/api/analyze", async (route) => {
    if (++tries === 1) return;
    await new Promise((done) => setTimeout(done, 9_000));
    await route.continue();
  });
  await page.locator("#request").fill(`${N}Dark mode.`);
  await button("Check with AI").click();
  const note = page.locator(".results .unread").first();
  await note.waitFor({ timeout: 12_000 });
  const seen = await note.innerText();
  if (!seen.startsWith("AI is slow right now. Showing a local draft.")) throw new Error(seen);
  same(await shown(), "confirmed dark mode; confirmed website");
  await shot("4b-slow-ai");
  await button("Recheck with AI").click();
  await page.locator(".source-live").waitFor({ timeout: 14_000 });
  await page.unroute("**/api/analyze");
  same(tries, 2);
  return seen;
});
await check("Phone screen · nothing is cut off sideways", async () => {
  const phone = await browser.newContext({ ...devices["Pixel 7"] });
  const p = await phone.newPage();
  watch(p);
  await locally(`${N}Without login and blog, 5 pages.`, p);
  await shot("5-phone", p);
  await p.getByRole("navigation", { name: "Steps" }).getByRole("link", { name: "Changes" }).click();
  await button("Save as version 1", p).click();
  await p.locator("#later").fill("Add a gallery and drop the pages to 3 pages.");
  await button("Find changes locally", p).click();
  await p.locator(".change-list").waitFor();
  await p.waitForTimeout(600);
  await shot("5b-phone-changes", p);
  const extra = await p.evaluate(() => document.documentElement.scrollWidth - innerWidth);
  await phone.close();
  if (extra > 0) throw new Error(`${extra}px too wide`);
});
group = "both";
await check("No errors in the browser console", async () => { if (problems.length) throw new Error(problems.join(" | ")); });

await browser.close();
console.log(failed ? `${failed} failed` : "all passed");
process.exit(failed ? 1 : 0);
