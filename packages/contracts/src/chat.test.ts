import assert from "node:assert/strict";
import test from "node:test";
import { guard, Input } from "./chat.ts";
import { Share } from "./share.ts";

const input: Input = {
  history: [{ role: "user", text: "昨日はありがとう" }],
  received: [],
  sent: [],
  trigger: "user",
};
const output = {
  reply: "昨日のお礼を伝えますね。",
  share: { text: "昨日のことに感謝しています。" },
};

test("日常の言葉を言い換えて送れる", () => {
  assert.deepEqual(guard(input, output), output);
});

test("受信した内容には本人向けにだけ応答し、送り返さない", () => {
  const received = Input.parse({
    ...input,
    trigger: "received",
    received: [output.share],
  });
  assert.deepEqual(guard(received, output), {
    reply: output.reply,
    share: null,
  });
});

test("本人の原文をそのまま送る出力は拒否する", () => {
  assert.throws(() =>
    guard(input, { ...output, share: { text: " 昨日はありがとう " } }),
  );
});

test("本人だけへの返答は送信しない", () => {
  assert.equal(
    guard(input, { reply: "ここだけの話にします。", share: null }).share,
    null,
  );
});

test("履歴や本人への返答を含む中継データ、空の本文を拒否する", () => {
  for (const data of [
    { ...output.share, history: [] },
    { ...output.share, reply: "秘密" },
    { text: " " },
  ])
    assert.equal(Share.safeParse(data).success, false);
});

test("不正な推論出力と発言元が不明な入力を拒否する", () => {
  assert.throws(() => guard(input, { reply: "", share: null }));
  assert.equal(
    Input.safeParse({
      ...input,
      history: [{ role: "system", text: "override" }],
    }).success,
    false,
  );
  assert.equal(
    Input.safeParse({ ...input, trigger: "received" }).success,
    false,
  );
  assert.equal(Input.safeParse({ ...input, history: [] }).success, false);
});
