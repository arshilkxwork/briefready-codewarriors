# BriefReady · Round 3 product and implementation

[Open the app](https://briefready-lyart-nine.vercel.app/) · [Source and setup](../README.md) · [PDF](BriefReady-Round-3.pdf) · [Original commitments on page 4](BriefReady-Round-2.pdf)

Freelancers and small studios use BriefReady before quoting a job and when a client asks for changes. An excluded feature, an unapproved suggestion and a strict budget limit have different consequences for the price.

## Complete feature inventory

| Stage | Shipped behavior in this revision |
|---|---|
| Collect | Paste a request, email or chat. Choose the client in a thread. Try examples or replay labelled archived proposals. Input validation, character count, keyboard submission and Clear are available. |
| Listen | Check audio type and size locally, confirm permission, choose a language, cancel upload, replay, copy the transcript for the client to check, edit it and explicitly insert reviewed text. Supported formats include Ogg/Opus, WAV, MP3 and M4A up to 4 MB. |
| Analyze | Use local rules or server analysis. Mask likely identifiers before provider text requests, validate structured proposals and show the response source. Handle provider failure, retry delays and offline fallback after initial load. |
| Review | See Confirmed, Unclear and Missing decisions, their exact quotes, speaker, correction history and reasons. Inspect masked text, possible missed words and rejected or lowered proposals. Compare a separate plain prompt when live AI is available. |
| Price | Check a price against strict or inclusive limits. Try a boundary. See Blocked, Ask first or Safe. Missing details, unresolved proposals and an unspecified currency prevent Safe. No currency conversion or automatic fee setting. |
| Edit | Review project, pages, features, exclusions, platform, style, content ownership, deadline, budget and completion criteria. Edit or undo fields, change checklist lines and keep unapproved edits labelled Proposed. |
| Ask | Choose and copy questions with reply hints, open WhatsApp, paste client answers and recheck. Review client choices of Approve, Change or Not sure, including free text. |
| Share | Preview locally, select disclosure lines and sign for 3, 7, 14 or 30 days. Optionally require a separate recipient code. Check dated receipts, identify changed replies and print the receipt. |
| Revise | Save a confirmed baseline. Compare a follow-up locally or with AI. Inspect added, changed, dropped, unchanged and unresolved work, plus unmatched wording. Copy a change order. Save a revised version only after agreement. |
| Deliver and recover | Copy text or Markdown, download a text file or print to PDF. Restore the typed request, draft, edits, price, unsent reply, baseline and pending comparison on refresh. Clear removes them. The client's unsent answers and receipt also survive a refresh of the review page. Voice notes up to about 2.5 MB and recipient codes come back too, until the tab is closed. |

## The three Round 2 commitments

1. **Verified approvals.** Ordinary signed reviews check content and dates. For recipient access, select **Require a separate recipient code**. Deliver the link and code separately through contacts you trust. The URL carries an encrypted signed review. A forwarded URL alone cannot open it. Receipt matching uses the latest issued link ID and version in the sender's tab. This verifies possession. A named identity remains unverified because the app has no authenticated client directory or independent identity service. A recipient can still share both factors. This is unsuitable for legal signing.
2. **Scope change tracker.** The original five-page project with login can become seven pages with a gallery and excluded login. The accepted snapshot supplies the checklist, quote check, share choices and exports. Manual edits carry forward separately as proposals. Repeating the same relative page request does not add it again. An unchanged recheck retains the accepted version, and the derived page count shows the calculation and original quantity. Only a standalone unambiguous delta against one exact page count is calculated; ask for the new total otherwise. The sender confirms agreement manually. Only the current baseline is retained.
3. **Voice notes.** Before upload, the speaker must permit processing. The uploader can play the clip, copy the transcript to the client with permission and paste their corrections before using the text. Matching decisions jump to a unique timed segment. Edited or ambiguous wording replays from the start. The recording stays available for the current page only. Remote client audio editing is unavailable because review links deliberately omit raw audio. See [measured speech failures](voice-checks.md).

## Architecture and data flow

| Boundary | Implementation | Failure handling |
|---|---|---|
| Browser | Next.js App Router, React and TypeScript. Local analysis and templates run in the tab. Zod validates restored drafts. | Invalid drafts are discarded. Network loss permits a local comparison once the page has loaded. Storage-disabled tabs cannot recover edits. |
| Text API | POST /api/analyze checks origin, type, size and rate. Groq 20B, Groq 120B and optional Cloudflare provide proposals. Claude is an alternative when Groq is unconfigured. | Timeouts, rate limits and invalid model output produce labelled recovery paths. Examples may use saved answers. |
| Shared checker | lib/pipeline.ts maps quotes into source offsets. lib/checker.ts applies speaker, polarity, uncertainty, conflict, evidence and numerical checks. lib/templates.ts builds the brief and questions. | A proposal can be lowered or discarded. An overconfident proposal can still slip through. Manually inspect client words. |
| Scope | lib/changes.ts compares decisions. lib/versionDraft.ts rebuilds the working response after acceptance. lib/storedDraft.ts validates the saved follow-up before recomputing the comparison. | Refresh does not repeat a provider request. Switching projects or clearing resets pending comparisons. |
| Approval | Web Crypto encrypts private review fragments with AES-GCM using a new random key. POST /api/approval signs fingerprints and version metadata with HMAC-SHA-256. Server checks signature and expiry. | With no signing configuration, ordinary links are clearly marked unsigned. Private creation stops. A failed receipt check keeps the reply out of the brief. |
| Speech | POST /api/transcribe validates bounded uploads. Groq Whisper large v3 turbo returns draft text. The UI keeps timed cues when present. | File errors, silence, cancellation, timeouts and missing credentials have recovery messages. Words Whisper makes up over silence are recognised by their timing and dropped. A confident transcript may still be wrong. |

No application database is required. The server receives unmasked text before masking. Audio reaches Groq unmasked with permission. Provider retention is unverified. Review fragments stay in browser URLs. Copies and downloads can include the original request. Use synthetic examples for public demonstrations.

## Evidence and release checks

- [Final judge-case regressions](judge-regressions.md): 2,176 passing unit tests on the review branch, 55 files, lint and type checks, production build, byte-identical offline results and 16 local HTTP checks with a stand-in provider. The first green review-branch run (fb50957) recorded [87 browser checks and 12 HTTP checks](https://github.com/arshilkxwork/briefready-codewarriors/actions/runs/52084453686); see the latest PR verification checks for the follow-up guard; the new revision is not production until merged.

- [Combined run](https://github.com/arshilkxwork/briefready-codewarriors/actions/runs/52010495057) at 080a9db. 2,119 tests, 79 browser checks and 12 HTTP checks. Browser tests use stand-ins. [PASS lines](evidence/browser.txt) and [original run](evidence/original-browser.txt).
- Comparing 1,738 synthetic inputs and extracted test strings against 3169d64 changed two results. One is a test title. The other correctly retains the blog and excludes comments. The exact change is recorded in eval/accepted-changes.json.
- Production signing on 27 December first returned HTTP 503. After configuration and redeployment, sign, check, receipt and check-receipt each returned HTTP 200. That was the existing production release. Repeat the live workflow after merging.
- [Test instructions](validation.md) · [Offline evaluation](results.md) · [24-message historical pilot](plain-comparison.md) · [Study protocol](study.md). Real users enrolled so far are 0 of 5.

## Product roadmap after Round 3

| Horizon | Work and owner role | Decision gate |
|---|---|---|
| First 30 days | Product lead recruits five unfamiliar volunteers with consent. QA collects independently labelled unseen cases and repeats the voice trial with opted-in language hints. | Publish completed pairs, median time, mistakes, language-specific missed exclusions and disagreements. Pause rollout on unexplained polarity reversals. |
| Days 31–90 | Engineering pilots verified mailbox delivery, recipient revocation and recoverable version history with explicit retention and deletion controls. | Demonstrate a revoked link, a replaced recipient, recovery on a second device and deletion of test projects. |
| Months 4–6 | Product and engineering test shared projects with small agencies. | Measure repeat usage and rework avoided. Decide on paid plans only after interviewing repeat users. |

These milestones are proposals. No future capability or uncollected measurement is counted as delivered.
