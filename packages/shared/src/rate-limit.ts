import type Redis from "ioredis";
import { SubscriptionTier } from "@prisma/client";

const FREE_MAX_PER_MIN = 3;
const PAID_MAX_PER_MIN = 60;

export function limitForTier(tier: SubscriptionTier): number {
  return tier === SubscriptionTier.PAID ? PAID_MAX_PER_MIN : FREE_MAX_PER_MIN;
}

function windowKey(userId: string, windowStart: number): string {
  return `ratelimit:prompt:${userId}:${windowStart}`;
}

/** Fixed window per minute. Returns { allowed, remaining, retryAfterSec? }. */
export async function checkPromptRateLimit(
  redis: Redis,
  userId: string,
  tier: SubscriptionTier
): Promise<{ allowed: boolean; remaining: number; retryAfterSec?: number }> {
  const max = limitForTier(tier);
  const now = Date.now();
  const windowStart = Math.floor(now / 60000) * 60000;
  const key = windowKey(userId, windowStart);
  const count = await redis.incr(key);
  if (count === 1) await redis.pexpire(key, 61000);
  const remaining = Math.max(0, max - count);
  if (count > max) {
    const retryAfterSec = Math.ceil((windowStart + 60000 - now) / 1000);
    return { allowed: false, remaining: 0, retryAfterSec };
  }
  return { allowed: true, remaining };
}
