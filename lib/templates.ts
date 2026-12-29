// Brief, checklist and question templates. The brief and checklist use
// Confirmed items only; every other field reads exactly "To be confirmed".

import { hinglish } from "./hindi";
import { BARE_ORDER_RE } from "./triggers";
import { limitIn, limitLabels, withLimit } from "./precision";
import type { Field, Question, ReviewItem } from "./contracts";

export const TBC = "To be confirmed";
export const NOT_SURE = "Not sure";

export const FIELD_LABELS: Record<Field, string> = {
  deliverable: "Deliverable",
  feature: "Features",
  pages: "Pages",
  deadline: "Deadline",
  contentOwner: "Content owner",
  definitionOfDone: "Definition of done",
  budget: "Budget",
  platform: "Platform",
  style: "Look and feel",
};

export type BriefSectionKey =
  | "deliverable"
  | "pages"
  | "features"
  | "notIncluded"
  | "platform"
  | "style"
  | "contentOwner"
  | "deadline"
  | "budget"
  | "definitionOfDone";

export type BriefSection = { key: BriefSectionKey; label: string; value: string; itemIds: string[] };

const confirmed = (items: ReviewItem[], field: Field, polarity: "include" | "exclude" = "include") =>
  items.filter((i) => i.field === field && i.status === "Confirmed" && i.polarity === polarity);

const PROVIDERS: Record<string, string> = {
  "I will provide them": "Client", "You create them": "Freelancer", "Some of each": "Client and freelancer",
};

export function formatValue(item: ReviewItem): string {
  if (item.rulesApplied?.includes("audience")) return item.quote;
  let v = item.value.trim();
  // Our lettered answers are in the client's voice. The brief isn't.
  if (item.field === "contentOwner" && PROVIDERS[v]) return PROVIDERS[v];
  if (item.field === "pages" && /^\d+(?:\s*[-–]\s*\d+)?$/.test(v)) {
    v = v === "1" ? "1 page" : `${v} pages`;
  }
  if (item.qualifier === "approximate" && !/\b(?:about|around|approx|roughly|lagbhag|up to)\b/i.test(v)) {
    v = `about ${v}`;
  }
  if (item.qualifier in limitLabels && !limitIn(v)) {
    v = withLimit(item.field, item.qualifier as keyof typeof limitLabels, v);
  }
  return v;
}

function section(key: BriefSectionKey, label: string, list: ReviewItem[]): BriefSection {
  return {
    key,
    label,
    value: list.length > 0 ? list.map(formatValue).join(", ") : TBC,
    itemIds: list.map((i) => i.id),
  };
}

export function buildBrief(items: ReviewItem[]): BriefSection[] {
  return [
    section("deliverable", "Project", confirmed(items, "deliverable")),
    section("pages", "Pages", confirmed(items, "pages")),
    section("features", "Features", confirmed(items, "feature")),
    section("notIncluded", "Not included", [
      ...confirmed(items, "feature", "exclude"),
      ...confirmed(items, "platform", "exclude"),
      ...confirmed(items, "deliverable", "exclude"),
    ]),
    section("platform", "Platform", confirmed(items, "platform")),
    section("style", "Look and feel", confirmed(items, "style")),
    section("contentOwner", "Content provided by", confirmed(items, "contentOwner")),
    section("deadline", "Deadline", confirmed(items, "deadline")),
    section("budget", "Budget", confirmed(items, "budget")),
    section("definitionOfDone", "Done when", confirmed(items, "definitionOfDone")),
  ];
}

export type ChecklistLine = { id: string; text: string; itemId: string };

export function buildChecklist(items: ReviewItem[]): ChecklistLine[] {
  const lines: ChecklistLine[] = [];
  const order: Field[] = ["deliverable", "pages", "feature", "platform", "contentOwner", "deadline", "definitionOfDone"];
  for (const f of order) {
    for (const i of confirmed(items, f)) {
      const text =
        f === "contentOwner"
          ? `Content from: ${formatValue(i)}`
          : f === "deadline"
            ? `Ready by: ${formatValue(i).replace(/^by\s+/i, "")}`
            : f === "definitionOfDone"
              ? `Done when: ${formatValue(i)}`
              : capitalize(formatValue(i));
      lines.push({ id: `check-${i.id}`, text, itemId: i.id });
    }
    for (const i of confirmed(items, f, "exclude")) {
      lines.push({ id: `check-${i.id}`, text: `Not included: ${formatValue(i)}`, itemId: i.id });
    }
  }
  return lines;
}

