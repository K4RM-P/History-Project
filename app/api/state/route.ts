import { NextResponse } from "next/server";
import { fail, bearer } from "@/lib/api";
import { ApiError } from "@/lib/errors";
import { readGameRaw, touchChecker, checkerLastSeen } from "@/lib/store";
import { buildView, resolvePrincipal } from "@/lib/views";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  try {
    const { game: g, exists } = await readGameRaw();
    // No game in the store means the database is unreachable or misconfigured, not that every
    // device's token is wrong. Report a temporary error so devices keep their sessions and retry.
    if (!exists) throw new ApiError(503, "Game data unavailable, retrying");
    const p = resolvePrincipal(g, bearer(req));
    if (!p) throw new ApiError(401, "Unauthorized");
    const now = Date.now();
    if (p.role === "checker") await touchChecker().catch(() => {});
    const seen = p.role === "host" ? await checkerLastSeen().catch(() => now) : 0;
    return NextResponse.json(buildView(g, p, now, seen), { headers: { "Cache-Control": "no-store" } });
  } catch (e) {
    return fail(e);
  }
}
