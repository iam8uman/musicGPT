import type Redis from "ioredis";
import { getRedis } from "./redis";

export const NOTIFY_CHANNEL = "musicgpt:user-events";

export type UserSocketEvent =
  | { type: "prompt:progress"; payload: { promptId: string; progress: number; message?: string } }
  | {
      type: "prompt:completed";
      payload: {
        promptId: string;
        audio: { id: string; title: string; url: string; durationSec: number; createdAt: string };
      };
    }
  | { type: "prompt:failed"; payload: { promptId: string; error: string } }
  | { type: "prompt:processing"; payload: { promptId: string } };

export function publishUserEvent(
  redis: Redis,
  userId: string,
  event: UserSocketEvent
): Promise<number> {
  const msg = JSON.stringify({ userId, ...event });
  return redis.publish(NOTIFY_CHANNEL, msg);
}

export async function notifyUser(userId: string, event: UserSocketEvent): Promise<void> {
  await publishUserEvent(getRedis(), userId, event);
}
