# BriefReady

**Would you quote 50k for a job with a budget under 50k?**

Clients send work as chats and voice notes. A freelancer can copy every number correctly and still promise the wrong thing: a price on the wrong side of a limit, or a feature only somebody's trainer wanted. BriefReady turns the message into a brief in which you can check each decision against the original words, flag uncertainty and ask for approval.

[Try BriefReady](https://briefready-lyart-nine.vercel.app/) (no sign-in) · [Real-world pilot report (3 testers + 3 voice notes)](docs/real-world-pilot.md) · [Round 3 report](docs/BriefReady-Round-3.pdf) · [Features, architecture and roadmap](docs/product.md) · [Test it by hand](docs/validation.md) · [AI disclosure](#ai-usage-disclosure)

**CodeWarriors India 2026 · Round 3 · Team ayanalamxnaruto**

![BriefReady checking the message below. The verdict is Blocked because 50,000 breaks the client's limit of under 50k. A button under it says to ask the client 5 questions. A line below that says 2 items are held back until the client agrees, the app and the login.](docs/review-screen.png)

## Real-world pilot · 29 December 2026

We ran live, uncoached sessions on the deployed site with **3 consenting testers** (English, Hinglish, Hindi; 10–20 min each) and **3 real human phone voice notes** (iPhone English 12s, Android Hindi 17s, Android Hinglish 15s). **[Read the full honest report (wins, bugs, and model-vs-code causes)](docs/real-world-pilot.md).**

- **What worked live:** All 3 testers said they would use BriefReady before a real quote. Strict/inclusive limits (`₹45,000` / `₹40,000` / `₹50,000` Blocked, `30,000 max` fits), Hinglish/Hindi exclusions (`mat dalna`, `नहीं चाहिए`), tentative flags (`Maybe`, `शायद`), duplicate-reply protection, and signed receipt generation (`81e499cc7142`) worked. Real human Hindi and Hinglish voice notes transcribed far better than our earlier robot TTS clips, and BriefReady automatically warned on Whisper's `"साथ पेज"` (*"with page"*) homophone error even when the human missed it.
- **What broke (reported honestly):** In Hindi **Changes**, `"2 पेज और जोड़ दो।"` turned **`5 pages → 2 pages`**. On an 8-second free-tier AI timeout, the unpunctuated Devanagari Hinglish local fallback wrongly excluded **`मैप`** (`No मैप`) and dropped `approximate` on **`35,000 के आसपास`**. A polite Hindi reply inflated `Unclear 1 → 6`, and 2 of 3 testers skipped **Create my approval receipt**.
- **Why some errors happened:** BriefReady uses **free-tier models** (`openai/gpt-oss-20b` and Groq Whisper) so judges need no API key — upgrading to a stronger, lower-latency paid model and speech tier would reduce timeouts, wide quotes, and homophones. The `5 → 2` Hindi delta, unpunctuated `No मैप` bleed, `Unclear` Hindi noise, and `/review` receipt discoverability are **our own code/UI issues**, not just the model.
- **Still not measured:** We ran **3 live hands-on sessions (P1–P3)** and **3 real human voice notes (V1–V3)** with consenting volunteers we know, using scripted prompts (not live paid client jobs). A separate [Card A/B open-vs-choices timing comparison](docs/study.md) has not been run yet.

## Try it in one minute

Paste this message and choose **Check with AI**. **Check locally** uses a smaller set of rules in the loaded page. The two modes can disagree.

> Need a website. Budget under 50k. Need 5 pages minimum. My trainer thinks we need an app. Maybe add login later.

| The client wrote | Easy mistake | BriefReady |
|---|---|---|
| “under 50k” | Quote 50k | **Under 50k**. Press **Try exactly 50,000** and it says Blocked |
| “5 pages minimum” | Exactly 5 pages | **At least 5 pages** |
| “My trainer thinks we need an app” | Build an app | **Unclear**, ask the client |
| “Maybe add login later” | Build login | **Unclear**, ask before including it |
| No date | Guess one | **Missing**, ask for a date |

Change **under** to **max** and check again. Exactly 50,000 now fits.

## The three improvements we promised

We named these on [page 4 of our Round 2 report](docs/BriefReady-Round-2.pdf).

**1. Verified approvals.** Tick the items to share under **Share and approve** and create a signed link that stops working after 3, 7, 14 or 30 days. The client answers Approve, Change or Not sure to each one and sends back a dated receipt. If anyone edits the link or the reply, the check fails and nothing is added. The approval stays with the brief, and either side can check the receipt later at [/receipt](https://briefready-lyart-nine.vercel.app/receipt). You can also lock a link with a recipient code sent through another channel. *Limit:* the code shows that someone had both the link and the code. Names are self-reported. Ordinary links open without a login or OTP. [Receipt](docs/evidence/receipt.png)

**2. Scope change tracker.** Save an agreed version, then paste the client's next message. Added, changed, dropped and undecided work appears beside the client's wording. Enter an extra price and time, and one message asks the client to agree to the work and its price together. Saving the new version updates the brief, checklist, price check and share options. *Limit:* you set the price; the app doesn't suggest one. [Scope changes](docs/evidence/scope-changes.png)

**3. Voice notes.** Add a WhatsApp recording in Hindi, English or Hinglish, or choose **Try a sample recording**. Nothing is uploaded until you confirm permission. The client can correct the transcript on [their own page](docs/evidence/client-transcript.png), and every corrected word is listed. Each decision has a button that replays the moment it was said. *Limit:* transcription can lose a “no” or change a currency, so nothing enters the brief until you accept the text. [Voice note](docs/evidence/voice-note.png) · [Recordings it got wrong](docs/voice-checks.md)

To see the change tracker work, check “Need a website. 5 pages with login. Budget under 50k.”, open **Changes** and choose **Save as version 1**. Then paste “Add a gallery. Drop the login. Make it 7 pages now. Maybe a cart.” and choose **Find changes with AI**.

## How it works

    Message → choose the client → mask likely identifiers
                       ├── Local patterns in the browser
                       └── Server → Groq (backup: Cloudflare) or Claude
                                        ↓
              Check evidence, speaker, numbers, limits and intent
                                        ↓
              Confirmed / Unclear / Missing → brief → share → changes

**Code can lower a status or remove a proposal. It can never raise one.** The AI only suggests items. The [checker](lib/checker.ts) then looks for each quote in the original message, reads who said it, and applies the limits, exclusions and corrections. If the AI skips an opinion or a “maybe” that the local patterns know, code adds it as Unclear. Detected gaps can become questions or warnings. **Safe** applies only to captured scope. Check the original for omissions or misunderstood intent.

The AI is `openai/gpt-oss-20b` on Groq, with `openai/gpt-oss-120b` and then Cloudflare Workers AI as backups. Claude is used only when no Groq key is set. If all of them fail, you get a labelled local draft. There is no database. Drafts live in the browser tab. [More on the architecture](docs/product.md#architecture-and-data-flow)

## Run it yourself

You need Node 22 or later and npm. No API key is needed for local checks or the tests.

```sh
git clone https://github.com/arshilkxwork/briefready-codewarriors.git
cd briefready-codewarriors
npm ci
npm run dev
```

Open http://localhost:3000.

To turn on the other features, create a file named `.env.local` in the project folder, add the lines you need and restart:

| Line | Turns on |
|---|---|
| `GROQ_API_KEY=…` | **Check with AI** and voice notes |
| `BRIEFREADY_SIGNING_SECRET=…` | Signed links, recipient codes and receipts. Use at least 32 random characters. |

This prints a secret on Windows, macOS or Linux:

```sh
node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
```

[.env.example](.env.example) lists the optional settings, and [the deployment guide](docs/groq.md) covers backups and rollback. Never commit keys.

## Tests

```sh
npm test
npm run lint
npm run build
npm run eval:offline
```

[Current checks](docs/validation.md) cover withdrawn requests, contradictory quotes and individual feature decisions in signed reviews. 3,108 unit tests pass, and 121 browser checks go through every main journey in Chrome, including refreshes, repeated clicks, no network, edited links and bad files. The browser checks use a stand-in AI that marks everything as wanted, so they test our code and say nothing about AI quality. [Test runs on main](https://github.com/arshilkxwork/briefready-codewarriors/actions/workflows/checks.yml?query=branch%3Amain)

Every push also runs main's own tests against the new code, compares the results for more than 2,500 messages with main, and looks for committed keys and known vulnerabilities. [How the checks work](.github/workflows/merge-safety.yml)

**Against a plain prompt.** On 23 December, before Round 3, we sent 24 new invented messages through the live site once each way, with the same AI model. The messages, answers and scoring were fixed first. [Full comparison](docs/plain-comparison.md)

| | BriefReady | Plain prompt |
|---|---|---|
| Things the client mentioned but didn't ask for, wrongly confirmed | **0** of 15 | 5 of 15 |
| Real requirements found | 70 of 76 | **74** of 76 |

What testing found:

- Our own rules wrongly confirmed nine items in ten new messages. The checker removed all nine, but missed two real requirements. [Method and tables](docs/checks.md)
- In the 29 December retest with Whisper Large V3 for Hindi and Hinglish, only the English sample preserved all details. Hindi and Hinglish lost details without a low-confidence warning. Verify numbers and exclusions before accepting a Devanagari draft. [Transcripts](docs/voice-checks.md)

**Not measured yet:** all test prompts are scripted/synthetic (no live paid client job yet), the separate [Card A/B open-vs-choices timing comparison](docs/study.md) (`eval/study.ts`) has not been run yet, and nobody independent has labelled our cases. We make no claim about time saved. For the **3-person live pilot (P1–P3)** and **3 real human voice notes (V1–V3)** completed on 29 December 2026, see the [real-world pilot report](docs/real-world-pilot.md).

## Privacy and limits

- **Check locally** stays in the tab. **Check with AI** sends the text to our server, which masks emails, phone numbers, links, UPI IDs and most names before the AI reads it. Masking can miss some, so remove secrets first.
- A voice note goes to Groq as recorded, names included, after you confirm permission. We haven't verified how long the providers keep data.
- Anyone with an ordinary review link can read the items in it. Lock it with a recipient code if that matters. A link can expire, but copies can't be recalled.
- Closing the tab ends the draft. There are no accounts and no sync between devices.
- AI checks are limited to five a minute per network. If you see a wait message, local checks still work.
- Local checks know common English, Hindi and Hinglish terms. Words they didn't read are underlined, and likely requests among them become questions. Sometimes that asks about an ordinary remark.

## Roadmap

| When | Work | How we will decide |
|---|---|---|
| First 30 days | Watch five freelancers use it, with consent. Collect independently labelled briefs and real voice notes | Publish mistakes, misses and times, whatever they show |
| Days 31–90 | Pilot approvals tied to a verified email address, cancelling a link, and saved version history | Test forwarding, cancelling and moving to another device |
| Months 4–6 | Shared projects for small studios | Look at repeat use and rework before any paid plan |

## Team

Arshil uploaded the first version from a shared workspace in one commit, so the log can't show who wrote each part of it. The review areas come from the team plan.

| Member | Review area | In the commit history |
|---|---|---|
| Ayan Alam · lead | Acceptance cases, labels, presentation | Rate-limit backup, check for opinions the AI skips, limit and wording fixes, final review fixes, demo video |
| Arshil Khan | Model integration, evaluation and repository | Signed approvals, scope changes, voice notes, initial upload, checker and thread rules, Groq and Cloudflare support, price check, client link, Hinglish keep-or-drop rules, merge checks, evaluation, README |
| Bhavya Nayal | Checker, triggers and thread rules | Rules for Hinglish exclusions, approximate amounts, features that can wait and more business types |
| Vaidik Garg | Review UI, editing and accessibility | Brief download, WhatsApp button, keyboard shortcut, 404 page and review page title |

## AI usage disclosure

### Large Language Models usage disclosure

- [ ] We did **not** use an LLM or AI tool to build this project.
- [x] We used an LLM / AI agent, details below.

Claude Code (claude-opus-5-5 and claude-opus-5-6) assisted planning, implementation, review, tests and deployment. ChatGPT with Codex assisted review, local analysis, fixes, synthetic cases, testing and documentation. AI tools also helped script and edit the demos. The earlier Round 2 91-second demo (no video demo is required for Round 3) shows live AI responses, with waiting time cut. Its narration and the app's sample voice note are synthetic voices from Kokoro-82M, run locally with kokoro-js. The app writes down voice notes with Groq Whisper (whisper-large-v3 for Hindi or Hinglish selection, whisper-large-v3-turbo for English and auto-detection). The team remains responsible for the submission. The starter was create-next-app. Open-source dependencies are listed in [package.json](package.json).
