import assert from "node:assert/strict";
import test from "node:test";
import { ClientMessage, ServerMessage } from "./signaling.ts";

test("ブラウザからは接続情報だけを受け付ける", () => {
  const signal = {
    type: "signal",
    candidate: { candidate: "ice", sdpMid: null },
  };
  assert.deepEqual(
    ClientMessage.parse({ ...signal, history: ["private"] }),
    signal,
  );
  assert.equal(
    ClientMessage.safeParse({ type: "ready", initiator: true }).success,
    false,
  );
  assert.equal(
    ClientMessage.safeParse({
      type: "signal",
      candidate: { candidate: "ice", sdpMLineIndex: -1 },
    }).success,
    false,
  );
});

test("接続開始には開始側の指定と有効なICE設定が必要", () => {
  const ready = { type: "ready", initiator: false };
  assert.deepEqual(ServerMessage.parse(ready), ready);
  assert.equal(ServerMessage.safeParse({ type: "ready" }).success, false);
  assert.equal(
    ServerMessage.safeParse({ ...ready, iceServers: [{ urls: [42] }] }).success,
    false,
  );
});

test("ローカル中継では言い換えた本文だけを許可し、個別履歴や原文を拒否する", () => {
  const share = {
    type: "share",
    share: { text: "また会えてうれしかったそうです" },
  };
  assert.deepEqual(ClientMessage.parse(share), share);
  assert.deepEqual(ServerMessage.parse({ type: "local-ready" }), {
    type: "local-ready",
  });
  assert.equal(
    ClientMessage.safeParse({ ...share, history: ["private"] }).success,
    false,
  );
  assert.equal(
    ClientMessage.safeParse({
      type: "share",
      share: { text: "また会えてうれしかったそうです", history: ["private"] },
    }).success,
    false,
  );
  for (const schema of [ClientMessage, ServerMessage]) {
    assert.equal(
      schema.safeParse({
        type: "share",
        share: { ...share.share, original: "本人の原文" },
      }).success,
      false,
    );
    assert.equal(
      schema.safeParse({ type: "share", share: { text: " " } }).success,
      false,
    );
  }
});
