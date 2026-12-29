# Voice checks · 27–29 December 2026

Three synthetic recordings went through the public transcription endpoint before the language selector and mandatory review were added. One attempt per clip. All three responses returned HTTP 200 from Whisper large v3 turbo. Only the English transcript preserved the full request.

| Clip | Spoken request | Actual transcript | Flagged unsure |
|---|---|---|---|
| English · 6.4 s | I need a website with five pages. No login. The budget is under fifty thousand rupees. | I need a website with 5 pages. No login. The budget is under 50,000 rupees. | No |
| Hindi · 6.7 s | मुझे सात पेज की वेबसाइट चाहिए। लॉगिन नहीं चाहिए। बजट चालीस हजार रुपये है। | I want a website to get a login. It's £40,000. | Yes |
| Hinglish · 6.3 s | मुझे एक वेबसाइट चाहिए with a contact form. अभी लॉगिन मत लगाना। Five pages please. | Mujek meb site Chake with a contact form. A b-login mutlugada. Five pages, please. | No |

## What changed

Hindi lost seven pages, reversed the login exclusion and changed the currency. Hinglish obscured the exclusion even though the model reported confidence. A reviewer must now listen and accept or correct the transcript before any words go into the request. Choose the spoken language before upload. Replay controls use the provider's segment times when available. Corrected quotes replay from the last words that were heard correctly. The recording and its transcript stay in this tab, through a refresh, until the reviewer discards or clears them or closes the tab. Recordings over about 2.5 MB don't survive a refresh, and the page says so.

## Production retest · 28 December 2026

We replayed the same three synthetic WAVs once each against the public transcription route on release `7b15db0`. We used English for the first and Hindi or Hinglish for the other two. All returned HTTP 200 with timed cues from Whisper large v3 turbo. The provider returned `unsure: false` for all three.

| Clip | Returned text | Review |
|---|---|---|
| English | I need a website with 5 pages. No login. The budget is under 50,000 rupees. | All key details preserved. |
| Hindi | मुझे साथ पेज की में साइट चाहे. लोगिन नहीं चाहे. बगजच अलीस तर यार रूप्ये है. | The page count and budget are unreliable. |
| Hinglish | मगगेक मेब साइट चाहे विवफ अटक फॉर्म अब लोग इन मतलगा वफ पज़ प्लीज प्लीज | The contact form, login exclusion and page count are unclear. |

Only English preserved the full request. A language hint alone did not solve the problem. Replay the recording, check quantities and exclusions, and paste the client's correction if needed. The warning appears even when the provider reports no uncertainty. This small synthetic test cannot measure accuracy in the field.

## Production retest · 29 December 2026

We sent the same three synthetic recordings once each to the public site before this patch. Each returned HTTP 200, timed cues and `unsure: false`. The spoken requests are in the first table.

| Clip | Model | Returned text | Decision risk |
|---|---|---|---|
| English | whisper-large-v3-turbo | I need a website with 5 pages. No login. The budget is under 50,000 rupees. | Preserved all details. |
| Hindi | whisper-large-v3 | मुझे साथ पेज की मेब साइट चाहे, लोग नहीं चाहे, बज़त 40 फ़गार रूप यहे. | Lost the seven-page count, login wording and reliable rupee amount. |
| Hinglish | whisper-large-v3 | मुझे एक मेब साइट चाहे विद अ कंटक्ट फॉर्म अबी लॉगिन मतलगादा 5 पेज़ेस प्लीज | The text includes 5, but the contact form and login instruction are unclear. |

Only English preserved every key detail. Choosing the larger model did not reliably preserve Hindi or mixed-language instructions. These three clips do not establish a population accuracy rate.

The browser regression replays the two failed responses above. For draft audio transcripts in Devanagari, the reviewer must check numbers and exclusions against the recording. Editing clears that check. A correction returned through the client page has a separate review path. No words are silently inferred. When we supplied the intended text manually, local analysis recovered seven pages, the Hindi budget and excluded login for the first correction, and five pages, contact form and excluded login for the second.

## How to repeat

