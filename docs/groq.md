# Groq deployment

Set `GROQ_API_KEY` as a production-only secret in Vercel. The app prefers Groq when the key is configured. The default model is `openai/gpt-oss-20b`, which supports strict JSON schema outputs. Optionally set `BRIEFREADY_GROQ_MODEL` to another compatible model. If using Claude, leave the Groq key absent. Redeploy after adding or changing credentials.

Do not store credentials in Git or expose them to browser code. The original request goes to the server, where likely identifiers are masked before contacting the provider. Review the output and remove sensitive information from requests.

Run `npm test` to check the provider adapter with mocked responses. A passing test does not establish live provider quality. Use a synthetic request to smoke-test production, and run the live evaluation only within the authorized provider budget.
