import { NextResponse } from "next/server";
import { ApiError } from "@/lib/errors";
import { bearer, body, fail } from "@/lib/api";
import { mutate } from "@/lib/store";
import { findTeam, submitCode, NOOP } from "@/lib/game";
import { resolvePrincipal } from "@/lib/views";

export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  try {
    const { code } = await body<{ code?: string }>(req);
    const token = bearer(req);
    const r = await mutate((g) => {
      const p = resolvePrincipal(g, token);
      if (!p || p.role !== "team") throw new ApiError(401, "Unauthorized");
      const res = submitCode(g, findTeam(g, p.teamId), String(code ?? ""), Date.now());
      return res.correct ? res : { ...NOOP, correct: false }; // wrong code writes nothing
    });
    return NextResponse.json({ ok: true, correct: (r as { correct: boolean }).correct, ...(!(r as { correct: boolean }).correct ? { message: "Wrong code, try again" } : {}) });
  } catch (e) {
    return fail(e);
  }
}
