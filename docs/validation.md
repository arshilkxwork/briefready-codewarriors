# How to challenge BriefReady

> **29 December real-world pilot:** 3 consenting testers (English, Hinglish, Hindi) and 3 real human phone voice notes (iPhone & Android) were tested live on production — including both real wins and real failures (`5 → 2` on Hindi `"2 पेज और जोड़ दो।"` and unpunctuated local fallback `No मैप`). See **[real-world-pilot.md](real-world-pilot.md)**.

## Combined release checks

[PR #123 checks](https://github.com/arshilkxwork/briefready-codewarriors/pull/123/checks) exercise the combined branch including Bhavya’s changes from #122. Local verification passed 3,097 tests. Comparing against main at 38e0df5 covered 3,321 messages. Two previously missing shorthand budgets became Unclear and the comparison reported zero unsafe changes. These messages come from project tests and samples.

For a strict budget of “under ₹1.5L”, ₹1,50,000 is blocked and ₹1,49,999 fits. With “can spend 2.5L, 3L if its really good”, local mode asks for confirmation. For a temporary refusal such as “Do not add checkout until launch”, the decision stays open and keeps the exclusion direction.

## Recorded browser run before integration

[121 Chrome checks and 12 HTTP checks](evidence/browser.txt) passed in [GitHub Actions](https://github.com/arshilkxwork/briefready-codewarriors/actions/runs/52551667665) on a production build. A stand-in supplied the AI answers and the voice transcript, so this run says nothing about live AI or speech quality. GitHub runs the same checks on every pull request.

[The speech trial](voice-checks.md) covers three synthetic recordings, including two serious errors. [Earlier judge-case tests](judge-regressions.md) are kept as a record. The [narrated demo](BriefReady-demo.mp4) shows the Round 2 version.

### Check removals and written page counts

On the public site after #121, “Leave out login and blog” left blog included, and “Login was for the old site” confirmed login. The change tracker also kept the contact form when asked to remove it alongside a gallery. These synthetic checks used **Check locally** on the deployed site.

To repeat the regression tests on the updated build, try the following steps.

1. Check “Need a website with a contact form. Leave out login and blog.” In Share, both login and blog belong under **Not included**. Refresh and check again. Replace the exclusion with “Login was for the old site.” Login should be **Unclear**.
2. Start a fresh draft with “Need a website with a contact form. Add a gallery. 5 pages.” Save version 1. Compare “Two more pages. Leave out gallery and contact form.” The result should show seven pages and two dropped features.
3. Save version 2 for this example and refresh. Check that the signed review lists seven pages and the two exclusions separately. Compare “2 more pages.” again. The saved total stays seven until the client supplies a new total.

The local production build passed these steps. Recognition of written page changes covers one through ten. Conditions and competing counts still require confirmation. No new provider calls or volunteer trials were used.

### Reproduce the quote and approval checks

Use **Check locally** with “Need a website with a contact form. Add login. No login. 5 pages by 20 February. I will supply the text and photos. Done when live on my domain. Budget under ₹50k.” Enter 49000. Both “Add login. No login.” and the reverse order produced **Ask first**. Replacing those two sentences with “Keep login out of this build.” produced **Safe** with login excluded.

With “Need a website. Add a contact form and gallery. No login or blog.” select just the two included features in Share. The signed client view returned “Approve · Features · contact form” and “Change · Features · gallery” independently. These were local browser checks with synthetic inputs. Existing links keep their original signed lines. Create a new link to separate an older combined selection.

## Public site · 29 December 2026

We tested production before merging these changes. Two synthetic requests went through the live AI route (openai/gpt-oss-20b). Both returned HTTP 200. “Login was in the old quote” took 6.208 seconds and “We have decided to postpone login” took 1.018 seconds. Both returned Unclear for login. The same phrases failed locally before this patch. The new tests exercise local extraction and overconfident proposals with short and full quotes.

In a separate browser session, an empty request showed “Paste a client request”. A six-page pottery website with a gallery, optional login and a limit under ₹40k blocked ₹40,000. At ₹39,999 it said “Ask first”. We selected only login, opened a signed review and created a synthetic approval receipt. Refresh interrupted the first check. Reapplying the reply confirmed login and the result survived refresh. Running the next comparison twice produced one added contact form, one change from six to eight pages and one dropped gallery. Version 2 offered “Not included · gallery” on the sharing screen.

These are synthetic workflow checks. No client received the link. The public release did not include the new local rules during this test.

## Round 3 checks by hand

| Do this | Expect |
|---|---|
| Lock a link with a recipient code and enter a wrong code | No items are shown. The right code opens them |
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
| Transcribe the sample recording, open the client's page, change “Five” to “Six”, copy the reply and paste it into the transcript | “Five” is now “Six” is listed, and only the corrected text goes into the request |
| Use a transcript, check it, then refresh | The recording, the text and the replay buttons are still there |
| Paste an approved reply at /receipt, then change one word | It matches, then it doesn't |
| Add a price and time to a change and copy the message | One message asks the client to agree to the work and its price |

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
- Verify provider retention and billing ceiling. The analysis route allows five requests per IP and twenty per instance per rolling minute. The published Vercel Firewall rule covers POST /api/analyze, keyed by IP, five per 60-second fixed window with a 429 response. Because the edge rule counts every `POST /api/analyze` call (including malformed or empty probes), running `eval/browser/smoke.mjs` rapidly against production can trip `429` (`x-vercel-mitigated: deny`) before its final probe; rapid AI checks fall back cleanly to **Check locally** until the 60-second window resets. Configuration checked on 22 December. Verify in staging using a mock provider and inspect firewall events across instances. A local 429 alone cannot demonstrate an edge rule.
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
