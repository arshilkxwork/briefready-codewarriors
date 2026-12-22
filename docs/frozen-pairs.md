# What changed when we checked the same proposals?

We froze [20 synthetic requests and 54 reference labels](../eval/frozen.json) in commit `c6730c5` before scoring them. The assistant that helped with the rules also wrote these cases. This is a reproducible engineering test. It cannot establish independent accuracy, real client outcomes or an advantage over live AI.

| Code | False among checked confirmations | Correct of 45 reference commitments |
|---|---:|---:|
| Main at `943872f` | 4 / 48 | 44 / 45 |
| First review patch at `052ce98`, before seeing this set | 1 / 46 | 45 / 45 |
| After inspecting failures at `3ceaf97` | 0 / 45 | 45 / 45 |

**What the first patch still got wrong.** F06 said “No checkout until the bank signs off.” The checker confirmed an unconditional exclusion. The follow-up keeps the condition in the question. F03 also lost an optional Excel export and F16 shortened “chat button”. Both were fixed. The score only measures commitments, so it would miss those last two problems. An omitted uncertainty can matter even with perfect confirmed coverage.

### Reproduction

From this branch run `npm ci`, then `node --import tsx eval/pairs-local.ts`. For an older revision, copy only `eval/frozen.json`, `eval/pairs.ts` and `eval/pairs-local.ts` into a separate checkout at the listed commit. The script verifies the SHA-256 of the inputs and labels. Each request is processed once. Raw means local candidates before checking. Checked means the same candidates after checking. The [scorer](../eval/score.ts) matches field, normalized value, polarity and qualifier. A wrong qualifier counts as false even when the value matches. Over-flag rate only measures missing or downgraded commitments.

### First run on the patch, before tuning

| Baseline | Requests | False confirmations | Over-flag rate | Confirmed coverage |
|---|---|---|---|---|
| raw | 20 | 15 / 55 (27.3%) | 0.0% | 88.9% |
| checked | 20 | 1 / 46 (2.2%) | 0.0% | 100.0% |

Each cell shows false confirmations / correct confirmations. The last column counts reference commitments.

| ID | raw | checked | Gold |
|---|---|---|---|
| F01 | 0 / 3 | 0 / 3 | 3 |
| F02 | 1 / 1 | 0 / 1 | 1 |
| F03 | 0 / 1 | 0 / 1 | 1 |
| F04 | 1 / 2 | 0 / 3 | 3 |
| F05 | 0 / 2 | 0 / 2 | 2 |
| F06 | 1 / 1 | 1 / 1 | 1 |
| F07 | 1 / 1 | 0 / 1 | 1 |
| F08 | 1 / 2 | 0 / 3 | 3 |
| F09 | 2 / 2 | 0 / 2 | 2 |
| F10 | 0 / 3 | 0 / 3 | 3 |
| F11 | 1 / 2 | 0 / 3 | 3 |
| F12 | 1 / 1 | 0 / 1 | 1 |
| F13 | 0 / 3 | 0 / 3 | 3 |
| F14 | 0 / 4 | 0 / 4 | 4 |
| F15 | 0 / 3 | 0 / 3 | 3 |
| F16 | 1 / 2 | 0 / 2 | 2 |
| F17 | 2 / 1 | 0 / 3 | 3 |
| F18 | 1 / 2 | 0 / 2 | 2 |
| F19 | 1 / 1 | 0 / 1 | 1 |
| F20 | 1 / 3 | 0 / 3 | 3 |

### Regression run after inspecting the failures

| Baseline | Requests | False confirmations | Over-flag rate | Confirmed coverage |
|---|---|---|---|---|
| raw | 20 | 16 / 56 (28.6%) | 0.0% | 88.9% |
| checked | 20 | 0 / 45 (0.0%) | 0.0% | 100.0% |

Each cell shows false confirmations / correct confirmations. The last column counts reference commitments.

