import { NextRequest, NextResponse } from "next/server";
import jwt from "jsonwebtoken";
import { prisma } from "@music-gpt/shared";
import { blacklistJti, hashToken, verifyAccessToken } from "@/server/auth";
import { handleRouteError, jsonError } from "@/server/http";

export async function POST(request: NextRequest) {
  try {
    const auth = request.headers.get("authorization");
    let jti: string | null = null;
    let exp: number | null = null;
    if (auth?.startsWith("Bearer ")) {
      try {
        const payload = verifyAccessToken(auth.slice(7));
        jti = payload.jti;
        const decoded = jwt.decode(auth.slice(7)) as { exp?: number } | null;
        exp = decoded?.exp ?? null;
      } catch {
        /* ignore */
      }
    }

    const cookieToken = request.cookies.get("refreshToken")?.value;
    let bodyRefresh: string | undefined;
    try {
      const json = await request.json();
      bodyRefresh = json?.refreshToken;
    } catch {
      /* optional */
    }
    const refreshToken = cookieToken ?? bodyRefresh;
    if (refreshToken) {
      const tokenHash = hashToken(refreshToken);
      await prisma.refreshToken.updateMany({
        where: { tokenHash, revokedAt: null },
        data: { revokedAt: new Date() },
      });
    }

    if (jti && exp) {
      await blacklistJti(jti, new Date(exp * 1000));
    }

    const res = NextResponse.json({ ok: true });
    res.cookies.set("refreshToken", "", { httpOnly: true, path: "/", maxAge: 0 });
    return res;
  } catch (e) {
    return handleRouteError(e);
  }
}
