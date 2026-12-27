# What the checks changed

**Can a suggestion become a promise?** We changed just the speaker in 17 synthetic variants of “My trainer thinks we need an app”, adjusting verb agreement. The previous local version at `33e34ce` confirmed 16 of 17 apps. The revised local checker marked all 17 unclear, with no misses. We wrote these 17 for this fix, so they work as a regression check.

Run `npm ci`, then `node --import tsx eval/opinion-audit.ts`. To reproduce the old result, copy [the same script](../eval/opinion-audit.ts) into the eval folder of a separate checkout at `33e34ce` and run it there.

**What did an earlier review find?** Ordinary wording could still slip past the local rules. “Blog nhi chahiye” (don't want a blog) came back as a confirmed blog, and “10k followers” became a confirmed 10k budget. We fixed those causes and added [103 checks](../eval/finalReview.test.ts). The version before the review, `7d8698d`, fails 85 of them when the file is copied into its eval folder. The checks also cover chat formats, masking and the client link.

**Does “login skip nahi” drop the login?** It asks to keep it, but the local rules once confirmed it as excluded. Later reviews found several of these, including “login mat bhoolna” (don't forget the login) and “blog bhi nahi” (no blog either). The rules now read each item's own words, so “Login skip nahi, dark mode skip karo” keeps the login and drops dark mode. Wording that can mean either, such as “login skip nahi chahiye”, stays Unclear so the freelancer asks. [One test](../eval/skip-nahi.test.ts) pairs every keep wording on its list with every drop wording, over 30,000 synthetic messages, and fails if any is confirmed the wrong way round. A typo such as “skip.nahi” is still read as skip.

**Recorded AI evidence.** Replaying eight archived Groq outputs removed one item and lowered zero statuses. This small replay cannot tell us how often checking improves a live model. The optional plain prompt at the top of the results uses an additional AI request and may agree with the checked result. The separate 50-request paired benchmark remains pending.

## Local patterns on synthetic requests

**On ten fresh synthetic requests, the local checker removed all nine false confirmations made by the local patterns. The workflow missed two genuine requirements.** Both misses are now regression tests. The table is a saved record. The first commit of the local patterns already includes both fixes, so these scores cannot be rerun.

| First pass on S41–S50 | False confirmations | Over-flagged | Confirmed coverage |
|---|---:|---:|---:|
| Local candidates before checks | 9/24 (37.5%) | 2/22 (9.1%) | 15/22 (68.2%) |
| Same candidates after checks | 0/20 (0%) | 2/22 (9.1%) | 20/22 (90.9%) |
| Everything Missing | 0/0 (N/A) | 22/22 (100%) | 0/22 (0%) |

English covered 11/12 and Hinglish 9/10. The missed items were a QR code and a WhatsApp button. Compare [first-pass scores](first-pass.md#fresh--all) with [current results](results.md).

| Local regression set after fixes | Requests | False before | False after | Coverage after |
|---|---:|---:|---:|---:|
| Development | 30 | 25/56 | 0/40 | 40/40 |
| Additional challenges | 10 | 9/22 | 0/15 | 15/15 |
| Reused fresh cases | 10 | 9/26 | 0/22 | 22/22 |

All [50 requests and reference labels](../eval/synthetic.json) are synthetic and AI-assisted. The rules were revised after seeing failures. These are repeatable software checks. After the first release we wrote more synthetic messages with negated limits, price ranges and facts about other businesses. The first release confirmed several of them wrongly, such as “should not have more than 6 pages” read as over 6. Those cases are now in [phrasing tests](../eval/phrasing.test.ts). They sit outside the scores above. We have no real requests, independent blind set, measured labeller agreement, or completed 50-request live comparison. The [24-message pilot](plain-comparison.md) used an earlier build.

- **Status rules** match predictions one-to-one by field and normalized value. Wrong polarity or a lost qualifier counts as a false confirmation. Over-flagging counts missing or downgraded gold commitments. Coverage counts correct commitments.
- **Threads** detected 5/5 labelled conflicts across 13 chats, with 0 false confirmations among 11 checked commitments. A delayed approval can name a specific feature or platform. Try “Yes, add a blog” after “Add a blog and newsletter?” Only the blog is approved. Ambiguous replies need review.
- **One-reply questions** parsed 49/49 generated hints on requests with questions. This measures parsing. The [five-person timing study](validation.md) still needs participants.