Generate mono PCM WAV with eSpeak NG 1.52, 145 words per minute and 22,050 Hz. Use en-us for English, hi for Hindi and concatenate hi, en-us, hi, en-us for the four Hinglish phrases. Use each clip once in a fresh draft. Record the language setting, exact words, uncertainty flag and any changes to quantities, currency and exclusions. Recheck every decision against playback.

The three clips are synthetic. They cannot estimate accuracy on real WhatsApp notes. The client correction flow was tested with fixtures. Three notes recorded by people are in the [29 December pilot](real-world-pilot.md). Testing with paying clients remains pending.

## Second run after the language setting was added

The same day, three new synthetic clips went through the live site, each made with the macOS speech voices. The words came back well, in Hindi script. The brief then lost items because the AI named them in English and the checker compared spellings: "website" against "वेब साइट", "login" against "लोगिन" and "लाजिन", "gallery" against "गैलरी".

The checker now reads Hindi script as Hinglish before it applies any rule, and shows the client's own words. Replaying the saved AI answers gives this.

| Transcript | Before | Now |
|---|---|---|
| मुझे अपनी दुकान के लिए एक वेब साइट चाहिए, 5 पेज चाहिए, बजट 20,000 रुपए है, लोगिन नहीं चाहिए. | 5 pages and the budget | Website, 5 pages, the budget and no login |
| गया वेब साइट चाहिए विद गैलरी, लाजिन नहीं चाहिए, बजिट 50,000 से कम, शायद बलाग बाद में. | No project found | Website, gallery, no login, under 50,000 and an open question |

Silence returned "Thank you." and, with the Hindi setting, "झाल झाल". Both claimed to last 29.98 seconds, even in a one-second file. A real "Thank you." ended after 0.58 seconds. A word or two stretched over 20 seconds or more now counts as no speech, and so does a transcript with only punctuation, which is what background noise gave.

These clips are synthetic too. Recordings of real people are still untested.


## How the client corrects a transcript

The review has a link to the client's own page. They change the words there and copy a reply, and pasting it back replaces the transcript and lists every correction. The text is in the part of the link after `#`, which browsers don't send to a server. The recording isn't in the link. A link holds about 1,100 English or 350 Hindi words; for anything longer, the review offers the plain text to send. Send either one only to the client.

## The sample recording in the app

**Try a sample recording** loads `public/sample-voice-note.mp3`, so anyone can try voice notes without their own file. It is an 11-second computer voice reading an invented request, made with Kokoro-82M (Apache 2.0, voice `bf_emma`) through kokoro-js 1.2.1:

> Hi, I need a website for my cafe, with a menu and table booking. Five pages. No login. My budget is under fifty thousand rupees. Maybe online orders later.

We made it in three voices and sent each through the live transcription once. All three transcripts kept the pages, the exclusion, the limit and the "maybe". This is clear, synthetic English. It says nothing about Hindi or about real WhatsApp recordings.

## Current speech routing

The 27 and 28 December recordings used Whisper Large V3 Turbo. Selecting Hindi or Hinglish now requests Whisper Large V3 once, with the Hindi hint. English and automatic detection still use Turbo. The editor reminds reviewers to check negation, amounts and mixed-language words even when the service returns no uncertainty flag. The 29 December table reports both model names. Never infer missing words from a recording that cannot be understood.

## Replay of recorded outputs · 29 December

The regression tests replay the previous Hindi and Hinglish transcripts without calling the provider. The editor flags “साथ पेज” for a page-count check and “मतलगादा” for a possible negative. In the latter transcript, local checking now leaves लॉगिन unclear. With the corrected words “अभी लॉगिन मत लगाना”, it excludes login. The Hindi budget remains unconfirmed. These checks cover two known transcription errors. They do not measure fresh audio accuracy or recover missing words.

## Real human voice notes · 29 December 2026

Three real phone recordings (iPhone English `0:12`, Android Hindi `0:17`, Android Hinglish `0:15`) were tested live against production — a large improvement over the synthetic TTS clips above, while also surfacing `"साथ पेज"` (caught by BriefReady's warning) and an 8s live-AI timeout fallback bug on unpunctuated Hinglish (`No मैप`). See **[real-world-pilot.md](real-world-pilot.md)** for full transcripts, downstream outcomes, and model-vs-code attribution.
