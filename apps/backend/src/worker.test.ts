import { test } from "node:test";
import assert from "node:assert/strict";
import app from "./worker.ts";

test("不正な会話を推論に渡さない", async () => {
  const response = await app.request("/api/chat", {
    method: "POST",
    body: "{}",
    headers: { "content-type": "application/json" },
  });
  assert.equal(response.status, 400);
});

test("Gatewayのログ・キャッシュとOpenAIの保存を無効にする", async () => {
  let call;
  const AI = {
    gateway: () => ({
      run: async (request: unknown, options: unknown) => {
        call = { request, options };
        return Response.json({
          choices: [
            {
              message: {
                content: JSON.stringify({ reply: "確認します", share: null }),
              },
            },
          ],
        });
      },
    }),
  };
  const response = await app.request(
    "/api/chat",
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        history: [{ role: "user", text: "相談したい" }],
        sent: [],
        received: [],
        trigger: "user",
      }),
    },
    { AI, OPENAI_API_KEY: "test", AI_GATEWAY_ID: "test" },
  );
  assert.equal(response.status, 200);
  assert.partialDeepStrictEqual(call, {
    request: { query: { store: false } },
    options: { gateway: { collectLog: false, skipCache: true } },
  });
});
