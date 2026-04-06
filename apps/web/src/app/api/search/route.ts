import { NextResponse } from "next/server";
import { requireUserFromRequest } from "@/server/auth";
import { handleRouteError } from "@/server/http";
import { unifiedSearch } from "@/server/search";

export async function GET(request: Request) {
  try {
    await requireUserFromRequest(request);
    const { searchParams } = new URL(request.url);
    const q = searchParams.get("q") ?? "";
    const cursor = searchParams.get("cursor");
    const { items, nextCursor } = await unifiedSearch(q, cursor);
    return NextResponse.json({ items, nextCursor });
  } catch (e) {
    return handleRouteError(e);
  }
}
