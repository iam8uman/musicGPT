import crypto from "crypto";
import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
import type { SubscriptionTier } from "@prisma/client";
import { prisma } from "@music-gpt/shared";

const SALT_ROUNDS = 12;

export type AccessPayload = {
  sub: string;
  email: string;
  tier: SubscriptionTier;
  jti: string;
};

function getAccessSecret(): string {
  const s = process.env.JWT_ACCESS_SECRET;
  if (!s || s.length < 32) throw new Error("JWT_ACCESS_SECRET must be at least 32 characters");
  return s;
}

function getRefreshSecret(): string {
  const s = process.env.JWT_REFRESH_SECRET;
  if (!s || s.length < 32) throw new Error("JWT_REFRESH_SECRET must be at least 32 characters");
  return s;
}

export function accessTtlSec(): number {
  return Number(process.env.ACCESS_TOKEN_TTL_SEC ?? 900);
}

export function refreshTtlDays(): number {
  return Number(process.env.REFRESH_TOKEN_TTL_DAYS ?? 30);
}

export async function hashPassword(plain: string): Promise<string> {
  return bcrypt.hash(plain, SALT_ROUNDS);
}

export async function verifyPassword(plain: string, hash: string): Promise<boolean> {
  return bcrypt.compare(plain, hash);
}

export function hashToken(token: string): string {
  return crypto.createHash("sha256").update(token).digest("hex");
}

export function generateRefreshToken(): string {
  return crypto.randomBytes(48).toString("base64url");
}

export function signAccessToken(payload: Omit<AccessPayload, "jti"> & { jti?: string }): string {
  const jti = payload.jti ?? crypto.randomUUID();
  const body: AccessPayload = {
    sub: payload.sub,
    email: payload.email,
    tier: payload.tier,
    jti,
  };
  return jwt.sign(body, getAccessSecret(), { expiresIn: accessTtlSec() });
}

export function verifyAccessToken(token: string): AccessPayload {
  const decoded = jwt.verify(token, getAccessSecret()) as AccessPayload;
  return decoded;
}

/** Used when rotating refresh tokens (optional HMAC binding). */
export function signRefreshOpaque(_userId: string, token: string): string {
  return jwt.sign({ t: hashToken(token) }, getRefreshSecret(), {
    expiresIn: `${refreshTtlDays()}d`,
  });
}

export async function isJtiBlacklisted(jti: string): Promise<boolean> {
  const row = await prisma.tokenBlacklist.findUnique({ where: { jti } });
  return !!row;
}

export async function blacklistJti(jti: string, expiresAt: Date): Promise<void> {
  await prisma.tokenBlacklist.upsert({
    where: { jti },
    create: { jti, expiresAt },
    update: { expiresAt },
  });
}

export async function requireUserFromRequest(request: Request): Promise<AccessPayload> {
  const auth = request.headers.get("authorization");
  if (!auth?.startsWith("Bearer ")) throw new AuthError("UNAUTHORIZED", "Missing bearer token");
  const token = auth.slice(7);
  let payload: AccessPayload;
  try {
    payload = verifyAccessToken(token);
  } catch {
    throw new AuthError("UNAUTHORIZED", "Invalid or expired access token");
  }
  if (await isJtiBlacklisted(payload.jti)) {
    throw new AuthError("UNAUTHORIZED", "Token revoked");
  }
  const user = await prisma.user.findUnique({ where: { id: payload.sub } });
  if (!user) throw new AuthError("UNAUTHORIZED", "User not found");
  return payload;
}

export class AuthError extends Error {
  constructor(
    public code: string,
    message: string
  ) {
    super(message);
    this.name = "AuthError";
  }
}
