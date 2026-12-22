# How to challenge BriefReady

## Two-minute walkthrough

| Time | Action | What to inspect |
|---|---|---|
| 0–20 s | Choose **The 50k trap** | Handwritten proposals are labelled. A quote at exactly 50k breaches the client's ceiling. |
| 20–40 s | Change under to max and check locally | The upper limit becomes inclusive. Minimum pages survives. Login stays out of the checklist. |
| 40–60 s | Select the login quote and inspect Why | Follow the highlight back to the client. Compare recorded replay on an older example. |
| 60–80 s | Paste the chat below. Change the last line to “haan chalega” and rerun. | Inspect who said what. The approval is new evidence. |
| 80–100 s | Edit, copy questions and answer with the displayed hint | Check the date and the Proposed label. |
| 100–120 s | Show the first-pass table and the two misses | Explain why coverage and false confirmations matter together. |

    Client: website chahiye
    You: WordPress chalega?
    Client: haan lekin abhi nahi

## Five-person timing study

No participant results are included. Recruit five consenting volunteers. Use two synthetic projects. Give each participant the project card privately, then show questions generated from “Need a website.” Start at reveal and stop at the first complete reply. Record seconds, completion, errors, clarifications and an anonymous observation. Mark incomplete at 180 seconds. No recordings or names needed.

* A needs 5 pages by 20 January. The client supplies copy and images. Include booking. Finish when live on the client's domain.
* B needs 3 pages by 12 March. The developer supplies content. Include a contact form. Finish after final review.

| ID | First | Second | Open seconds | Choices seconds | Errors and follow-ups | Observation |
|---|---|---|---|---|---|---|
| P1 | A open | B choices | | | | |
| P2 | B choices | A open | | | | |
| P3 | B open | A choices | | | | |
| P4 | A choices | B open | | | | |
| P5 | A open | B choices | | | | |

Report median seconds, completed counts and errors per mode, plus median paired difference among participants completing both. Keep changes tied to observations.

## Release checks

- Open the deployed page, PDF and source while signed out. Confirm the deadline and submitter with the organiser.
- Check 375 px and 200% zoom. Test Tab, Enter, Space, VoiceOver, quote selection, speaker picker, comparison, undo and clipboard feedback.
- Verify provider retention and billing ceiling. The route allows five requests per IP and twenty per instance per rolling minute. The published Vercel Firewall rule covers POST /api/analyze, keyed by IP, five per 60-second fixed window with a 429 response. Configuration checked on 22 December. Verify in staging using a mock provider and inspect firewall events across instances. A local 429 alone cannot demonstrate an edge rule.
- Keep participant notes outside Git. Freeze a new consented set. Double-label ten development requests independently and log disagreements.
- Match contributions to actual commits. Each person should trace a field from source to draft, demonstrate one failure and explain what remains uncertain.
