import { NextResponse } from "next/server";
import { ACCESS_CODES, caseTitle, COMBINATION, getClue, scandalFor, STAGES } from "@/lib/content";
import { SLOTS } from "@/lib/types";
import { authRead, fail } from "@/lib/api";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  try {
    await authRead(req, ["host", "checker"]);
    return NextResponse.json({ stages: STAGES, clues: [1, 2, 3, 4].flatMap((stage) => SLOTS.map((slot) => ({ ...getClue(stage, slot), stage, slot, scandal: scandalFor(slot, stage), title: caseTitle(stage, slot), digit: STAGES[stage - 1].digit }))), combination: COMBINATION, accessCodes: ACCESS_CODES });
  } catch (e) {
    return fail(e);
  }
}
