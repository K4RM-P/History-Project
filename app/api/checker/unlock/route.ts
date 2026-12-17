import { NextResponse } from "next/server";
import { ApiError } from "@/lib/errors";
import { bearer, body, fail } from "@/lib/api";
import { mutate } from "@/lib/store";
import { NOOP, unlockVault } from "@/lib/game";
import { resolvePrincipal } from "@/lib/views";

export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  try {
    const b = await body<{ teamId?: string; code?: string }>(req);
    const token = bearer(req);
    const r = await mutate((g) => {
      const p = resolvePrincipal(g, token);
      if (!p || p.role !== "checker") throw new ApiError(401, "Unauthorized");
      const res = unlockVault(g, String(b.teamId ?? ""), String(b.code ?? ""), Date.now());
      return res.correct ? res : { ...NOOP, correct: false }; // a wrong combination writes nothing
    });
    const correct = (r as { correct: boolean }).correct;
    return NextResponse.json({ ok: true, correct, ...(correct ? {} : { message: "Wrong combination" }) });
  } catch (e) {
    return fail(e);
  }
}
