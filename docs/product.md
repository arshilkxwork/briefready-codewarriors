# BriefReady · Round 3 product and implementation

[Open the app](https://briefready-lyart-nine.vercel.app/) · [Source and setup](../README.md) · [PDF](BriefReady-Round-3.pdf) · [Original commitments on page 4](BriefReady-Round-2.pdf)

Freelancers and small studios use BriefReady before quoting a job and when a client asks for changes. An excluded feature, an unapproved suggestion and a strict budget limit have different consequences for the price.

## Complete feature inventory

| Stage | Shipped behavior in this revision |
|---|---|
| Collect | Paste a request, email or chat. Choose the client in a thread. Try an example, or replay a labelled archived answer. Empty, long and unreadable messages get a clear explanation. |
| Listen | Add an Ogg/Opus, WAV, MP3 or M4A recording up to 4 MB, or try the sample. Choose the language, confirm permission, cancel, replay and correct. Send the client a link to correct the transcript on their own page (/transcript), then paste their reply back. Every corrected word is listed, and a later correction replaces the earlier text. |
| Analyze | Use local rules or server analysis. Mask likely identifiers before provider text requests, validate structured proposals and show the response source. Handle provider failure, retry delays and offline fallback after initial load. |
| Review | See Confirmed, Unclear and Missing decisions, their exact quotes, speaker, correction history and reasons. Inspect masked text, possible missed words, a list of requests that nothing in the brief covers (each becomes an Unclear item with its own question), and rejected or lowered proposals. Compare a separate plain prompt when live AI is available. |
| Price | Check a price against strict or inclusive limits. Try a boundary. See Blocked, Ask first, Check first or Safe. Missing details, unresolved proposals, an unspecified currency and detected gaps prevent Safe. Read the original as implicit context can still be missed. No currency conversion or automatic fee setting. |
| Edit | Review project, pages, features, exclusions, platform, style, content ownership, deadline, budget and completion criteria. Edit or undo fields, change checklist lines and keep unapproved edits labelled Proposed. |
| Ask | Choose and copy questions with reply hints, open WhatsApp, paste client answers and recheck. Review client choices of Approve, Change or Not sure, including free text. |
| Share | Choose included and excluded features individually. An edited section remains one proposal. Select the lines to share and sign them for 3, 7, 14 or 30 days. Lock the link with a recipient code if needed. Open the client's page before sending it. Pasted replies are checked against their receipt, approvals are kept with the brief, and either side can check a receipt at /receipt or print it. |
| Revise | Save an agreed version. Compare a typed or spoken follow-up locally or with AI. See added, changed, dropped, unchanged and undecided work, plus wording that wasn't read. Add a price and time, then copy one message that asks the client to agree to both. Save the next version after agreement. |
| Deliver and recover | Copy text or Markdown, download a text file or print to PDF. Restore the typed request, draft, edits, price, unsent reply, baseline and pending comparison on refresh. Clear removes them. The client's unsent answers and receipt also survive a refresh of the review page. Voice notes up to about 2.5 MB and recipient codes come back too, until the tab is closed. |

## The three Round 2 commitments

1. **Verified approvals.** The server signs a fingerprint of the chosen lines, the version and the expiry date. A changed link or a changed reply fails its check and stays out of the brief. **Lock the link with a recipient code** encrypts the review; send the code through a different channel. Approvals are kept with the brief, with the date and the name the client typed. *Not delivered:* checking who that person is. We promised verified recipients, and the code only shows that someone had both the link and the code. We kept access account-free. A recipient can forward both the link and the code. Don't use a receipt as a legal signature.
2. **Scope change tracker.** A five-page project with login can become seven pages with a gallery and no login. The agreed version then supplies the checklist, price check, share options and exports. Your own edits carry forward, labelled as proposals. “Two more pages” is added to an exact saved count, once, even if the message is pasted again. If the count isn't exact, the app asks for the new total. Only the latest agreed version is kept.
3. **Voice notes.** Nothing is uploaded before permission is confirmed. The client corrects the text on their own page and sends it back. Each decision in the brief, and each change under **Changes**, has a button that replays the moment it was said, and shows if the words were corrected. The recording isn't in the client's link, because they already have it in their own chat. See [transcription failures we measured](voice-checks.md).

## Architecture and data flow

| Boundary | Implementation | Failure handling |
|---|---|---|
| Browser | Next.js App Router, React and TypeScript. Local analysis and templates run in the tab. Zod validates restored drafts. | Invalid drafts are discarded. Network loss permits a local comparison once the page has loaded. Storage-disabled tabs cannot recover edits. |
| Text API | POST /api/analyze checks origin, type, size and rate. Groq 20B, Groq 120B and optional Cloudflare provide proposals. Claude is an alternative when Groq is unconfigured. | Timeouts, rate limits and invalid model output produce labelled recovery paths. Examples may use saved answers. |
| Shared checker | lib/pipeline.ts maps quotes into source offsets. lib/checker.ts applies speaker, polarity, uncertainty, conflict, evidence and numerical checks. lib/templates.ts builds the brief and questions. | A proposal can be lowered or discarded. An overconfident proposal can still slip through. Manually inspect client words. |
| Scope | lib/changes.ts compares decisions. lib/versionDraft.ts rebuilds the working response after acceptance. lib/storedDraft.ts validates the saved follow-up before recomputing the comparison. | Refresh does not repeat a provider request. Switching projects or clearing resets pending comparisons. |
| Approval | Web Crypto encrypts private review fragments with AES-GCM using a new random key. POST /api/approval signs fingerprints and version metadata with HMAC-SHA-256. Server checks signature and expiry. | With no signing configuration, ordinary links are clearly marked unsigned, and links with a recipient code can't be made. A failed receipt check keeps the reply out of the brief. |
| Speech | POST /api/transcribe validates bounded uploads. Groq Whisper Large V3 handles the Hindi or Hinglish setting. English and automatic detection use Turbo. Review numbers and exclusions before accepting a Devanagari draft. lib/evidence.ts matches each quote to its moment, even after corrections. lib/voiceStore.ts keeps recordings in the tab, and lib/transcriptLink.ts carries the text to the client's page. | File errors, silence, cancellation, timeouts and missing credentials have recovery messages. Words Whisper makes up over silence are recognised by their timing and dropped. A confident transcript may still be wrong. |

No application database is required. The server receives unmasked text before masking. Audio reaches Groq unmasked with permission. Provider retention is unverified. Review fragments stay in browser URLs. Copies and downloads can include the original request. Use synthetic examples for public demonstrations.

## Evidence and release checks

- The suite includes 3,108 unit tests, 121 Chrome checks and 12 HTTP checks. [Runs](https://github.com/arshilkxwork/briefready-codewarriors/actions/workflows/checks.yml?query=branch%3Amain) · [every passing check](evidence/browser.txt). A stand-in supplies the AI answers and transcripts.
- Each push compares the results for more than 2,500 messages with main. Intended differences are recorded in eval/accepted-changes.json.
- Earlier rounds of testing: [judge-case regressions](judge-regressions.md).
- Production signing on 27 December first returned HTTP 503. After configuration and redeployment, sign, check, receipt and check-receipt each returned HTTP 200.
- [Test instructions](validation.md) · [Offline evaluation](results.md) · [24-message historical pilot](plain-comparison.md) · [Study protocol](study.md). The timing study has 0 of 5 volunteers so far. Three other volunteers tried the live site in the [29 December pilot](real-world-pilot.md).

## Product roadmap after Round 3

| Horizon | Work and owner role | Decision gate |
|---|---|---|
| First 30 days | Product lead recruits five unfamiliar volunteers with consent. QA collects independently labelled unseen cases and repeats the voice trial with opted-in language hints. | Publish completed pairs, median time, mistakes, language-specific missed exclusions and disagreements. Pause rollout on unexplained polarity reversals. |
| Days 31–90 | Engineering pilots verified mailbox delivery, recipient revocation and recoverable version history with explicit retention and deletion controls. | Demonstrate a revoked link, a replaced recipient, recovery on a second device and deletion of test projects. |
| Months 4–6 | Product and engineering test shared projects with small agencies. | Measure repeat usage and rework avoided. Decide on paid plans only after interviewing repeat users. |

These milestones are proposals. No future capability or uncollected measurement is counted as delivered.
