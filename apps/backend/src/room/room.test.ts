import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import { Room } from "./room.ts";

class Socket extends EventTarget {
  sent: string[] = [];
  closed = false;
  accept() {}
  send(data: string) {
    this.sent.push(data);
  }
  close() {
    this.closed = true;
    this.dispatchEvent(new Event("close"));
  }
  message(data: unknown) {
    this.dispatchEvent(
      new MessageEvent("message", { data: JSON.stringify(data) }),
    );
  }
  messages() {
    return this.sent.map((data) => JSON.parse(data));
  }
}
const sockets: Socket[] = [];
const OriginalResponse = globalThis.Response;
const originalPair = Object.getOwnPropertyDescriptor(
  globalThis,
  "WebSocketPair",
);
before(() => {
  Object.defineProperty(globalThis, "WebSocketPair", {
    configurable: true,
    value: class {
      0 = new Socket();
      1 = new Socket();
      constructor() {
        sockets.push(this[1]);
      }
    },
  });
  globalThis.Response = class {
    status: number;
    constructor(_body: unknown, init: ResponseInit = {}) {
      this.status = init.status ?? 200;
    }
  } as typeof Response;
});
after(() => {
  globalThis.Response = OriginalResponse;
  if (originalPair)
    Object.defineProperty(globalThis, "WebSocketPair", originalPair);
  else Reflect.deleteProperty(globalThis, "WebSocketPair");
});
const join = (room: Room) =>
  room.fetch(
    new Request("https://example.com/api/rooms/test", {
      headers: { Upgrade: "websocket" },
    }),
  );

test("2人まで接続を受け付け、3人目へ満員を通知する", async () => {
  const room = new Room();
  await join(room);
  const first = sockets.at(-1)!;
  assert.deepEqual(first.messages(), [{ type: "waiting" }]);
  await join(room);
  const second = sockets.at(-1)!;
  assert.deepEqual(first.messages().at(-1), { type: "ready", initiator: true });
  assert.deepEqual(second.messages(), [{ type: "ready", initiator: false }]);
  await join(room);
  assert.deepEqual(sockets.at(-1)!.messages(), [{ type: "full" }]);
  assert.equal(sockets.at(-1)!.closed, true);
});

test("接続情報だけを中継し、会話データは渡さない", async () => {
  const room = new Room();
  await join(room);
  const first = sockets.at(-1)!;
  await join(room);
  const second = sockets.at(-1)!;
  first.message({ type: "chat", content: "private conversation" });
  assert.equal(second.messages().length, 1);
  first.message({
    type: "signal",
    description: { type: "offer", sdp: "test-sdp" },
    history: ["private"],
  });
  assert.deepEqual(second.messages().at(-1), {
    type: "signal",
    description: { type: "offer", sdp: "test-sdp" },
  });
});

test("退出時に相手を通知して接続を閉じ、新しい参加者を受け付ける", async () => {
  const room = new Room();
  await join(room);
  const first = sockets.at(-1)!;
  await join(room);
  const second = sockets.at(-1)!;
  first.close();
  assert.deepEqual(second.messages().at(-1), { type: "left" });
  assert.equal(second.closed, true);
  await join(room);
  assert.deepEqual(sockets.at(-1)!.messages(), [{ type: "waiting" }]);
});

test("2人揃ったときだけTURNの短期認証情報を渡す", async (t) => {
  const iceServers = [
    { urls: ["turn:example.org"], username: "id", credential: "temporary" },
  ];
  const generate = t.mock.method(globalThis, "fetch", async () =>
    OriginalResponse.json({ iceServers }),
  );
  const room = new Room(undefined, {
    TURN_KEY_ID: "key",
    TURN_KEY_API_TOKEN: "private-token",
  });
  await join(room);
  assert.equal(generate.mock.callCount(), 0);
  await join(room);
  assert.equal(generate.mock.callCount(), 1);
  for (const peer of sockets.slice(-2)) {
    assert.deepEqual(peer.messages().at(-1).iceServers, iceServers);
    assert.ok(!peer.sent.join("").includes("private-token"));
  }
});

test("TURN未設定でもWebRTCで接続し、共有情報をサーバーで中継しない", async (t) => {
  const generate = t.mock.method(globalThis, "fetch", async () => {
    throw Error("unexpected");
  });
  const room = new Room();
  await join(room);
  const a = sockets.at(-1)!;
  await join(room);
  const b = sockets.at(-1)!;
  assert.equal(generate.mock.callCount(), 0);
  assert.deepEqual(b.messages(), [{ type: "ready", initiator: false }]);
  a.message({
    type: "share",
    share: { text: "また会えてうれしかったそうです" },
  });
  assert.deepEqual(b.messages(), [{ type: "ready", initiator: false }]);
});

test("開発用フラグが1のときだけ共有情報をWebSocketで中継する", async (t) => {
  const generate = t.mock.method(globalThis, "fetch", async () => {
    throw Error("unexpected");
  });
  const room = new Room(undefined, { LOCAL_RELAY: "1" });
  await join(room);
  const a = sockets.at(-1)!;
  await join(room);
  const b = sockets.at(-1)!;
  assert.deepEqual(a.messages().at(-1), { type: "local-ready" });
  assert.deepEqual(b.messages(), [{ type: "local-ready" }]);
  assert.equal(generate.mock.callCount(), 0);
  const share = {
    type: "share",
    share: { text: "また会えてうれしかったそうです" },
  };
  a.message(share);
  assert.deepEqual(b.messages().at(-1), share);
  a.message({ ...share, history: ["private"] });
  a.message({ type: "share", share: { ...share.share, history: ["private"] } });
  a.message({ type: "signal", description: { type: "offer", sdp: "unused" } });
  assert.equal(b.messages().length, 2);
});

test("開発用フラグが1以外なら共有情報の中継を拒否する", async () => {
  const room = new Room(undefined, { LOCAL_RELAY: "true" });
  await join(room);
  const a = sockets.at(-1)!;
  await join(room);
  const b = sockets.at(-1)!;
  a.message({
    type: "share",
    share: { text: "また会えてうれしかったそうです" },
  });
  assert.deepEqual(b.messages(), [{ type: "ready", initiator: false }]);
});
