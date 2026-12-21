<div align="center">

# BriefReady

### From a vague client message to a brief you can actually trust.

[![Live prototype](https://img.shields.io/badge/Live%20prototype-Try%20BriefReady-2563EB?style=for-the-badge)](https://briefready-lyart-nine.vercel.app/)

![Next.js](https://img.shields.io/badge/Next.js-16-000000?style=flat-square&logo=nextdotjs) ![TypeScript](https://img.shields.io/badge/TypeScript-3178C6?style=flat-square&logo=typescript&logoColor=white) ![Vitest](https://img.shields.io/badge/Tests-Vitest-6E9F18?style=flat-square&logo=vitest&logoColor=white) ![Vercel](https://img.shields.io/badge/Deploy-Vercel-000000?style=flat-square&logo=vercel)

**CodeWarriors Hackathon · Round 2**

[Try the demo](https://briefready-lyart-nine.vercel.app/) · [How it works](#how-it-works) · [Run locally](#run-locally) · [AI disclosure](#ai-usage-disclosure)

</div>

---

## The problem

Freelancers and small development teams often receive project requests through WhatsApp, email or informal conversations. A message may contain genuine commitments, tentative ideas, conflicting decisions and important details that were never discussed. Treating all of those as confirmed requirements can lead to scope creep, rework and misunderstandings.

BriefReady helps turn that conversation into an editable brief. Every proposed requirement is checked against the source text before it can appear as confirmed.

## What you get

| 🟢 Confirmed | 🟡 Unclear | ⚪ Missing |
| :--- | :--- | :--- |
| A requirement supported by the client's words, with its exact quote. | A tentative idea, disagreement, question or unresolved decision. | A detail that still needs to be established. |

### See the difference

> **Client:** We need a website with about 5 pages, maybe a blog later. No login.

| Evidence | Checked interpretation |
| --- | --- |
| “a website” | 🟢 Confirmed: website |
| “about 5 pages” | 🟢 Confirmed: approximately 5 pages |
| “maybe a blog later” | 🟡 Unclear: blog is tentative |
| “No login” | 🟢 Confirmed exclusion: login |
| No deadline supplied | ⚪ To be confirmed |

The generated brief and deliverables list use only Confirmed items. The remaining decisions become questions to send back to the client.

## How it works

```mermaid
flowchart TD
    A[Paste client request or chat] --> B[Mask identifiable information]
    B --> C[Claude API: structured proposals]
    C --> D{Deterministic evidence checker}
    A --> D
    D --> E[Confirmed requirements]
    D --> F[Unclear decisions]
    D --> G[Missing fields]
    E --> H[Editable brief and checklist]
    F --> I[Client questions]
    G --> I
    H --> J[Review and copy]
    I --> J
    J -->|Client reply| A
```

> [!IMPORTANT]
> The model proposes statuses. The checker can **lower a status, never raise it**. It cannot make an uncertain or unsupported proposal confirmed.

The TypeScript checker verifies that each quote exists in the original request and that claimed values are supported. It checks number and word matches, tentative language in English and Hinglish, exclusion polarity, approximation, third-party opinions, correction markers, conflicts and speaker identity. It rejects text that tries to instruct the model and prevents confirmation when no deliverable has been identified. `assertNotRaised` checks the status invariant.

A fixed missing-field pass looks for the deliverable, page count, features, deadline, content owner, definition of done and budget. Templates then produce a brief, checklist and prioritized client questions.

### Cases the checker is designed to catch

| Client's words | Interpretation |
| --- | --- |
| My partner thinks WordPress. | Unclear: another person's opinion |
| Could we use WordPress? | Unclear: an option, not a decision |
| 3 pages chahiye → 5 pages | Unclear: conflicting values |
| 3 pages chahiye → actually 5 pages kar do | Confirmed: 5 pages; previous value retained as history |
| Need it jaldi. | Unclear: no specific deadline |

## Features

- **Evidence-linked review:** select a requirement to highlight its exact quote in the original request, or select a highlight to find the corresponding item. Each item explains its status.
- **Editable deliverables:** copy a brief and checklist built from confirmed requirements. Unsettled fields read “To be confirmed”; user edits are marked as proposed.
- **Conversation support:** paste speaker-labelled chats, including WhatsApp exports, choose the client and add their follow-up reply. A builder's suggestion needs clear client acceptance.
- **One-reply questions:** prioritized closed-choice questions (where suitable), open questions, reply-format hints and WhatsApp-ready copying.
- **Transparent processing:** compare raw model proposals with checked results and inspect the masked text sent to the provider.
- **Try to break it:** saved example analyses demonstrate tricky cases without making an API call.
- **Safe failure:** invalid output, model errors or timeouts return a retry message instead of unsupported confirmations.

## Technology stack

| Layer | Technology |
| --- | --- |
| Application | Next.js 16, React, TypeScript |
| Model | Claude API, structured JSON output |
| Verification | Deterministic TypeScript rules, schemas and templates |
| Testing | Vitest and offline evaluation scripts |
| Deployment | Vercel |

## Run locally

Requires **Node.js 20.9+**.

```bash
npm install
cp .env.example .env.local
# Add your API key privately to .env.local
npm run dev
```

Open [localhost:3000](http://localhost:3000). Saved samples work without a key; live analysis needs a configured provider.

| Environment variable | Purpose |
| --- | --- |
| `ANTHROPIC_API_KEY` | Server-side API key; never commit a real key. Local authentication via `ant auth login` is also supported. |
| `BRIEFREADY_MODEL` | Optional model override; defaults to `claude-opus-5-5`. |
| `BRIEFREADY_EFFORT` | Optional: `low` (default), `medium`, `high`, `xhigh` or `max`. |

For Vercel, set the key in the project's environment settings rather than committing it to GitHub.

## Tests and evaluation

```bash
npm test
npm run eval:locate -- eval/requests.json
npm run eval -- --set holdout
npm run samples:record
```

Tests cover approximate values, exclusions, tentative English and Hinglish, opinions, questions, direct requests, client acceptance, corrections, conflicting requirements, invalid quotes, mismatched numbers, duplicates, prompt injection, missing deliverables, masking offsets and input limits.

The evaluation runner compares four approaches using the same labelled requests:

| Approach | What is measured |
| --- | --- |
| BriefReady | Checked output |
| Raw proposals | The same model response before checks |
| Single prompt | A separate model call without the checker |
| Code-only baseline | Everything marked Missing |

Real and synthetic requests are reported separately. Calls are spaced to at most eight per minute. See the [labelling guide](eval/LABELING_GUIDE.md) and [example data format](eval/requests.example.json). Private labelled requests are git-ignored. Saved samples use recorded model output where available; the app labels hand-written fallback proposals.

## Privacy and security

- Names, email addresses, phone numbers and links are masked before analysis, with quotes and offsets mapped back to the original source. Masking is not a guarantee of full anonymization.
- BriefReady does not log, cache or store raw request text on its server. The latest result and edits remain in the browser's session storage.
- The model provider has its own [data retention policy](https://platform.claude.com/docs/en/manage-claude/api-and-data-retention); zero data retention is not assumed. Use consented, redacted requests for evaluation.
- Keys are server-side only. All `.env*` files except the empty `.env.example` template are ignored, as is private evaluation data.
- `POST /api/analyze` accepts same-origin JSON requests with a 10,000-character limit. In-memory limits of five requests per IP per minute and twenty per instance protect model calls; a Vercel Firewall rule is needed for instance-independent limits.
- Production headers include CSP, HSTS, frame and MIME protections, referrer and permissions policies. React renders request and model content as text rather than injecting HTML. Provider error logs contain only type and code.
- No accounts, database or admin interface are provided.

## Repository structure

| Path | Responsibility |
| --- | --- |
| `app/page.tsx`, `app/components/` | User interface |
| `app/api/analyze/route.ts` | Analysis endpoint |
| `lib/contracts.ts` | Shared API types |
| `lib/mask.ts` | Masking and source-offset mapping |
| `lib/model.ts`, `lib/prompt.ts`, `lib/schema.ts` | Model integration and structured output |
| `lib/checker.ts`, `lib/triggers.ts` | Evidence and status verification |
| `lib/threads.ts` | Speaker parsing and client acceptance |
| `lib/missing.ts`, `lib/templates.ts` | Missing fields, brief and questions |
| `lib/pipeline.ts`, `lib/samples.ts` | Processing pipeline and examples |
| `eval/` | Tests, labelling and evaluation |

## Scope and limitations

BriefReady is a review aid, not an agreement or a substitute for client approval. It does not estimate prices, schedule work or guarantee that every requirement is identified. Accounts, persistent history, PDF export, voice input and external integrations are outside this prototype's scope.

## AI usage disclosure

### Large Language Models usage disclosure

- [ ] We did **not** use an LLM or AI tool to build this project.
- [x] We used an LLM / AI agent, details below:
  - **Agent / tool name and version:** Claude Code (`claude-opus-5-5`); ChatGPT (documentation refinement).
  - **How it was used:** agentic planning, implementation, tests, browser checks, security review, deployment and documentation.
  - **Team responsibility:** the project team is responsible for reviewing the AI-assisted work and for the submitted repository.

### AI inside the product

- **Live analysis:** Claude API (`claude-opus-5-5`), one model call per analysis before deterministic checks.
- **Saved samples:** `lib/samples.recorded.json` contains outputs recorded using `openai/gpt-oss-20b` via Groq before the switch to Claude.

The project started from `create-next-app`; open-source dependencies are listed in `package.json`.

---

<div align="center">

**BriefReady · Built for CodeWarriors**

[Open the prototype](https://briefready-lyart-nine.vercel.app/)

</div>