function capitalize(s: string): string {
  return s.charAt(0).toUpperCase() + s.slice(1);
}

// ------------------------------------------------------------- questions

// Order in which questions are asked; only the first five are shown up front.
const PRIORITY: Field[] = [
  "deliverable",
  "pages",
  "deadline",
  "contentOwner",
  "feature",
  "definitionOfDone",
  "budget",
  "platform",
  "style",
];

const DEADLINE_OPTIONS: string[] = [];

function withNotSure(options: string[]): string[] {
  const unique = [...new Set(options.filter((o) => o.trim() !== ""))];
  return [...unique.filter((o) => o !== NOT_SURE), NOT_SURE];
}

function thingWord(items: ReviewItem[]): string {
  const d = confirmed(items, "deliverable")[0]?.value.toLowerCase() ?? "";
  if (/\bapp\b/.test(d)) return "app";
  if (/\bstore|shop\b/.test(d)) return "store";
  return "site";
}

// "an app", "a website", but "2 logos" and "the site" stay as written.
function withArticle(v: string): string {
  if (!/^[a-z]/i.test(v) || /^(?:an?|the|my|our|your|some|\w+ (?:ka|ki|ke))\b/i.test(v) || /[^s]s$/i.test(v)) return v;
  return (/^(?:[aeio]|u(?!ni|s[ei]))/i.test(v) ? "an " : "a ") + v;
}

function quotedVague(item: ReviewItem): string {
  const m = /“([^”]+)”/.exec(item.reason);
  return m ? m[1] : item.quote;
}

