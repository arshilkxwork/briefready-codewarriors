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

// WhatsApp adds a time to each copied message. The order depends on the phone:
// "[12/01/24, 10:30:12 PM] ", "[10:30 pm, 12/01/2024] ", "[12/01, 10:30 pm] ", "12/01/24, 10:30 - ".
const DAY = String.raw`\d{1,2}[/.-]\d{1,2}(?:[/.-]\d{2,4})?`;
const CLOCK = String.raw`\d{1,2}[:.]\d{2}(?::\d{2})?\s*(?:[APap]\.?[Mm]\.?)?`;
const STAMP = String.raw`\[?(?:${DAY},?\s+${CLOCK}|${CLOCK},?\s+${DAY})(?:\]\s*|\s*-\s+)`;
// Invisible direction marks sit in front of some names and times.
const MARKS = String.raw`[\s\u200e\u200f\u202a-\u202e]*`;
const STAMP_RE = new RegExp("^" + MARKS + STAMP);
// After a time, the name can also be an unsaved number or contain an emoji.
const STAMPED_RE = new RegExp("^" + MARKS + STAMP + MARKS + String.raw`(?:~\s*)?([^:\n]{1,40}?)\s*:\s+(\S.*)$`);
const LINE_RE = /^\s*([A-Za-z\u0900-\u097F][A-Za-z\u0900-\u097F .'_-]{0,29}?)\s*:\s+(\S.*)$/;

// Labels that look like "Name:" but are really headings in a single request.
const NOT_NAMES = new Set(
  [
    "q", "a", "note", "notes", "ps", "p.s", "budget", "deadline", "pages", "page", "features", "feature",
    "requirements", "requirement", "example", "examples", "re", "subject", "http", "https",
    "timeline", "scope", "goal", "goals", "platform", "design", "content", "deliverable",
    "deliverables", "project", "summary", "details", "update", "edit", "todo", "date", "time",
    "price", "cost", "contact", "email", "phone", "website", "app", "location", "address",
    "from", "to", "cc", "bcc", "sent", "reply-to",
  ].map((s) => s.toLowerCase()),
);

// Names that mean "the person receiving the request" (the builder).
export const BUILDER_NAMES = new Set(
  ["you", "me", "i", "builder", "freelancer", "developer", "dev", "designer", "agency", "studio"].map(
    (s) => s.toLowerCase(),
  ),
);

// WhatsApp's own words in an exported chat are nobody's request: "Only people in this chat can
// read them" asks for no chat, and the date in an attached file's name is no deadline.
const FILE = String.raw`[^\n<>:]{1,200}\.\w{2,5}`;
const NOTICE_RE = new RegExp(String.raw`^${MARKS}(?:${[
  String.raw`Messages and calls are end-to-end encrypted\. (?:No one outside|Only people in) .*`,
  String.raw`Messages to this (?:chat|group)(?: and calls)? are (?:now )?secured with end-to-end encryption.*`,
  String.raw`This business (?:uses a secure service|works with other companies|is now registered|account) .*`,
  String.raw`(?:This chat is with|You['’]re chatting with|The business) .{1,60}(?:business account|end-to-end encrypt).*`,
  String.raw`Your security code with .{1,60} changed.*`,
  String.raw`(?:image|video|video note|audio|sticker|GIF|document|contact card|album) omitted`,
  String.raw`${FILE} • .{0,40}document omitted`,
  String.raw`${FILE} \(file attached\)`,
  String.raw`(?:This message was deleted|You deleted this message)(?: (?:as|by) .{1,60})?\.?`,
  String.raw`Missed (?:group )?(?:voice|video) call(?:[,.] .{0,40})?`,
  String.raw`(?:Voice|Video) call, .{0,4}(?:\d+ (?:sec|min|hr)\b.*|No answer|Answered on other device|Tap to call back)`,
  String.raw`(?:live )?location(?: shared|: https?://\S+)`,
  String.raw`Waiting for this message\. This may take a while\..*`,
  "null",
].join("|")})[\s\u200e\u200f\u202a-\u202e]*$`, "i");
// "You created this group", "Priya added you": only in a line with a time and no name.
const GROUP_NOTICE_RE = /^.{0,60}\b(?:created (?:this )?group(?: .{0,100})?|added (?:you|\S.{0,60})|(?:was|were) added|removed \S.{0,60}|left|joined using .{0,60}|changed (?:the (?:subject|group)|this group|their phone number|to \+).{0,120}|turned (?:on|off) .{0,60}|is (?:a contact|in your contacts)|pinned a message|updated the message timer.{0,60})\.?\s*$/i;
const MARKERS_RE = /[\u200e\u200f]?<(?:This message was edited|Media omitted|attached: [^<>\n]{1,200})>|\u200e(?:image|video|video note|audio|sticker|GIF|document|contact card) omitted/gi;

// The address lines of a pasted email, and "On Mon, 20 Dec 2026, Priya wrote:", whose date is no deadline.
const MAIL_LINES_RE = /(?:^[> \t]*(?:From|To|Cc|Bcc|Sent|Date|Reply-To|Subject|Mailed-By|Signed-By)[ \t]*:.*(?:\n|$)){2,}/gim;
const MAIL_NOTES_RE = /^[> \t]*(?:On [^\n]{6,160}(?:\n[^\n]{0,80})?\bwrote:|-{2,}[ \t]*(?:Forwarded|Original) message[ \t]*-{2,}|Sent from (?:my [\w ]{2,30}|Mail for \w+|Outlook for \w+|Yahoo Mail.{0,30})|Get Outlook for \w+.{0,40})[ \t]*\r?$/gim;

// The same text with those words blanked, so every position stays where it was.
export function withoutNotices(text: string): string {
  const blank = (s: string) => s.replace(/[^\n]/g, " ");
  // "> 40k" in a quoted email doesn't mean over 40k.
  if ((text.match(/^>/gm)?.length ?? 0) > 1) text = text.replace(/^>[> \t]*/gm, blank);
  let sent = "";
  return text.split("\n").map((raw) => {
    const line = raw.replace(/\r$/, ""), stamp = STAMP_RE.exec(line)?.[0].length ?? 0;
    const m = stamp ? STAMPED_RE.exec(line) : LINE_RE.exec(line);
    const at = m ? line.lastIndexOf(m[2]) : stamp, body = line.slice(at), kept = body.replace(MARKERS_RE, blank);
    // Android repeats a document's name on the next line.
    const again = !stamp && !m && sent !== "" && body.trim() === sent;
    sent = / \(file attached\)\s*$/i.test(body) ? body.replace(/\s*\(file attached\)\s*$/i, "").replace(/^[\s\u200e\u200f]+/, "") : "";
    const notice = again || !kept.trim() || NOTICE_RE.test(body) || (stamp > 0 && !m && GROUP_NOTICE_RE.test(body));
    return (notice ? blank(line) : line.slice(0, at) + kept) + raw.slice(line.length);
  }).join("\n").replace(MAIL_NOTES_RE, blank)
    .replace(MAIL_LINES_RE, (lines) => (/^[> \t]*From[ \t]*:/im.test(lines) ? lines.replace(/^(?![> \t]*Subject).*|^[> \t]*Subject[ \t]*:/gim, blank) : lines));
}

export function parseThread(text: string): ParsedThread {
  const messages: ThreadMessage[] = [];
  let offset = 0;
  let firstContentLineMatched: boolean | null = null;
  let stamped = false;
  // "Messages are end-to-end encrypted" and "Priya added you" belong to nobody.
  let afterNotice = false;

  for (const rawLine of text.split("\n")) {
    const lineStart = offset;
    offset += rawLine.length + 1;
    const line = rawLine.replace(/\r$/, "");
    if (line.trim() === "") continue;

    const hasStamp = STAMP_RE.test(line);
    const m = hasStamp ? STAMPED_RE.exec(line) : LINE_RE.exec(line);
    const name = m?.[1]?.replace(/[\u200e\u200f\u202a-\u202e]/g, "").trim();
    if (hasStamp && !m) {
      afterNotice = true;
      continue;
    }
    stamped ||= hasStamp;
    const isSpeakerLine = !!m && !!name && (hasStamp || !NOT_NAMES.has(name.toLowerCase()));
    if (firstContentLineMatched === null) firstContentLineMatched = isSpeakerLine;

    if (isSpeakerLine && m && name) {
      const body = m[2];
      const bodyStart = lineStart + line.lastIndexOf(body);
      afterNotice = false;
      messages.push({
        index: messages.length,
        name,
        start: bodyStart,
        end: bodyStart + body.length,
        lineStart,
        text: body,
      });
    } else if (messages.length > 0 && !afterNotice) {
      // A continuation line belongs to the previous message.
      const prev = messages[messages.length - 1];
      prev.end = lineStart + line.length;
      prev.text = text.slice(prev.start, prev.end);
    }
  }

  const isThread = messages.length >= (stamped ? 1 : 2) && firstContentLineMatched === true;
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

// The client's next reply says yes to this message, or leaves it open.
const AGREES_RE = /^\s*(?:exactly|right|correct|of\s+course|definitely|please\s+do|do\s+(?:it|that)|add\s+(?:it|that)|no\s+(?:problem|issues?|worries)|sahi|zaroor|pakka|that['’]?s\s+right|why\s+not|hmm+|👍|✅)(?![a-z])/iu;
const LEAVES_OPEN_RE = /\b(?:later|think|not\s+sure|let\s+you\s+know|tell\s+you|dekhte|dekhenge|sochte|soch\s*(?:ke|kar)|bata\p{L}*)\b/iu;
const REFUSES_RE = /^\s*(?:(?:no|nope|nah+|nahi+n?)(?!\s+(?:problem|issue|worr))|not\s+(?:now|needed|required|necessary|interested)|mat|skip|leave|don['’]?t)\b/i;
export function agreesTo(thread: ParsedThread, message: ThreadMessage, clientName: string | null | undefined): boolean {
  const reply = thread.messages.slice(message.index + 1).find((m) => m.name !== message.name);
  if (!reply || reply.name !== clientName || REFUSES_RE.test(reply.text)) return false;
  return ACCEPTANCE_RE.test(reply.text) || AGREES_RE.test(reply.text) || LEAVES_OPEN_RE.test(reply.text) || TENTATIVE_PATTERNS.some((p) => p.re.test(reply.text));
}
// "Yes add it", "ok include that too", "haan daal do". Anything after it, such as
// "later" or "if it's cheap", is not a plain yes.
const DO_IT = String.raw`(?:please\s+)?(?:(?:add|include|do|keep|put)\s+(?:it|that|this|them)(?:\s+in)?|go\s+for\s+it|(?:i|we)\s+(?:want|need|would\s+like|['’]?d\s+like)\s+(?:it|that|this|them)|(?:add|include|daal|dal|laga|rakh)\s+(?:kar\s+)?(?:do|dena|dijiye|dijiyega)|(?:bhi\s+)?chahiye|of\s+course|definitely|zaroor)(?:\s+(?:too|also|as\s+well|bhi))?`;
const DO_IT_RE = new RegExp(String.raw`^[\s,!.]*${DO_IT}(?=[\s,!.]|$)`, "i");
// "Ok add it" answers "Should I skip the gallery?" with a no.
const WANTS_IT_RE = /\b(?:add|include|keep|put|want|need|like|daal|dal|laga|rakh|chahiye)\b/i;
const LEAVE_OUT_RE = /\b(?:skip|remove|drop|omit|exclude|cancel|scrap|delete|avoid|leave|without|no|not|don['’]?t|instead|hata|hatao|nikal|nahi[n]?|bina|mat|chhod)\b/i;

function approvesSubject(text: string, name: string) {
  const action = /^(?:please )?(?:use|add|include|approve|go ahead with|let['’]s use) (?:an? |the )?/;
  const agreed = /^(?:(?:i['’]?m|we['’]?re|i am|we are) )?(?:ok(?:ay)?|fine|good|happy|cool) with (?:the )?/.exec(text);
  if (agreed && text.slice(agreed[0].length).replace(/[\s!.]+$/, "") === name) return true;
  const rest = text.replace(ACCEPTANCE_RE, "").replace(/^[\s,!.]+|[\s!.]+$/g, "");
  const decision = rest.replace(action, "");
  if (decision === name) return ACCEPTANCE_RE.test(text) || action.test(rest);
  return [" chalega", " works", " is fine", " is ok", " is okay", " are fine", " are ok", " theek hai", " thik hai", " approved"].some(end => decision === name + end);
}

// "10k final. Ok with 2 revisions" agrees to the revisions. Anything open in the rest
// of the reply, such as "but let me ask my partner", keeps the whole of it open.
const STILL_OPEN_RE = /\?|\b(?:if|but|unless|until|only|except|depends?|agar|lekin|par|magar|no|not|never|nah?i[n]?|\w+n['’]t|dont|cant|wont|wait|actually|instead|first|check|ask|discuss|think|see|sure|confirm|tell|baad|pehle|dekh\w*|soch\w*|puch\w*)\b/i;
function approvesPart(text: string, name: string) {
  const parts = text.split(/[.!;,\n]+(?=\s|$)|\s+and\s+/).map((s) => s.trim()).filter(Boolean);
  const about = parts.filter((s) => s.includes(name));
  const rest = parts.filter((s) => !s.includes(name)).join(". ");
  return about.length === 1 && approvesSubject(about[0], name) && !STILL_OPEN_RE.test(rest)
    && !text.includes("?") && !TENTATIVE_PATTERNS.some((p) => p.re.test(text));
}

// Short replies only settle the immediately preceding, unambiguous offer.
// A later approval must name the exact feature or platform. Never attach
// a delayed "yes" to an older suggestion by proximity alone.
export function findAcceptance(
  thread: ParsedThread,
  suggestion: ThreadMessage,
  clientName: string | null,
  subject?: string,
): ThreadMessage | null {
  if (!clientName || suggestion.name === clientName) return null;
  const ambiguous = /\b(?:or|ya|either|and|aur)\b|[&+]/i.test(suggestion.text)
    || (suggestion.text.match(/\?/g)?.length ?? 0) > 1;
  const name = subject?.trim().toLowerCase();
  for (const reply of thread.messages.slice(suggestion.index + 1)) {
    const immediate = reply.index === suggestion.index + 1;
    const text = reply.text.trim().toLowerCase();
    const named = name && name.length >= 3 && text.includes(name);
    if (!immediate && !named) continue;
    if (reply.name !== clientName) {
      if (named) return null;
      continue;
    }
    if (named) {
      return approvesSubject(text, name) || approvesPart(text, name) ? reply : null;
    }
    if (!immediate || ambiguous || !ACCEPTANCE_RE.test(text)) continue;
    const after = text.replace(ACCEPTANCE_RE, "");
    if (WANTS_IT_RE.test(after) && LEAVE_OUT_RE.test(suggestion.text)) continue;
    const rest = after.replace(DO_IT_RE, "").trim();
    if (/^[\s,!.]*(?:(?:chalega|chal jayega|the+k hai|go ahead|please|sounds good|that works|works for me|kar do|do it|proceed|sure|yes|fine|ok(?:ay)?|great|perfect|done|ji|haan|bilkul|no problem|thanks|thank you|bro|bhai|sir)[\s,!]*){0,3}[.!]*$/.test(rest)
        && !TENTATIVE_PATTERNS.some(p => p.re.test(text))) return reply;
  }
  return null;
}
