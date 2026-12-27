# BriefReady · judge rehearsal

**Opening line** — “If a client says under ₹50,000, quoting exactly ₹50,000 breaks their limit. BriefReady lets a freelancer catch that mistake and ask about unapproved work before sending a quote.”

## One-minute handoff

| Who | Time | Show and explain |
|---|---:|---|
| Ayan | 0–15 s | Paste the README example. Pick **Check with AI**. If the network or the five-a-minute limit gets in the way, pick **Check locally**. Point to the client’s actual words. |
| Bhavya | 15–30 s | Select the app and explain why a trainer’s suggestion stays open. Change the input to “Our school wants a website” and contrast a direct request. Restore the first message. |
| Arshil | 30–45 s | Press Try exactly 50,000, then enter 49999. Explain what leaves the device in AI mode and how to continue with the provider unavailable. |
| Vaidik | 45–60 s | Open a prepared client review with only login selected. Approve, create the receipt, then copy and paste the reply. Show that the app remains open. |

These are suggested speaking parts. Rehearse each once without notes and once with another person interrupting. Have the next speaker take over if someone gets stuck.

## Questions to answer at the keyboard

**Why would I use this if a plain prompt got the same answer?** Admit the tie. Ask the judge to change “under” to “max” and retry the boundary. Show the linked quote, editable draft and selective review. These workflows can be demonstrated even when both prompts agree.

**Can the checker ever make a mistake?** Yes. In the first run of our new synthetic checks, “No checkout until the bank signs off” lost its condition. We fixed it after seeing the case. Give both scores and their denominators. A perfect rerun on known fixtures says little about unfamiliar clients. Unclear items that disappear also matter.

**Can the checker turn a guess into a fact?** Trace `localProposals` or model output through `buildAnalysis` in [pipeline.ts](../lib/pipeline.ts), then `checkProposals` in [checker.ts](../lib/checker.ts). Show the quote lookup, the downgrade rules in [triggers.ts](../lib/triggers.ts), then `assertNotRaised`. The invariant prevents raising a proposal’s status. A wrong proposal can still pass. A new client reply supplies new evidence.

**What happens if AI fails?** Show [model.ts](../lib/model.ts). The configured Groq path tries its backup on capacity limits or after an 8-second stall. An optional Workers AI fallback handles selected temporary failures. Claude is a separate configuration when Groq is absent. The page switches to local checks after 8 seconds and offers a longer AI try. The browser test with a stand-in never establishes live model quality.

**Is client approval legally verified or private?** No. A signed link and its receipt show which lines were sent, which answers came back and when, and an edited copy is refused. Nothing checks who answered, and it isn't an e-signature. The selected text travels in the link, so anyone holding it can read it. Share only non-sensitive fields. The client must return the reply through a trusted channel. No message is sent automatically.

**What about privacy and money?** Show [mask.ts](../lib/mask.ts) and [quote.ts](../lib/quote.ts). Masking can miss personal details. Use synthetic inputs and inspect the preview. Price comparisons use hundredths, reject unsupported conversions and require a single confirmed bound. They do not estimate the cost of the work.

**What evidence would change your mind?** If independently labelled data shows that the checker drops legitimate scope without reducing false commitments, revisit the rule. If volunteers answer faster but make more errors, report both. No participant timings or independent live win are claimed.

**What did AI write?** Point to the README disclosure, name the actual contributor and show one change you can explain in a diff. Never claim an unrun test, a teammate’s commit or an independent review that did not happen.

## Before handing over

Each person should demonstrate one successful case, one limitation and one source file. Record any unanswered question privately. Test the video and local fallback before relying on the venue network.
