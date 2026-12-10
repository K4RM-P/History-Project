import { act, body } from "@/lib/api";
import { decideReview } from "@/lib/game";

export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  const b = await body<{ reviewId?: string; decision?: string }>(req);
  return act(req, ["checker"], (g, _p, now) => decideReview(g, String(b.reviewId ?? ""), String(b.decision ?? ""), now) ?? {});
}
