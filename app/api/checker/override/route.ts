import { act, body } from "@/lib/api";
import { override } from "@/lib/game";

export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  const b = await body<{ teamId?: string; action?: string }>(req);
  return act(req, ["checker"], (g, _p, now) => override(g, String(b.teamId ?? ""), String(b.action ?? ""), now) ?? {});
}
