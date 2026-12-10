import { act, body } from "@/lib/api";
import { removeTeam } from "@/lib/game";

export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  const b = await body<{ teamId?: string }>(req);
  return act(req, ["host"], (g) => removeTeam(g, String(b.teamId ?? "")) ?? {});
}
