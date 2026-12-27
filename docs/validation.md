# How to challenge BriefReady

## Captured run on 27 December

[79 browser checks and 12 HTTP checks](evidence/browser.txt) passed in [GitHub Actions](https://github.com/arshilkxwork/briefready-codewarriors/actions/runs/52010495057) on a production build of the combined changes at 080a9db. A stand-in supplied the AI answers and the voice transcript, so this run says nothing about live AI or speech quality. GitHub runs the same checks on every pull request. The [narrated demo](BriefReady-demo.mp4) is a recording of the Round 2 version on the live site, with live AI responses and its waiting time cut.

The public signing endpoint initially returned HTTP 503. After the production configuration was repaired, sign, check, receipt and check-receipt each returned 200. See [the speech trial](voice-checks.md) for the three synthetic recordings, including the two material errors.

## Final judge-case retest

[Reproducible checks and exact local output](judge-regressions.md). Run the current browser suite rather than treating historical captures as current. The public deployment was unchanged by these branch tests; after merging run the public smoke and verify the linked preview without a sign-in.

## Round 3 checks by hand

| Do this | Expect |
|---|---|
| Send a private link and enter an incorrect recipient code | No review fields are shown. The correct code opens the signed items |
| Refresh after comparing a change, save it, then check Share and Print | The comparison survives. Both outputs reflect agreed work |
| Decline upload by discarding a recording | No speech request leaves the browser |
| Create a signed link, open it and change one word in its address | “This link was changed” |
| Answer every item, create the receipt, copy the reply, change one answer and paste it back | The reply isn't added |
| Save version 1, then paste “Add a gallery. Drop the login. Maybe a blog.” | Gallery added, login dropped, blog still open |
| Add a photo renamed to .ogg as a voice note | A message that it isn't an audio file |
| Turn the network off and choose Find changes with AI | Local rules compare it, and the page says so |
| Enter ₹49,999 against under ₹50k with missing page count or delivery date | Price fits numerically, but Ask first, not Safe |
| Enter ₹499 against a USD 500 ceiling | Currency mismatch; no conversion |
| Save a five-page baseline, compare “We want 2 more pages”, save and paste the same message again | Seven pages, then an open question rather than nine |
| After permitted transcription, copy the transcript for the client to review, edit it and use it | Clipboard contains the review request; only corrected text is inserted |

## Two-minute walkthrough

| Time | Action | What to inspect |
|---|---|---|
| 0–20 s | Choose **The 50k trap** | Handwritten proposals are labelled. A quote at exactly 50k breaches the client's ceiling. |
| 20–40 s | Change under to max and choose **Check with AI** | The upper limit becomes inclusive. Minimum pages survives. Login stays out of the checklist. |
| 40–60 s | Select the login quote and inspect Why | Follow the highlight back to the client. Compare recorded replay on an older example. |
| 60–80 s | Paste the chat below. Change the last line to “haan chalega” and rerun. | Inspect who said what. The approval is new evidence. |
| 80–100 s | Edit, copy questions and answer with the displayed hint | Check the date and the Proposed label. |
| 100–120 s | Show the first-pass table and the two misses | Explain why coverage and false confirmations matter together. |

    Client: website chahiye
    You: WordPress chalega?
    Client: haan lekin abhi nahi

## Five-person timing study

[Moderator script, project cards, task order and scoring instructions](study.md) · **0/5 volunteers**. No measured speedup. The script uses the same five app questions in both formats. Neither card repeats the sample answers in the reply hint.

## Release checks

- Open the deployed page, PDF and source while signed out. Confirm the deadline and submitter with the organiser.
- Check 375 px and 200% zoom. Test Tab, Enter, Space, VoiceOver, quote selection, speaker picker, comparison, undo and clipboard feedback.
- Verify provider retention and billing ceiling. The analysis route allows five requests per IP and twenty per instance per rolling minute. The published Vercel Firewall rule covers POST /api/analyze, keyed by IP, five per 60-second fixed window with a 429 response. Configuration checked on 22 December. Verify in staging using a mock provider and inspect firewall events across instances. A local 429 alone cannot demonstrate an edge rule.
- Keep participant notes outside Git. Freeze a new consented set. Double-label ten development requests independently and log disagreements.
- Match contributions to actual commits. Each person should trace a field from source to draft, demonstrate one failure and explain what remains uncertain.

## 22 December retest of the combined branches

Synthetic browser checks on a local production build, with no provider requests.

- For the README request, the app and login stayed unclear. The quote check rejected 50,000 and accepted 49,999 against “under 50k”.
- The client link opened with exactly the three selected lines. Approve, Change and Approve produced a three-item reply with a six-page change note. No reply was sent.
- A simulated plain-text HTTP 429 with Retry-After set to 12 produced a local draft and a 12-second retry notice. This checks the UI, not the live firewall.
- At 375 × 812, “मुझे एक वेबसाइट चाहिए, 5 पेज, बजट 20 हजार. photos hum bhej denge” showed four values in the compact summary. Results were 1,015 CSS pixels high, with no horizontal overflow. Other messages may be longer.

## 22 December backup checks on the live site

We used synthetic messages and filled the rate limits on purpose. With the main Groq model full, `openai/gpt-oss-120b` answered in 2.2 seconds. In a later check both Groq models were full, and Cloudflare's `@cf/openai/gpt-oss-20b` answered in 4.9 seconds. These are single measurements.

The opinion audit uses local proposals. The mock AI tests deliberately supply overconfident proposals to exercise the checker. Neither is a live AI benchmark.
