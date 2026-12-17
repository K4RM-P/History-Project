import { act, body } from "@/lib/api";
import { ApiError } from "@/lib/errors";
import { clueGiven, findTeam } from "@/lib/game";
import { clueGate, GATE_MESSAGE } from "@/lib/wheel";

export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  const b = await body<{ teamId?: string }>(req);
  return act(req, ["checker"], (g) => {
    const t = findTeam(g, String(b.teamId ?? ""));
    if (t.state === "waiting_clue") {
      const gate = clueGate(g, t); // wheel on: the team must spin and finish its twist first
      if (gate) throw new ApiError(409, GATE_MESSAGE[gate]);
    }
    return clueGiven(g, t.id) ?? {};
  });
}
