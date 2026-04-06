import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@music-gpt/shared";
import {
  generateRefreshToken,
  hashToken,
  refreshTtlDays,
  signAccessToken,
  verifyPassword,
} from "@/server/auth";
import { handleRouteError, jsonError } from "@/server/http";

const bodySchema = z.object({
  email: z.string().email(),
  password: z.string().min(1),
});

export async function POST(request: Request) {
  try {
    const body = bodySchema.parse(await request.json());
    const user = await prisma.user.findUnique({ where: { email: body.email } });
    if (!user || !(await verifyPassword(body.password, user.passwordHash))) {
      return jsonError(401, "INVALID_CREDENTIALS", "Invalid email or password");
    }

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
