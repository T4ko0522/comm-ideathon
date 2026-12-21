import assert from "node:assert/strict";
import test, { type TestContext } from "node:test";
import { join, parseDraft, type View } from "./session.ts";

test("冒頭の @AI だけが相談の宛先を指定する", () => {
  for (const text of [
    "@AI どう返す？",
    "　@aiどう返す？",
    "@AI\nどう返す？",
    "＠ＡＩ どう返す？",
  ])
    assert.deepEqual(parseDraft(text), { mode: "consult", text: "どう返す？" });
  assert.deepEqual(parseDraft("@AI　"), { mode: "consult", text: "" });
  assert.deepEqual(parseDraft("今日は @AI について話そう"), {
    mode: "relay",
    text: "今日は @AI について話そう",
  });
  assert.deepEqual(parseDraft("昨日何してた？"), {
    mode: "relay",
    text: "昨日何してた？",
  });
});

const suggestions = [
  { label: "会いたい", text: "会おうよ！" },
  { label: "時間を聞く", text: "何時ごろがいい？" },
  { label: "別の日", text: "今度でもいいかな？" },
];
async function setup(
  t: TestContext,
  suggest = async () => Response.json({ suggestions }),
) {
  const sent: unknown[] = [],
    requests: unknown[] = [];
  class Socket {
    static OPEN = 1;
    static latest: Socket;
    readyState = 1;
    onmessage?: (event: { data: string }) => void;
    constructor() {
      Socket.latest = this;
    }
    send(data: string) {
      sent.push(JSON.parse(data));
    }
    close() {}
    async receive(message: unknown) {
      this.onmessage?.({ data: JSON.stringify(message) });
      await new Promise((resolve) => setImmediate(resolve));
    }
  }
  for (const [key, value] of Object.entries({
    WebSocket: Socket,
    location: { href: "https://example.com/" },
  })) {
    const prior = Object.getOwnPropertyDescriptor(globalThis, key);
    Object.defineProperty(globalThis, key, { value, configurable: true });
    t.after(() => {
      if (prior) Object.defineProperty(globalThis, key, prior);
      else Reflect.deleteProperty(globalThis, key);
    });
  }
  t.mock.method(
    globalThis,
    "fetch",
    async (_: string, options: RequestInit) => {
      const input = JSON.parse(String(options.body));
      requests.push(input);
      if (input.mode === "suggest") return suggest();
      return Response.json(
        input.mode === "consult"
          ? { reply: "午後を提案しよう" }
          : { share: { text: "午後なら空いてるよ！" } },
      );
    },
  );
  let view!: View;
  const session = join("room", (next) => {
    view = next;
  });
  t.after(() => session.close());
  await Socket.latest.receive({ type: "local-ready" });
  return {
    session,
    sent,
    requests,
    get view() {
      return view;
    },
    receive: (text: string) =>
      Socket.latest.receive({ type: "share", share: { text } }),
  };
}

test("受信を即時表示し、非公開相談を送信と提案から除く", async (t) => {
  const state = await setup(t);
  const { session, sent, requests } = state;
  await state.receive("明日空いてる？");
  const partner = { role: "partner", text: "明日空いてる？" };
  assert.deepEqual(state.view.messages, [partner]);
  assert.deepEqual(state.view.muse?.suggestions, suggestions);
  assert.deepEqual(requests.shift(), {
    mode: "suggest",
    kind: "reply",
    history: [partner],
    text: "",
  });
  await session.send("@AI 午前の面接は秘密。どう返す？");
  assert.deepEqual(sent, []);
  assert.deepEqual(requests, [
    {
      mode: "consult",
      history: [partner],
      text: "午前の面接は秘密。どう返す？",
    },
  ]);
  await session.send("午後なら空いてる！");
  assert.deepEqual(requests[1], {
    mode: "relay",
    history: [partner],
    text: "午後なら空いてる！",
  });
  assert.deepEqual(sent, [
    { type: "share", share: { text: "午後なら空いてるよ！" } },
  ]);
  assert.deepEqual(state.view.messages, [
    partner,
    { role: "consult", text: "午前の面接は秘密。どう返す？" },
    { role: "assistant", text: "午後を提案しよう" },
    { role: "self", text: "午後なら空いてる！" },
  ]);
  await state.receive("じゃあ映画は？");
  assert.deepEqual(requests.at(-1), {
    mode: "suggest",
    kind: "reply",
    history: [
      partner,
      { role: "self", text: "午後なら空いてる！" },
      { role: "partner", text: "じゃあ映画は？" },
    ],
    text: "",
  });
});

test("本音と候補は非公開。編集した本文だけを再推論せず送る", async (t) => {
  const s = await setup(t);
  await s.session.suggest("feeling", "金欠だけど会いたい");
  assert.deepEqual(s.requests, [
    {
      mode: "suggest",
      kind: "feeling",
      text: "金欠だけど会いたい",
      history: [],
    },
  ]);
  assert.deepEqual(s.view.messages, []);
  assert.deepEqual(s.sent, []);
  assert.equal(s.session.sendSuggestion("@AI この本音は秘密"), false);
  assert.deepEqual(s.sent, []);
  assert.equal(s.session.sendSuggestion("公園を散歩しない？"), true);
  assert.deepEqual(s.sent, [
    { type: "share", share: { text: "公園を散歩しない？" } },
  ]);
  assert.equal(s.requests.length, 1);
  assert.equal(s.view.muse, null);
  await s.session.suggest("topic");
  assert.deepEqual(s.requests[1], {
    mode: "suggest",
    kind: "topic",
    text: "",
    history: [{ role: "self", text: "公園を散歩しない？" }],
  });
});

test("閉じた提案の遅延応答は表示しない", async (t) => {
  let resolve!: (value: Response) => void;
  const promise = new Promise<Response>((r) => {
    resolve = r;
  });
  const s = await setup(t, () => promise);
  const loading = s.session.suggest("topic");
  assert.ok(s.view.muse?.loading);
  s.session.dismiss();
  resolve(Response.json({ suggestions }));
  await loading;
  assert.equal(s.view.muse, null);
  assert.deepEqual(s.sent, []);
});

test("連続受信しても古い候補が新着への返事を上書きしない", async (t) => {
  let finish!: (response: Response) => void;
  const first = new Promise<Response>((resolve) => {
    finish = resolve;
  });
  let calls = 0;
  const s = await setup(t, async () =>
    ++calls === 1 ? first : Response.json({ suggestions }),
  );
  await s.receive("久しぶり");
  await s.receive("土曜どう？");
  assert.deepEqual(s.view.muse?.suggestions, suggestions);
  finish(Response.json({ suggestions: suggestions.toReversed() }));
  await new Promise((resolve) => setImmediate(resolve));
  assert.deepEqual(s.view.muse?.suggestions, suggestions);
  assert.deepEqual(s.sent, []);
});

test("候補の取得失敗は受信と手入力を妨げない", async (t) => {
  const s = await setup(t, async () =>
    Response.json({ code: "timeout" }, { status: 504 }),
  );
  await s.receive("明日空いてる？");
  assert.ok(s.view.muse?.error);
  assert.equal(s.view.messages[0].text, "明日空いてる？");
  assert.equal(await s.session.send("午後なら空いてる！"), true);
  assert.equal(s.sent.length, 1);
  assert.equal(s.view.muse, null);
});
