import {
  ChatError,
  guard,
  type Input,
  type Output,
} from "@aima/contracts/chat";

const messages: Record<ChatError["code"], string> = {
  configuration:
    "AIの接続設定が不足しています。Gateway IDとAPIキーを確認してください。",
  gateway_id:
    "AI_GATEWAY_ID にはトークンではなく、Gateway の名前を設定してください。",
  auth: "AIの認証に失敗しました。APIキーとGatewayのアクセス権を確認してください。",
  not_found:
    "Gateway またはモデルが見つかりません。接続設定を確認してください。",
  rate_limit:
    "AIの利用上限に達しました。しばらく待ってから再度お試しください。",
  upstream: "AIサービスがリクエストを処理できませんでした。",
  connection: "AIサービスに接続できませんでした。",
  timeout: "AIの応答がタイムアウトしました。もう一度お試しください。",
  invalid_output: "AIの回答を検証できなかったため、相手には共有していません。",
};
export async function requestChat(
  input: Input,
  signal: AbortSignal,
): Promise<{ ok: true; output: Output } | { ok: false; message: string }> {
  const response = await fetch("/api/chat", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(input),
    signal,
  });
  if (!response.ok) {
    const parsed = ChatError.safeParse(await response.json().catch(() => null));
    if (!parsed.success)
      return { ok: false, message: "推論リクエストに失敗しました。" };
    const { code, upstreamStatus } = parsed.data;
    const status =
      upstreamStatus && upstreamStatus >= 400
        ? `（HTTP ${upstreamStatus}）`
        : "";
    return { ok: false, message: messages[code] + status };
  }
  return { ok: true, output: guard(input, await response.json()) };
}
