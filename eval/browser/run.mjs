// Uses the built site in a real browser, the way a freelancer and a client would.
// Needs playwright-core, Google Chrome and a server started with overconfident-model.cjs.
//   node eval/browser/run.mjs http://localhost:3000 [folder for screenshots]
import { chromium, devices } from "playwright-core";

const base = (process.argv[2] ?? "http://localhost:3000").replace(/\/$/, "");
const shots = process.argv[3];
const browser = await chromium.launch({ channel: "chrome" });
const context = await browser.newContext({ viewport: { width: 1280, height: 900 }, permissions: ["clipboard-read", "clipboard-write"] });
const page = await context.newPage();
page.setDefaultTimeout(10_000);
const problems = [];
const watch = (p) => {
  p.on("pageerror", (e) => problems.push(`page error: ${e.message}`));
  p.on("console", (m) => { if (m.type() === "error" && !/Failed to load resource/.test(m.text())) problems.push(`console: ${m.text()}`); });
};
watch(page);

let failed = 0;
async function check(name, run) {
  try {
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
const button = (name, p = page) => p.getByRole("button", { name, exact: true });
const ready = (p) => p.waitForFunction(() => Object.keys(document.querySelector("#request") ?? {}).some((k) => k.startsWith("__reactProps")));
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
async function locally(text, p = page) {
  await fresh(p);
  await p.locator("#request").fill(text);
  await button("Check locally", p).click();
  await p.locator(".results").waitFor();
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
  await page.locator(".results").waitFor();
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

await check("Quote Check · strict limit, invalid price, client decision and export", async () => {
  await fresh();
  const message = "Need a website. Budget under ₹50k. Need 5 pages minimum. My trainer thinks we need an app. Maybe add login later.";
  await page.locator("#request").fill(message);
  await shot("demo-01-request");
  await button("Check locally").click();
  await page.locator(".results").waitFor();
  await shot("demo-02-results");
  const price = page.locator("#quote-price");
  const status = page.locator(".quote-check [role=status]");
  await button("Try the boundary").click();
  await price.evaluate(el => el.scrollIntoView({block:"center",behavior:"instant"}));
  const rejected = same(await status.innerText(), "₹50,000 breaks this limit. The boundary itself is excluded.");
  await shot("demo-03-boundary");
  await price.fill("n/a");
  same(await status.innerText(), "Enter one positive amount, such as 50000 or 50k.");
  await price.fill("49999");
  const accepted = same(await status.innerText(), "₹49,999 fits this limit.");
  await shot("demo-04-price");
  await page.getByText("Create a client review link").click();
  const choice = page.getByLabel("To confirm · Features · login").first();
  await choice.check();
  await choice.evaluate(el => el.scrollIntoView({block:"center",behavior:"instant"}));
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
  await page.locator(".source-live").waitFor();
  await shot("1-ai-check");
  return same(await shown(), "confirmed website; unclear app; unclear whatsapp button");
});
await check("Check with AI · skip nahi keeps the login, skip karo doesn't keep dark mode", async () => {
  await fresh();
  await page.locator("#request").fill(`${N}Login skip nahi, dark mode skip karo.`);
  await button("Check with AI").click();
  await page.locator(".source-live").waitFor();
  await shot("1b-skip-nahi");
  return same(await shown(), "confirmed login; confirmed website; unclear dark mode");
});
await check("Check with AI · fix it isn't a requirement", async () => {
  await fresh();
  await page.locator("#request").fill("We had a website built for 80k in 2021. We need a new app. Please fix it.");
  await button("Check with AI").click();
  await page.locator(".source-live").waitFor();
  await shot("1c-fix-it");
  return same(await shown(), "confirmed app; unclear fix it; unclear website");
});
await check("Check with AI · a refused feature is never confirmed as wanted", async () => {
  await fresh();
  await page.locator("#request").fill(`${N}Login mat skip karo, blog bhi nahi.`);
  await button("Check with AI").click();
  await page.locator(".source-live").waitFor();
  const items = await shown();
  if (items.split("; ").includes("confirmed blog") || !items.split("; ").includes("confirmed login")) throw new Error(items);
  await fresh();
  await page.locator("#request").fill(text);
  await button("Check with AI").click();
  await page.locator(".source-live").waitFor();
  return items;
});
await check("Client approves only the WhatsApp button, and only that is confirmed", async () => {
  await page.getByText("Create a client review link").click();
  await page.getByLabel("To confirm · Features · WhatsApp button").first().check();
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
  const [file] = await Promise.all([page.waitForEvent("download"), button("Download brief").click()]);
  return same(file.suggestedFilename(), "project-brief.txt");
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
await check("Phone screen · nothing is cut off sideways", async () => {
  const phone = await browser.newContext({ ...devices["Pixel 7"] });
  const p = await phone.newPage();
  watch(p);
  await locally(`${N}Without login and blog, 5 pages.`, p);
  await shot("5-phone", p);
  const extra = await p.evaluate(() => document.documentElement.scrollWidth - innerWidth);
  await phone.close();
  if (extra > 0) throw new Error(`${extra}px too wide`);
});
await check("No errors in the browser console", async () => { if (problems.length) throw new Error(problems.join(" | ")); });

await browser.close();
console.log(failed ? `${failed} failed` : "all passed");
process.exit(failed ? 1 : 0);
