import { connect, type ConnectionStatus } from "../rtc/connect.ts";
import type { Input, SuggestionKind, Suggestion } from "@aima/contracts/chat";
import { requestChat } from "./api.ts";

type History = Extract<Input, { mode: "consult" }>["history"];
export type View = {
  status: ConnectionStatus;
  messages: History;
  muse: {
    kind: SuggestionKind;
    loading: boolean;
    suggestions: Suggestion[];
    error: string;
  } | null;
  busy: boolean;
  error: string;
};
export function parseDraft(draft: string) {
  const text = draft.trim();
  if (text.slice(0, 3).normalize("NFKC").toUpperCase() === "@AI")
    return { mode: "consult", text: text.slice(3).trim() } as const;
  return { mode: "relay", text } as const;
}

type PublicMessage = Extract<Input, { mode: "relay" }>["history"][number];

export function join(id: string, update: (view: View) => void) {
  const history: History = [];
  const controller = new AbortController();
  let muse: View["muse"] = null;
  let generation: AbortController | undefined;
  let pending: History[number] | undefined;
  function publicHistory() {
    return history
      .filter(
        (m): m is PublicMessage =>
          m !== pending && (m.role === "self" || m.role === "partner"),
      )
      .slice(-100);
  }
  function cancelSuggestions() {
    generation?.abort();
    generation = undefined;
    muse = null;
  }
  function dismiss() {
    cancelSuggestions();
    publish();
  }
  async function suggest(kind: SuggestionKind, text = "") {
    if (status !== "open") return;
    cancelSuggestions();
    const request = new AbortController();
    generation = request;
    muse = { kind, loading: true, suggestions: [], error: "" };
    publish();
    try {
      const history = publicHistory();
      const input: Input =
        kind === "feeling"
          ? { mode: "suggest", kind, history, text: text.trim() }
          : { mode: "suggest", kind, history, text: "" };
      const result = await requestChat(input, request.signal);
      if (request.signal.aborted) return;
      if (!result.ok)
        muse = { kind, loading: false, suggestions: [], error: result.message };
      else if ("suggestions" in result.output)
        muse = {
          kind,
          loading: false,
          suggestions: result.output.suggestions,
          error: "",
        };
      else throw new Error("提案の形式が一致しません。");
    } catch {
      if (request.signal.aborted) return;
      muse = {
        kind,
        loading: false,
        suggestions: [],
        error: "提案を取得できませんでした。もう一度お試しください。",
      };
    }
    generation = undefined;
    publish();
  }
  let status: ConnectionStatus = "connecting",
    error = "",
    busy = false;
  function publish() {
    update({ status, messages: history.slice(), muse, busy, error });
  }
  const peer = connect(
    id,
    (next) => {
      status = next;
      if (["left", "closed", "full"].includes(next)) {
        controller.abort();
        cancelSuggestions();
      }
      publish();
    },
    ({ text }) => {
      if (status !== "open") return;
      history.push({ role: "partner", text });
      if (!muse || muse.kind === "reply") void suggest("reply");
      else publish();
    },
  );

  async function send(draft: string) {
    const { mode, text } = parseDraft(draft);
    if (!text || status !== "open" || busy) return false;
    const input: Input =
      mode === "consult"
        ? { mode, text, history: history.slice(-100) }
        : { mode, text, history: publicHistory() };
    if (mode === "relay") cancelSuggestions();
    pending = { role: mode === "consult" ? "consult" : "self", text };
    const index = history.push(pending) - 1;
    busy = true;
    error = "";
    publish();
    try {
      const result = await requestChat(input, controller.signal);
      if (controller.signal.aborted) return false;
      if (!result.ok) {
        error = result.message;
        return false;
      }
      const { output } = result;
      if (mode === "consult" && "reply" in output)
        history.push({ role: "assistant", text: output.reply });
      else if (mode === "relay" && "share" in output) peer.send(output.share);
      else throw new Error("宛先と応答の形式が一致しません。");
      return true;
    } catch {
      error = "送信できませんでした。もう一度お試しください。";
      return false;
    } finally {
      if (error) history.splice(index, 1);
      pending = undefined;
      busy = false;
      if (!controller.signal.aborted) publish();
    }
  }
  function sendSuggestion(draft: string) {
    if (status !== "open" || busy) return false;
    const { mode, text } = parseDraft(draft);
    if (mode === "consult" || !text || text.length > 1000) {
      error = "相手への文は @AI を付けず、1〜1000文字で入力してください。";
      publish();
      return false;
    }
    try {
      peer.send({ text });
    } catch {
      error = "送信できませんでした。もう一度お試しください。";
      publish();
      return false;
    }
    history.push({ role: "self", text });
    error = "";
    dismiss();
    return true;
  }
  return { send, suggest, dismiss, sendSuggestion, close: () => peer.close() };
}
