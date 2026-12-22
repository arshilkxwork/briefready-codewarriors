# Groq deployment

Set `GROQ_API_KEY` as a production-only secret in Vercel. The app prefers Groq when the key is configured. The default model is `openai/gpt-oss-20b`, which supports strict JSON schema outputs. Optionally set `BRIEFREADY_GROQ_MODEL` to another compatible model. If using Claude, leave the Groq key absent. Redeploy after adding or changing credentials.

Groq [lists rate limits per model](https://console.groq.com/docs/rate-limits), shared by everyone using the organisation's keys. When the main model answers 429, the app asks `openai/gpt-oss-120b` with the same key. Set `BRIEFREADY_GROQ_BACKUP_MODEL` to use another model, or to `off`. If both are full and one frees up within 6 seconds, the server waits and retries once. The optional plain-prompt comparison never uses the backup.

`lib/savedAnswers.json` holds real answers from the live site to the README message, its "max" version and the 50k trap. They appear, labelled as saved, only when the live AI fails. An edited message gets a local draft.

Do not store credentials in Git or expose them to browser code. The original request goes to the server, where likely identifiers are masked before contacting the provider. Review the output and remove sensitive information from requests.

Run `npm test` to check the provider adapter with mocked responses. A passing test does not establish live provider quality. Use a synthetic request to smoke-test production, and run the live evaluation only within the authorized provider budget.
