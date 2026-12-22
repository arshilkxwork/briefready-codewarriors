# Can clients answer faster without losing detail?

**Status · 0 of 5 volunteers.** No timing or benefit claim is available. The tests use invented data solely to verify the calculator.

## Moderator checklist

1. Recruit five consenting volunteers. Read “We’re comparing two ways of asking project questions. You can stop at any time. We’ll keep anonymous response times and counts of mistakes and questions. We won’t record you or keep your answers. May we use those anonymous counts in a public summary?” Skip anyone who declines. Discard withdrawn trials.
2. Use the same device, text editor and font for both trials. Ask the participant to reply in one message. Keep their card visible. They can answer in words in either mode. Do not explain codes, coach or send messages. Use a fresh blank draft for each task.
3. After `npm ci`, run one command at a time in the project root. Hide the terminal until timing begins. Both commands generate the same first five questions from “Need a website.” using the actual app templates. The optional budget question is outside this test.
   - Open questions use `node --import tsx eval/study.ts open`.
   - Multiple choices use `node --import tsx eval/study.ts choices`.
4. Start at reveal. Stop on the first reply addressing all five fields, even if some answers are wrong. At 180 seconds mark any unfinished reply incomplete. Count a missing, ambiguous or incorrect field once, up to five. Count each clarification request separately. Do not give feedback between trials. Take a one-minute break.
5. Rotate presentation order as shown. Use each row once. The fifth repeat creates a small imbalance. Report it with the results.

| Volunteer | First trial | Second trial |
|---|---|---|
| P1 | A open | B choices |
| P2 | B choices | A open |
| P3 | B open | A choices |
| P4 | A choices | B open |
| P5 | A open | B choices |

### Card A

You run a studio. You need **seven pages** by **18 February**. You will provide the copy and photos. Customers need to book appointments. Work is complete when the site is live on your domain.

### Card B

You run a repair service. You need **three pages** by **12 March**. The developer must supply the text and images. Customers need a contact form. Work is complete once you approve the final review.

Both cards avoid the product’s example values of five pages and 20 January. Accept equivalent wording. In the choices version the last three codes are A, C, A for card A and B, A, B for card B.

## Score private notes

Keep the anonymous JSON array outside the repository. Each entry has only `id` (P1 through P5), `consent` (true), `open` and `choices`. Both trial objects require `seconds` (positive, at most 180), `complete` (boolean), `errors` (integer 0–5) and `clarifications` (nonnegative integer). Do not include names, free text or contact details.

Run `node --import tsx eval/study.ts score /path/to/private.json`. With no file it reports zero participants. It rejects duplicate IDs, missing consent, unknown fields and incomplete trials shorter than 180 seconds.

Publish completed counts and median seconds for completed trials per mode, total errors and clarifications for all attempts, and the median of open seconds minus choice seconds among complete pairs. A negative difference means choices took longer. A null median means no eligible data. Report slower, missed and incomplete responses too. Five volunteers can expose usability problems but cannot establish population-wide effects.
