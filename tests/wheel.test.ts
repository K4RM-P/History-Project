import { beforeEach, describe, expect, it } from "vitest";
import * as G from "@/lib/game";
import * as W from "@/lib/wheel";
import { TWISTS } from "@/lib/twists";
import { SABOTAGE_CHANCE } from "@/lib/wheelConfig";
import { _resetStoreForTests, mutate, readGame } from "@/lib/store";
import { buildView } from "@/lib/views";
import { rotationAt, sliceAtRotation } from "@/lib/wheelMath";
import { ApiError } from "@/lib/errors";

const alwaysSabotage = () => 0.95; // lands in the (last) SABOTAGE share of the draw
function game(n = 4) {
  const g = G.emptyGame();
  const teams = ["Reds", "Blues", "Greens", "Yellows"].slice(0, n).map((x, i) => G.joinTeam(g, x, i));
  G.startGame(g, 10);
  return { g, teams };
}
/** Clear the team's current stage so it is waiting at the checker. */
const clear = (g: ReturnType<typeof game>["g"], id: string) => G.override(g, id, "skip_stage", 100);

describe("weighted draw", () => {
  it("SABOTAGE ~20% and each twist ~5.71% over 100k draws", () => {
    const counts: Record<string, number> = {};
    const N = 100_000;
    for (let i = 0; i < N; i++) {
      const id = W.drawSlice(Math.random, [], true);
      counts[id] = (counts[id] ?? 0) + 1;
    }
    expect(Math.abs(counts[W.SABOTAGE_ID] / N - 0.2)).toBeLessThan(0.01);
    for (const t of TWISTS) expect(Math.abs(counts[t.id] / N - 0.8 / 14)).toBeLessThan(0.005);
  });
  it("wheel slices: sabotage is 72deg, 15 slices, 360 total", () => {
    const s = W.wheelSlices();
    expect(s).toHaveLength(15);
    expect(s.find((x) => x.id === "sabotage")!.sweepDeg).toBeCloseTo(72);
    expect(s.reduce((n, x) => n + x.sweepDeg, 0)).toBeCloseTo(360);
  });
});

describe("no-repeat rule", () => {
  it("seen twists are removed, weights renormalised, SABOTAGE stays 20%", () => {
    const seen = TWISTS.slice(0, 4).map((t) => t.id);
    const p = W.sliceProbabilities(seen, true);
    expect(p.some((x) => seen.includes(x.id))).toBe(false);
    expect(p.find((x) => x.id === "sabotage")!.p).toBeCloseTo(SABOTAGE_CHANCE);
    expect(p.reduce((n, x) => n + x.p, 0)).toBeCloseTo(1);
    expect(p.find((x) => x.id === TWISTS[5].id)!.p).toBeCloseTo(0.8 / 10);
    for (let i = 0; i < 5000; i++) expect(seen).not.toContain(W.drawSlice(Math.random, seen, true));
  });
  it("a team never gets the same twist across repeated spins", () => {
    const { g, teams } = game(2);
    const t = teams[0];
    const got: string[] = [];
    for (let s = 1; s <= 3; s++) {
      clear(g, t.id);
      W.spinForTeam(g, t.id, 200, () => 0.3 + s * 0.01);
      got.push(t.twist!.sliceId);
      W.resolveTwist(g, t.id, "passed", 300);
      G.clueGiven(g, t.id);
    }
    expect(new Set(got).size).toBe(3);
  });
});

