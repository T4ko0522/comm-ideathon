import {
  chatModel,
  guard,
  VerbatimShareError,
  type ChatError,
  type Input,
} from "@aima/contracts/chat";
import {
  instructions,
  paraphraseInstructions,
  suggestionInstructions,
} from "./prompt.ts";

export type InferenceEnv = {
  AI?: Ai;
  OPENAI_API_KEY?: string;
  AI_GATEWAY_ID?: string;
};

export class InferenceError extends Error {
  readonly detail: ChatError;
  constructor(detail: ChatError) {
    super(detail.code);
    this.detail = detail;
  }
}
export async function infer(
  input: Input,
  AI: Ai,
  OPENAI_API_KEY: string,
  AI_GATEWAY_ID: string,
) {
  const signal = AbortSignal.timeout(30000);
  const prompt =
    input.mode === "suggest"
      ? instructions.suggest + "\n\n" + suggestionInstructions[input.kind]
      : instructions[input.mode];
  for (let attempt = 0; attempt < 2; attempt++) {
    signal.throwIfAborted();
    const result = await AI.gateway(AI_GATEWAY_ID).run(
      {
        provider: "openai",
        endpoint: "chat/completions",
        headers: {
          Authorization: "Bearer " + OPENAI_API_KEY,
          "Content-Type": "application/json",
        },
        query: {
          model: chatModel,
          reasoning_effort: "low",
          store: false,
          response_format: { type: "json_object" },
          messages: [
            {
              role: "system",
              content:
                attempt === 0
                  ? prompt
                  : prompt + "\n\n" + paraphraseInstructions,
            },
            { role: "user", content: JSON.stringify(input) },
          ],
        },
      },
      {
        gateway: { id: AI_GATEWAY_ID, collectLog: false, skipCache: true },
        signal,
      },
    );
    const upstreamStatus = result.status;
    if (!result.ok) {
      const code =
        upstreamStatus === 401 || upstreamStatus === 403
          ? "auth"
          : upstreamStatus === 404
            ? "not_found"
            : upstreamStatus === 429
              ? "rate_limit"
              : "upstream";
      throw new InferenceError({ code, upstreamStatus });
    }
    try {
      const body = (await result.json()) as {
        choices: { message: { content: string } }[];
      };
      return guard(input, JSON.parse(body.choices[0].message.content));
    } catch (error) {
      if (error instanceof VerbatimShareError && attempt === 0) continue;
      throw new InferenceError({ code: "invalid_output", upstreamStatus });
    }
  }
  throw new InferenceError({ code: "invalid_output" });
}
