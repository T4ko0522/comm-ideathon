import { z } from "zod";

export const Share = z.strictObject({
  text: z.string().trim().min(1).max(1000),
});
export type Share = z.infer<typeof Share>;
