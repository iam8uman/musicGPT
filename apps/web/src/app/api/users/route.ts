import { NextResponse } from "next/server";
import {
  prisma,
  getRedis,
  CACHE_TTL_SEC,
  usersListCacheKey,
} from "@music-gpt/shared";
import { requireUserFromRequest } from "@/server/auth";
import { handleRouteError } from "@/server/http";

/** Public directory-style listing (cached). Scoped to authenticated user’s visibility: same tier demo lists recent users. */
export async function GET(request: Request) {
  try {
    await requireUserFromRequest(request);
    const { searchParams } = new URL(request.url);
    const cursor = searchParams.get("cursor");
    const redis = getRedis();
    const cacheKey = usersListCacheKey(cursor);

    const cached = await redis.get(cacheKey);
    if (cached) {
      const parsed = JSON.parse(cached) as { items: unknown[]; nextCursor: string | null };
      return NextResponse.json({ ...parsed, cached: true });
    }

    const take = 20;
    const users = await prisma.user.findMany({
      orderBy: { createdAt: "desc" },
      take: take + 1,
      ...(cursor ? { cursor: { id: cursor }, skip: 1 } : {}),
      select: {
        id: true,
        email: true,
        displayName: true,
        tier: true,
        createdAt: true,
      },
    });

    let nextCursor: string | null = null;
    let page = users;
    if (users.length > take) {
      nextCursor = users[take - 1]?.id ?? null;
      page = users.slice(0, take);
    }

    const body = {
      items: page.map((u) => ({
        id: u.id,
        email: u.email,
        displayName: u.displayName,
        tier: u.tier,
        createdAt: u.createdAt.toISOString(),
      })),
      nextCursor,
    };

    await redis.setex(cacheKey, CACHE_TTL_SEC, JSON.stringify(body));
    return NextResponse.json({ ...body, cached: false });
  } catch (e) {
    return handleRouteError(e);
  }
}
