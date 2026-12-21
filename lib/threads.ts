// Splits pasted "Name: message" lines into a thread, works out who is
// speaking at any point in the text, and finds a client's acceptance of a
// suggestion made by someone else.

import type { Speaker } from "./contracts";
import { TENTATIVE_PATTERNS } from "./triggers";

export type ThreadMessage = {
  index: number;
  name: string;
  // Offsets of the message text (after "Name: ") in the original request.
  start: number;
  end: number;
  // Offset where the whole line starts, including the name.
  lineStart: number;
  text: string;
};

export type ParsedThread = {
  isThread: boolean;
  messages: ThreadMessage[];
  speakers: string[];
};

// Optional WhatsApp export prefix: "[12/01/24, 10:30 am] " or "12/01/24, 10:30 - "
const WHATSAPP_PREFIX =
  String.raw`(?:\[?\d{1,2}[/.-]\d{1,2}[/.-]\d{2,4},?\s+\d{1,2}:\d{2}(?::\d{2})?\s*(?:[ap]\.?m\.?)?\]?\s*(?:-\s*)?)?`;
const LINE_RE = new RegExp(
  String.raw`^\s*` + WHATSAPP_PREFIX + String.raw`([A-Za-z\u0900-\u097F][A-Za-z\u0900-\u097F .'_-]{0,29}?)\s*:\s+(\S.*)$`,
);

// Labels that look like "Name:" but are really headings in a single request.
const NOT_NAMES = new Set(
  [
    "q", "a", "note", "notes", "ps", "p.s", "budget", "deadline", "pages", "page", "features", "feature",
    "requirements", "requirement", "example", "examples", "re", "subject", "http", "https",
    "timeline", "scope", "goal", "goals", "platform", "design", "content", "deliverable",
    "deliverables", "project", "summary", "details", "update", "edit", "todo", "date", "time",
    "price", "cost", "contact", "email", "phone", "website", "app", "location", "address",
  ].map((s) => s.toLowerCase()),
);

// Names that mean "the person receiving the request" (the builder).
export const BUILDER_NAMES = new Set(
  ["you", "me", "i", "builder", "freelancer", "developer", "dev", "designer", "agency", "studio"].map(
    (s) => s.toLowerCase(),
  ),
);

export function parseThread(text: string): ParsedThread {
  const messages: ThreadMessage[] = [];
  let offset = 0;
  let firstContentLineMatched: boolean | null = null;

  for (const rawLine of text.split("\n")) {
    const lineStart = offset;
    offset += rawLine.length + 1;
    const line = rawLine.replace(/\r$/, "");
    if (line.trim() === "") continue;

    const m = LINE_RE.exec(line);
    const name = m?.[1]?.trim();
    const isSpeakerLine = !!m && !!name && !NOT_NAMES.has(name.toLowerCase());
    if (firstContentLineMatched === null) firstContentLineMatched = isSpeakerLine;

    if (isSpeakerLine && m && name) {
      const body = m[2];
      const bodyStart = lineStart + line.lastIndexOf(body);
      messages.push({
        index: messages.length,
        name,
        start: bodyStart,
        end: bodyStart + body.length,
        lineStart,
        text: body,
      });
    } else if (messages.length > 0) {
      // A continuation line belongs to the previous message.
      const prev = messages[messages.length - 1];
      prev.end = lineStart + line.length;
      prev.text = text.slice(prev.start, prev.end);
    }
  }

  const isThread = messages.length >= 2 && firstContentLineMatched === true;
  const speakers: string[] = [];
  if (isThread) {
    for (const msg of messages) if (!speakers.includes(msg.name)) speakers.push(msg.name);
  }
  return { isThread, messages: isThread ? messages : [], speakers };
}

export function defaultClient(speakers: string[]): string | null {
  if (speakers.length === 0) return null;
  const notBuilder = speakers.find((s) => !BUILDER_NAMES.has(s.toLowerCase()));
  return notBuilder ?? speakers[0];
}

export function messageAt(thread: ParsedThread, offset: number): ThreadMessage | null {
  for (const msg of thread.messages) {
    if (offset >= msg.lineStart && offset < Math.max(msg.end, msg.lineStart + 1)) return msg;
  }
  return null;
}

export function speakerRole(
  thread: ParsedThread,
  name: string | null | undefined,
  clientName: string | null,
): Speaker {
  if (!thread.isThread) return "client";
  if (!name) return "unknown";
  if (clientName && name === clientName) return "client";
  if (BUILDER_NAMES.has(name.toLowerCase())) return "builder";
  // With exactly two people, the one who isn't the client is the builder.
  if (thread.speakers.length === 2) return "builder";
  return "other";
}

const ACCEPTANCE_RE =
  /^\s*(?:yes|yeah|yep|yup|ok(?:ay)?|sure|haan?|ha+n|ji|ji haan|chalega|chal jayega|theek hai|thik hai|thik h|done|go ahead|sounds good|perfect|fine|agreed|that works|works for me|kar do|karo|bilkul|absolutely|great)\b/i;

// The client's reply right after a suggestion, if it is a clear "yes".
export function findAcceptance(
  thread: ParsedThread,
  suggestion: ThreadMessage,
  clientName: string | null,
): ThreadMessage | null {
  if (!clientName) return null;
  const next = thread.messages[suggestion.index + 1];
  if (!next || next.name !== clientName) return null;
  if (!ACCEPTANCE_RE.test(next.text)) return null;
  if (/\b(?:or|ya|either)\b/i.test(suggestion.text) || (suggestion.text.match(/\?/g)?.length ?? 0) > 1) return null;
  if (/\b(?:but|except|unless|if|no|not|never|instead|only|lekin|magar|par|nahi[n]?|sirf|mat|agar)\b|\?/i.test(next.text)) return null;
  if (TENTATIVE_PATTERNS.some((p) => p.re.test(next.text))) return null;
  if (/\?\s*$/.test(next.text)) return null;
  return next;
}
