import { NextResponse } from "next/server";
import { AuthError } from "./auth";
import { ZodError } from "zod";

export function jsonError(status: number, code: string, message: string, extra?: Record<string, unknown>) {
  return NextResponse.json({ error: { code, message, ...extra } }, { status });
}

export function handleRouteError(e: unknown): NextResponse {
  if (e instanceof AuthError) {
    const status = e.code === "UNAUTHORIZED" ? 401 : 403;
    return jsonError(status, e.code, e.message);
  }
  if (e instanceof ZodError) {
    return jsonError(400, "VALIDATION_ERROR", "Invalid request", {
      issues: e.flatten(),
    });
  }
  console.error(e);
  return jsonError(500, "INTERNAL", "Internal server error");
}
