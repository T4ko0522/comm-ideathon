import { connect, type ConnectionStatus } from "../rtc/connect.ts";
import type { Input } from "@aima/contracts/chat";
import type { Share } from "@aima/contracts/share";
import { requestChat } from "./api.ts";

type History = Input["history"];
export type View = {
  status: ConnectionStatus;
  messages: History;
  busy: boolean;
  error: string;
};
export function join(id: string, update: (view: View) => void) {
  const history: History = [],
    received: Share[] = [],
    sent: Share[] = [];
  const controller = new AbortController();
  let status: ConnectionStatus = "connecting",
    error = "",
    pending = 0;
  let queue = Promise.resolve();
  function publish() {
    update({ status, messages: history.slice(), busy: pending > 0, error });
  }
  const peer = connect(
    id,
    (next) => {
      status = next;
      if (["left", "closed", "full"].includes(next)) controller.abort();
      publish();
    },
    enqueue,
  );
  function enqueue(event: string | Share) {
    if (status !== "open") return;
    pending++;
    publish();
    queue = queue
      .then(async () => {
        if (controller.signal.aborted) return;
        error = "";
        if (typeof event === "string")
          history.push({ role: "user", text: event });
        else received.push(event);
        publish();
        const input: Input = {
          history: history.slice(-100),
          sent: sent.slice(-100),
          received: received.slice(-100),
          trigger: typeof event === "string" ? "user" : event.kind,
        };
        const result = await requestChat(input, controller.signal);
        if (!result.ok) {
          error =
            "AIの接続設定が必要です。Gateway IDとAPIキーを確認してください。";
          return;
        }
        const output = result.output;
        if (controller.signal.aborted) return;
        if (output.share) {
          peer.send(output.share);
          sent.push(output.share);
        }
        history.push({ role: "assistant", text: output.reply });
      })
      .catch(() => {
        error = "応答を取得できませんでした。もう一度入力してください。";
      })
      .finally(() => {
        pending--;
        if (!controller.signal.aborted) publish();
      });
  }
  return {
    send: enqueue,
    close() {
      controller.abort();
      peer.close();
    },
  };
}
