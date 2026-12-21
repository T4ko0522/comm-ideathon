import { guard, type Input, type Output } from "@aima/contracts/chat";

export async function requestChat(
  input: Input,
  signal: AbortSignal,
): Promise<{ ok: true; output: Output } | { ok: false }> {
  const response = await fetch("/api/chat", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(input),
    signal,
  });
  if (response.status === 503) return { ok: false };
  if (!response.ok) throw new Error("推論リクエストに失敗しました。");
  return { ok: true, output: guard(input, await response.json()) };
}
