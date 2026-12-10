import { NextResponse } from "next/server";
import { fail, bearer } from "@/lib/api";
import { readGame, touchChecker, checkerLastSeen } from "@/lib/store";
import { buildView, resolvePrincipal } from "@/lib/views";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  try {
    const g = await readGame();
    const p = resolvePrincipal(g, bearer(req));
    if (!p) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    if (p.role === "checker") await touchChecker();
    const seen = p.role === "host" ? await checkerLastSeen() : 0;
    return NextResponse.json(buildView(g, p, Date.now(), seen), { headers: { "Cache-Control": "no-store" } });
  } catch (e) {
    return fail(e);
  }
}
