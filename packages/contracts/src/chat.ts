import { z } from "zod";
import { Share } from "./share.ts";

export const Input = z.strictObject({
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
  trigger: z.enum(["user", "condition", "proposal", "answer"]),
});
export type Input = z.infer<typeof Input>;

export const Output = z.strictObject({
  reply: z.string().trim().min(1).max(4000),
  share: Share.nullable(),
});
export type Output = z.infer<typeof Output>;

export function guard(input: Input, output: unknown): Output {
  const valid = Output.parse(output);
  if (
    input.trigger === "proposal" ||
    input.trigger === "answer" ||
    (input.trigger === "condition" && valid.share?.kind !== "proposal")
  ) {
    return { reply: valid.reply, share: null };
  }
  return valid;
}
