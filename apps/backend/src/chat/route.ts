import { Hono } from "hono";
import { Input } from "@aima/contracts/chat";
import { infer, InferenceError, type InferenceEnv } from "./inference.ts";

export const chat = new Hono<{ Bindings: InferenceEnv }>();
chat.post("/", async (c) => {
  c.header("Cache-Control", "no-store");
  const parsed = Input.safeParse(await c.req.json().catch(() => null));
  if (!parsed.success) return c.body(null, 400);
  const { AI, OPENAI_API_KEY, AI_GATEWAY_ID } = c.env;
  if (AI_GATEWAY_ID && /^(cf[a-z]+_|sk-)/i.test(AI_GATEWAY_ID))
    return c.json({ code: "gateway_id" }, 503);
  if (!AI || !OPENAI_API_KEY || !AI_GATEWAY_ID)
    return c.json({ code: "configuration" }, 503);
  try {
    return c.json(await infer(parsed.data, AI, OPENAI_API_KEY, AI_GATEWAY_ID));
  } catch (error) {
    if (error instanceof InferenceError) return c.json(error.detail, 502);
    if (error instanceof Error && error.name === "TimeoutError")
      return c.json({ code: "timeout" }, 504);
    return c.json({ code: "connection" }, 502);
  }
});
