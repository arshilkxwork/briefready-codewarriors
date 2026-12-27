# Final Round 3 judge-case retest · 27 December 2026

Base: `689d4da` (merged PR #71). This review branch finishes existing functionality only; it does not change event direction, AI keys, the production deployment or login requirements. The synthetic cases below come from an adversarial project review, not independent client research.

| Failure in the review | Required result in this revision |
|---|---|
| “I haven't decided about the blog”, “don't assume booking”, “wouldn't mind having login” | Leave the feature open in local and shared-checker fixtures. |
| “Login is not optional” | Confirm login, not a tentative optional feature. |
| “I need 6 pages, actually make that 9” | Nine pages with the superseded six-page quote; an old-only AI proposal is lowered. |
| “Budget under USD 500” | Explicit USD; reject INR input rather than compare bare numbers. Unknown currency prevents Safe. |
| Fitting price with incomplete scope | Ask first; over-budget still Blocked. |
| Hindi “सात पेज”, “चालीस हजार रुपये” and “२०,००० रुपये से कम” | Seven pages, a 40,000 rupee amount and a strict INR 20,000 limit. |
| “Do not include payment gateway at launch, though we might add it in phase two” | One current-scope exclusion if confirmed by the proposal and evidence, not two opposing questions. Never raise an Unclear proposal. |
| Advance or annual hosting cost | Do not replace the actual project budget with the component cost. |
| “Today I can send content”, “I emailed you today” | Do not turn that date into the project deadline. |
| Restaurant reservation, today's specials, screen reader, wheelchair accessibility | Extract feature wording; no deadline from the possessive “today's”. |
| Browsing websites without requesting work | No clear project. |
| “Keep everything except guest checkout” | Drop the saved checkout; preserve unrelated decisions. |
| “We want 2 more pages” | Add two to an exact saved count; ambiguous, repeated or unsupported relative requests stay open. Accepted totals show the arithmetic and the replaced source count; rechecking unchanged text preserves the agreed snapshot. |
| “Increase the budget by ₹5k” | Ask for the new total, not a replacement budget of ₹5k. |
| “Deadline moved back by two weeks” | Ask for the new calendar date, rather than invent it. |
| Voice transcript correction | Copy a text-only review request; edit corrected wording before inserting it. No automatic sharing. |

## Exact local verification output

```text
 Test Files  55 passed (55)
      Tests  2176 passed (2176)
1867 messages compared, 8 changed, 0 unsafe
```

All 2,157 original unit tests are retained unchanged. The four explicitly allowed comparison changes are exact, sourced page corrections; the comparison still fails on any other newly confirmed or flipped result. The 50-case offline output reproduced `docs/results.md` byte-for-byte. Lint, generated route types, TypeScript and the production build completed.

Start a production build with the same local stand-in as CI; no real provider key is used:

```sh
npm ci
npm test
npm run lint
npx next typegen && npx tsc --noEmit
npm run --silent eval:offline > /tmp/briefready-results.md
diff -u docs/results.md /tmp/briefready-results.md
npm run build
NODE_OPTIONS="--require $PWD/eval/browser/overconfident-model.cjs" GROQ_API_KEY=stand-in BRIEFREADY_SIGNING_SECRET=stand-in-secret-for-browser-tests-only npm start -- -p 3417
```

In a second terminal run:

```sh
BRIEFREADY_SIGNING_SECRET=stand-in-secret-for-browser-tests-only node eval/browser/smoke.mjs http://localhost:3417
```

Actual local production HTTP output (port 3419):

```text
PASS  home page: HTTP 200, has "See what they actually agreed to"
PASS  client review page: HTTP 200, has "BriefReady"
PASS  unknown page: HTTP 404
PASS  reading the API: HTTP 405
PASS  empty message: HTTP 400, has ""empty""
PASS  broken JSON: HTTP 400, has ""bad_request""
PASS  message over the limit: HTTP 413, has ""too_long""
PASS  signing with a broken request: HTTP 400
PASS  voice note that isn't audio: HTTP 400, has ""bad_audio""
PASS  approval sign HTTP 200
PASS  approval check HTTP 200
PASS  approval receipt HTTP 200
PASS  approval check-receipt HTTP 200
PASS  text is not a string: HTTP 400
PASS  wrong content type: HTTP 415
PASS  call from another site: HTTP 403
all passed
```

The [green Chrome and merge-safety CI run on fb50957](https://github.com/arshilkxwork/briefready-codewarriors/actions/runs/52084453686) passed 87 browser and 12 HTTP checks (99 total). Browser CI uses simulated AI and speech; the new browser assertions cover missing scope, mismatched currencies, the exact strict boundary with a fully specified brief, relative changes, refresh, replay, and copying a transcript for correction. The follow-up commits add the unchanged-recheck guard and tests. Replaying the full review found a newly introduced relative-budget regression and a missing Hindi currency suffix; both now have dedicated tests. The intervening browser run failed on a non-unique locator matching both the decision and print sheet, so the assertion now targets the visible decision row and checks that no provider call is made. Check [PR #72 and its latest CI](https://github.com/arshilkxwork/briefready-codewarriors/pull/72) before merging. [Exact browser output from the first green review-branch run](evidence/round3-judge-ci.txt). The previous [green CI run on PR #71](https://github.com/arshilkxwork/briefready-codewarriors/actions/runs/52080567445) is historical.

[Complete quote at ₹49,999](evidence/round3-quote-complete.png) · [Exact boundary rejected with missing details](evidence/round3-quote-blocked.png) (browser captures at fb50957; not live AI).

## Limits still open

- Live AI and speech are probabilistic. The two live text probes from the previous review are not a benchmark. This retest used fixtures and did not consume live provider quota. One earlier public malformed-JSON probe timed out, while the local built app returned 400; repeat the public smoke once merged.
- Unknown phrasing, arbitrary features, compound changes, and unsupported currencies can need clarification. Inspect possible coverage gaps. No guarantee of accuracy on every message.
- Signed recipient-code access proves possession, not a verified named identity. The recorder must allow audio processing; source audio is not shared to a remote client and corrected transcripts should be exchanged privately.
- The five-person timing study has 0 volunteers, and independent labels and real client messages remain pending. Synthetic results do not constitute human validation.
