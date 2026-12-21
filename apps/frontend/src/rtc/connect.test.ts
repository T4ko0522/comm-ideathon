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
  connectionState = "new";
  localDescription: unknown;
  remoteDescription: unknown;
  channel = new Channel();
  constructor() {
    Peer.latest = this;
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

test("検証した共有だけをDataChannelに送り、不正な共有を受信しても通知しない", async () => {
  const received: unknown[] = [];
  const connection = connect(
    "room-id",
    () => {},
    (share) => received.push(share),
  );
  Socket.latest.message({ type: "ready", initiator: true });
  await settle();
  Peer.latest.channel.onopen?.();
  connection.send({ kind: "condition", text: "予算2,000円以内" });
  assert.deepEqual(
    Peer.latest.channel.sent.map((data) => JSON.parse(data)),
    [{ kind: "condition", text: "予算2,000円以内" }],
  );
  assert.throws(() =>
    connection.send({
      kind: "condition",
      text: "予算",
      history: ["private"],
    } as never),
  );
  assert.equal(
    Socket.latest.sent.some((data) => data.includes("2,000")),
    false,
  );
  Peer.latest.channel.onmessage?.({
    data: JSON.stringify({ kind: "proposal", text: "近くのカフェ" }),
  });
  Peer.latest.channel.onmessage?.({
    data: JSON.stringify({
      kind: "proposal",
      text: "秘密",
      history: ["private"],
    }),
  });
  assert.deepEqual(received, [{ kind: "proposal", text: "近くのカフェ" }]);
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
    connection.send({ kind: "condition", text: "予算2,000円以内" }),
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
  Socket.latest.message({ type: "local-ready" });
  Socket.latest.message({
    type: "share",
    share: { kind: "condition", text: "予算2,000円以内" },
  });
  await settle();
  assert.deepEqual(statuses, ["connecting"]);
  assert.deepEqual(received, []);
  assert.throws(() =>
    connection.send({ kind: "condition", text: "予算2,000円以内" }),
  );
  assert.deepEqual(Socket.latest.sent, []);
  connection.close();
});
