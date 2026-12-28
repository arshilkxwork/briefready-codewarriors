// Loaded into the server with NODE_OPTIONS=--require for the browser test only.
// It stands in for the AI provider and marks every word it knows as Confirmed and
// wanted, so whatever the page gets right comes from our checks.
const realFetch = globalThis.fetch;
const WORDS = [
  ["feature", "booking form"],
  ["deliverable", "website"], ["deliverable", "landing page"], ["deliverable", "app"],
  ["feature", "WhatsApp button"], ["feature", "login"], ["feature", "dark mode"], ["feature", "blog"], ["definitionOfDone", "fix it"],
];
// Names a real model used for the client's words on the right.
const RENAMED = [
  ["deliverable", "website", "online store"], ["feature", "payment gateway", "razorpay chahiye"], ["feature", "forum", "noticeboard"],
  ["deliverable", "website", "वेब साइट"], ["feature", "gallery", "गैलरी"], ["feature", "login", "लोगिन नहीं चाहिए", "exclude"], ["budget", "20,000 रुपए", "20,000 रुपए"],
];

globalThis.fetch = async (url, options) => {
  if (!String(url).startsWith("https://api.groq.com/")) return realFetch(url, options);
  // Stands in for speech-to-text: it can't hear, so it returns the same words each time.
  if (String(url).endsWith("/audio/transcriptions")) {
    const file = options.body.get("file");
    if (!(file instanceof File) || file.size < 100 || options.body.get("model") !== (options.body.get("language") === "hi" ? "whisper-large-v3" : "whisper-large-v3-turbo")) return Response.json({ error: {} }, { status: 400 });
    // What Whisper answers when nobody speaks.
    if (new Uint8Array(await file.arrayBuffer()).subarray(44).every((b) => b === 0)) return Response.json({ text: "Thank you.", segments: [{ text: " Thank you.", start: 0, end: 29.98, no_speech_prob: 0, avg_logprob: -0.2 }] });
    return Response.json({ text: "Website chahiye with login. Maybe blog later.", segments: [{ text: " Website chahiye with login.", start:0, end:0.5, no_speech_prob: 0.01, avg_logprob: -0.2 }, { text: " Maybe blog later.", start:0.5, end:1, no_speech_prob: 0.01, avg_logprob: -0.2 }] });
  }
  const messages = JSON.parse(options.body).messages;
  const text = messages[messages.length - 1].content;
  const items = WORDS.flatMap(([field, word]) => {
    const quote = new RegExp(`(?<![A-Za-z])${word}(?![A-Za-z])`, "i").exec(text)?.[0];
    return quote ? [{ field, value: quote, quote, qualifier: "none", polarity: "include", proposedStatus: "Confirmed", supersedes: [], note: "" }] : [];
  });
  for (const [field, value, quote, polarity = "include"] of RENAMED) {
    if (text.includes(quote)) items.push({ field, value, quote, qualifier: polarity === "exclude" ? "excluded" : "none", polarity, proposedStatus: "Confirmed", supersedes: [], note: "" });
  }
  return Response.json({ model: "stand-in model", choices: [{ finish_reason: "stop", message: { content: JSON.stringify({ items }) } }] });
};
