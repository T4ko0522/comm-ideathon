import { z } from "zod";
import { Share } from "./share.ts";

export const IceServer = z.object({
  urls: z.array(z.string().min(1)).min(1),
  username: z.string().optional(),
  credential: z.string().optional(),
});

export const ClientMessage = z.union([
  z.strictObject({ type: z.literal("share"), share: Share }),
  z.object({
    type: z.literal("signal"),
    description: z.object({
      type: z.enum(["offer", "answer"]),
      sdp: z.string(),
    }),
  }),
  z.object({
    type: z.literal("signal"),
    candidate: z.object({
      candidate: z.string(),
      sdpMid: z.string().nullish(),
      sdpMLineIndex: z.int().min(0).max(65535).nullish(),
    }),
  }),
]);
export type ClientMessage = z.infer<typeof ClientMessage>;

export const ServerMessage = z.union([
  ClientMessage,
  z.strictObject({ type: z.literal("local-ready") }),
  z.object({ type: z.literal("waiting") }),
  z.object({ type: z.literal("full") }),
  z.object({ type: z.literal("left") }),
  z.object({
    type: z.literal("ready"),
    initiator: z.boolean(),
    iceServers: z.array(IceServer).optional(),
  }),
]);
export type ServerMessage = z.infer<typeof ServerMessage>;
