import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@music-gpt/shared";
import {
  generateRefreshToken,
  hashToken,
  refreshTtlDays,
  signAccessToken,
} from "@/server/auth";
import { handleRouteError, jsonError } from "@/server/http";

export async function POST(request: NextRequest) {
  try {
    const cookieToken = request.cookies.get("refreshToken")?.value;
    let refreshToken = cookieToken;
    try {
      const json = await request.json();
      if (json?.refreshToken && typeof json.refreshToken === "string") {
        refreshToken = json.refreshToken;
      }
    } catch {
      /* body optional */
    }

    if (!refreshToken) return jsonError(401, "NO_REFRESH", "Refresh token required");

    const tokenHash = hashToken(refreshToken);
    const stored = await prisma.refreshToken.findUnique({
      where: { tokenHash },
      include: { user: true },
    });

    if (!stored || stored.revokedAt || stored.expiresAt < new Date()) {
      return jsonError(401, "INVALID_REFRESH", "Invalid or expired refresh token");
    }

    const newRefresh = generateRefreshToken();
    const newHash = hashToken(newRefresh);
    const expiresAt = new Date();
    expiresAt.setDate(expiresAt.getDate() + refreshTtlDays());

    const newRow = await prisma.refreshToken.create({
      data: { userId: stored.userId, tokenHash: newHash, expiresAt },
    });

    await prisma.refreshToken.update({
      where: { id: stored.id },
      data: { revokedAt: new Date(), replacedById: newRow.id },
    });

    const accessToken = signAccessToken({
      sub: stored.user.id,
      email: stored.user.email,
      tier: stored.user.tier,
    });

    const res = NextResponse.json({
      accessToken,
      refreshToken: newRefresh,
      user: {
        id: stored.user.id,
        email: stored.user.email,
        displayName: stored.user.displayName,
        tier: stored.user.tier,
      },
    });
    res.cookies.set("refreshToken", newRefresh, {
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
