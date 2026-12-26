# BriefReady

**Would you quote 50k for a job with a budget under 50k?**

A freelancer can copy the right number and still make the wrong promise. BriefReady keeps the limit, the evidence and the open question together in an editable project brief.

[Try BriefReady](https://briefready-lyart-nine.vercel.app/) · [Round 3 report](docs/BriefReady-Round-3.pdf) · [Round 2 demo · 1:31](docs/BriefReady-demo.mp4) · [Results](docs/results.md) · [Demo script](docs/validation.md) · [AI disclosure](#ai-usage-disclosure)

**CodeWarriors India 2026 · Round 3 · Team ayanalamxnaruto**

![BriefReady checking the message below. The verdict is Blocked because 50,000 breaks the client's limit of under 50k. A line under it says BriefReady blocked 2 unconfirmed promises, the app and the login.](docs/review-screen.png)

## New in Round 3

Our Round 2 report promised three improvements. All three are in the app.

| Promised | What you can do now | What it doesn't do |
|---|---|---|
| **Verified approvals** | Send a signed link that expires after 3, 7, 14 or 30 days. The client gets a dated receipt. If the link, an answer or the date is edited, BriefReady refuses it. | It doesn't check who opened the link. We promised verified recipients and haven't built that part. This isn't an e-signature. |
| **Scope change tracker** | Save the agreed brief as version 1 and paste a later message. You see what was added, changed, dropped or left open, each with the client's sentence, and can copy a change-order message. | It doesn't price the extra work. |
| **Voice notes** | Drop in a WhatsApp voice note in Hindi, English or Hinglish. Correct the transcript, then check it like a typed message. | Items link to words in the transcript, not to a moment in the recording. We haven't measured transcription accuracy. |

The results page now opens with one verdict: **Blocked**, **Ask first** or **Safe**. Under it is the number of unconfirmed promises the checks stopped. Five buttons jump to each step, and the brief can be copied as Markdown or saved as a PDF.

[Approval receipt](docs/evidence/receipt.png) · [Scope changes](docs/evidence/scope-changes.png) · [Voice note](docs/evidence/voice-note.png)

**Watch one decision change.** The [91-second narrated demo](docs/BriefReady-demo.mp4) shows the Round 2 screens, recorded on the live site with an invented client message. The quote fails at ₹50,000 and passes at ₹49,999. The client approves only login. The trainer’s app suggestion stays open.

[Browser test output](docs/evidence/browser.txt) · [Price check](docs/evidence/demo-03-boundary.png) · [Client view](docs/evidence/demo-06-client.png) · [Updated brief](docs/evidence/demo-08-approved.png) · [Offline fallback](docs/evidence/4-no-network.png) · [Plain prompt comparison](docs/plain-comparison.md) · [Judge rehearsal](docs/judge-rehearsal.md)

**A failure worth seeing.** [20 frozen synthetic cases](https://github.com/arshilkxwork/briefready-codewarriors/blob/1af93c0f9984c6aa6a75de4cf411bbbe736fd957/docs/frozen-pairs.md) caught a temporary checkout restriction that became a permanent exclusion. The first patch had one false confirmation out of 46. After the fix, the same local test had zero out of 45. Those inputs are now regression cases. A [separate live run on 24 new messages](docs/plain-comparison.md) compared the app with a plain prompt. Independent labels remain pending.

## Try the boundary case in 30 seconds

Paste the message below and select **Check with AI**. For an offline demonstration, select **Check locally**. Press **Try the boundary**. A price of 50,000 breaks the limit. Change **under** to **max**, check again and press **Try the boundary** once more. Exactly 50,000 now fits.

> Need a website. Budget under 50k. Need 5 pages minimum. My trainer thinks we need an app. Maybe add login later.

| Client evidence | A risky draft | Checked draft |
|---|---|---|
| “under 50k” | 50k | **Under 50k** · strict ceiling |
| “5 pages minimum” | Exactly 5 pages | **At least 5 pages** · floor |
| “My trainer thinks we need an app” | Include an app | **Unclear** · ask the client |
| “Maybe add login later” | Build login | **Unclear** · ask before including |
| No date | Guessed launch date | **To be confirmed** · ask for a date |

Try combining the numbers in one sentence. “A 5-page website for under 50k within 3 weeks” keeps the five pages exact and applies the two limits to their own fields.

Select a quote to find its decision. Edit a field and copy the brief. Personal edits are labelled **Proposed**. Add a client reply to review the updated scope.

## Put the draft to the test

Paste **Website for my cafe with menu and table reservation. Maybe add COD. Budget under 50k.** Check whether the menu and reservation survive, whether COD stays open and whether the budget would rule out a 50k quote.

1. **Inspect the evidence.** Underlined words may be context, paraphrases or omitted work. Read them alongside the draft.
2. **Test the price.** Enter 49,999. That fits the original strict ceiling. Your price stays in the browser.
3. **Get an answer.** Go to **Share**, select only non-sensitive items and choose **Create signed link**. Open the client view. Lines marked **To confirm** are still open, so the client can settle them. Approve the project, mark COD as **Not sure**, create the receipt and copy the reply. Paste it under **Ask** in the client's reply box and check again.
4. **Try to cheat.** Change “Not sure” to “Approve” in the copied reply before you paste it. BriefReady won't add it.
5. **Change the scope.** Go to **Changes**, save version 1 and paste “Add a gallery. Drop the table reservation. Maybe a blog.”

Anyone with the link can read the selected text, and it can stay in browser history. An edited copy of a signed link won't open. A link can't be cancelled before it expires, and nothing checks who the client is. Nothing sends automatically.

## What the checks changed

**Can a suggestion become a promise?** We changed just the speaker in 17 synthetic variants of “My trainer thinks we need an app”, adjusting verb agreement. The previous local version at `33e34ce` confirmed 16 of 17 apps. The revised local checker marked all 17 unclear, with no misses. We wrote these 17 for this fix, so they work as a regression check.

Run `npm ci`, then `node --import tsx eval/opinion-audit.ts`. To reproduce the old result, copy [the same script](eval/opinion-audit.ts) into the eval folder of a separate checkout at `33e34ce` and run it there.

**What did an earlier review find?** Ordinary wording could still slip past the local rules. “Blog nhi chahiye” (don't want a blog) came back as a confirmed blog, and “10k followers” became a confirmed 10k budget. We fixed those causes and added [103 checks](eval/finalReview.test.ts). The version before the review, `7d8698d`, fails 85 of them when the file is copied into its eval folder. The checks also cover chat formats, masking and the client link.

**Does “login skip nahi” drop the login?** It asks to keep it, but the local rules once confirmed it as excluded. Later reviews found several of these, including “login mat bhoolna” (don't forget the login) and “blog bhi nahi” (no blog either). The rules now read each item's own words, so “Login skip nahi, dark mode skip karo” keeps the login and drops dark mode. Wording that can mean either, such as “login skip nahi chahiye”, stays Unclear so the freelancer asks. [One test](eval/skip-nahi.test.ts) pairs every keep wording on its list with every drop wording, over 30,000 synthetic messages, and fails if any is confirmed the wrong way round. A typo such as “skip.nahi” is still read as skip.

**Recorded AI evidence.** Replaying eight archived Groq outputs removed one item and lowered zero statuses. This small replay cannot tell us how often checking improves a live model. The optional plain prompt at the top of the results uses an additional AI request and may agree with the checked result. The paired benchmark remains pending.

### Local patterns on synthetic requests

**On ten fresh synthetic requests, the local checker removed all nine false confirmations made by the local patterns. The workflow missed two genuine requirements.** Both misses are now regression tests. The table is a saved record. The first commit of the local patterns already includes both fixes, so these scores cannot be rerun.

| First pass on S41–S50 | False confirmations | Over-flagged | Confirmed coverage |
|---|---:|---:|---:|
| Local candidates before checks | 9/24 (37.5%) | 2/22 (9.1%) | 15/22 (68.2%) |
| Same candidates after checks | 0/20 (0%) | 2/22 (9.1%) | 20/22 (90.9%) |
| Everything Missing | 0/0 (N/A) | 22/22 (100%) | 0/22 (0%) |

English covered 11/12 and Hinglish 9/10. The missed items were a QR code and a WhatsApp button. Compare [first-pass scores](docs/first-pass.md#fresh--all) with [current results](docs/results.md).

| Local regression set after fixes | Requests | False before | False after | Coverage after |
|---|---:|---:|---:|---:|
| Development | 30 | 25/56 | 0/40 | 40/40 |
| Additional challenges | 10 | 9/22 | 0/15 | 15/15 |
| Reused fresh cases | 10 | 9/26 | 0/22 | 22/22 |

All [50 requests and reference labels](eval/synthetic.json) are synthetic and AI-assisted. The rules were revised after seeing failures. These are repeatable software checks. After the first release we wrote more synthetic messages with negated limits, price ranges and facts about other businesses. The first release confirmed several of them wrongly, such as “should not have more than 6 pages” read as over 6. Those cases are now in [phrasing tests](eval/phrasing.test.ts). They sit outside the scores above. We have no real requests, independent blind set, measured labeller agreement, or live provider and single-prompt scores yet.

- **Status rules** match predictions one-to-one by field and normalized value. Wrong polarity or a lost qualifier counts as a false confirmation. Over-flagging counts missing or downgraded gold commitments. Coverage counts correct commitments.
- **Threads** detected 5/5 labelled conflicts across 13 chats, with 0 false confirmations among 11 checked commitments. A delayed approval can name a specific feature or platform. Try “Yes, add a blog” after “Add a blog and newsletter?” Only the blog is approved. Ambiguous replies need review.
- **One-reply questions** parsed 49/49 generated hints on requests with questions. This measures parsing. The [five-person timing study](docs/validation.md) still needs participants.

## How it works

    Message → choose the client → mask likely identifiers
                       ├── Local patterns in the browser
                       └── Server → Groq (optional Cloudflare backup) or Claude structured proposals
                                        ↓
              Check evidence, speaker, numbers, limits and intent
                                        ↓
              Confirmed / Unclear / Missing → draft → edit → copy

**Code can lower a status or remove a proposal. It can never raise one.** If the AI leaves out an opinion or a “maybe” that the local patterns recognise, code adds it as Unclear and says so. A limit the AI gets backwards, such as “at most” for the client's “at least”, is set back to the client's and left Unclear. When a client answers through the review link, code reads their Approve, Change and Not sure lines itself, so an approval doesn't depend on the AI noticing it. The checker maps masked offsets back to the original and enforces the invariant with assertNotRaised. Missing fields are computed separately. A new reply triggers a new analysis.

| Mode | Proposal source | What to expect |
|---|---|---|
| Check locally | Browser patterns, up to 40 candidates | No network call. Common English and Hinglish terms plus limited Hindi script support. Check highlighted gaps for unfamiliar wording. |
| Check with AI | Groq (openai/gpt-oss-20b) when configured; otherwise Claude | Requires server credentials. Retries once for a schema error or a Groq 400. If the main model is rate limited, openai/gpt-oss-120b on the same key answers. If both are full, the server waits up to 6 seconds for one more try. If Groq remains busy or has a temporary outage, a configured Cloudflare Workers AI account can answer once with `@cf/openai/gpt-oss-20b`. If live analysis fails, the app shows a labelled local draft with the retry delay. The example messages show a labelled saved AI answer instead. |
| Teaching examples | Handwritten mistakes | 7 status reductions and 2 removals across 9 examples. |
| Recorded replay | 8 archived Groq openai/gpt-oss-20b outputs | 0 status reductions and 1 removal under current rules. |

An earlier Round 2 build used Claude. The live app runs openai/gpt-oss-20b on Groq with strict structured outputs, with openai/gpt-oss-120b as its rate-limit backup. The result names the model that answered. A model name starting with `@cf/` identifies a Cloudflare fallback. Each new request starts with Groq. Claude is the fallback when no Groq key is set. No live provider comparison has been run; the archive remains labelled separately.

## Run locally

Use Node 22 LTS and npm. Local checks and the full test suite work without an API key. Every pull request runs all tests on Node 22 and 24. Run `npm test` for the current count or open the [latest verification runs](https://github.com/arshilkxwork/briefready-codewarriors/actions) for the results on GitHub.

~~~sh
npm ci
npm test
npm run lint
npm run build
npm run eval:offline
~~~

To open the app at http://localhost:3000, run:

~~~sh
npm run dev
~~~

Built with Next.js App Router, React, TypeScript, Zod, Groq REST API, Cloudflare Workers AI, Anthropic SDK and Vitest. See [contract](lib/contracts.ts), [checker](lib/checker.ts), [local recognizer](lib/local.ts), [threads](lib/threads.ts), [masking](lib/mask.ts), [templates](lib/templates.ts) and [evaluation guide](eval/LABELING_GUIDE.md).

### Checks before and after a merge

Every push to a branch runs [Merge safety](.github/workflows/merge-safety.yml). It merges the latest main into the branch, then:

- runs all tests on Node 22 and 24, and main's own copy of the tests against the new code
- compares the results for over 1,100 messages with main
- uses the built app in Chrome with a stand-in AI that marks everything as wanted
- looks for committed keys and known vulnerabilities

“Safe to merge” passes only if all of these do. After a merge, [Live site check](.github/workflows/live-check.yml) waits for the deployment and tests the public site.

### Optional live measurement

Use an authorized provider account and budget. Use a private .env.local based on .env.example. Set GROQ_API_KEY to use Groq; it takes precedence over Claude credentials. BRIEFREADY_GROQ_MODEL is optional. Voice notes use the same Groq key. Set `BRIEFREADY_SIGNING_SECRET` to at least 32 random characters, for example from `openssl rand -hex 32`, to sign review links. Without it the links still work and are marked unsigned. To enable the optional backup, add `CLOUDFLARE_ACCOUNT_ID` and `CLOUDFLARE_AI_TOKEN` on the server. See [deployment, testing and rollback](docs/groq.md). Never commit keys. For a single-model score, set `BRIEFREADY_GROQ_BACKUP_MODEL=off` and leave the Cloudflare variables unset. The evaluation makes a separate single-prompt call per request in addition to the structured call. Failures count against coverage.

~~~sh
npm run eval -- --file eval/synthetic.json --set dev
npm run eval -- --file eval/synthetic.json --set fresh --language hi-en
npm run samples:record
~~~

For consented, redacted real examples use the ignored eval/requests.json. The runner separates real and synthetic results. Re-recording replaces the archived JSON only after successful calls.

## Privacy and limits

Local checks run in the tab. AI mode sends original text to the application server. Before contacting Groq or Anthropic, depending on server configuration, the server masks emails, phone numbers, links, handles, UPI IDs and common ID patterns. It also masks chat speakers’ names, some addresses, and names that follow a greeting, a label or a sign-off. A name in the middle of a sentence can get through. During a Groq outage or rate limit, Cloudflare may receive that same masked text. Detection is incomplete. A voice note goes to Groq as recorded, because names can't be masked in audio. Its transcript is masked like typed text when you check it with AI. Signing a link sends our server a fingerprint of the chosen lines, never the lines themselves. Remove secrets first. Provider retention settings are unverified. The app stores drafts in session storage. Clear removes the draft. Copied briefs include the unmasked request.

The server checks origin, size and input length, returns no-store responses and applies per-instance limits. On 22 December we verified the saved production Vercel Firewall rule for POST /api/analyze. It allows 5 requests per IP per 60-second fixed window and returns 429 above the limit. The live site returned 429 above the limit the same day. Shared networks share the allowance. Groq has its own limit and can refuse checks sent at the same moment. Cross-instance enforcement has yet to be tested. That firewall rule doesn't cover the new voice and signing routes, which have per-instance limits only. See [release checks](docs/validation.md). Clients must approve final scope.

## How we built it

Arshil uploaded the initial app from a shared workspace in one commit. The log shows who uploaded the work, so it cannot show who wrote each part of that first version. The review areas come from the team plan.

| Member | Review area | In the commit history |
|---|---|---|
| Ayan Alam · lead | Acceptance cases, labels, presentation | Rate-limit backup, check for opinions the AI skips, limit and wording fixes, final review fixes, demo video |
| Arshil Khan | Model integration, evaluation and repository | Signed approvals, scope changes, voice notes, initial upload, checker and thread rules, Groq and Cloudflare support, price check, client link, Hinglish keep-or-drop rules, merge checks, evaluation, README |
| Bhavya Nayal | Checker, triggers and thread rules | Rules for Hinglish exclusions, approximate amounts, features that can wait and more business types |
| Vaidik Garg | Review UI, editing and accessibility | Brief download, WhatsApp button, keyboard shortcut, 404 page and review page title |

## From Round 1 to Round 3

| Round 1 promise | Round 2 | Round 3 | Evidence still needed |
|---|---|---|---|
| Separate decisions from guesses | Status checks and linked quotes | One verdict and the count of blocked promises | Independent labels on unseen requests |
| Read the conversation | Client selection, corrections and conflicts | Later messages compared with an agreed version, and voice notes | Consented client threads and real recordings |
| Get answers in one reply | Questions, reply hints and a review link | Signed links with a dated receipt | Timed trials with participants |
| Compare with plain AI | A side-by-side view and an evaluation runner | The comparison moved to the top of the results | 50 paired live results |

We still need independently labelled real requests and the [five-person timing study](docs/study.md).

## AI usage disclosure

### Large Language Models usage disclosure

- [ ] We did **not** use an LLM or AI tool to build this project.
- [x] We used an LLM / AI agent, details below.

Claude Code (claude-opus-5-5 and claude-opus-5-6) assisted planning, implementation, review, tests and deployment. ChatGPT with Codex assisted review, local analysis, fixes, synthetic cases, testing and documentation. AI tools also helped script and edit the demos. The 91-second demo shows live AI responses, with waiting time cut. Its narration is a synthetic voice from Kokoro-82M, run locally with kokoro-js. The app writes down voice notes with Whisper (whisper-large-v3-turbo) on Groq. The team remains responsible for the submission. The starter was create-next-app. Open-source dependencies are listed in [package.json](package.json).
