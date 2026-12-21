import { loadEnv } from "vite";
import { defineConfig, bindings, exports } from "cf/config";
import * as entrypoint from "./apps/backend/src/worker.ts" with { type: "cf-worker" };
export default defineConfig(({ mode }) => {
  const development = mode === "development";
  const local = loadEnv(mode ?? "production", process.cwd(), "AI_GATEWAY_ID");
  return {
    worker: {
      name: "aima",
      compatibilityDate: "2026-12-01",
      entrypoint,
      exports: { Room: exports.durableObject({ storage: "sqlite" }) },
      env: {
        LOCAL_RELAY: bindings.text(development ? "1" : "0"),
        OPENAI_API_KEY: bindings.secret(),
        TURN_KEY_ID: development ? undefined : bindings.secret(),
        TURN_KEY_API_TOKEN: development ? undefined : bindings.secret(),
        AI_GATEWAY_ID: bindings.secret(),
        AI:
          !development || Boolean(local.AI_GATEWAY_ID)
            ? bindings.ai({ dev: { remote: true } })
            : undefined,
      },
      observability: { enabled: false },
    },
  };
});
