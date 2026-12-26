# Voice checks · 27 December 2026

Three synthetic recordings went through the public transcription endpoint before the language selector and mandatory review were added. One attempt per clip. All three responses returned HTTP 200 from Whisper large v3 turbo. Only the English transcript preserved the full request.

| Clip | Spoken request | Actual transcript | Flagged unsure |
|---|---|---|---|
| English · 6.4 s | I need a website with five pages. No login. The budget is under fifty thousand rupees. | I need a website with 5 pages. No login. The budget is under 50,000 rupees. | No |
| Hindi · 6.7 s | मुझे सात पेज की वेबसाइट चाहिए। लॉगिन नहीं चाहिए। बजट चालीस हजार रुपये है। | I want a website to get a login. It's £40,000. | Yes |
| Hinglish · 6.3 s | मुझे एक वेबसाइट चाहिए with a contact form. अभी लॉगिन मत लगाना। Five pages please. | Mujek meb site Chake with a contact form. A b-login mutlugada. Five pages, please. | No |

## What changed

Hindi lost seven pages, reversed the login exclusion and changed the currency. Hinglish obscured the exclusion even though the model reported confidence. A reviewer must now listen and accept or correct the transcript before any words go into the request. Choose the spoken language before upload. Replay controls use the provider's segment times when available. Ambiguous or rewritten quotes replay from the start. Audio stays in memory in the open page for replay. Discarding the recording or refreshing removes it.

## How to repeat

Generate mono PCM WAV with eSpeak NG 1.52, 145 words per minute and 22,050 Hz. Use en-us for English, hi for Hindi and concatenate hi, en-us, hi, en-us for the four Hinglish phrases. Use each clip once in a fresh draft. Record the language setting, exact words, uncertainty flag and any changes to quantities, currency and exclusions. Recheck every decision against playback.

The three clips are synthetic. They cannot estimate accuracy on real WhatsApp notes. The new language hints and review controls were tested with fixtures only. A new live run and consented client testing remain pending.
