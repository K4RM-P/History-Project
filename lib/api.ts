import "server-only";
import { NextResponse } from "next/server";
import { ApiError } from "./errors";
import { mutate, readGameRaw } from "./store";
import { NOOP } from "./game";
import { resolvePrincipal, type Principal } from "./views";
import type { Game } from "./types";

export function bearer(req: Request): string | null {
  const h = req.headers.get("authorization") ?? "";
  const m = /^Bearer\s+(.+)$/i.exec(h);
  return m ? m[1] : null;
}

export async function body<T = Record<string, unknown>>(req: Request): Promise<T> {
  try {
    return (await req.json()) as T;
  } catch {
    return {} as T;
  }
}

/** Body code that tells clients "this token is really not valid any more" (vs. a proxy / Wi-Fi portal 401). */
export const BAD_TOKEN = "bad_token";

export function fail(e: unknown) {
  if (e instanceof ApiError) {
    return NextResponse.json({ error: e.message, ...(e.status === 401 ? { code: BAD_TOKEN } : {}) }, { status: e.status });
  }
  console.error(e);
  return NextResponse.json({ error: "Server error" }, { status: 500 });
}

type Role = Principal["role"];

/**
 * Wrap a mutation: authenticate + authorize inside the lock, run fn, return JSON.
 * fn gets the game draft and the principal. A NOOP result means "already handled".
 */
export async function act<T extends object | void>(
  req: Request,
  roles: Role[],
  fn: (g: Game, p: Principal, now: number) => T | typeof NOOP,
) {
  try {
    const token = bearer(req);
    const result = await mutate((g) => {
      const p = resolvePrincipal(g, token);
      if (!p) throw new ApiError(401, "Unauthorized");
      if (!roles.includes(p.role)) throw new ApiError(403, "Forbidden");
      return fn(g, p, Date.now());
    });
    if (result && (result as { __noop?: boolean }).__noop) return NextResponse.json({ ok: true, already: true, message: "already handled" });
    return NextResponse.json({ ok: true, ...((result as object) ?? {}) });
  } catch (e) {
    return fail(e);
  }
}

/** Read-only auth check (printables). */
export async function authRead(req: Request, roles: Role[]) {
  const { game: g, exists } = await readGameRaw();
  if (!exists) throw new ApiError(503, "Game data unavailable, try again");
  const p = resolvePrincipal(g, bearer(req));
  if (!p) throw new ApiError(401, "Unauthorized");
  if (!roles.includes(p.role)) throw new ApiError(403, "Forbidden");
  return { g, p };
}