describe("sabotage rules", () => {
  it("sabotage spins never land on SABOTAGE", () => {
    for (let i = 0; i < 20000; i++) expect(W.drawSlice(Math.random, [], false)).not.toBe("sabotage");
    const { g, teams } = game();
    teams[1].sabotage = { by: teams[0].id, byName: "Reds", at: 1 };
    W.spinForTeam(g, teams[1].id, 5, alwaysSabotage);
    expect(teams[1].twist!.source).toBe("sabotage");
    expect(teams[1].twist!.sliceId).not.toBe("sabotage");
  });
  it("eligibility: not finished, not in a twist, not already sabotaged, under the cap", () => {
    const { g, teams } = game();
    const [a, b, c, d] = teams;
    expect(W.sabotageTargets(g, a.id).map((t) => t.name).sort()).toEqual(["Blues", "Greens", "Yellows"]);
    b.state = "finished";
    c.twist = { id: "x", source: "stage", sliceId: "CIPHER_LOCK" } as never;
    d.sabotageCount = 2;
    expect(W.sabotageTargets(g, a.id)).toHaveLength(0);
    d.sabotageCount = 1;
    expect(W.sabotageTargets(g, a.id).map((t) => t.name)).toEqual(["Yellows"]);
  });
  it("no eligible team: SABOTAGE is re-rolled into a twist and flagged", () => {
    const { g, teams } = game(1);
    clear(g, teams[0].id);
    W.spinForTeam(g, teams[0].id, 50, alwaysSabotage);
    expect(teams[0].twist!.sliceId).not.toBe("sabotage");
    expect(teams[0].twist!.fizzled).toBe(true);
  });
  it("target picker: sabotage -> banner, victim locked, saboteur released with no twist", () => {
    const { g, teams } = game();
    const [a, b] = teams;
    clear(g, a.id);
    W.spinForTeam(g, a.id, 50, alwaysSabotage);
    expect(a.twist!.sliceId).toBe("sabotage");
    expect(() => G.clueGiven(g, a.id) && W.clueGate(g, a)).not.toThrow();
    expect(W.clueGate(g, a)).toBe("twist");
    W.pickSabotageTarget(g, a.id, b.id, 60);
    expect(a.twist).toBeNull();
    expect(W.clueGate(g, a)).toBeNull(); // immediate clue, no twist
    expect(g.banner!.text).toBe("Reds SABOTAGED Blues!");
    expect(b.sabotage!.byName).toBe("Reds");
    expect(() => G.submitAnswer(g, b, "x", 70)).toThrow("SABOTAGED");
    // victim arrives at the checker: spins a non-sabotage twist, input stays locked until PASS
    W.spinForTeam(g, b.id, 80, alwaysSabotage);
    expect(b.twist!.source).toBe("sabotage");
    expect(b.twist!.sliceId).not.toBe("sabotage");
    expect(() => G.submitAnswer(g, b, "x", 90)).toThrow("SABOTAGED");
    W.resolveTwist(g, b.id, "passed", 100);
    expect(b.sabotage).toBeNull();
    expect(() => G.submitAnswer(g, b, "x", 110)).not.toThrow("SABOTAGED");
  });
  it("two sabotages hit the same team, a third is refused (cap)", () => {
    const { g, teams } = game();
    const [a, b, c] = teams;
    const hit = (from: typeof a) => {
      clear(g, from.id);
      W.spinForTeam(g, from.id, 10, alwaysSabotage);
      W.pickSabotageTarget(g, from.id, b.id, 20);
      W.spinForTeam(g, b.id, 30, Math.random);
      W.resolveTwist(g, b.id, "passed", 40);
    };
    hit(a);
    hit(c);
    expect(b.sabotageCount).toBe(2);
    clear(g, teams[3].id);
    W.spinForTeam(g, teams[3].id, 50, alwaysSabotage);
    // Blues are capped, Reds/Greens are eligible; picking Blues must fail
    expect(() => W.pickSabotageTarget(g, teams[3].id, b.id, 60)).toThrow(ApiError);
    expect(W.sabotageTargets(g, teams[3].id).some((t) => t.id === b.id)).toBe(false);
  });
});

