import { act, body } from "@/lib/api";
import { resolveTwist } from "@/lib/wheel";

export const dynamic = "force-dynamic";

/** Admin: force-pass any active twist. */
export async function POST(req: Request) {
  const b = await body<{ teamId?: string }>(req);
  return act(req, ["host"], (g, _p, now) => resolveTwist(g, String(b.teamId ?? ""), "forced", now) ?? {});
}
