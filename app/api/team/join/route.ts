import { NextResponse } from "next/server";
import { body, fail } from "@/lib/api";
import { mutate } from "@/lib/store";
import { joinTeam } from "@/lib/game";

export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  try {
    const { name, joinKey } = await body<{ name?: string; joinKey?: string }>(req);
    const team = await mutate((g) => joinTeam(g, String(name ?? ""), Date.now(), typeof joinKey === "string" ? joinKey : undefined));
    return NextResponse.json({ token: team.token, slot: team.slot });
  } catch (e) {
    return fail(e);
  }
}