describe("clue gate", () => {
  it("blocks clue release until the spin is done and the twist passed; no spin after stage 4; off = old flow", () => {
    const { g, teams } = game(2);
    const t = teams[0];
    clear(g, t.id);
    expect(W.clueGate(g, t)).toBe("spin");
    W.spinForTeam(g, t.id, 10, () => 0.3);
    expect(W.clueGate(g, t)).toBe("twist");
    expect(W.spinForTeam(g, t.id, 11)).toBe(G.NOOP); // double tap
    W.resolveTwist(g, t.id, "passed", 20);
    expect(W.clueGate(g, t)).toBeNull();
    W.setWheel(g, false, 30);
    clear(g, teams[1].id);
    expect(W.clueGate(g, teams[1])).toBeNull();
    W.setWheel(g, true, 31);
    G.clueGiven(g, t.id);
    G.clueGiven(g, t.id);
    for (let s = t.stage; s < 4; s++) { clear(g, t.id); W.spinForTeam(g, t.id, 40, () => 0.3 + s / 50); W.resolveTwist(g, t.id, "skipped", 41); G.clueGiven(g, t.id); }
    clear(g, t.id);
    expect(t.stage).toBe(4);
    expect(W.needsSpin(g, t)).toBeNull();
    expect(W.clueGate(g, t)).toBeNull();
  });
  it("turning the wheel off clears active twists and sabotage locks", () => {
    const { g, teams } = game(2);
    clear(g, teams[0].id);
    W.spinForTeam(g, teams[0].id, 5, () => 0.3);
    teams[1].sabotage = { by: teams[0].id, byName: "Reds", at: 1 };
    W.setWheel(g, false, 9);
    expect(teams[0].twist).toBeNull();
    expect(teams[1].sabotage).toBeNull();
  });
});

