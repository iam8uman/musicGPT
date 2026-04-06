import { NextResponse } from "next/server";
import {
  prisma,
  getRedis,
  CACHE_TTL_SEC,
  audioListCacheKey,
} from "@music-gpt/shared";
import { requireUserFromRequest } from "@/server/auth";
import { handleRouteError } from "@/server/http";

export async function GET(request: Request) {
  try {
    const user = await requireUserFromRequest(request);
    const { searchParams } = new URL(request.url);
    const cursor = searchParams.get("cursor");
    const redis = getRedis();
    const cacheKey = audioListCacheKey(user.sub, cursor);

    const cached = await redis.get(cacheKey);
    if (cached) {
      const parsed = JSON.parse(cached) as { items: unknown[]; nextCursor: string | null };
      return NextResponse.json({ ...parsed, cached: true });
    }

    const take = 20;
    const items = await prisma.audio.findMany({
      where: { userId: user.sub },
      orderBy: { createdAt: "desc" },
      take: take + 1,
      ...(cursor ? { cursor: { id: cursor }, skip: 1 } : {}),
    });

    let nextCursor: string | null = null;
    let page = items;
    if (items.length > take) {
      nextCursor = items[take - 1]?.id ?? null;
      page = items.slice(0, take);
    }

    const body = {
      items: page.map((a) => ({
        id: a.id,
        title: a.title,
        url: a.url,
        durationSec: a.durationSec,
        promptId: a.promptId,
        createdAt: a.createdAt.toISOString(),
      })),
      nextCursor,
    };

    await redis.setex(cacheKey, CACHE_TTL_SEC, JSON.stringify(body));
    return NextResponse.json({ ...body, cached: false });
  } catch (e) {
    return handleRouteError(e);
  }
}
