import { NextResponse } from "next/server";
import { ACCESS_CODES } from "@/lib/content";
import { body, fail } from "@/lib/api";
import { mutate } from "@/lib/store";
import { newToken } from "@/lib/game";

export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  try {
    const { code } = await body<{ code?: string }>(req);
    const c = String(code ?? "").trim();
    if (c === ACCESS_CODES.team) return NextResponse.json({ role: "team" });
    if (c === ACCESS_CODES.host || c === ACCESS_CODES.checker) {
      const role = c === ACCESS_CODES.host ? "host" : "checker";
      const token = newToken();
      await mutate((g) => {
        if (role === "host") g.hostToken = token;
        else g.checkerToken = token;
      });
      return NextResponse.json({ role, token });
    }
    return NextResponse.json({ error: "Access denied" }, { status: 401 });
  } catch (e) {
    return fail(e);
  }
}
