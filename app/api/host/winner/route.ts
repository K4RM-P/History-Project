import { act, body } from "@/lib/api";
import { declareWinner } from "@/lib/game";

export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  const b = await body<{ teamId?: string }>(req);
  return act(req, ["host", "checker"], (g, _p, now) => declareWinner(g, String(b.teamId ?? ""), now) ?? {});
}
