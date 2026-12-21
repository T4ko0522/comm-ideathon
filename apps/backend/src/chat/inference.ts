import { guard, type Input } from "@aima/contracts/chat";
import { instructions } from "./prompt.ts";

export type InferenceEnv = {
  AI?: Ai;
  OPENAI_API_KEY?: string;
  AI_GATEWAY_ID?: string;
};

export async function infer(
  input: Input,
  AI: Ai,
  OPENAI_API_KEY: string,
  AI_GATEWAY_ID: string,
) {
  const result = await AI.gateway(AI_GATEWAY_ID).run(
    {
      provider: "openai",
      endpoint: "chat/completions",
      headers: {
        Authorization: "Bearer " + OPENAI_API_KEY,
        "Content-Type": "application/json",
      },
      query: {
        model: "gpt-4.1-mini",
        store: false,
        response_format: { type: "json_object" },
        messages: [
          { role: "system", content: instructions },
          { role: "user", content: JSON.stringify(input) },
        ],
      },
    },
    {
      gateway: { id: AI_GATEWAY_ID, collectLog: false, skipCache: true },
      signal: AbortSignal.timeout(30000),
    },
  );
  if (!result.ok) throw Error("Inference unavailable");
  const body = (await result.json()) as {
    choices: { message: { content: string } }[];
  };
  return guard(input, JSON.parse(body.choices[0].message.content));
}
