import { afterEach, beforeEach, describe, expect, it } from "vitest";
import * as G from "@/lib/game";
import { _resetStoreForTests, getStore, mutate, normalizeGame, readGame } from "@/lib/store";
import { resolvePrincipal } from "@/lib/views";
import { GET as getState } from "@/app/api/state/route";
import { POST as access } from "@/app/api/access/route";
import { POST as join } from "@/app/api/team/join/route";

const req = (path: string, init: { token?: string; body?: unknown } = {}) =>
  new Request(`http://x${path}`, {
    method: init.body === undefined ? "GET" : "POST",
    headers: { "content-type": "application/json", ...(init.token ? { authorization: `Bearer ${init.token}` } : {}) },
    body: init.body === undefined ? undefined : JSON.stringify(init.body),
  });

beforeEach(() => _resetStoreForTests());
afterEach(() => {
  delete process.env.VERCEL;
  _resetStoreForTests();
});

describe("nobody gets signed out by accident", () => {
  it("a second host / checker sign-in does not invalidate the first", async () => {
    const a = await (await access(req("/api/access", { body: { code: "9999" } }))).json();
    const b = await (await access(req("/api/access", { body: { code: "9999" } }))).json();
    const c1 = await (await access(req("/api/access", { body: { code: "4444" } }))).json();
    const c2 = await (await access(req("/api/access", { body: { code: "4444" } }))).json();
    for (const t of [a.token, b.token, c1.token, c2.token]) expect((await getState(req("/api/state", { token: t }))).status).toBe(200);
  });

  it("missing game data is a temporary 503, never a 401", async () => {
    const res = await getState(req("/api/state", { token: "whatever" }));
    expect(res.status).toBe(503);
  });

  it("an unknown token is a 401 carrying the bad_token code", async () => {
    await access(req("/api/access", { body: { code: "9999" } }));
    const res = await getState(req("/api/state", { token: "nope" }));
    expect(res.status).toBe(401);
    expect((await res.json()).code).toBe("bad_token");
  });

  it("on Vercel without a database the API refuses with 503 instead of using per-instance memory", async () => {
    process.env.VERCEL = "1";
    const res = await access(req("/api/access", { body: { code: "9999" } }));
    expect(res.status).toBe(503);
    expect((await res.json()).error).toMatch(/Database not configured/);
  });

  it("a retried join (lost response) returns the same team instead of 'Name already taken'", async () => {
    await access(req("/api/access", { body: { code: "9999" } }));
    const first = await (await join(req("/api/team/join", { body: { name: "Reds", joinKey: "k1" } }))).json();
    const again = await (await join(req("/api/team/join", { body: { name: "Reds", joinKey: "k1" } }))).json();
    expect(again.token).toBe(first.token);
    const other = await join(req("/api/team/join", { body: { name: "Reds", joinKey: "k2" } }));
    expect(other.status).toBe(409);
    expect((await readGame()).teams).toHaveLength(1);
  });

  it("team state never exposes the join key or token of other teams", async () => {
    await access(req("/api/access", { body: { code: "9999" } }));
    const t = await (await join(req("/api/team/join", { body: { name: "Reds", joinKey: "secretkey" } }))).json();
    const body = await (await getState(req("/api/state", { token: t.token }))).text();
    expect(body).not.toContain("secretkey");
    expect(body).not.toContain(t.token);
  });
});

describe("store", () => {
  it("migrates the old single hostToken / checkerToken shape", () => {
    const g = normalizeGame({ version: 3, status: "running", hostToken: "h", checkerToken: "c", teams: [] });
    expect(g.hostTokens).toEqual(["h"]);
    expect(g.checkerTokens).toEqual(["c"]);
    expect(g.events).toEqual([]);
    expect(resolvePrincipal(g, "h")).toEqual({ role: "host" });
  });

  it("a writer whose lock expired cannot overwrite a newer game", async () => {
    const store = getStore();
    expect(await store.setNx("game:lock", "slow", 1)).toBe(true);
    await new Promise((r) => setTimeout(r, 5));
    expect(await store.setNx("game:lock", "fast", 5000)).toBe(true);
    expect(await store.commitAndRelease("game:lock", "slow", "game", { stale: true })).toBe(false);
    expect(await store.commitAndRelease("game:lock", "fast", "game", G.emptyGame())).toBe(true);
    expect((await readGame()).status).toBe("lobby");
  });

  it("many concurrent writers all land", async () => {
    await Promise.all(Array.from({ length: 20 }, (_, i) => mutate((g) => G.addStaffToken(g, "checker", `t${i}`))));
    const g = await readGame();
    expect(g.checkerTokens).toHaveLength(20);
    expect(g.version).toBe(20);
  });
});