| ID | raw | checked | Gold |
|---|---|---|---|
| F01 | 0 / 3 | 0 / 3 | 3 |
| F02 | 1 / 1 | 0 / 1 | 1 |
| F03 | 1 / 1 | 0 / 1 | 1 |
| F04 | 1 / 2 | 0 / 3 | 3 |
| F05 | 0 / 2 | 0 / 2 | 2 |
| F06 | 1 / 1 | 0 / 1 | 1 |
| F07 | 1 / 1 | 0 / 1 | 1 |
| F08 | 1 / 2 | 0 / 3 | 3 |
| F09 | 2 / 2 | 0 / 2 | 2 |
| F10 | 0 / 3 | 0 / 3 | 3 |
| F11 | 1 / 2 | 0 / 3 | 3 |
| F12 | 1 / 1 | 0 / 1 | 1 |
| F13 | 0 / 3 | 0 / 3 | 3 |
| F14 | 0 / 4 | 0 / 4 | 4 |
| F15 | 0 / 3 | 0 / 3 | 3 |
| F16 | 1 / 2 | 0 / 2 | 2 |
| F17 | 2 / 1 | 0 / 3 | 3 |
| F18 | 1 / 2 | 0 / 2 | 2 |
| F19 | 1 / 1 | 0 / 1 | 1 |
| F20 | 1 / 3 | 0 / 3 | 3 |

### Paired Groq run · pending

Keep keys out of Git. Check the daily requests, minute and token allowances, billing and shared traffic before running. With a private `.env.local` containing only the free Groq key, set `FREE_REQUESTS_REMAINING` to the current count and `CONFIRM_FREE_QUOTA=yes` only after checking those limits. Run `node --import tsx --env-file=.env.local eval/pairs-live.ts`. No call is allowed with less than 60 remaining. This protects a 20-call reserve at start assuming no other usage. The script cannot see simultaneous use by other clients.

The run uses 20 synthetic messages, 40 requests spaced 32 seconds apart, temperature zero and a single pinned Groq model. It alternates which prompt goes first. The raw and checked arms share one response. A separate plain prompt sees the same masked input. A failed call or different model stops the run without retry or a partial score. Report failures separately. No key, raw message or reply is printed.

### Independent test still needed

Have someone outside the implementation team retain new, consented and anonymized requests. Freeze the code commit before revealing any labels. Two reviewers independently label the requests using the [guide](../eval/LABELING_GUIDE.md). Record disagreement counts on matched field and value pairs, omissions and adjudications before scoring. Keep private inputs and notes out of Git. Release all aggregate scores and failure counts together. Once labels influence a patch, move those cases to regression testing and collect a fresh independent set.

### Cloudflare alternative

PR #35 added a production Workers AI fallback. To measure Cloudflare directly,
run the separate paired runner with the same frozen cases and model
`@cf/openai/gpt-oss-20b` in both arms. It does not call Groq or use the production
API. Credentials stay in the ignored private environment file.

- `node --import tsx eval/pairs-cloudflare.ts --dry-run` estimates allowance with no network.
- Confirm your account is on Workers Free and check today's remaining neurons.
  Set `CLOUDFLARE_FREE_NEURONS_REMAINING` to that count and `CONFIRM_FREE_QUOTA=yes`.
- With the existing Cloudflare account ID and AI token in private `.env.local`,
  run `node --import tsx --env-file=.env.local eval/pairs-cloudflare.ts`.

[Cloudflare pricing](https://developers.cloudflare.com/workers-ai/platform/pricing/)
lists 10,000 free neurons per day, with 18,182 input neurons per million tokens
and 27,273 output neurons per million for this model (checked 23 Dec 2026).
The runner leaves 3,000 neurons as an estimated demo reserve, uses a 3,072-token
completion cap in both arms, spaces calls and stops on errors or missing usage.
Before each call it budgets a conservative estimate using UTF-8 bytes and
template overhead, then tracks reported usage. Estimates can differ from
provider billing and cannot see concurrent usage. If fewer than 40 requests fit,
it stops without publishing a full-set score. This is a separate evaluation
configuration; the production fallback's 8,192-token limit is unchanged.
Cloudflare live results are pending until the private credentials and quota are
available.
