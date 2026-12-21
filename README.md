# BriefReady

Paste a vague client request and get a draft brief that keeps what the client's words actually commit to.

BriefReady sorts the request into **Confirmed**, **Unclear** and **Missing** items, quotes the client's exact words for each one, builds a brief and deliverables checklist from Confirmed items only, and writes the questions to send back. You can edit the brief and copy everything out.

Live app: https://briefready-lyart-nine.vercel.app

AI tools used to build this project are listed under [Disclosures](#disclosures).

## What it catches

| Client's words | BriefReady says |
|---|---|
| "Need about 5 pages." | Confirmed, approximate: about 5 pages |
| "Maybe a blog later." | Unclear: tentative ("Maybe") |
| "No login." | Confirmed, excluded: no login |
| "My partner thinks WordPress." | Unclear: someone else's opinion |
| "Could we use WordPress?" | Unclear: a question, not a decision |
| "3 pages chahiye" … "5 pages" | Unclear: the two values conflict, both quotes shown |
| "3 pages chahiye" … "actually 5 pages kar do" | Confirmed: 5 pages, with "3 pages" kept as replaced history |

## How it works

```
Paste → Masking (code) → One Claude API call (structured JSON) → Checker (code) → Missing list (code) → Templates (code) → Review screen
```

The model only **proposes** items and statuses. The checker then verifies each proposal against the original text, and it can **lower a status but never raise it**:

- The quote must exist in the request. Quotes and highlight offsets always refer to the original, unmasked text.
- Numbers in the value must appear in the quote, and for deliverables, features and platforms the value's words must too.
- Trigger words in the surrounding clause lower an item to Unclear: tentative ("maybe", "shayad", "later"), questions about an option, someone else's opinion, and vague timing ("quickly", "jaldi").
- "No", "without" and "nahi chahiye" must agree with the proposed polarity. "About" and "lagbhag" keep a value approximate.
- A correction is kept only if a correction marker ("actually", "make it", "change to", "nahi, … kar do") is in the quote. Otherwise the item becomes an Unclear conflict that shows both quotes.
- In a chat thread, a builder's suggestion is Confirmed only when the selected client's very next message is a clear "yes".
- Text that tries to instruct the AI ("ignore all instructions…") can't become a requirement.
- If nothing names what's being built, nothing is Confirmed.

`assertNotRaised` checks the last rule on every item, and every test checks it too.

The Missing list is plain code: a fixed list of deliverable, pages, features, deadline, content owner, definition of done and budget. A field is Missing when no Confirmed item settles it.

## Features

- Paste → review → edit → copy, with no login.
- The original request shown beside the review, with every quote highlighted. Selecting a highlight finds its item, and the other way round.
- A "Why?" reason on every label, naming the words that decided it.
- A brief and checklist built from Confirmed items only. Every other field reads "To be confirmed". Your edits are marked "Edited by you" and copied as "Proposed".
- Client questions: one per Unclear or Missing decision, in a fixed priority order, top five first. They come either as one-reply closed choices with a "Reply like: 1a, 2 20 Jan" hint and a WhatsApp-ready copy, or as open questions.
- Chat threads: paste "Name: message" lines, WhatsApp exports included, and pick which person is the client.
- Add the client's reply and check again. Your edits are kept for the browser session.
- "Same AI, without BriefReady's checks": the model's raw proposals beside the checked result, from the same call.
- "Show what the AI saw": the masked text that was sent.
- "Try to break it" samples that run without an AI call.
- Safe failure: if the AI call fails, times out or returns invalid JSON, nothing is shown as Confirmed, only the error and a retry.

## Privacy

Before the one model call, names, emails, phone numbers and links are replaced with tokens such as `[PERSON_1]`. Only the masked text is sent to Anthropic's Claude API. Request text is not logged, cached or stored on BriefReady's server. The app keeps your last result in your own browser's session storage so a reload doesn't lose your edits.

On the Claude API, prompts and outputs are never used for model training without permission, and with structured outputs only the JSON schema is cached (up to 24 hours), not the prompts or replies. Claude Opus 5.5 is not one of the models that require 30-day retention. Zero data retention is arranged through Anthropic's sales team. See [API and data retention](https://platform.claude.com/docs/en/manage-claude/api-and-data-retention).

## Security

There's no login, no user accounts and no database, so there are no passwords to store or per-user permissions to enforce. What the app does protect:

- **The Anthropic API key** lives only in server environment variables (`.env.local` locally, Vercel's settings in production). It is never sent to the browser, and every `.env*` file except `.env.example` is git-ignored.
- **`POST /api/analyze`** accepts only same-origin `application/json` requests up to the 10,000-character limit. It allows 5 requests per IP per minute and 20 per minute per server instance, and only requests that would reach the model are counted. These counts live in memory per instance, so add the Vercel Firewall rule (5 per IP per minute on this route) for a limit that holds across instances.
- **Headers:** Content-Security-Policy (same-origin scripts, styles, fonts and connections, no framing), `X-Content-Type-Options`, `X-Frame-Options`, `Referrer-Policy`, `Permissions-Policy`, `Cross-Origin-Opener-Policy`, and HSTS in production. `X-Powered-By` is off, and production browser source maps are off.
- **Output:** all text, including the client's request, is rendered as text by React. No HTML from the request or the model is ever inserted into the page.
- **Logs:** request text is never logged. Provider errors log only their type and code.
- **Labelled evaluation data** (`eval/requests*.json`, except the example) is git-ignored.

## Run it locally

Requires Node 20.9 or later.

```bash
npm install
cp .env.example .env.local   # then add your ANTHROPIC_API_KEY (or run `ant auth login` instead)
npm run dev
```

Without a key, the samples still work and live analysis shows a "not set up" message.

| Variable | Meaning |
|---|---|
| `ANTHROPIC_API_KEY` | Claude API key from the Claude Console. Set it in Vercel's environment settings, never in the repo. Locally you can instead sign in with `ant auth login`. |
| `BRIEFREADY_MODEL` | Optional. Defaults to `claude-opus-5-5`. |
| `BRIEFREADY_EFFORT` | Optional. `low` (default), `medium`, `high`, `xhigh` or `max`. Higher is slower and costs more. |

## Tests and evaluation

```bash
npm test                     # checker, scoring and model-call tests
npm run eval:locate -- eval/requests.json
npm run eval -- --set holdout
npm run samples:record       # replace hand-written sample proposals with real model output
```

- `eval/checker.test.ts` covers the checker's boundaries: approximate values, exclusions, tentative English and Hinglish, opinions, questions, direct requests, client selection and acceptance, verified and unverified corrections, conflicts, bad quotes, mismatched numbers, duplicates, prompt injection, requests with no deliverable, masking offsets and the input length limit.
- `eval/run.ts` scores four baselines against the same gold labels: BriefReady (checked), the same call's raw proposals, a single-prompt baseline (one extra call), and code-only "everything Missing". Real and synthetic requests are reported separately. Calls are spaced to at most 8 a minute.
- Labelling rules are in [eval/LABELING_GUIDE.md](eval/LABELING_GUIDE.md). Labelled data lives in `eval/requests.json`, which is git-ignored. See `eval/requests.example.json` for the format.

Until `npm run samples:record` is run, the sample buttons use hand-written proposals, and the app says so on screen.

## Project layout

| Path | Does |
|---|---|
| `app/page.tsx`, `app/components/*` | All screens |
| `app/api/analyze/route.ts` | Receives the paste, runs the pipeline, returns the result |
| `lib/contracts.ts` | Shared API response type |
| `lib/mask.ts` | Masking with a span map back to original offsets |
| `lib/model.ts`, `lib/prompt.ts`, `lib/schema.ts` | The Claude API call, prompts and the JSON schema |
| `lib/checker.ts`, `lib/triggers.ts` | Status rules, correction-marker checks, trigger words, "Why?" reasons |
| `lib/threads.ts` | "Name: message" parsing and the client-acceptance rule |
| `lib/missing.ts`, `lib/templates.ts` | The fixed Missing list; brief, checklist and question templates |
| `lib/pipeline.ts` | Wires masking, checker, Missing and templates together |
| `lib/samples.ts` | The "Try to break it" samples |
| `eval/*` | Tests, scoring, quote locating, the evaluation runner |

## Not built

Login, a database or history, PDF export, a chatbot, voice input, integrations. BriefReady doesn't price, estimate or schedule work.

## Disclosures

### Large Language Models usage disclosure

- [ ] We did **not** use an LLM or AI tool to build this project.
- [x] We used an LLM / AI agent, details below:
  - **Agent / tool name and version:** Claude Code (`claude-opus-5-5`)
  - **How it was used:** agentic: planning, implementation, tests, browser checks, security review, deployment and documentation
  - **We have reviewed and take full responsibility for all AI-generated code in this repository.**

### AI inside the product

BriefReady itself calls a model at runtime. This is part of the product, separate from the tools used to build it.

- **Live analysis:** the Claude API (`claude-opus-5-5`), one call per check (see [How it works](#how-it-works)).
- **Saved sample results** (`lib/samples.recorded.json`): recorded from `openai/gpt-oss-20b` through Groq, the provider used before the switch to Claude.

### Starter template and libraries

Started from `create-next-app` (Next.js 16, TypeScript). Open-source libraries are listed in `package.json`.