export const NOT_COVERED = "not-covered";
const NEGATIVE_RE = /\b(?:not|no|never|without|avoid|mat|nah(?:i|in|ee)|bina)\b|n['’]t\b/i;
// For a request no known feature covers. "Don't add pop-ups" must not turn a yes into "add pop-ups".
export function coverQuestion(value: string, quote: string, offered = false): { text: string; options: string[] } {
  if (offered) return { text: `We talked about “${value}”. Should it be part of this project?`, options: ["Yes, include it now", "Later, not in this project", "No"] };
  const said = quote.replace(/[.!।\s]+$/, "").replace(/\s+/g, " ").trim();
  if (!NEGATIVE_RE.test(hinglish(said))) return { text: `You wrote “${said}”. Should it be part of this project?`, options: ["Yes, include it now", "Later, not in this project", "No"] };
  return value === said ? { text: `You wrote “${said}”. Should I plan for exactly that?`, options: ["Yes"] } : { text: `Do you want ${value} included?`, options: ["Yes", "No"] };
}

function questionForUnclear(item: ReviewItem, items: ReviewItem[]): Omit<Question, "id"> {
  const v = item.rulesApplied.includes("audience") ? item.quote : item.value;
  const base = { field: item.field, itemId: item.id, allowsFreeText: false };
  const conflictValues = [v, ...item.history.filter((h) => h.reason === "conflict").map((h) => h.value)];

  if (item.rulesApplied.includes("audience") && item.qualifier === "conflict" && !item.rulesApplied.includes("audience-conflict")) {
    return { ...base, text: "Which users should have access to “" + item.value + "”, if any?", options: [NOT_SURE], allowsFreeText: true };
  }
  if (item.rulesApplied.includes("scope-reference")) {
    return { ...base, text: "Which features from the reference are essential for the first release, and what can wait?", options: [NOT_SURE], allowsFreeText: true };
  }
  if (item.qualifier === "conflict") {
    const vals = [...new Set(conflictValues.map((x) => x.trim()))];
    const shown = item.field === "pages" ? vals.map((x) => (/^\d+$/.test(x) ? `${x} pages` : x)) : vals;
    return {
      ...base,
      text: `You mentioned ${shown.map((x) => `“${x}”`).join(" and ")}. Which one should I plan for?`,
      options: withNotSure(shown),
      allowsFreeText: item.field === "deadline",
    };
  }

  switch (item.field) {
    case "pages":
      return {
        ...base,
        text: `You said “${item.quote}”. How many pages should I plan for?`,
        options: withNotSure([]),
        allowsFreeText: true,
      };
    case "deadline":
      // The date belongs to something else, so ask for this one from scratch.
      if (item.rulesApplied.includes("background")) return { ...questionForMissing("deadline", items), itemId: item.id };
      return {
        ...base,
        text: `What date does “${quotedVague(item)}” mean?`,
        options: withNotSure(DEADLINE_OPTIONS),
        allowsFreeText: true,
      };
    case "budget":
      return {
        ...base,
        text: `What budget do you have in mind? You wrote “${item.quote}”.`,
        options: withNotSure([]),
        allowsFreeText: true,
      };
    case "style":
      return {
        ...base,
        text: `What does “${v}” mean to you?`,
        options: withNotSure(["I'll send 1–2 sites I like", "Minimal and clean", "Bold and colourful", "No preference"]),
        allowsFreeText: true,
      };
    case "platform":
      if (item.qualifier === "attributed") {
        return {
          ...base,
          text: `Someone suggested ${v}. Do you want to use it?`,
          options: withNotSure([`Yes, use ${v}`, "No, something else", "No preference"]),
        };
      }
      return {
        ...base,
        text: `Should we use ${v}?`,
        options: withNotSure([`Yes, use ${v}`, "No, something else", "No preference"]),
      };
    case "feature":
      if (item.rulesApplied.includes("issue-object")) {
        return { ...base, text: `What, if anything, should we do about “${item.quote}”?`, options: [NOT_SURE], allowsFreeText: true };
      }
      if (item.rulesApplied.includes("check-audience")) {
        return { ...base, text: `Who should have access to “${v}”?`, options: [NOT_SURE], allowsFreeText: true };
      }
      if (item.rulesApplied.includes(NOT_COVERED)) {
        const { text, options } = coverQuestion(v, item.quote, item.speaker === "builder");
        return { ...base, text, options: withNotSure(options) };
      }
      if (item.qualifier === "tentative") {
        return {
          ...base,
          text: `You mentioned “${item.quote}”. Should it be part of this project?`,
          options: withNotSure(["Yes, include it now", "Later, not in this project", "No"]),
        };
      }
      if (BARE_ORDER_RE.test(v)) {
        return { ...base, text: `You wrote “${item.quote}”. What exactly should be done?`, options: withNotSure([]), allowsFreeText: true };
      }
      return { ...base, text: `Do you want ${v} included?`, options: withNotSure(["Yes", "No"]) };
    case "contentOwner":
      return {
        ...base,
        text: `Who will provide the text and images? You wrote “${item.quote}”.`,
        options: withNotSure(["I will provide them", "You create them", "Some of each"]),
      };
    case "definitionOfDone":
      return {
        ...base,
        text: `When will the ${thingWord(items)} be considered finished? “${v}” can mean different things.`,
        options: withNotSure(["When it's live on my domain", "When I approve a final review", "After an agreed number of revisions"]),
      };
    case "deliverable":
      return { ...base, text: `Do you want ${withArticle(v)} built in this project?`, options: withNotSure(["Yes", "No"]) };
  }
}

function questionForMissing(field: Field, items: ReviewItem[]): Omit<Question, "id"> {
  const base = { field, itemId: null, allowsFreeText: false };
  const thing = thingWord(items);
  switch (field) {
    case "deliverable":
      return {
        ...base,
        text: "What do you need built?",
        options: withNotSure(["Website", "Mobile app", "Landing page", "Online store"]),
      };
    case "pages":
      return { ...base, text: "How many pages do you need?", options: withNotSure([]), allowsFreeText: true };
    case "feature":
      return {
        ...base,
        text: `What should the ${thing} do (for example, contact form, shop, booking)?`,
        options: withNotSure(["Contact form", "Online shop", "Booking", "Just information pages"]),
        allowsFreeText: true,
      };
    case "deadline":
      return { ...base, text: "By what date do you need it?", options: withNotSure(DEADLINE_OPTIONS), allowsFreeText: true };
    case "contentOwner":
      return {
        ...base,
        text: "Who will provide the text and images?",
        options: withNotSure(["I will provide them", "You create them", "Some of each"]),
      };
    case "definitionOfDone":
      return {
        ...base,
        text: `When will the ${thing} be considered finished?`,
        options: withNotSure(["When it's live on my domain", "When I approve a final review", "After an agreed number of revisions"]),
      };
    case "budget":
      return {
        ...base,
        text: "What budget do you have in mind?",
        options: withNotSure([]),
        allowsFreeText: true,
      };
    case "platform":
      return { ...base, text: "Do you have a platform in mind?", options: withNotSure(["WordPress", "Custom code", "No preference"]) };
    case "style":
      return { ...base, text: "How should it look?", options: withNotSure(["I'll send 1–2 sites I like", "No preference"]), allowsFreeText: true };
  }
}

// One question per Unclear item or Missing field, in a fixed priority order.
export function buildQuestions(items: ReviewItem[], missing: Field[]): Question[] {
  const drafts: Array<Omit<Question, "id"> & { rank: number }> = [];
  for (const item of items) {
    if (item.status !== "Unclear") continue;
    drafts.push({ ...questionForUnclear(item, items), rank: PRIORITY.indexOf(item.field) * 10 });
  }
  for (const f of missing) {
    // A field with an Unclear item already has its question.
    if (items.some((i) => i.field === f && i.status === "Unclear" && i.polarity === "include")) continue;
    drafts.push({ ...questionForMissing(f, items), rank: PRIORITY.indexOf(f) * 10 + 5 });
  }
  return drafts
    .sort((a, b) => a.rank - b.rank)
    .map((d, n) => {
      const { rank, ...q } = d;
      void rank;
      return { ...q, id: `q${n + 1}` };
    });
}

export const TOP_QUESTIONS = 5;

export function formatOpenQuestions(questions: Question[]): string {
  return questions.map((q, n) => `${n + 1}. ${q.text}`).join("\n");
}

const LETTERS = "abcdefghijklmnopqrstuvwxyz";

// Questions whose only choice is "Not sure" need a typed answer.
const TYPED_EXAMPLE: Partial<Record<Field, string>> = { pages: "5 pages", deadline: "20 Jan", budget: "40k" };

export function replyHint(questions: Question[]): string {
  if (questions.length === 0) return "";
  const example = questions
    .slice(0, 2)
    .map((q, n) => (q.options.length === 1 && TYPED_EXAMPLE[q.field] ? `${n + 1} ${TYPED_EXAMPLE[q.field]}` : `${n + 1}${n === 0 || q.options.length < 2 ? "a" : "b"}`));
  return `Reply like: ${example.join(", ")}`;
}

const UNITS: [RegExp, Field][] = [
  [/^\d*\s*pages?\b/i, "pages"],
  [/^\d*\s*(?:weeks?|days?|months?|din|hafte)\b/i, "deadline"],
  [/^\d*\s*(?:lakhs?|lacs?|thousand|haz+a+r|crore|rupees)\b|^\d+\s*k\b/i, "budget"],
];
// "2 weeks", "4-5 pages" and "1.5 lakh" are answers in words, not question numbers.
function fitsCode(part: string, rest: string, question: Question): boolean {
  const unit = UNITS.find(([re]) => re.test(rest));
  if (!unit) return true;
  if (!/^\d/.test(rest) || /^\d+\.\d/.test(part)) return false;
  return !/^\d+-\d/.test(part) || unit[1] === question.field;
}

// Turns a coded reply ("1 20 Jan, 2a") into the questions and answers it
// stands for, so the next check can read it. Parts that don't fit the code
// format are kept as the client wrote them.
export function expandReply(reply: string, questions: Question[]): string {
  const raw = reply.trim();
  // The client review page numbers its own lines. They don't answer our questions.
  if (!raw || questions.length === 0 || raw.includes("My scope review")) return raw;
  const parts = raw.split(/[;\n]+|,(?!(?:\d{2},)*\d{3}\b)|\s+(?=\d{1,2}\)\s*\S)|(?<=\b\d{1,2}[a-e])\s+(?=\d{1,2}[a-e]\b)/i).map((p) => p.trim()).filter(Boolean);
  const answered: string[] = [];
  const other: string[] = [];
  for (const part of parts) {
    const m = /^(\d{1,2})(?:[).:-]\s*|\s+|(?=[a-z]\)?$))(.+)$/i.exec(part);
    const q = m ? questions[Number(m[1]) - 1] : undefined;
    if (!m || !q || !fitsCode(part, m[2], q)) {
      other.push(part);
      continue;
    }
    const rest = m[2].trim();
    const letter = /^([a-z])\)?$/i.exec(rest);
    const option = letter ? q.options[LETTERS.indexOf(letter[1].toLowerCase())] : undefined;
    if (letter && !option) {
      other.push(part);
      continue;
    }
    answered.push(`Q: ${q.text}\nA: ${option ?? rest}`);
  }
  if (answered.length === 0) return raw;
  return [`(${raw}) answering our questions:`, ...answered, ...other].join("\n");
}

