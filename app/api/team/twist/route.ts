import { act, body } from "@/lib/api";
import { findTeam } from "@/lib/game";
import { teamTwistAction } from "@/lib/wheel";

export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  const b = await body<Record<string, unknown>>(req);
  return act(req, ["team"], (g, p, now) => {
    if (p.role !== "team") throw new Error();
    return teamTwistAction(g, findTeam(g, p.teamId), String(b.action ?? ""), b, now);
  });
}
