import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import { connect, type ConnectionStatus } from "./connect.ts";

class Socket {
  static OPEN = 1;
  static latest: Socket;
  readyState = 1;
  onmessage?: (event: { data: string }) => void;
  onclose?: () => void;
  onerror?: () => void;
  sent: string[] = [];
  constructor(_url: URL) {
    Socket.latest = this;
  }
  send(data: string) {
    this.sent.push(data);
  }
  close() {
    this.readyState = 3;
    this.onclose?.();
  }
  message(data: unknown) {
    this.onmessage?.({ data: JSON.stringify(data) });
  }
}
class Channel {
  readyState = "open";
  onopen?: () => void;
  onclose?: () => void;
  onerror?: () => void;
  onmessage?: (event: { data: string }) => void;
  sent: string[] = [];
  send(data: string) {
    this.sent.push(data);
  }
  close() {
    this.readyState = "closed";
    this.onclose?.();
  }
}
class Peer {
  static latest: Peer;
  static created = 0;
  connectionState = "new";
  localDescription: unknown;
  remoteDescription: unknown;
  channel = new Channel();
  constructor() {
    Peer.latest = this;
    Peer.created += 1;
  }
  createDataChannel() {
    return this.channel;
  }
  async createOffer() {
    return { type: "offer", sdp: "offer-sdp" };
  }
  async setLocalDescription(description: unknown) {
    this.localDescription = description;
  }
  close() {
    this.connectionState = "closed";
  }
}
const originals = new Map<string, PropertyDescriptor | undefined>();
before(() => {
  for (const [key, value] of Object.entries({
    WebSocket: Socket,
    RTCPeerConnection: Peer,
    location: new URL("https://example.com"),
  })) {
    originals.set(key, Object.getOwnPropertyDescriptor(globalThis, key));
    Object.defineProperty(globalThis, key, { configurable: true, value });
  }
});
after(() => {
  for (const [key, original] of originals) {
    if (original) Object.defineProperty(globalThis, key, original);
    else Reflect.deleteProperty(globalThis, key);
  }
});
const settle = () => new Promise((resolve) => setImmediate(resolve));

test("AIが言い換えたメッセージだけをDataChannelで送受信する", async () => {
  const received: unknown[] = [];
  const connection = connect(
    "room-id",
    () => {},
    (share) => received.push(share),
  );
  Socket.latest.message({ type: "ready", initiator: true });
  await settle();
  Peer.latest.channel.onopen?.();
  connection.send({ text: "また会えてうれしかったそうです" });
  assert.deepEqual(
    Peer.latest.channel.sent.map((data) => JSON.parse(data)),
    [{ text: "また会えてうれしかったそうです" }],
  );
  assert.throws(() =>
    connection.send({
      text: "予算",
      history: ["private"],
    } as never),
  );
  assert.throws(() => connection.send({ text: " " }));
  assert.equal(
    Socket.latest.sent.some((data) => data.includes("うれしかった")),
    false,
  );
  Peer.latest.channel.onmessage?.({
    data: JSON.stringify({
      text: "こちらこそ、また話せるのを楽しみにしているそうです",
    }),
  });
  Peer.latest.channel.onmessage?.({
    data: JSON.stringify({
      text: "秘密",
      history: ["private"],
    }),
  });
  Peer.latest.channel.onmessage?.({
    data: JSON.stringify({ text: "秘密", original: "本人の原文" }),
  });
  Peer.latest.channel.onmessage?.({ data: JSON.stringify({ text: " " }) });
  assert.deepEqual(received, [
    { text: "こちらこそ、また話せるのを楽しみにしているそうです" },
  ]);
  connection.close();
});

test("相手の退出を通知して共有の送信を停止する", async () => {
  const statuses: ConnectionStatus[] = [];
  const connection = connect(
    "room-id",
    (status) => statuses.push(status),
    () => {},
  );
  Socket.latest.message({ type: "ready", initiator: true });
  await settle();
  Socket.latest.message({ type: "left" });
  await settle();
  assert.equal(statuses.at(-1), "left");
  assert.equal(Peer.latest.connectionState, "closed");
  assert.throws(() =>
    connection.send({ text: "また会えてうれしかったそうです" }),
  );
});

test("不正な接続設定を無視して有効なreadyを待つ", async () => {
  const statuses: ConnectionStatus[] = [];
  const connection = connect(
    "room-id",
    (status) => statuses.push(status),
    () => {},
  );
  Socket.latest.message({ type: "ready", initiator: "yes" });
  await settle();
  Socket.latest.message({ type: "ready", initiator: true });
  await settle();
  assert.deepEqual(
    Socket.latest.sent.map((data) => JSON.parse(data)),
    [{ type: "signal", description: { type: "offer", sdp: "offer-sdp" } }],
  );
  connection.close();
});

test("WebSocketでは共有を受け付けずDataChannelの開通を待つ", async () => {
  const statuses: ConnectionStatus[] = [];
  const received: unknown[] = [];
  const connection = connect(
    "room-id",
    (status) => statuses.push(status),
    (share) => received.push(share),
  );
  Socket.latest.message({
    type: "share",
    share: { text: "また会えてうれしかったそうです" },
  });
  await settle();
  assert.deepEqual(statuses, ["connecting"]);
  assert.deepEqual(received, []);
  assert.throws(() =>
    connection.send({ text: "また会えてうれしかったそうです" }),
  );
  assert.deepEqual(Socket.latest.sent, []);
  connection.close();
});

test("ローカル中継の通知後はWebRTCを作らず共有だけをWebSocketで送受信する", async () => {
  const statuses: ConnectionStatus[] = [];
  const received: unknown[] = [];
  const created = Peer.created;
  const connection = connect(
    "room-id",
    (status) => statuses.push(status),
    (share) => received.push(share),
  );
  Socket.latest.message({ type: "local-ready" });
  await settle();
  assert.equal(statuses.at(-1), "open");
  assert.equal(Peer.created, created);
  const share = { text: "また会えてうれしかったそうです" };
  connection.send(share);
  assert.deepEqual(
    Socket.latest.sent.map((data) => JSON.parse(data)),
    [{ type: "share", share }],
  );
  assert.throws(() =>
    connection.send({ ...share, history: ["private"] } as never),
  );
  Socket.latest.message({ type: "share", share });
  Socket.latest.message({
    type: "share",
    share: { ...share, history: ["private"] },
  });
  Socket.latest.message({ type: "share", share, history: ["private"] });
  await settle();
  assert.deepEqual(received, [share]);
  assert.equal(Socket.latest.sent.length, 1);
  Socket.latest.message({ type: "left" });
  await settle();
  assert.equal(statuses.at(-1), "left");
  assert.throws(() => connection.send(share));
});

test("WebRTC接続を開始した後はローカル中継へ切り替えない", async () => {
  const received: unknown[] = [];
  const connection = connect(
    "room-id",
    () => {},
    (share) => received.push(share),
  );
  Socket.latest.message({ type: "ready", initiator: true });
  await settle();
  Socket.latest.message({ type: "local-ready" });
  Socket.latest.message({
    type: "share",
    share: { text: "また会えてうれしかったそうです" },
  });
  await settle();
  assert.deepEqual(received, []);
  connection.close();
});
