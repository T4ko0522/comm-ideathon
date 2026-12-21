import { z } from "zod";
import { Share } from "./share.ts";

export const chatModel = "gpt-6-luna";

const text = z.string().trim().min(1).max(4000);
const historyEntry = z.strictObject({
  role: z.enum(["self", "partner", "consult", "assistant"]),
  text,
});
const sharedHistory = z
  .array(historyEntry.extend({ role: z.enum(["self", "partner"]) }))
  .max(100);
const suggestionInput = z.strictObject({
  mode: z.literal("suggest"),
  history: sharedHistory,
});

export const Input = z.discriminatedUnion("mode", [
  z.strictObject({
    mode: z.literal("relay"),
    history: sharedHistory,
    text,
  }),
  z.strictObject({
    mode: z.literal("consult"),
    history: z.array(historyEntry).max(100),
    text,
  }),
  z.discriminatedUnion("kind", [
    suggestionInput
      .extend({ kind: z.literal("reply"), text: z.literal("") })
      .refine(
        (input) => input.history.some((entry) => entry.role === "partner"),
        { path: ["history"], message: "返信候補には相手の発言が必要です。" },
      ),
    suggestionInput.extend({ kind: z.literal("topic"), text: z.literal("") }),
    suggestionInput.extend({
      kind: z.literal("feeling"),
      text: z.string().trim().min(1).max(1000),
    }),
  ]),
]);
export type Input = z.infer<typeof Input>;
export type SuggestionKind = Extract<Input, { mode: "suggest" }>["kind"];

export const Suggestion = z.strictObject({
  label: z.string().trim().min(1).max(20),
  text: Share.shape.text,
});
export type Suggestion = z.infer<typeof Suggestion>;

const relayOutput = z.strictObject({ share: Share });
const consultOutput = z.strictObject({ reply: text });
const suggestionOutput = z.strictObject({
  suggestions: z.array(Suggestion).length(3),
});
export const Output = z.union([relayOutput, consultOutput, suggestionOutput]);
export type Output = z.infer<typeof Output>;

export class VerbatimShareError extends Error {
  constructor() {
    super("本人の原文と同じ本文は送れません。");
  }
}

export function guard(input: Input, output: unknown): Output {
  if (input.mode === "consult") return consultOutput.parse(output);
  if (input.mode === "suggest") return suggestionOutput.parse(output);
  const valid = relayOutput.parse(output);
  if (valid.share.text === input.text.trim()) throw new VerbatimShareError();
  return valid;
}

export const ChatError = z.strictObject({
  code: z.enum([
    "configuration",
    "gateway_id",
    "auth",
    "not_found",
    "rate_limit",
    "upstream",
    "invalid_output",
    "connection",
    "timeout",
  ]),
  upstreamStatus: z.int().min(100).max(599).optional(),
});
export type ChatError = z.infer<typeof ChatError>;
