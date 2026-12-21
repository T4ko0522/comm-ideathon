import { z } from "zod";
import { IceServer } from "@aima/contracts/signaling";
export type TurnEnv = {
  TURN_KEY_ID?: string;
  TURN_KEY_API_TOKEN?: string;
};
export async function getIceServers({
  TURN_KEY_ID,
  TURN_KEY_API_TOKEN,
}: TurnEnv) {
  if (!TURN_KEY_ID && !TURN_KEY_API_TOKEN) return;
  if (!TURN_KEY_ID || !TURN_KEY_API_TOKEN)
    throw Error("Incomplete TURN configuration");
  const response = await fetch(
    `https://rtc.live.cloudflare.com/v1/turn/keys/${encodeURIComponent(TURN_KEY_ID)}/credentials/generate-ice-servers`,
    {
      method: "POST",
      headers: {
        Authorization: "Bearer " + TURN_KEY_API_TOKEN,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ ttl: 3600 }),
      signal: AbortSignal.timeout(8000),
    },
  );
  if (!response.ok) throw Error("TURN unavailable");
  return z
    .object({ iceServers: z.array(IceServer).min(1) })
    .parse(await response.json()).iceServers;
}
