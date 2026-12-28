# Groq deployment

Set `GROQ_API_KEY` as a production-only secret in Vercel. The app prefers Groq when the key is configured. The default model is `openai/gpt-oss-20b`, which supports strict JSON schema outputs. Optionally set `BRIEFREADY_GROQ_MODEL` to another compatible model. If using Claude, leave the Groq key absent. Redeploy after adding or changing credentials.

Groq [lists rate limits per model](https://console.groq.com/docs/rate-limits), shared by everyone using the organisation's keys. When the main model answers 429, the app asks `openai/gpt-oss-120b` with the same key. Set `BRIEFREADY_GROQ_BACKUP_MODEL` to use another model, or to `off`. If both are full and one frees up within 6 seconds, the server waits and retries once. If an attempt on the main model gets no complete answer within 8 seconds, the backup is asked as well and has up to 20 seconds. The optional plain-prompt comparison never uses the backup.

`lib/savedAnswers.json` holds real answers from the live site to the README message, its "max" version and the 50k trap. They appear, labelled as saved, only when the live AI fails. An edited message gets a local draft.

Voice notes use the same key with `whisper-large-v3` for the Hindi or Hinglish selector and `whisper-large-v3-turbo` for English and automatic detection. Each upload makes one request. Check audio quotas for both models. The app accepts files up to 4 MB, three a minute for one address and eight a minute for each server instance. The recording is sent as it is and isn't stored by BriefReady.

Do not store credentials in Git or expose them to browser code. The original request goes to the server, where likely identifiers are masked before contacting the provider. Review the output and remove sensitive information from requests.

Run `npm test` to check the provider adapter with mocked responses. A passing test does not establish live provider quality. Use a synthetic request to smoke-test production, and run the live evaluation only within the authorized provider budget.

## Signed review links

1. Run `openssl rand -hex 32` and save the result in Vercel as `BRIEFREADY_SIGNING_SECRET`, Production only. Redeploy.
2. Create a link on the live site. It should say “Signed link for version 1”. If it says the link is unsigned, the server can't see the secret or it is shorter than 32 characters.
3. Changing the secret makes every link and receipt sent so far fail its check.

## Optional Cloudflare Workers AI backup

If Groq remains rate limited after the steps above, times out, returns a server error or cannot be reached, BriefReady can make one [Workers AI chat completion](https://developers.cloudflare.com/workers-ai/configuration/open-ai-compatibility/) within the same 48-second budget. The fallback uses `@cf/openai/gpt-oss-20b`. A new request starts with Groq again. A Vercel firewall rejection occurs before this code runs.

1. Use a Workers Free account and a token scoped to that account’s Workers AI permissions. Check [daily usage and pricing](https://developers.cloudflare.com/workers-ai/platform/pricing/) before enabling it. The allowance is measured in neurons. Paid accounts can incur usage charges.
2. Save `CLOUDFLARE_ACCOUNT_ID` and `CLOUDFLARE_AI_TOKEN` as Production secrets alongside `GROQ_API_KEY`. Deploy the reviewed revision. Leave both Cloudflare variables unset for Groq-only analysis.
3. Run `npm test -- eval/groq.test.ts` to simulate outages. To check the live adapter without exhausting Groq, use an isolated test environment with authorized credentials and mock only Groq’s HTTP response as 503. Submit a synthetic message such as “Need a website for [PERSON_1]”. Verify the returned model starts with `@cf/`, then remove the mock and confirm Groq answers again.
4. To roll back, remove the Cloudflare variables and redeploy, then revoke the unused token.

The backup receives the same masked messages and schema. BriefReady parses and checks its proposals before displaying them. If it fails, the original Groq error and retry timing remain available for the saved or local draft. Refusals, invalid proposals, authentication failures, explicit model overrides and plain-prompt comparisons do not trigger a provider switch. Leave the backup disabled for single-provider measurements.
