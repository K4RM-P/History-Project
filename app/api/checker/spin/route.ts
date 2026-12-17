import { act, body } from "@/lib/api";
import { spinForTeam } from "@/lib/wheel";

export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  const b = await body<{ teamId?: string }>(req);
  return act(req, ["checker"], (g, _p, now) => spinForTeam(g, String(b.teamId ?? ""), now) ?? {});
}
