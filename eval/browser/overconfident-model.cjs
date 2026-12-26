// Loaded into the server with NODE_OPTIONS=--require for the browser test only.
// It stands in for the AI provider and marks every word it knows as Confirmed and
// wanted, so whatever the page gets right comes from our checks.
const realFetch = globalThis.fetch;
const WORDS = [
  ["deliverable", "website"], ["deliverable", "landing page"], ["deliverable", "app"],
  ["feature", "WhatsApp button"], ["feature", "login"], ["feature", "dark mode"], ["feature", "blog"], ["definitionOfDone", "fix it"],
];

globalThis.fetch = async (url, options) => {
  if (!String(url).startsWith("https://api.groq.com/")) return realFetch(url, options);
  // Stands in for speech-to-text: it can't hear, so it returns the same words each time.
  if (String(url).endsWith("/audio/transcriptions")) {
    const file = options.body.get("file");
    if (!(file instanceof File) || file.size < 100 || options.body.get("model") !== "whisper-large-v3-turbo") return Response.json({ error: {} }, { status: 400 });
    return Response.json({ text: "Website chahiye with login. Maybe blog later.", segments: [{ text: " Website chahiye with login.", start:0, end:0.5, no_speech_prob: 0.01, avg_logprob: -0.2 }, { text: " Maybe blog later.", start:0.5, end:1, no_speech_prob: 0.01, avg_logprob: -0.2 }] });
  }
  const messages = JSON.parse(options.body).messages;
  const text = messages[messages.length - 1].content;
  const items = WORDS.flatMap(([field, word]) => {
    const quote = new RegExp(`(?<![A-Za-z])${word}(?![A-Za-z])`, "i").exec(text)?.[0];
    return quote ? [{ field, value: quote, quote, qualifier: "none", polarity: "include", proposedStatus: "Confirmed", supersedes: [], note: "" }] : [];
  });
  return Response.json({ model: "stand-in model", choices: [{ finish_reason: "stop", message: { content: JSON.stringify({ items }) } }] });
};