// WhatsApp-ready text: bold numbers, lettered choices, and a one-line reply hint.
export function formatWhatsApp(questions: Question[]): string {
  const lines: string[] = ["A few quick questions so I can plan this properly:", ""];
  questions.forEach((q, n) => {
    lines.push(`*${n + 1}.* ${q.text}`);
    lines.push(q.options.map((o, i) => `${LETTERS[i]}) ${o}`).join("   "));
    if (q.allowsFreeText) lines.push(q.field === "deadline" ? "   or ____ (date)" : "   or ____ (your answer)");
    lines.push("");
  });
  lines.push(replyHint(questions));
  return lines.join("\n").trim();
}

export type EditableBrief = Array<BriefSection & { edited: boolean }>;
export type EditableChecklist = Array<{ id: string; text: string; edited: boolean }>;

export function formatBriefText(
  brief: EditableBrief,
  checklist: EditableChecklist,
  original: string,
): string {
  const out: string[] = ["PROJECT BRIEF (draft)", ""];
  for (const s of brief) {
    const proposed = s.edited ? " (Proposed)" : "";
    out.push(`${s.label}: ${s.value.trim() || TBC}${proposed}`);
  }
  out.push("", "DELIVERABLES CHECKLIST");
  const lines = checklist.filter((c) => c.text.trim() !== "");
  if (lines.length === 0) out.push(`- ${TBC}`);
  for (const c of lines) out.push(`- [ ] ${c.text.trim()}${c.edited ? " (Proposed)" : ""}`);
  out.push("", "ORIGINAL REQUEST", original.trim());
  return out.join("\n");
}

// Client text can hold characters Markdown would turn into formatting or a tag.
const md = (s: string) => s.replace(/[\\`*_[\]<>#|~]/g, "\\$&").replace(/^(\s*\d*)([-+.)])(?=\s)/gm, "$1\\$2");

export function formatBriefMarkdown(brief: EditableBrief, checklist: EditableChecklist, original: string): string {
  const out: string[] = ["# Project brief (draft)", ""];
  for (const s of brief) out.push(`- **${s.label}:** ${md(s.value.trim() || TBC)}${s.edited ? " _(Proposed)_" : ""}`);
  out.push("", "## Deliverables checklist", "");
  const lines = checklist.filter((c) => c.text.trim() !== "");
  if (lines.length === 0) out.push(`- ${TBC}`);
  for (const c of lines) out.push(`- [ ] ${md(c.text.trim())}${c.edited ? " _(Proposed)_" : ""}`);
  out.push("", "## Original request", "", ...original.trim().split(/\r?\n/).map((l) => (l.trim() ? `> ${md(l)}  ` : ">")));
  return out.join("\n").trimEnd();
}
