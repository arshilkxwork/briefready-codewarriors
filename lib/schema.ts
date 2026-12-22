import { z } from "zod";
import { FIELDS, QUALIFIERS } from "./contracts";

export const MAX_PROPOSALS = 40;

// What the model is allowed to return. Everything is required and objects
// allow no extra keys; an empty array stands in for "none".
export const ProposalSchema = z
  .object({
    field: z.enum(FIELDS),
    value: z.string().max(200),
    quote: z.string().max(600),
    qualifier: z.enum(QUALIFIERS),
    polarity: z.enum(["include", "exclude"]),
    proposedStatus: z.enum(["Confirmed", "Unclear"]),
    supersedes: z
      .array(z.object({ value: z.string().max(200), quote: z.string().max(600) }).strict())
      .max(5),
    note: z.string().max(300),
  })
  .strict();

export const ModelOutputSchema = z
  .object({
    items: z.array(ProposalSchema).max(MAX_PROPOSALS),
  })
  .strict();

// `at` is set only by our own code, when it already knows where the quote starts.
export type Proposal = z.infer<typeof ProposalSchema> & { at?: number };
export type ModelOutput = z.infer<typeof ModelOutputSchema>;

// The same shape as a JSON Schema for the Claude API's structured outputs.
// Size keywords are outside some providers' strict subset. Communicate
// the bounds as descriptions and enforce them locally with Zod.
export const MODEL_OUTPUT_JSON_SCHEMA = {
  type: "object",
  additionalProperties: false,
  required: ["items"],
  properties: {
    items: {
      type: "array",
      description: "At most " + MAX_PROPOSALS + " proposals.",
      items: {
        type: "object",
        additionalProperties: false,
        required: [
          "field",
          "value",
          "quote",
          "qualifier",
          "polarity",
          "proposedStatus",
          "supersedes",
          "note",
        ],
        properties: {
          field: { type: "string", enum: [...FIELDS] },
          value: { type: "string", description: "At most 200 characters." },
          quote: { type: "string", description: "At most 600 characters." },
          qualifier: { type: "string", enum: [...QUALIFIERS] },
          polarity: { type: "string", enum: ["include", "exclude"] },
          proposedStatus: { type: "string", enum: ["Confirmed", "Unclear"] },
          supersedes: {
            type: "array",
            description: "At most 5 replacements.",
            items: {
              type: "object",
              additionalProperties: false,
              required: ["value", "quote"],
              properties: {
                value: { type: "string", description: "At most 200 characters." },
                quote: { type: "string", description: "At most 600 characters." },
              },
            },
          },
          note: { type: "string", description: "At most 300 characters." },
        },
      },
    },
  },
} as const;
