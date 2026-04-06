import Redis from "ioredis";

let redis: Redis | null = null;
let subscriber: Redis | null = null;

export function getRedisUrl(): string {
  const url = process.env.REDIS_URL;
  if (!url) throw new Error("REDIS_URL is not set");
  return url;
}

export function getRedis(): Redis {
  if (!redis) {
    redis = new Redis(getRedisUrl(), { maxRetriesPerRequest: null });
  }
  return redis;
}

/** Dedicated connection for pub/sub (BullMQ / Socket.io adapter pattern). */
export function getRedisSubscriber(): Redis {
  if (!subscriber) {
    subscriber = new Redis(getRedisUrl(), { maxRetriesPerRequest: null });
  }
  return subscriber;
}

export const CACHE_TTL_SEC = 60;

export function audioListCacheKey(userId: string, cursor: string | null): string {
  return `cache:audio:list:${userId}:${cursor ?? "0"}`;
}

export function usersListCacheKey(cursor: string | null): string {
  return `cache:users:list:${cursor ?? "0"}`;
}

export async function invalidateAudioCache(): Promise<void> {
  const r = getRedis();
  const keys = await r.keys("cache:audio:list:*");
  if (keys.length) await r.del(...keys);
}

export async function invalidateUsersCache(): Promise<void> {
  const r = getRedis();
  const keys = await r.keys("cache:users:list:*");
  if (keys.length) await r.del(...keys);
}
