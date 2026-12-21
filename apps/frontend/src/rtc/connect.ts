import { Share } from "@aima/contracts/share";
import { ServerMessage, type ClientMessage } from "@aima/contracts/signaling";

export type ConnectionStatus =
  "waiting" | "connecting" | "open" | "full" | "closed" | "left";

export function connect(
  id: string,
  onStatus: (status: ConnectionStatus) => void,
  onShare: (share: Share) => void,
): { send: (share: Share) => void; close: () => void } {
  const url = new URL(`/api/rooms/${encodeURIComponent(id)}`, location.href);
  url.protocol = url.protocol === "https:" ? "wss:" : "ws:";
  const socket = new WebSocket(url);
  let rtc: RTCPeerConnection | undefined;
  let channel: RTCDataChannel | undefined;
  let stopped = false;
  let localRelay = false;
  let timeout: ReturnType<typeof setTimeout> | undefined;
  let pendingCandidates: RTCIceCandidateInit[] = [];
  let signals = Promise.resolve();

  function finish(status: ConnectionStatus) {
    if (stopped) return;
    stopped = true;
    clearTimeout(timeout);
    channel?.close();
    rtc?.close();
    socket.close();
    onStatus(status);
  }
  function signal(data: ClientMessage) {
    if (!stopped && socket.readyState === WebSocket.OPEN)
      socket.send(JSON.stringify(data));
  }
  function useChannel(next: RTCDataChannel) {
    channel = next;
    next.onopen = () => {
      if (stopped) return;
      clearTimeout(timeout);
      onStatus("open");
    };
    next.onclose = () => finish("closed");
    next.onerror = () => finish("closed");
    next.onmessage = (event) => {
      if (stopped || typeof event.data !== "string" || event.data.length > 8192)
        return;
      try {
        const parsed = Share.safeParse(JSON.parse(event.data));
        if (parsed.success) onShare(parsed.data);
      } catch {
        /* Ignore invalid peer data. */
      }
    };
  }
  function createPeer(
    iceServers: RTCIceServer[] = [{ urls: "stun:stun.cloudflare.com:3478" }],
  ) {
    const rtc = new RTCPeerConnection({ iceServers });
    rtc.ondatachannel = (event) => useChannel(event.channel);
    rtc.onicecandidate = (event) => {
      if (event.candidate)
        signal({
          type: "signal",
          candidate: {
            candidate: event.candidate.candidate,
            sdpMid: event.candidate.sdpMid,
            sdpMLineIndex: event.candidate.sdpMLineIndex,
          },
        });
    };
    rtc.onconnectionstatechange = () => {
      if (["failed", "disconnected", "closed"].includes(rtc.connectionState))
        finish("closed");
    };
    return rtc;
  }
  socket.onmessage = (event) => {
    signals = signals
      .then(async () => {
        if (
          stopped ||
          typeof event.data !== "string" ||
          event.data.length > 65536
        )
          return;
        let decoded: unknown;
        try {
          decoded = JSON.parse(event.data);
        } catch {
          return;
        }
        const parsed = ServerMessage.safeParse(decoded);
        if (!parsed.success) return;
        const data = parsed.data;
        if (data?.type === "full") return finish("full");
        if (data?.type === "left") return finish("left");
        if (data?.type === "waiting") return onStatus("waiting");
        if (data.type === "local-ready" && !rtc && !localRelay) {
          localRelay = true;
          onStatus("open");
          return;
        }
        if (data.type === "share") {
          if (localRelay) onShare(data.share);
          return;
        }
        if (data?.type === "ready" && !rtc && !localRelay) {
          rtc = createPeer(data.iceServers);
          onStatus("connecting");
          timeout = setTimeout(() => finish("closed"), 20000);
          if (data.initiator === true) {
            useChannel(
              rtc.createDataChannel("relayed-messages", { ordered: true }),
            );
            await rtc.setLocalDescription(await rtc.createOffer());
            if (rtc.localDescription)
              signal({
                type: "signal",
                description: {
                  type: "offer",
                  sdp: rtc.localDescription.sdp,
                },
              });
          }
        } else if (rtc && data?.type === "signal") {
          if ("description" in data) {
            await rtc.setRemoteDescription(data.description);
            for (const candidate of pendingCandidates)
              await rtc.addIceCandidate(candidate);
            pendingCandidates = [];
            if (data.description.type === "offer") {
              await rtc.setLocalDescription(await rtc.createAnswer());
              if (rtc.localDescription)
                signal({
                  type: "signal",
                  description: {
                    type: "answer",
                    sdp: rtc.localDescription.sdp,
                  },
                });
            }
          } else if ("candidate" in data) {
            if (rtc.remoteDescription)
              await rtc.addIceCandidate(data.candidate);
            else pendingCandidates.push(data.candidate);
          }
        }
      })
      .catch(() => finish("closed"));
  };
  socket.onclose = () => {
    void signals.finally(() => finish("closed"));
  };
  socket.onerror = () => finish("closed");
  onStatus("connecting");
  return {
    send(share) {
      if (!stopped && localRelay && socket.readyState === WebSocket.OPEN) {
        signal({ type: "share", share: Share.parse(share) });
        return;
      }
      if (stopped || channel?.readyState !== "open")
        throw new Error("相手との接続が開いていません。");
      channel.send(JSON.stringify(Share.parse(share)));
    },
    close: () => finish("closed"),
  };
}