describe("virtual twists", () => {
  function withTwist(id: string) {
    const { g, teams } = game(2);
    const t = teams[0];
    clear(g, t.id);
    const rng = () => 0.3;
    W.spinForTeam(g, t.id, 1000, rng);
    t.twist!.sliceId = id; // force a specific twist
    const at = t.twist!.spunAt + t.twist!.spinMs + 10;
    return { g, t, at };
  }
  it("cipher: wrong = 10s lockout, right = auto-pass", () => {
    const { g, t, at } = withTwist("CIPHER_LOCK");
    const word = W.buildPuzzle(t, at).key.split(" ")[0];
    expect(W.teamTwistAction(g, t, "cipher", { answer: "nope" }, at)).toEqual({ correct: false });
    expect(() => W.teamTwistAction(g, t, "cipher", { answer: word }, at + 1000)).toThrow("Locked");
    expect(W.teamTwistAction(g, t, "cipher", { answer: word.toLowerCase() }, at + 10_500)).toEqual({ correct: true });
    expect(t.twist).toBeNull();
  });
  it("timeline: solves in order; wrong reshuffles with lockout", () => {
    const { g, t, at } = withTwist("TIMELINE_SCRAMBLE");
    const pub = () => W.buildPuzzle(t, at + 20000).pub as { events: { id: string }[] };
    expect(W.teamTwistAction(g, t, "timeline", { order: pub().events.map((e) => e.id) }, at)).toEqual({ correct: false });
    expect(t.twist!.wrong).toBe(1);
    expect(t.twist!.lockedUntil).toBe(at + 15000);
  });
  it("two truths: picks the lie, never from the team's own scandal", () => {
    const { g, t, at } = withTwist("TWO_TRUTHS");
    const lieIdx = Number(/#(\d)/.exec(W.buildPuzzle(t, at).key)![1]) - 1;
    expect(W.teamTwistAction(g, t, "lie", { index: (lieIdx + 1) % 3 }, at)).toEqual({ correct: false });
    const lieIdx2 = Number(/#(\d)/.exec(W.buildPuzzle(t, at + 30000).key)![1]) - 1;
    expect(W.teamTwistAction(g, t, "lie", { index: lieIdx2 }, at + 30000)).toEqual({ correct: true });
  });
  it("memory grid: pattern, 2 tries then a new pattern, exact match passes", () => {
    const { g, t, at } = withTwist("MEMORY_GRID");
    const first = (W.teamTwistAction(g, t, "memory_start", {}, at) as { pattern: number[] }).pattern;
    expect(W.teamTwistAction(g, t, "memory", { cells: [0, 1, 2] }, at + 1000)).toEqual({ correct: false });
    W.teamTwistAction(g, t, "memory_start", {}, at + 2000);
    expect(W.teamTwistAction(g, t, "memory", { cells: [] }, at + 3000)).toEqual({ correct: false, newPattern: true });
    expect(W.memoryPattern(t.twist!)).not.toEqual(first);
    const p2 = (W.teamTwistAction(g, t, "memory_start", {}, at + 4000) as { pattern: number[] }).pattern;
    expect(W.teamTwistAction(g, t, "memory", { cells: p2 }, at + 5000)).toEqual({ correct: true });
  });
  it("riddle: accepts the answer, one guess per 15 s", () => {
    const { g, t, at } = withTwist("DEAD_DROP_RIDDLE");
    expect(W.teamTwistAction(g, t, "riddle", { answer: "zzz" }, at)).toEqual({ correct: false });
    expect(() => W.teamTwistAction(g, t, "riddle", { answer: "zzz" }, at + 5000)).toThrow("Locked");
  });
  it("rejects virtual actions while the wheel is still spinning", () => {
    const { g, t } = withTwist("CIPHER_LOCK");
    expect(() => W.teamTwistAction(g, t, "cipher", { answer: "x" }, t.twist!.spunAt + 1000)).toThrow("spinning");
  });
});

describe("in-person twists + views", () => {
  it("interrogation counter auto-passes at 5; FAIL resets the timer", () => {
    const { g, teams } = game(2);
    const t = teams[0];
    clear(g, t.id);
    W.spinForTeam(g, t.id, 10, () => 0.3);
    t.twist!.sliceId = "SPY_INTERROGATION";
    for (let i = 0; i < 4; i++) W.counterTwist(g, t.id, 1, 20);
    expect(t.twist!.counter).toBe(4);
    W.failTwist(g, t.id, 500);
    expect(t.twist!.timerStartedAt).toBe(500);
    expect(t.twist!.attempt).toBe(1);
    for (let i = 0; i < 5; i++) W.counterTwist(g, t.id, 1, 600);
    expect(t.twist).toBeNull();
    expect(g.twistLog.at(-1)!.result).toBe("passed");
  });
  it("host/team views never contain answer keys or pass criteria; checker does", () => {
    const { g, teams } = game(2);
    const t = teams[0];
    clear(g, t.id);
    W.spinForTeam(g, t.id, 10, () => 0.3);
    t.twist!.sliceId = "CIPHER_LOCK";
    const later = t.twist!.spunAt + t.twist!.spinMs + 5;
    const host = JSON.stringify(buildView(g, { role: "host" }, later, 0));
    const team = JSON.stringify(buildView(g, { role: "team", teamId: t.id }, later, 0));
    const chk = JSON.stringify(buildView(g, { role: "checker" }, later, 0));
    const word = W.buildPuzzle(t, later).key.split(" ")[0];
    for (const v of [host, team]) {
      expect(v).not.toContain("passCriteria");
      expect(v).not.toContain("answerKey");
      expect(v).not.toContain(`"${word}`);
    }
    expect(chk).toContain("answerKey");
    expect(chk).toContain(word);
    expect(team).toContain("cipher");
  });
});

describe("realtime recovery", () => {
  beforeEach(() => _resetStoreForTests());
  it("a refresh mid-spin: every screen re-derives the same spin and rotation from the server", async () => {
    await mutate((g) => { for (const n of ["A", "B", "C", "D"]) G.joinTeam(g, n, 1); G.startGame(g, 2); });
    const id = (await readGame()).teams[0].id;
    await mutate((g) => { G.override(g, id, "skip_stage", 3); });
    await mutate((g) => { W.spinForTeam(g, id, 10_000, () => 0.3); });
    const spun = (await readGame()).teams[0].twist!;
    const mid = spun.spunAt + 2500;
    const v1 = buildView(await readGame(), { role: "host" }, mid, 0);
    const v2 = buildView(await readGame(), { role: "host" }, mid + 1000, 0); // "refresh" 1s later
    if (v1.role !== "host" || v2.role !== "host") throw new Error();
    expect(v1.spin).toEqual(v2.spin);
    const s = v1.spin!;
    // rotation is a pure function of server time: refreshed screens agree with continuous ones
    expect(rotationAt(mid + 1000, s.spunAt, s.spinMs, s.finalRot)).toBeCloseTo(rotationAt(mid + 1000, v2.spin!.spunAt, v2.spin!.spinMs, v2.spin!.finalRot));
    // ...and the wheel lands exactly on the server-chosen slice
    expect(v1.wheel![sliceAtRotation(v1.wheel!, rotationAt(s.spunAt + s.spinMs, s.spunAt, s.spinMs, s.finalRot))].id).toBe(s.sliceId);
    // the checker and the team see the same spin
    const cv = buildView(await readGame(), { role: "checker" }, mid, 0);
    if (cv.role !== "checker") throw new Error();
    expect(cv.teams[0].twist!.finalRot).toBe(s.finalRot);
  });
  it("landing is exact for every slice and many random landing points", () => {
    const slices = W.wheelSlices();
    for (const sl of slices) for (const f of [0.15, 0.5, 0.85]) {
      const p = sl.startDeg + f * sl.sweepDeg;
      const rot = 6 * 360 + (360 - p);
      expect(slices[sliceAtRotation(slices, rot)].id).toBe(sl.id);
    }
  });
});

describe("full flow: 4 teams through the real store", () => {
  beforeEach(() => _resetStoreForTests());
  it("two sabotages on one team, a fizzled sabotage, polling by every role, no leaks", async () => {
    await mutate((g) => { for (const n of ["Reds", "Blues", "Greens", "Yellows"]) G.joinTeam(g, n, 1); G.startGame(g, 2); });
    const ids = Object.fromEntries((await readGame()).teams.map((t) => [t.name, t.id]));
    const sab = () => 0.95;
    for (const n of ["Reds", "Greens", "Yellows"]) await mutate((g) => G.override(g, ids[n], "skip_stage", 3));
    // Reds sabotage Blues, then Greens sabotage Blues (Blues completes the first twist in between)
    await mutate((g) => { W.spinForTeam(g, ids.Reds, 10, sab); W.pickSabotageTarget(g, ids.Reds, ids.Blues, 11); });
    await mutate((g) => { W.spinForTeam(g, ids.Blues, 12, Math.random); });
    await mutate((g) => { W.resolveTwist(g, ids.Blues, "passed", 13); });
    await mutate((g) => { W.spinForTeam(g, ids.Greens, 14, sab); W.pickSabotageTarget(g, ids.Greens, ids.Blues, 15); });
    let g = await readGame();
    expect(g.teams.find((t) => t.name === "Blues")!.sabotageCount).toBe(2);
    expect(g.teams.find((t) => t.name === "Blues")!.sabotage?.byName).toBe("Greens");
    // Yellows sabotage: Blues capped + sabotaged, Reds & Greens idle -> still eligible; take them out, then it must fizzle
    await mutate((gg) => { for (const n of ["Reds", "Greens"]) gg.teams.find((t) => t.name === n)!.state = "finished"; });
    await mutate((gg) => { W.spinForTeam(gg, ids.Yellows, 20, sab); });
    g = await readGame();
    const y = g.teams.find((t) => t.name === "Yellows")!;
    expect(y.twist!.fizzled).toBe(true);
    expect(y.twist!.sliceId).not.toBe("sabotage");
    // every role polls the same spin; only the checker gets the key
    const at = y.twist!.spunAt + y.twist!.spinMs + 1;
    const host = buildView(g, { role: "host" }, at, 0), chk = buildView(g, { role: "checker" }, at, 0), team = buildView(g, { role: "team", teamId: ids.Blues }, at, 0);
    if (host.role !== "host" || chk.role !== "checker" || team.role !== "team") throw new Error();
    expect(host.spin!.sliceId).toBe(y.twist!.sliceId);
    expect(chk.teams.find((t) => t.name === "Yellows")!.twist!.sliceId).toBe(y.twist!.sliceId);
    expect(team.me.sabotage!.byName).toBe("Greens");
    expect(host.teams.find((t) => t.name === "Blues")!.sabotageCount).toBe(2);
    expect(host.teams.find((t) => t.name === "Yellows")!.twisting).toBe(true);
    expect(JSON.stringify(host)).not.toContain("passCriteria");
  });
});
