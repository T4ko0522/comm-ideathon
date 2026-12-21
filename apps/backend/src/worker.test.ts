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

test("GPT-6 Lunaをlowで呼び出し、ログ・キャッシュ・保存を無効にする", async () => {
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
    request: {
      query: { model: "gpt-6-luna", reasoning_effort: "low", store: false },
    },
    options: { gateway: { collectLog: false, skipCache: true } },
  });
});

function sendChat(
  run: (request: unknown, options: unknown) => Promise<Response>,
  gatewayId = "aima",
) {
  return app.request(
    "/api/chat",
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        history: [{ role: "user", text: "相談したい" }],
        trigger: "user",
        received: [],
        sent: [],
      }),
    },
    {
      AI: { gateway: () => ({ run }) },
      OPENAI_API_KEY: "private",
      AI_GATEWAY_ID: gatewayId,
    },
  );
}
test("Gateway ID にトークンを設定しても外部に送らない", async () => {
  let called = false;
  const result = await sendChat(async () => {
    called = true;
    return new Response();
  }, "cfat_private");
  assert.equal(called, false);
  assert.equal(result.status, 503);
  assert.deepEqual(await result.json(), { code: "gateway_id" });
});

for (const [status, code] of [
  [401, "auth"],
  [403, "auth"],
  [404, "not_found"],
  [429, "rate_limit"],
  [500, "upstream"],
  [200, "invalid_output"],
] as const) {
  test("上流の" + status + "を区別し、生の応答を公開しない", async () => {
    const result = await sendChat(
      async () => new Response("private", { status }),
    );
    assert.equal(result.status, 502);
    assert.deepEqual(await result.json(), { code, upstreamStatus: status });
  });
}
test("接続例外の詳細を公開しない", async () => {
  const result = await sendChat(async () => {
    throw new Error("private");
  });
  assert.equal(result.status, 502);
  assert.deepEqual(await result.json(), { code: "connection" });
});

function completion(share: string) {
  return Response.json({
    choices: [
      {
        message: {
          content: JSON.stringify({
            reply: "伝えますね。",
            share: { text: share },
          }),
        },
      },
    ],
  });
}

test("原文を転載した回答は一度言い換えを求めてから共有する", async () => {
  let attempts = 0;
  const calls: { request: unknown; options: unknown }[] = [];
  const response = await sendChat(async (request, options) => {
    calls.push({ request, options });
    return completion(
      attempts++ === 0 ? "相談したい" : "相談したいことがあるそうです。",
    );
  });
  assert.equal(response.status, 200);
  assert.deepEqual(await response.json(), {
    reply: "伝えますね。",
    share: { text: "相談したいことがあるそうです。" },
  });
  const requests = calls.map(
    ({ request }) => request as { query: { messages: { content: string }[] } },
  );
  assert.match(requests[1].query.messages[0].content, /前回の回答/);
  assert.equal(
    requests[0].query.messages[1].content,
    requests[1].query.messages[1].content,
  );
  const signals = calls.map(
    ({ options }) => (options as { signal: AbortSignal }).signal,
  );
  assert.equal(signals[0], signals[1]);
});

test("再試行でも原文を返した場合は共有せず終了する", async () => {
  let attempts = 0;
  const response = await sendChat(async () => {
    attempts++;
    return completion("相談したい");
  });
  assert.equal(response.status, 502);
  assert.deepEqual(await response.json(), {
    code: "invalid_output",
    upstreamStatus: 200,
  });
  assert.equal(attempts, 2);
});

test("原文転載以外の不正な回答は再試行しない", async () => {
  let attempts = 0;
  const response = await sendChat(async () => {
    attempts++;
    return Response.json({ choices: [{ message: { content: "{}" } }] });
  });
  assert.equal(response.status, 502);
  assert.deepEqual(await response.json(), {
    code: "invalid_output",
    upstreamStatus: 200,
  });
  assert.equal(attempts, 1);
});

test("言い換えの再要求が認証エラーなら共有せず認証エラーを返す", async () => {
  let attempts = 0;
  const response = await sendChat(async () =>
    attempts++ === 0
      ? completion("相談したい")
      : new Response("private", { status: 401 }),
  );
  assert.equal(response.status, 502);
  assert.deepEqual(await response.json(), {
    code: "auth",
    upstreamStatus: 401,
  });
});
