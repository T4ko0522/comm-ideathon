import { ClientMessage, type ServerMessage } from "@aima/contracts/signaling";
import { getIceServers, type TurnEnv } from "./turn.ts";

function send(peer: WebSocket, message: ServerMessage) {
  peer.send(JSON.stringify(message));
}

// Conversation data is never stored. Local development may relay validated shares.
export class Room {
  private env: TurnEnv & { LOCAL_RELAY?: string };
  constructor(
    _state?: DurableObjectState,
    env: TurnEnv & { LOCAL_RELAY?: string } = {},
  ) {
    this.env = env;
  }
  private peers = new Set<WebSocket>();

  async fetch(request: Request): Promise<Response> {
    if (request.headers.get("Upgrade")?.toLowerCase() !== "websocket") {
      return new Response("WebSocket required", { status: 426 });
    }
    const pair = new WebSocketPair();
    const client = pair[0];
    const server = pair[1];
    server.accept();
    const upgrade = () =>
      new Response(null, { status: 101, webSocket: client });
    if (this.peers.size >= 2) {
      send(server, { type: "full" });
      server.close(1008, "Room full");
      return upgrade();
    }
    this.peers.add(server);
    server.addEventListener("message", (event) => {
      if (!this.peers.has(server)) return;
      if (typeof event.data !== "string" || event.data.length > 65536) return;
      try {
        const parsed = ClientMessage.safeParse(JSON.parse(event.data));
        if (!parsed.success) return;
        const local = this.env.LOCAL_RELAY === "1";
        if ((parsed.data.type === "share") !== local) return;
        if (local && this.peers.size !== 2) return;
        for (const peer of this.peers)
          if (peer !== server) send(peer, parsed.data);
      } catch {
        /* Invalid signaling data is discarded. */
      }
    });
    const leave = () => {
      if (!this.peers.delete(server)) return;
      const remaining = [...this.peers];
      this.peers.clear();
      for (const peer of remaining) {
        try {
          send(peer, { type: "left" });
          peer.close(1000, "Peer left");
        } catch {
          /* A concurrently disconnected peer has already left. */
        }
      }
    };
    server.addEventListener("close", leave);
    server.addEventListener("error", leave);
    if (this.peers.size === 1) send(server, { type: "waiting" });
    else if (this.env.LOCAL_RELAY === "1") {
      for (const peer of this.peers) send(peer, { type: "local-ready" });
    } else {
      let iceServers;
      try {
        iceServers = await getIceServers(this.env);
      } catch {
        leave();
        server.close(1011, "TURN unavailable");
        return upgrade();
      }
      if (!this.peers.has(server)) return upgrade();
      for (const peer of this.peers)
        send(peer, {
          type: "ready",
          initiator: peer !== server,
          iceServers,
        });
    }
    return upgrade();
  }
}
