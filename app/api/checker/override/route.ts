import { act, body } from "@/lib/api";
import { findTeam, override } from "@/lib/game";

export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  const b = await body<{ teamId?: string; action?: string }>(req);
  return act(req, ["checker"], (g, _p, now) => {
    const teamId = String(b.teamId ?? "");
    const r = override(g, teamId, String(b.action ?? ""), now) ?? {};
    // Resetting a stage also abandons a pending post-stage spin/twist (the team is back to answering).
    if (b.action === "reset_stage") {
      const t = findTeam(g, teamId);
      if (t.twist?.source === "stage") t.twist = null;
    }
    return r;
  });
}
