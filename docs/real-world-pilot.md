# Real-world pilot report · 29 December 2026

On 29 December 2026, we ran live, uncoached end-to-end tests on [the deployed site](https://briefready-lyart-nine.vercel.app/) (`79945f8`) with **3 consenting freelancers (P1–P3)** across English, Hinglish, and Hindi, plus **3 real human phone voice notes (V1–V3)** recorded on iPhone and Android. No names, contact details, or raw recordings are stored in this repository.

> **Scope honesty:** We completed **3 live hands-on sessions (P1–P3)** and **3 real human voice notes (V1–V3)** with consenting volunteers we know. The test prompts themselves were still scripted scenarios (not live paid client projects). A separate [Card A/B open-vs-choices timing comparison](study.md) (`eval/study.ts open` vs. `choices`) has **not** been run yet (`0/5` timed pairs), and no independent third-party labelling has been run. This report records **both** what worked and what broke — nothing is hidden or cherry-picked.

---

## 1. Freelancer hands-on sessions (P1–P3)

All three testers used the live site with `openai/gpt-oss-20b` (no rate-limit fallback occurred during P1–P3).

| Tester | Language | Time | Finished alone? | Trusted verdict? | Would use before quoting? | Key outcome |
|---|---|---|---|---|---|---|
| **P1** | English | 10–15 min | No *(needed plain-language explanation on Task 2 Share)* | Yes | Yes | `Try exactly ₹45,000` → **Blocked**; `app` (`manager thinks`) & `online ordering` (`Maybe`) held **Unclear**; Task 3 `Add 2 more pages. Drop menu. Maybe chat.` dropped `menu` and rightly asked to confirm total pages (`About 6 pages` was approximate). |
| **P2** | Hinglish | 15–20 min | Mostly yes *(had to figure out Task 3)* | Yes, mostly | Yes | `Budget 30k max hai` → **30,000 fits this limit.**; `"Login abhi mat dalna"` → **Confirmed, excluded**; `"Delivery next month tak"` → **Confirmed, upper limit**; accidental double-click on **Add reply and check again** stopped cleanly with *"You already added this reply, so nothing was added twice."* |
| **P3** | Hindi (Devanagari) | 12–15 min | Yes *(reported finishing Tasks 1–3 alone)* | Yes | Yes | `Try exactly ₹40,000` → **Blocked** (`₹40,000 से कम`); `"लॉगिन नहीं चाहिए"` → **Confirmed, excluded**; `"शायद बाद में ब्लॉग जोड़ेंगे"` → **Unclear** (`शायद`); generated a valid live signed receipt (`Link ID: 81e499cc7142`, version `1`, `2026-12-29 17:34 UTC`). |

### Task-by-task friction and bugs observed

1. **MAJOR bug caught live in Hindi Scope Changes (P3 · Task 3):**
   - Input (after saving v1 with `5 pages`): `2 पेज और जोड़ दो। कॉन्टैक्ट फॉर्म हटा दो। शायद चैट जोड़ें।` (*"Add 2 more pages. Drop contact form. Maybe add chat."*)
   - BriefReady displayed: **`Changed 1: Pages · 5 pages → Pages · 2 pages`** — turning *"add 2 more pages"* into a reduction from 5 pages to 2 pages, and adding a bogus **`Features · जोड़ दो`** item under `Still open`.
   - What did work on that same message: `Dropped 1: Features · contact form` and `Still open: Features · chat` (`शायद`).
   - *(Note: this bug was observed directly in the screenshot; P3's paraphrased verbal summary also mentioned "gallery" instead of `कॉन्टैक्ट फॉर्म`.)*
2. **Noisy `Unclear` spike on formal Hindi replies (P3 · Task 2):**
   - P3 added a polite multi-sentence Hindi confirmation note inside `Changes or questions`.
   - Safety held (all 6 Confirmed items stayed exact, `No login` remained excluded, and `blog` stayed held back from being confirmed), **but** `Unclear` jumped from **`1 → 6`** (`Ask 4 → Ask 9`) because polite Hindi confirmation wording (such as `"लॉगिन फीचर शामिल नहीं होगा"` and `"कृपया इन सभी बातों की पुष्टि कर दें ताकि हम आगे काम शुरू कर सकें"`) was turned into bogus `Features` questions.
3. **2 of 3 pasted unsigned replies (P1 & P2):**
   - Both P1 and P2 clicked **`Copy my reply`** on `/review` **without** clicking **`Create my approval receipt`**, so their pasted replies carried no dated `br1...` receipt code.
   - P3 **did** discover and generate a valid signed receipt (`Link ID: 81e499cc7142`, including his Hindi note) on his own — though the reply he had pasted into Step 3 earlier was still the unsigned `My scope review` text.
4. **Smaller UX observations:**
   - **P1's reply:** Even after BriefReady showed **`Blocked`** for `₹45,000` (`under ₹45,000`), P1's own drafted reply wrote *"staying within your ₹45,000 budget"*.
   - **P2's critique:** `"Payment ka baad mein dekhenge."` split into two awkward `Unclear` items (`Payment` and `ka baad mein dekhenge`). P2 specifically flagged: *"Payment ko automatically website feature maan lena questionable hai."* P2 also assumed `₹` even though `30k` had no currency symbol, initially missed `Definition of done` (then caught it in his revised reply), and expected `Add 2 more pages.` in a 3-sentence compound message to suggest confirming `7` instead of just `"new total pages"`. P2 also confirmed that an unselected Confirmed item (`WhatsApp button`) stayed Confirmed in the brief while omitted from the review link, and noted extra price/time require manual input (a declared product limit).
   - **P3's first reply:** Caught budget, 5 pages, features, no login, content owner, and deadline, while missing `Definition of done` and treating `"शायद बाद में ब्लॉग जोड़ेंगे"` as excluded rather than clarifying. *(P3's wrap-up notes were paraphrased/translated from his spoken feedback, not verbatim quotes.)*
   - **Minor clutter / wording:** `Features · No login` repeated `"No "` alongside `Confirmed, excluded` (P1, P2, P3); P1's `app` was labelled under `Features` instead of `Deliverable`; both P1 and P2 showed `Words not matched to any item: "2 more"` even though `"2 more pages"` was already in `Still open`.
   - **Artifact not caused by BriefReady:** A literal `|` appeared in P1's and P2's pasted text (`| Maybe online ordering later`, `| ka baad mein dekhenge`) because copying wrapped lines from a markdown blockquote gutter injected `|`.

---

## 2. Real human voice notes (V1–V3)

Contrast these with the earlier [synthetic TTS voice tests](voice-checks.md), where Hindi reversed `"no login"` to `"get a login"` (`£40,000`) and Hinglish returned gibberish.

| Clip | Device & length | Language setting | Raw transcript quality | Downstream result |
|---|---|---|---|---|
| **V1** | iPhone · `0:12` | `English` | **Every detail preserved:** `5 pages`, `appointment booking`, `gallery`, `No login`, `under 50,000 rupees`, `Maybe online payments later`. | Live AI (`openai/gpt-oss-20b`): `6 Confirmed`, `1 Unclear` (`online payments`, `Replay 0:07`), `3 Missing`. `Try exactly ₹50,000` → **Blocked**. Replay segments: `0:00`, `0:07`. |
| **V2** | Android · `0:17` | `Hindi` | **Dramatic upgrade over TTS.** Preserved `वेबसाइट`, `मेन्यू`, `लॉगिन नहीं चाहिए`, `40,000 रुपये से कम`, and `आनलाइन ऑर्डर शायद बाद में जोड़ेंगे`. **1 real homophone error:** Whisper wrote **`साथ पेज`** (*"with page"*) instead of **`सात पेज`** (*"seven pages"*), plus minor `रुपे`/`आनलाइन`. | BriefReady **explicitly warned:** `“साथ पेज” has no clear page count. Check the number against the recording.` Even though the tester did not notice `साथ` and clicked through, BriefReady safely placed **`Pages`** under **`Missing 4`** rather than guessing. Live AI returned `Ask first` (`Client limit 40,000 रुपये से कम`, `online ordering` `Unclear`), plus one minor extra `Features · pages` (`"पेज होंगे"`). Single `Play 0:00` replay segment. |
| **V3** | Android · `0:15` | `Hindi or Hinglish` *(Whisper Large V3)* | **Clean, unpunctuated Devanagari Hinglish:** preserved `वेबसाइट`, `5-6 पेजेज`, `कॉन्टैक्ट फॉर्म`, `गूगल मैप`, `लॉगिन अभी मत डालना`, `35,000 के आसपास`, `20 जैनवरी तक` (minor spelling `जैनवरी`, no currency symbol, no punctuation). | **8s live-AI timeout** fell back cleanly to **local rules** (*"No answer after 8 seconds"*). **Real local-rule bugs exposed on unpunctuated text** (see below). Replay timestamps `0:00`–`0:09` worked; 6th line `Play 0:11` was vertically clipped in the scroll box. |

### Bugs exposed in V3's unpunctuated local-rule fallback
- **MAJOR polarity flip:** **`Features · No मैप` (`"मैप"`) → `Confirmed, excluded`.** Because Whisper produced no period between `गूगल मैप` and `लॉगिन`, local rules applied `अभी मत डालना` backward across the missing sentence break and excluded a requested feature.
- **Lost precision:** **`Budget · 35,000` → `Confirmed`** (lost the **`approximate`** qualifier despite `35,000 के आसपास`).
- **Missed items & noisy chunks:** Missed `contact form` and `20 जैनवरी` (`Deadline` stayed `Missing`), and grouped the unpunctuated message into two large `Unclear` feature chunks.
- **What still worked on the fallback draft:** `website` (`Replay 0:00`), `about 5-6 pages` (`Confirmed, approximate`, `Replay 0:03`), `No login` (`Confirmed, excluded`, `Replay 0:07`), `Budget 35,000` (`Replay 0:09`), and `Ask first`.

*(Minor UI note from V1: because the tester didn't click `Clear` after P3 before adding a new recording, the previous Hindi draft remained visible below labeled `Previous draft. Recheck the updated request before sharing or adding a reply.` until `Check with AI` ran.)*

---

## 3. Why some results were wrong or unreliable (model limits vs. our own code)

To be completely transparent about what a stronger paid model would fix versus what needs code fixes:

### Where free-tier models and latency contributed
BriefReady currently runs on **free-tier hosted inference** — `openai/gpt-oss-20b` on Groq (with `openai/gpt-oss-120b` and Cloudflare backups) and Groq Whisper (`whisper-large-v3` / `whisper-large-v3-turbo`) — so that judges can test the live site without API keys or billing barriers. That budget constraint visibly affected several pilot runs:
- **Latency timeouts forced weaker fallback:** In V3, the free-tier LLM call did not answer within 8 seconds, pushing the user onto the smaller deterministic local fallback — where the worst Hinglish extraction errors happened.
- **Subtle extraction and quote quality:** Redundant labels (`"No login"` with `Confirmed, excluded`), slightly wide quotes (`"Drop gallery. Maybe chat"`), stray categories (`Features · pages` on `"पेज होंगे"`, `app` under `Features`), and single-word transcription homophones (`साथ` vs. `सात`, `रुपे`, `आनलाइन`, `जैनवरी`) plus missing punctuation in Whisper output reflect current free-tier model capacity and speed.
- **What upgrading helps:** Moving to a paid, lower-latency, stronger frontier reasoning model and dedicated/higher-tier speech transcription would reduce timeouts (avoiding local fallback), tighten structured extraction and quote spans, and improve mixed-language Hindi/Hinglish accuracy and punctuation.

### Where our own deterministic code and UI caused the problem (not the model)
A better model alone will **not** fix these — they belong to our codebase:
- **P3 `5 pages → 2 pages` (`"2 पेज और जोड़ दो।"`):** `lib/changes.ts` only checks English relative page phrases (`more/extra/additional pages`). When the AI returned `Pages · 2 pages`, our checker allowed it to overwrite `5 pages`.
- **V3 `No मैप` (`Confirmed, excluded`) and lost `approximate` on `35,000 के आसपास`:** Happened entirely inside **local rules** (no LLM ran), because missing punctuation allowed `अभी मत डालना` to bleed backward onto `मैप` and `आसपास` wasn't matched as approximate.
- **P3 `Unclear 1 → 6` on polite Hindi confirmation wording:** `lib/leftover.ts` / `lib/notInBrief.ts` lacked common formal Devanagari confirmation words.
- **P1/P2 pasting unsigned replies on `/review`:** UI prominence of **`Copy my reply`** versus **`Create my approval receipt`**.
- **V3 `Play 0:11` vertical clipping:** CSS height/scrolling on the replay-link container.

---

## 4. What we learned (honest verdict)

1. **Real human Hindi and Hinglish speech performs far better than synthetic TTS**, and BriefReady's `“साथ पेज”` warning worked even when the human reviewer missed the homophone.
2. **Core quoting safety worked well across all 3 languages on live AI:** boundary `Blocked` checks (`₹45,000`, `₹40,000`, `₹50,000`), inclusive `max` (`30,000 fits`), Hinglish/Hindi exclusions (`mat dalna`, `नहीं चाहिए`), tentative flags (`Maybe`, `शायद`), duplicate-reply blocking, and signed receipt generation all worked in real hands.
3. **All three testers said they would use BriefReady before sending a real quote** — while also exposing concrete Hindi/Hinglish code bugs and `/review` receipt discoverability issues we now know exactly how to prioritize next.
4. **No time-saved claim is made:** the separate 5-person `study.md` timing study remains **0 of 5**, and `n = 3` uncoached scripted sessions cannot establish population-wide accuracy.
