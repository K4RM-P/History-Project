import { NextResponse } from "next/server";
import { ACCESS_CODES, CLUES, COMBINATION, STAGES } from "@/lib/content";
import { authRead, fail } from "@/lib/api";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  try {
    await authRead(req, ["host", "checker"]);
    return NextResponse.json({ stages: STAGES, clues: CLUES, combination: COMBINATION, accessCodes: ACCESS_CODES });
  } catch (e) {
    return fail(e);
  }
}
