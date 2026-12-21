import { Hono } from "hono";
import { Input } from "@aima/contracts/chat";
import { infer, type InferenceEnv } from "./inference.ts";

export const chat = new Hono<{ Bindings: InferenceEnv }>();
chat.post("/", async (c) => {
  c.header("Cache-Control", "no-store");
  const parsed = Input.safeParse(await c.req.json().catch(() => null));
  if (!parsed.success) return c.body(null, 400);
  const { AI, OPENAI_API_KEY, AI_GATEWAY_ID } = c.env;
  if (!AI || !OPENAI_API_KEY || !AI_GATEWAY_ID) return c.body(null, 503);
  try {
    return c.json(await infer(parsed.data, AI, OPENAI_API_KEY, AI_GATEWAY_ID));
  } catch {
    return c.body(null, 502);
  }
});
