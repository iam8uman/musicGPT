import { NextResponse } from "next/server";
import { prisma } from "@music-gpt/shared";
import { requireUserFromRequest } from "@/server/auth";
import { handleRouteError, jsonError } from "@/server/http";

type Ctx = { params: Promise<{ id: string }> };

export async function GET(_request: Request, context: Ctx) {
  try {
    const user = await requireUserFromRequest(_request);
    const { id } = await context.params;
    const prompt = await prisma.prompt.findFirst({
      where: { id, userId: user.sub },
      include: { audio: true },
    });
    if (!prompt) return jsonError(404, "NOT_FOUND", "Prompt not found");

    return NextResponse.json({
      id: prompt.id,
      text: prompt.text,
      status: prompt.status,
      error: prompt.error,
      createdAt: prompt.createdAt.toISOString(),
      updatedAt: prompt.updatedAt.toISOString(),
      audio: prompt.audio
        ? {
            id: prompt.audio.id,
            title: prompt.audio.title,
            url: prompt.audio.url,
            durationSec: prompt.audio.durationSec,
          }
        : null,
    });
  } catch (e) {
    return handleRouteError(e);
  }
}
