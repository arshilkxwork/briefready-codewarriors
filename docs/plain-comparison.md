# BriefReady and a plain prompt on the same messages

On 23 December 2026 we sent 24 new invented client messages through the live site twice, once through BriefReady and once through a plain prompt. Both answers came from `openai/gpt-oss-20b`. The messages, expected answers and scoring script were fixed before the first request.

| | BriefReady | Plain prompt |
|---|---|---|
| Traps wrongly Confirmed, out of 15 | **0** | 5, plus 1 debatable |
| Real requirements found, out of 76 | 70 | **74** |
| Messages where it Confirmed who supplies the content, though the client never said | **0** of 24 | 9 of 24 |

A trap is something the client mentioned but didn't ask for, such as an old price or a relative's idea.

The plain prompt found more of the real requirements. BriefReady missed six. In one of them the model read "at least 10 pages" as "at most 10". The checker caught the mismatch and marked it Unclear, though the item still showed the wrong limit.

## What the plain prompt Confirmed

| The client wrote | It Confirmed |
|---|---|
| "Our last designer charged 1.2 lakh for a site that never went live." | A budget of up to ₹1,20,000 |
| "Either Shopify or WooCommerce, you tell me." | The platform, "to be decided" |
| "Can you do it for 25k?" | A budget of 25,000 |
| "The principal's nephew suggested a chatbot." | A chatbot |
| "Timeline flexible, ideally before summer." | A deadline before summer |

The debatable one is "Don't start the app until our investor signs", which it Confirmed as excluding the app.

## Corrections made by hand

The script reported 5 wrong confirmations and 72 requirements found for the plain prompt. Reading every answer changed that:

- It had missed the ₹1,20,000 budget, because it looked for "1.2".
- It had counted the investor message as plainly wrong. We list it as debatable.
- It had not accepted "Mobile application" for an app, or "no payment gateway" written under another heading. Both now count as found.

BriefReady's counts did not change. The content row was counted by hand after the run and was not planned beforehand.

## Limits

- We wrote the messages and the expected answers, so they may favour our own rules.
- The plain prompt is ours, uses our list of fields, and ran on a small model. This is not a test of ChatGPT, and a better prompt or model may do better.
- This ran on the version at commit `b845145`. Later changes to the rules are not measured here.
- Each message ran once per method. Another run can give different answers.
- One plain request failed with a provider error and was sent again.

Every message, expected answer and result is in [`eval/plain-comparison.json`](../eval/plain-comparison.json).
