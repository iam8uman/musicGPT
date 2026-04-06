import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma, checkPromptRateLimit, getRedis } from "@music-gpt/shared";
import { requireUserFromRequest } from "@/server/auth";
import { handleRouteError, jsonError } from "@/server/http";

const postSchema = z.object({
  text: z.string().min(1).max(2000),
});

export async function POST(request: Request) {
  try {
    const user = await requireUserFromRequest(request);
    const body = postSchema.parse(await request.json());

    const redis = getRedis();
    const fullUser = await prisma.user.findUniqueOrThrow({ where: { id: user.sub } });
    const rl = await checkPromptRateLimit(redis, user.sub, fullUser.tier);
    if (!rl.allowed) {
      return jsonError(429, "RATE_LIMIT", "Too many generation requests", {
        retryAfterSec: rl.retryAfterSec,
      });
    }

    const prompt = await prisma.prompt.create({
      data: { userId: user.sub, text: body.text, status: "PENDING" },
    });

    return NextResponse.json({
      id: prompt.id,
      text: prompt.text,
      status: prompt.status,
      createdAt: prompt.createdAt.toISOString(),
    });
  } catch (e) {
    return handleRouteError(e);
  }
}

export async function GET(request: Request) {
  try {
    const user = await requireUserFromRequest(request);
    const { searchParams } = new URL(request.url);
    const limit = Math.min(50, Math.max(1, Number(searchParams.get("limit") ?? 20)));

    const prompts = await prisma.prompt.findMany({
      where: { userId: user.sub },
      orderBy: { createdAt: "desc" },
      take: limit,
      include: { audio: true },
    });

    return NextResponse.json({
      items: prompts.map((p) => ({
        id: p.id,
        text: p.text,
        status: p.status,
        error: p.error,
        createdAt: p.createdAt.toISOString(),
        updatedAt: p.updatedAt.toISOString(),
        audio: p.audio
          ? {
              id: p.audio.id,
              title: p.audio.title,
              url: p.audio.url,
              durationSec: p.audio.durationSec,
            }
          : null,
      })),
    });
  } catch (e) {
    return handleRouteError(e);
  }
}
