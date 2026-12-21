import { z } from "zod";
import { Share } from "./share.ts";

export const chatModel = "gpt-6-luna";

export const Input = z
  .strictObject({
    history: z
      .array(
        z.strictObject({
          role: z.enum(["user", "assistant"]),
          text: z.string().trim().min(1).max(4000),
        }),
      )
      .max(100),
    received: z.array(Share).max(100),
    sent: z.array(Share).max(100),
    trigger: z.enum(["user", "received"]),
  })
  .refine((input) =>
    input.trigger === "user"
      ? input.history.at(-1)?.role === "user"
      : input.received.length > 0,
  );
export type Input = z.infer<typeof Input>;

export const Output = z.strictObject({
  reply: z.string().trim().min(1).max(4000),
  share: Share.nullable(),
});
export type Output = z.infer<typeof Output>;

export class VerbatimShareError extends Error {
  constructor() {
    super("個別の会話と同じ本文は送れません。");
  }
}

export function guard(input: Input, output: unknown): Output {
  const valid = Output.parse(output);
  if (input.trigger === "received") return { reply: valid.reply, share: null };
  if (
    valid.share &&
    input.history.some((message) => message.text.trim() === valid.share?.text)
  ) {
    throw new VerbatimShareError();
  }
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
