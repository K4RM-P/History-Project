import { act, body } from "@/lib/api";
import { ApiError } from "@/lib/errors";
import { counterTwist, failTwist, pickSabotageTarget, resolveTwist } from "@/lib/wheel";

export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  const b = await body<{ teamId?: string; action?: string; targetId?: string; delta?: number }>(req);
  return act(req, ["checker"], (g, _p, now) => {
    const teamId = String(b.teamId ?? "");
    switch (b.action) {
      case "pass": return resolveTwist(g, teamId, "passed", now) ?? {};
      case "skip": return resolveTwist(g, teamId, "skipped", now) ?? {};
      case "fail": return failTwist(g, teamId, now) ?? {};
      case "counter": return counterTwist(g, teamId, Number(b.delta) || 0, now) ?? {};
      case "pick_target": return pickSabotageTarget(g, teamId, String(b.targetId ?? ""), now) ?? {};
      default: throw new ApiError(400, "Unknown action");
    }
  });
}
