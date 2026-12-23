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
  const messages = JSON.parse(options.body).messages;
  const text = messages[messages.length - 1].content;
  const items = WORDS.flatMap(([field, word]) => {
    const quote = new RegExp(`(?<![A-Za-z])${word}(?![A-Za-z])`, "i").exec(text)?.[0];
    return quote ? [{ field, value: quote, quote, qualifier: "none", polarity: "include", proposedStatus: "Confirmed", supersedes: [], note: "" }] : [];
  });
  return Response.json({ model: "stand-in model", choices: [{ finish_reason: "stop", message: { content: JSON.stringify({ items }) } }] });
};
