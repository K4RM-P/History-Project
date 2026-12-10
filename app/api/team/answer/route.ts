import { act, body } from "@/lib/api";
import { findTeam, submitAnswer } from "@/lib/game";

export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  const { answer } = await body<{ answer?: string }>(req);
  return act(req, ["team"], (g, p, now) => {
    if (p.role !== "team") throw new Error();
    return submitAnswer(g, findTeam(g, p.teamId), String(answer ?? ""), now);
  });
}
