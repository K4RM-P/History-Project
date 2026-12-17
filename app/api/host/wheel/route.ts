import { act, body } from "@/lib/api";
import { setWheel } from "@/lib/wheel";

export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  const b = await body<{ on?: boolean }>(req);
  return act(req, ["host"], (g, _p, now) => {
    setWheel(g, !!b.on, now);
    return {};
  });
}
