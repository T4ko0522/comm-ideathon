import assert from "node:assert/strict";
import test from "node:test";
import { guard, Input, VerbatimShareError } from "./chat.ts";
import { Share } from "./share.ts";

const relay: Input = {
  mode: "relay",
  history: [{ role: "partner", text: "昨日は楽しかったね" }],
  text: "昨日はありがとう",
};
const share = { share: { text: "昨日はありがとね！" } };

test("通常発言は相手との履歴と今回の本文を分けて受け取る", () => {
  assert.deepEqual(Input.parse(relay), relay);
  assert.deepEqual(Input.parse({ ...relay, history: [] }).history, []);
  assert.deepEqual(guard(relay, share), share);
});

test("相談だけが本人と相手の発言、過去の相談とAIの返答を参照できる", () => {
  const history = [
    { role: "self", text: "また会おう" },
    { role: "partner", text: "いいね" },
    { role: "consult", text: "何を話そう" },
    { role: "assistant", text: "映画の話はどう？" },
  ];
  const consult = Input.parse({
    mode: "consult",
    history,
    text: "誘うの緊張する",
  });
  assert.deepEqual(consult.history, history);
  assert.deepEqual(guard(consult, { reply: "ちょっとドキドキするよね。" }), {
    reply: "ちょっとドキドキするよね。",
  });
  assert.equal(Input.safeParse({ ...relay, history }).success, false);
});

test("中継と相談の出力はモードごとに厳密に検証する", () => {
  const consult = Input.parse({
    mode: "consult",
    history: [],
    text: "相談したい",
  });
  for (const output of [
    { reply: "伝えるね", ...share },
    { share: null },
    { share: { text: " " } },
    { share: { text: "a", extra: true } },
    { reply: "相談に乗るよ" },
  ])
    assert.throws(() => guard(relay, output));
  for (const output of [share, { reply: "返事", ...share }, { reply: " " }])
    assert.throws(() => guard(consult, output));
});

test("今回の原文だけをそのまま共有する出力は拒否する", () => {
  assert.throws(
    () => guard(relay, { share: { text: " 昨日はありがとう " } }),
    VerbatimShareError,
  );
  assert.deepEqual(guard(relay, { share: { text: "昨日は楽しかったね" } }), {
    share: { text: "昨日は楽しかったね" },
  });
  const consult = Input.parse({
    mode: "consult",
    history: [],
    text: "昨日はありがとう",
  });
  assert.deepEqual(guard(consult, { reply: "昨日はありがとう" }), {
    reply: "昨日はありがとう",
  });
});

test("履歴は100件までに制限し、本文と発言元を検証する", () => {
  const history = Array.from({ length: 100 }, () => ({
    role: "self",
    text: "こんにちは",
  }));
  assert.equal(Input.safeParse({ ...relay, history }).success, true);
  assert.equal(
    Input.safeParse({ ...relay, history: [...history, history[0]] }).success,
    false,
  );
  for (const text of ["", " ", "a".repeat(4001)])
    assert.equal(Input.safeParse({ ...relay, text }).success, false);
  for (const role of ["system", "user", "assistant", "consult"])
    assert.equal(
      Input.safeParse({ ...relay, history: [{ role, text: "秘密" }] }).success,
      false,
    );
  assert.equal(
    Input.safeParse({ ...relay, trigger: "received" }).success,
    false,
  );
});

test("履歴や返答を含む中継データ、空の本文を拒否する", () => {
  for (const data of [
    { text: "こんにちは", history: [] },
    { text: "こんにちは", reply: "秘密" },
    { text: " " },
  ])
    assert.equal(Share.safeParse(data).success, false);
});

const suggestions = {
  suggestions: [
    { label: "うれしい", text: "誘ってくれてうれしい。ぜひ行きたい！" },
    { label: "迷っている", text: "気になるけど、もう少し考えてもいい？" },
    {
      label: "今回は見送る",
      text: "誘ってくれてありがとう。今回はやめておくね。",
    },
  ],
};

test("返信候補は相手の発言がある履歴から3件受け取る", () => {
  const input = Input.parse({
    mode: "suggest",
    kind: "reply",
    history: [{ role: "partner", text: "今度映画に行かない？" }],
    text: "",
  });
  assert.deepEqual(guard(input, suggestions), suggestions);
  for (const history of [[], [{ role: "self", text: "こんにちは" }]])
    assert.equal(Input.safeParse({ ...input, history }).success, false);
});

test("話題候補は空の履歴でも作成でき、相談内容は含められない", () => {
  const input = { mode: "suggest", kind: "topic", history: [], text: "" };
  assert.equal(Input.safeParse(input).success, true);
  for (const role of ["consult", "assistant"])
    assert.equal(
      Input.safeParse({ ...input, history: [{ role, text: "秘密" }] }).success,
      false,
    );
  assert.equal(
    Input.safeParse({ ...input, text: "話題をください" }).success,
    false,
  );
  assert.equal(
    Input.safeParse({
      ...input,
      history: Array.from({ length: 101 }, () => ({
        role: "self",
        text: "やあ",
      })),
    }).success,
    false,
  );
});

test("本音の候補には1〜1000文字の本文が必要", () => {
  const input = {
    mode: "suggest",
    kind: "feeling",
    history: [],
    text: "本当は静かな場所で話したい",
  };
  assert.equal(Input.safeParse(input).success, true);
  assert.equal(
    Input.safeParse({ ...input, text: "a".repeat(1000) }).success,
    true,
  );
  for (const text of ["", " ", "a".repeat(1001)])
    assert.equal(Input.safeParse({ ...input, text }).success, false);
});

test("提案候補は短いラベルと本文を持つ3件に厳密に制限する", () => {
  const input = Input.parse({
    mode: "suggest",
    kind: "topic",
    history: [],
    text: "",
  });
  for (const output of [
    { suggestions: suggestions.suggestions.slice(0, 2) },
    { suggestions: [...suggestions.suggestions, suggestions.suggestions[0]] },
    {
      suggestions: [
        { label: " ", text: "こんにちは" },
        ...suggestions.suggestions.slice(1),
      ],
    },
    {
      suggestions: [
        { label: "a".repeat(21), text: "こんにちは" },
        ...suggestions.suggestions.slice(1),
      ],
    },
    {
      suggestions: [
        { label: "こんにちは", text: " " },
        ...suggestions.suggestions.slice(1),
      ],
    },
    {
      suggestions: [
        { label: "こんにちは", text: "a".repeat(1001) },
        ...suggestions.suggestions.slice(1),
      ],
    },
    {
      suggestions: [
        { ...suggestions.suggestions[0], reason: "秘密" },
        ...suggestions.suggestions.slice(1),
      ],
    },
    { ...suggestions, reply: "本人だけへの返答" },
    share,
    { reply: "相談の返答" },
  ])
    assert.throws(() => guard(input, output));
});

test("提案候補を通常発言や相談の出力として受け入れない", () => {
  assert.throws(() => guard(relay, suggestions));
  assert.throws(() =>
    guard(
      Input.parse({ mode: "consult", history: [], text: "相談" }),
      suggestions,
    ),
  );
});
