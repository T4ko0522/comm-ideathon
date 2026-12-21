import { Hono } from "hono";
import { chat } from "./chat/route.ts";
import type { InferenceEnv } from "./chat/inference.ts";
export { Room } from "./room/room.ts";

const app = new Hono<{ Bindings: InferenceEnv }>();
app.get("/api/rooms/:id", (c) => {
  const id = c.req.param("id");
  if (!/^[a-f0-9]{32}$/.test(id)) return c.notFound();
  if (c.req.header("origin") !== new URL(c.req.url).origin)
    return c.body(null, 403);
  const { Room } = c.executionCtx.exports as { Room: DurableObjectNamespace };
  return Room.getByName(id).fetch(c.req.raw);
});
app.route("/api/chat", chat);
export default app;
