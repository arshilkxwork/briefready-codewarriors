# BriefReady Round 2: Labelling guide

Read this before labelling any evaluation data. Labelled data goes in `eval/requests.json` (see `eval/requests.example.json` for the format). That file is git-ignored: real client text, even redacted, never goes in the public repo.

Target: 30 consented real requests, plus the synthetic sets in section 5. Keep real and synthetic requests in separate, source-labelled groups and report their scores separately. Keep raw client messages redacted and access-limited. Never put identifying or confidential details in this file or the repo.

---

## 1. Label one atomic item at a time

An item is one field and one value, tied to the exact source quote. For each item, record:

`request_id · source type (real/synthetic) · speaker · field · raw value · normalized value · qualifier · polarity · status · exact quote`

**Write the exact quote only. Never type character offsets by hand.** `eval/locate.ts` finds each quote in the original request and computes `sourceStart`/`sourceEnd` automatically. If a quote isn't found exactly once, the script stops with an error: fix the quote (usually a typo or a changed space) and rerun.

Fields (the same list as `lib/contracts.ts`): `deliverable`, `feature`, `pages`, `deadline`, `contentOwner`, `definitionOfDone`, `budget`, `platform`, `style`. Use `style` for look-and-feel words such as "modern" or "simple"; they are always Unclear.

---

## 2. Status rules

- **Confirmed:** the client clearly commits to the item. Preserve the wording's precision and polarity. "About 5 pages" is Confirmed with qualifier `approximate`; "no login" is Confirmed with polarity `exclude`.
- **Unclear:** tentative language ("maybe", "shayad"), an unresolved option question, a second-hand opinion, vague timing ("jaldi"), an unresolved conflict, or a builder's suggestion the client hasn't accepted.
- **Missing:** a field on the fixed list has no supporting item in the request.
- **Direct requests phrased as questions** still confirm the deliverable: "Could you build a website for my bakery?" confirms the website. An unresolved option question such as "Could we use WordPress?" does not confirm the platform.
- **Corrections (matches the Round 1 PDF):**
  - An **explicit correction marker** ("actually", "make it", "change to", "nahi, … kar do") makes the new value Confirmed, if the rest of the statement is clear. Keep the old quote as superseded history, not as a conflict. Example: `Client: 3 pages chahiye` / `Client: actually 5 pages kar do` → Confirmed: 5 pages, history: "3 pages".
  - A later changed value **with no correction marker** is an Unclear conflict, with both quotes. Example: `Client: 3 pages chahiye` / `Client: 5 pages` → Unclear.
  - In the product, the **model** proposes the corrected value as Confirmed; **code only verifies** that the marker appears in the quote and lowers the item to an Unclear conflict if it doesn't. Code never raises a status. Label the gold data by the rule above, whatever the model would do.
- **Threads:** the selected client's explicit "yes" ("haan", "chalega", "ok go ahead") confirms the builder's immediately preceding suggestion. A reply from anyone else doesn't count as the client's acceptance.
- **Hinglish:** "Zaroor" in "Contact form zaroor" is a clear commitment. "Jaldi" alone isn't a date. If the meaning depends on context the text doesn't give, label it Unclear and record the disagreement.

---

## 3. Normalization and item matching

- Normalize obvious formatting variants only: `5`, `five` and `5 pages` all map to field `pages`, value `5`.
- Keep qualifiers and polarity separate from the normalized value. `about 5 pages` is not the same as exact `5 pages`; `no login` is not the same as `login`.
- Match predicted items to gold items one-to-one, by field and normalized value. A prediction that matches only a gold Unclear item isn't a correct Confirmed item. Duplicate predictions can match only once; extras are unmatched.
- Quotes must be exact substrings of the original, unmasked request. Offsets are zero-based, end-exclusive JavaScript string offsets into that original text, computed by `eval/locate.ts`.

---

## 4. Metrics for the README

Score every baseline against the same gold labels:

1. **False confirmations:** a prediction is false when it's Confirmed but has no matching gold Confirmed item, matches a gold Unclear item, or loses a qualifier or polarity that changes the commitment. Report the count and `false Confirmed ÷ all predicted Confirmed`. If a baseline predicts zero Confirmed items, report the rate as N/A, not zero.
2. **Over-flag rate:** `(gold Confirmed items omitted or output as Unclear/Missing) ÷ all gold Confirmed items`.
3. **Confirmed coverage:** `(correctly matched Confirmed items) ÷ all gold Confirmed items`. The "mark everything Missing" baseline scores 0% here, which shows why false confirmations alone aren't enough.

Report three comparisons, each clearly named:

- **(a) "Same AI, without BriefReady's checks":** raw proposals versus checked statuses, from the same model call. Free.
- **(b) True single-prompt baseline:** the chosen model with the same output schema, but one simple prompt asking for a project brief and questions, with none of BriefReady's qualifier, speaker, trigger-word or correction rules. Its output is scored without checks. Costs one extra call per request. **Never describe (a) as the single-prompt baseline.**
- **(c) Code-only baseline:** every field marked Missing, with no model call.

---

## 5. Data sets, labelling and holdouts

This was the original plan. The real and blind sets have not been collected. The scores in the README use the 50 synthetic requests in `eval/synthetic.json`.

| Set | Size | Who | Rules |
|---|---|---|---|
| **Model bake-off** | 12 synthetic | Arshil writes | Used only to choose the model on Day 1; never scored as evaluation |
| **Real development set** | 20 real | Ayan labels; **Bhavya double-labels 10 of these 20 requests** without seeing Ayan's labels | Used to build and debug the rules |
| **Real holdout** | 10 real | Ayan selects and **locks** them before Bhavya sees any labels or outputs; Ayan labels | Bhavya never sees these. No rule changes after scoring them. |
| **Synthetic blind holdout** | 10 synthetic | **Written and labelled by Vaidik and Arshil**, who don't write the rules | The blind holdout promised in Round 1; Bhavya never sees it before scoring |

- **Disagreements:** reconcile every disagreement from the double-labelling against this guide, and record how many there were and the final decisions. If the guide can't settle it from the text, label the item Unclear and note why. Never quietly force it into Confirmed.
- **If fewer than 30 real requests arrive:** report the exact real count and top up only with clearly marked synthetic requests, in separate tables. Never call a mixed set "30 real requests".
- **If the cut rule is triggered** (plan section 5), score only the real holdout, the synthetic blind holdout and the single-prompt baseline, and report the rest as Round 3 work.

---

## 6. Privacy handling

Collect only with the sender's consent. Before adding a request, remove names, emails, phone numbers, URLs, company or client identifiers, and confidential project details. Check the data retention terms of every configured provider (Groq, Cloudflare or Claude) before any real text is sent. Keep the redacted set out of chat and public repositories. Publish only counts, plus anonymised examples where consent allows.

## Precision extension

Use below and above for strict limits, at_most and at_least for inclusive limits. “Under 50k” differs from “max 50k.” Preserve units and currency. Mark unclear scope references and ambiguous acceptance Unclear. Keep the public, synthetic regression set separate from real and blind sets.
