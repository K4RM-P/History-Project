import { act, body } from "@/lib/api";
import { clueGiven } from "@/lib/game";

export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  const b = await body<{ teamId?: string }>(req);
  return act(req, ["checker"], (g) => clueGiven(g, String(b.teamId ?? "")) ?? {});
}
