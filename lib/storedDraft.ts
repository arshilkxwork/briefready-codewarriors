import { z } from "zod";
import { FIELDS, QUALIFIERS } from "./contracts";

// Zod tests for "new Function" when a schema is made, which our security policy blocks and reports.
z.config({ jitless: true });

// Tab storage can outlive a deployment. Validate nested arrays before rendering.
const text = z.string();
const strings = z.array(text);
const model = text.nullable();
const field = z.enum(FIELDS);
const status = z.enum(["Confirmed", "Unclear"]);
const span = { value: text, quote: text, sourceStart: z.int().nonnegative(), sourceEnd: z.int().nonnegative() };
const brief = z.array(z.object({
  key: z.enum(["deliverable","pages","features","notIncluded","platform","style","contentOwner","deadline","budget","definitionOfDone"]),
  label: text, value: text, itemIds: strings, edited: z.boolean(),
}));
const scope = z.array(z.object({ field, value: text, quote: text, qualifier: z.enum(QUALIFIERS), polarity: z.enum(["include","exclude"]) }));
const analysis = z.object({
    items: z.array(z.object({
      ...span, id:text, field, qualifier:z.enum(QUALIFIERS), polarity:z.enum(["include","exclude"]),
      speaker:z.enum(["client","builder","other","unknown"]), proposedStatus:status, status, reason:text,
      rulesApplied:strings, history:z.array(z.object({...span, reason:z.enum(["superseded","conflict","accepted"])})),
    })),
    missingFields: z.array(field),
    questions: z.array(z.object({id:text, field, itemId:text.nullable(), text, options:strings, allowsFreeText:z.boolean()})),
    requestType: z.enum(["project","no-clear-deliverable"]),
    dropped: z.array(z.object({field:text, value:text, quote:text, proposedStatus:text, reason:text, mislabelled:z.boolean().optional()})),
    thread: z.object({isThread:z.boolean(), speakers:strings, clientName:text.nullable()}),
    maskedText:text, source:z.object({kind:z.enum(["live","sample","local"]),model}),
  });
export const StoredDraft = z.object({
  // Drafts saved before versions existed don't have this.
  baseline: z.object({ version: z.int().positive(), savedAt: text, items: scope, open: scope,
    extras: z.array(z.object({ version: z.int().positive(), price: text, time: text })).optional() }).nullish(),
  text, analyzedText: text, clientName: text.nullable(),
  origin: z.discriminatedUnion("kind", [
    z.object({kind:z.literal("local")}),
    z.object({kind:z.literal("live"), model}),
    z.object({kind:z.literal("saved"), model}),
    z.object({kind:z.literal("sample"), model, origin:z.enum(["recorded","fixture"])}),
  ]),
  brief, generatedBrief: brief,
  checklist: z.array(z.object({id:text, text, edited:z.boolean()})),
  result: analysis,
  reply: text.optional(),
  price: text.optional(),
  approvals: strings.optional(),
  // The lines ticked for the client's link, and the link itself.
  share: z.object({
    selected: strings, days: z.number(), locked: z.boolean(),
    made: z.object({ for: text, path: text.regex(/^\/review#/), expires: z.number().nullable(), why: text, code: text.optional() }).nullable(),
  }).optional(),
  followUp: z.object({
    message: text,
    price: text.optional(),
    time: text.optional(),
    comparison: z.object({ result: analysis, note: text }).optional(),
  }).optional(),
});
export type Stored = z.infer<typeof StoredDraft>;
export type FollowUp = NonNullable<Stored["followUp"]>;
export type Share = NonNullable<Stored["share"]>;
export const NEW_SHARE: Share = { selected: [], days: 7, locked: false, made: null };

// A corrected or longer message keeps most of its words. A new client's doesn't.
export function sameRequest(before: string, after: string): boolean {
  // A single correction can change half the words of a two-word request.
  const a = before.trim().toLowerCase();
  const b = after.trim().toLowerCase();
  if (!a || !b) return false;
  if (a === b) return true;
  if (Math.abs(a.length - b.length) <= 1) {
    let i = 0;
    while (i < a.length && a[i] === b[i]) i++;
    const left = a.length < b.length ? a.slice(i) : a.slice(i + 1);
    const right = b.length < a.length ? b.slice(i) : b.slice(i + 1);
    if (left === right) return true;
  }
  const words = (s: string) => new Set(s.toLowerCase().match(/[\p{L}\p{M}\p{N}]{3,}/gu) ?? []);
  const old = [...words(before)];
  const now = words(after);
  return old.length > 0 && old.filter((w) => now.has(w)).length >= old.length * 0.8;
}
