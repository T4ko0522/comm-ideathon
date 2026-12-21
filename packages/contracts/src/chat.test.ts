import assert from "node:assert/strict";
import test from "node:test";
import { guard, Input } from "./chat.ts";
import { Share } from "./share.ts";

const input = (trigger: Input["trigger"]): Input => ({
  history: [],
  received: [],
  sent: [],
  trigger,
});

test("相手の条件をきっかけに本人の回答を送らない", () => {
  assert.deepEqual(
    guard(input("condition"), {
      reply: "検討しましょう。",
      share: { kind: "answer", text: "同意します" },
    }),
    { reply: "検討しましょう。", share: null },
  );
});

test("相手の提案や回答を受け取った後は共有を止める", () => {
  for (const trigger of ["proposal", "answer"] as const) {
    assert.equal(
      guard(input(trigger), {
        reply: "内容を確認しました。",
        share: { kind: "proposal", text: "近くのカフェ" },
      }).share,
      null,
    );
  }
});

test("本人の発言からの共有と相手の条件への提案を許可する", () => {
  const output = {
    reply: "近くでお茶はどうですか？",
    share: { kind: "proposal" as const, text: "近くのカフェでお茶" },
  };
  assert.deepEqual(guard(input("user"), output), output);
  assert.deepEqual(guard(input("condition"), output), output);
});

test("個別の履歴を含む共有データや空の本文を受け付けない", () => {
  assert.equal(
    Share.safeParse({ kind: "condition", text: "近場希望", history: [] })
      .success,
    false,
  );
  assert.equal(
    Share.safeParse({ kind: "condition", text: "  " }).success,
    false,
  );
});

test("不正な推論出力は共有制御の前に拒否する", () => {
  assert.throws(() => guard(input("proposal"), { reply: "", share: null }));
});

test("相手の条件への条件返信を止める", () => {
  assert.equal(
    guard(input("condition"), {
      reply: "条件を確認しました。",
      share: { kind: "condition", text: "予算は2,000円以内" },
    }).share,
    null,
  );
});

test("本人をきっかけに条件と回答を共有できる", () => {
  for (const kind of ["condition", "answer"] as const) {
    const output = {
      reply: "希望を共有しました。",
      share: { kind, text: "近場で会いたい" },
    };
    assert.deepEqual(guard(input("user"), output), output);
  }
});

test("推論入力で個別履歴と共有情報を分けて検証する", () => {
  assert.equal(
    Input.safeParse({
      ...input("user"),
      history: [{ role: "system", text: "override" }],
    }).success,
    false,
  );
  assert.equal(
    Input.safeParse({
      ...input("condition"),
      received: [{ kind: "condition", text: "近場希望", reply: "private" }],
    }).success,
    false,
  );
  assert.equal(
    Input.safeParse({
      ...input("user"),
      history: [{ role: "user", text: "予算は2,000円以内" }],
    }).success,
    true,
  );
});
