import { act, body } from "@/lib/api";

export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  const b = await body<{ on?: boolean }>(req);
  return act(req, ["host"], (g) => {
    g.testMode = !!b.on;
    return {};
  });
}
