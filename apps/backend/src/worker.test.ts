import { test } from "node:test";
import assert from "node:assert/strict";
import app from "./worker.ts";
import type { Input } from "@aima/contracts/chat";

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
                content: JSON.stringify({
                  share: { text: "昨日はありがとね！" },
                }),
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
        mode: "relay",
        history: [],
        text: "昨日はありがとう",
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
  input: Input = { mode: "relay", history: [], text: "昨日はありがとう" },
) {
  return app.request(
    "/api/chat",
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(input),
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
      attempts++ === 0 ? "昨日はありがとう" : "昨日はありがとね！",
    );
  });
  assert.equal(response.status, 200);
  assert.deepEqual(await response.json(), {
    share: { text: "昨日はありがとね！" },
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
    return completion("昨日はありがとう");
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
      ? completion("昨日はありがとう")
      : new Response("private", { status: 401 }),
  );
  assert.equal(response.status, 502);
  assert.deepEqual(await response.json(), {
    code: "auth",
    upstreamStatus: 401,
  });
});

test("通常発言は本人の視点で言い換え、共有文だけを返す", async () => {
  let request;
  const input: Input = {
    mode: "relay",
    history: [{ role: "partner", text: "昨日は楽しかったね" }],
    text: "昨日はありがとう",
  };
  const response = await sendChat(
    async (value) => {
      request = value;
      return completion("昨日はありがとね！");
    },
    "aima",
    input,
  );
  assert.equal(response.status, 200);
  assert.deepEqual(await response.json(), {
    share: { text: "昨日はありがとね！" },
  });
  assert.partialDeepStrictEqual(request, {
    query: {
      messages: [
        { role: "system" },
        { role: "user", content: JSON.stringify(input) },
      ],
    },
  });
  const system = (
    request as unknown as { query: { messages: { content: string }[] } }
  ).query.messages[0].content;
  assert.match(system, /本人の視点/);
});

test("相談はAIとの過去の会話も参照し、本人だけへの返答を返す", async () => {
  const input: Input = {
    mode: "consult",
    history: [
      { role: "self", text: "また会おう" },
      { role: "partner", text: "いいね" },
      { role: "consult", text: "何を話そう" },
      { role: "assistant", text: "映画の話はどう？" },
    ],
    text: "誘うの緊張する",
  };
  let request;
  const response = await sendChat(
    async (value) => {
      request = value;
      return Response.json({
        choices: [
          {
            message: {
              content: JSON.stringify({ reply: "ちょっとドキドキするよね。" }),
            },
          },
        ],
      });
    },
    "aima",
    input,
  );
  assert.equal(response.status, 200);
  assert.deepEqual(await response.json(), {
    reply: "ちょっとドキドキするよね。",
  });
  assert.partialDeepStrictEqual(request, {
    query: {
      messages: [
        { role: "system" },
        { role: "user", content: JSON.stringify(input) },
      ],
    },
  });
  const system = (
    request as unknown as { query: { messages: { content: string }[] } }
  ).query.messages[0].content;
  assert.match(system, /本人だけ/);
});

test("通常発言に相談履歴を含むリクエストは推論せず拒否する", async () => {
  let called = false;
  const response = await app.request(
    "/api/chat",
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        mode: "relay",
        history: [{ role: "consult", text: "秘密" }],
        text: "こんにちは",
      }),
    },
    {
      AI: {
        gateway: () => ({
          run: async () => {
            called = true;
            return completion("やあ");
          },
        }),
      },
      OPENAI_API_KEY: "test",
      AI_GATEWAY_ID: "test",
    },
  );
  assert.equal(response.status, 400);
  assert.equal(called, false);
});

const suggestionCases = [
  {
    input: {
      mode: "suggest",
      kind: "reply",
      text: "",
      history: [{ role: "partner", text: "今度映画に行かない？" }],
    },
    expected: /異なる気持ち/,
    suggestions: [
      { label: "行きたい", text: "誘ってくれてうれしい。一緒に行こう！" },
      { label: "考えたい", text: "気になるけど、少し考えてもいい？" },
      {
        label: "今回は見送る",
        text: "誘ってくれてありがとう。今回はやめておくね。",
      },
    ],
  },
  {
    input: { mode: "suggest", kind: "topic", text: "", history: [] },
    expected: /初対面/,
    suggestions: [
      { label: "好きなこと", text: "最近ハマっていることはある？" },
      { label: "休日", text: "休みの日はどんなふうに過ごしてる？" },
      { label: "食べ物", text: "好きな食べ物は何？" },
    ],
  },
  {
    input: {
      mode: "suggest",
      kind: "feeling",
      text: "治療中でお酒を飲めない。静かな場所で話したい",
      history: [],
    },
    expected: /事情を伏せ/,
    suggestions: [
      { label: "場所を提案", text: "静かなカフェでゆっくり話さない？" },
      { label: "希望を伝える", text: "落ち着いた場所で話せたらうれしいな。" },
      { label: "一緒に選ぶ", text: "静かに話せる場所を一緒に探そう。" },
    ],
  },
] satisfies {
  input: Input;
  expected: RegExp;
  suggestions: { label: string; text: string }[];
}[];

for (const { input, expected, suggestions } of suggestionCases) {
  test(`${input.mode} ${input.kind}は種別の指示と入力を渡し、3件の案を返す`, async () => {
    let request;
    const response = await sendChat(
      async (value) => {
        request = value;
        return Response.json({
          choices: [{ message: { content: JSON.stringify({ suggestions }) } }],
        });
      },
      "aima",
      input,
    );
    assert.equal(response.status, 200);
    assert.deepEqual(await response.json(), { suggestions });
    const messages = (
      request as unknown as { query: { messages: { content: string }[] } }
    ).query.messages;
    assert.deepEqual(JSON.parse(messages[1].content), input);
    assert.match(messages[0].content, /3件/);
    assert.match(messages[0].content, expected);
  });
}

test("3件に満たない提案を受け入れず再試行しない", async () => {
  let attempts = 0;
  const response = await sendChat(
    async () => {
      attempts++;
      return Response.json({
        choices: [
          {
            message: {
              content: JSON.stringify({
                suggestions: suggestionCases[0].suggestions.slice(0, 2),
              }),
            },
          },
        ],
      });
    },
    "aima",
    suggestionCases[0].input,
  );
  assert.equal(response.status, 502);
  assert.deepEqual(await response.json(), {
    code: "invalid_output",
    upstreamStatus: 200,
  });
  assert.equal(attempts, 1);
});

test("相手の発言がない返信候補は推論せず拒否する", async () => {
  let called = false;
  const response = await sendChat(
    async () => {
      called = true;
      return new Response();
    },
    "aima",
    { mode: "suggest", kind: "reply", history: [], text: "" },
  );
  assert.equal(response.status, 400);
  assert.equal(called, false);
});
