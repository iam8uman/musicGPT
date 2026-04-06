import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma, invalidateUsersCache } from "@music-gpt/shared";
import {
  generateRefreshToken,
  hashPassword,
  hashToken,
  refreshTtlDays,
  signAccessToken,
} from "@/server/auth";
import { handleRouteError, jsonError } from "@/server/http";

const bodySchema = z.object({
  email: z.string().email(),
  password: z.string().min(8),
  displayName: z.string().min(1).max(80).optional(),
});

export async function POST(request: Request) {
  try {
    const body = bodySchema.parse(await request.json());
    const existing = await prisma.user.findUnique({ where: { email: body.email } });
    if (existing) return jsonError(409, "EMAIL_TAKEN", "Email already registered");

    const passwordHash = await hashPassword(body.password);
    const user = await prisma.user.create({
      data: {
        email: body.email,
        passwordHash,
        displayName: body.displayName ?? body.email.split("@")[0],
      },
    });

    const refreshToken = generateRefreshToken();
    const tokenHash = hashToken(refreshToken);
    const expiresAt = new Date();
    expiresAt.setDate(expiresAt.getDate() + refreshTtlDays());

    await prisma.refreshToken.create({
      data: { userId: user.id, tokenHash, expiresAt },
    });

    const accessToken = signAccessToken({
      sub: user.id,
      email: user.email,
      tier: user.tier,
    });

    await invalidateUsersCache().catch(() => {});

    const res = NextResponse.json({
      accessToken,
      refreshToken,
      user: {
        id: user.id,
        email: user.email,
        displayName: user.displayName,
        tier: user.tier,
      },
    });
    res.cookies.set("refreshToken", refreshToken, {
      httpOnly: true,
      sameSite: "lax",
      path: "/",
      maxAge: refreshTtlDays() * 86400,
    });
    return res;
  } catch (e) {
    return handleRouteError(e);
  }
}
