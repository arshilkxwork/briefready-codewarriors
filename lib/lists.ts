// "Not needed: blog, login" and "Login, blog and chat later": the words that
// settle an entry can sit in a heading above it or at the end of the list.

export type ListRuling = { kind: "no" | "later"; text: string; sure: boolean };

const NO_HEAD = String.raw`not\s+(?:needed|required|wanted|included|in\s+scope)|no\s+need(?:\s+(?:of|for))?|(?:don['’]?t|do\s+not)\s+(?:want|need|include|add)|exclud(?:e|ed|ing)|out\s+of\s+scope|nahi\s+chahiye|skip`;
const LATER_HEAD = String.raw`phase\s*(?:2|3|two|three|ii|iii)|later|future|baad\s+m(?:e|ei|ein|ai)n?|nice\s+to\s+have|good\s+to\s+have|maybe|optional|if\s+possible|undecided|not\s+sure`;
const HEAD_RE = new RegExp(String.raw`^\s*[-*•]?\s*(?:(${NO_HEAD})|(${LATER_HEAD}))\s*(?::|\s[-–—]\s)`, "i");
const CROSS_RE = /^\s*(?:❌|✗|✘|✖|🚫)/u;

const WORD = String.raw`(?!(?:need|want|chahiye|chaiye|with|but|lekin|later|baad|not|nahi|nahin|nhi|mat|skip|avoid|kuch|koi|are|is|can|abhi)\b)[\p{L}\p{M}\p{N}-]+`;
// "The" counts as a word only when no other word follows it. If each "a blog" could be read
// in two ways, a long list would never finish.
const ENTRY = String.raw`(?:(?:an?|the)\s+${WORD}|(?!(?:an?|the)\s+${WORD})${WORD})(?:\s+${WORD}){0,2}`;
// "Login aur blog nahi" and "login aur blog mat dalo" are about both.
const NO_VERB = String.raw`(?<!\b(?:miss|skip|ignore|cancel|remove|delete|drop|avoid|exclude|hatana|chh?odna|nikalna|bh?(?:oo|u)lna)\s)na?hi+n?(?=\s*(?:,|$))|(?:mat|mt)\s+(?:d(?:a|aa)l|rakh|kar|kr|bana|lag)\w*|(?:skip|avoid|remove|cancel)\s+ka?r\w*|hata\s*(?:o|do)`;
const NO_TAIL = String.raw`(?:(?:kuch|koi)\s+(?:bhi\s+)?)?na?hi+n?\s+(?:chahiye|chaiye)|${NO_VERB}|(?:(?:are|is)\s+not|(?:are|is)n['’]?t|not)\s+(?:needed|required|necessary)`;
const LATER_TAIL = String.raw`(?:can\s+(?:come\s+)?|will\s+come\s+)?later|baad\s+m(?:e|ei|ein|ai)n?|not\s+now|can\s+wait|abhi\s+nahi|in\s+phase\s*(?:2|two)`;
const JOINED_RE = new RegExp(String.raw`^(?:\s*,\s*${ENTRY})*\s*,?\s*(?:and|aur|&)\s+${ENTRY}\s+(?:(${NO_TAIL})|(${LATER_TAIL}))(?![\p{L}])`, "iu");
const COMMAS_RE = new RegExp(String.raw`^(?:\s*,\s*${ENTRY})+\s+(?:(?:kuch|koi)\s+(?:bhi\s+)?nahi\s+(?:chahiye|chaiye)|(?:are\s+not|aren['’]?t)\s+(?:needed|required|necessary))(?![\p{L}])`, "iu");
// "Login, blog nahi chahiye" can apply to both or only the last item, so keep earlier entries open.
const COMMAS_UNSURE_RE = new RegExp(String.raw`^(?:\s*,\s*${ENTRY})+\s+(?:(${NO_TAIL})|(${LATER_TAIL}))(?![\p{L}])`, "iu");

const COMMAS_SKIP_RE = /\b(?:chahiye|chaiye|must|required|needed|skip|avoid|no|without|except|remove|delete|drop|had\s+(?:asked|wanted|said|planned))\b/i;

export function listRuling(text: string, start: number, end: number): ListRuling | null {
  const segment = text.slice(0, start).split(/[.!?;\n]/).pop() ?? "";
  const lineStart = text.lastIndexOf("\n", start - 1) + 1;
  if (CROSS_RE.test(text.slice(lineStart, start))) return { kind: "no", text: "❌", sure: true };
  const head = HEAD_RE.exec(segment) ?? headingAbove(text.slice(0, lineStart), text.slice(lineStart, start), text.slice(lineStart).split("\n")[0]);
  if (head) return { kind: head[1] ? "no" : "later", text: (head[1] ?? head[2]).trim(), sure: true };

  // "Need gallery, blog and login later" may only be putting off the last one.
  if (/\b(?:need|want|with|include|add)\b/i.test(segment)) return null;
  const after = text.slice(end).split(/[.!?;\n]/)[0];
  const commas = COMMAS_RE.exec(after);
  if (commas) return { kind: "no", text: commas[0].replace(/^.*\s(?=(?:kuch|koi|are)\b)/i, ""), sure: true };
  const commasUnsure = !COMMAS_SKIP_RE.test(segment) && !COMMAS_SKIP_RE.test(text.slice(start, end)) ? COMMAS_UNSURE_RE.exec(after) : null;
  const unsure = commasUnsure ?? JOINED_RE.exec(after);
  return unsure ? { kind: unsure[1] ? "no" : "later", text: unsure[1] ?? unsure[2], sure: false } : null;
}

const PROJECT = String.raw`(?:website|site|app|landing\s+page|logo|store|portal|dashboard)`;
const REQUEST_LINE_RE = new RegExp(String.raw`^\s*(?:(?:i|we|please|but|lekin|also|and|aur|hum|hume|humko|mujhe)\s+)*(?:(?:need|want|require|looking\s+for)\s|(?:build|make|create|design|develop)\s+(?:(?:me|us|a|an|the|my|our|new)\s+)*${PROJECT}\b)|\b(?:chahiye|chaiye|banwan[ai]\s+hai|bana\s+do)\b`, "i");
const asksFor = (line: string) => REQUEST_LINE_RE.test(line) && !/\b(?:not|no|na?hi+n?|nai)\b|n['’]t\b/i.test(line);

// "Don't want:" on its own line covers the short lines right below it, up to the
// next request ("Website chahiye"). "Phase 2:" still covers a request below it.
function headingAbove(above: string, sameLine: string, wholeLine: string): RegExpExecArray | null {
  if (sameLine.trim().split(/\s+/).length > 4) return null;
  let ended = asksFor(wholeLine);
  for (const line of above.split("\n").slice(0, -1).reverse()) {
    if (!line.trim() || line.trim().split(/\s+/).length > 6) return null;
    const head = HEAD_RE.exec(line);
    if (/:\s*$/.test(line)) return ended && head?.[1] ? null : head;
    if (line.includes(":")) return null;
    ended ||= asksFor(line);
  }
  return null;
}
