import { act } from "@/lib/api";
import { ApiError } from "@/lib/errors";
import { pauseGame, resetGame, resumeGame, startGame } from "@/lib/game";

export const dynamic = "force-dynamic";

export async function POST(req: Request, ctx: { params: Promise<{ action: string }> }) {
  const { action } = await ctx.params;
  return act(req, ["host"], (g, _p, now) => {
    switch (action) {
      case "start": return startGame(g, now) ?? {};
      case "pause": return pauseGame(g) ?? {};
      case "resume": return resumeGame(g) ?? {};
      case "reset": return resetGame(g) ?? {};
      default: throw new ApiError(404, "Unknown action");
    }
  });
}
