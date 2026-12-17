import { beforeEach, describe, expect, it } from "vitest";
import { normalize, answerMatches, normalizeCode } from "@/lib/normalize";
import * as G from "@/lib/game";
import { CLUES } from "@/lib/content";
import { _resetStoreForTests, mutate, readGame } from "@/lib/store";
import { buildView } from "@/lib/views";
import { ApiError } from "@/lib/errors";

describe("normalize", () => {
  it("strips accents, case, punctuation, extra spaces", () => {
    expect(normalize("  Front de Libération   du Québec. ")).toBe("front de liberation du quebec");
    expect(normalize("CF-105!")).toBe("cf105");
  });
  it("matches accepted answers", () => {
    expect(answerMatches("Cipher Clerk.", ["cipher clerk"])).toBe(true);
    expect(answerMatches("", ["cipher clerk"])).toBe(false);
    expect(answerMatches("janitor", ["cipher clerk"])).toBe(false);
  });
  it("strips $ and commas so money/number answers match", () => {
    expect(normalize("$20,000")).toBe("20000");
    expect(answerMatches("$20,000", ["20000"])).toBe(true);
    expect(answerMatches("14,000", ["14000"])).toBe(true);
    expect(answerMatches("Over 14,000", ["over 14000"])).toBe(true);
  });
  it("normalizes codes", () => {
    expect(normalizeCode(" qz rt ")).toBe("QZRT");
  });
});

const code = (stage: number, slot: "A" | "B" | "C" | "D") => CLUES.find((c) => c.stage === stage && c.slot === slot)!;

function setup() {
  const g = G.emptyGame();
  const red = G.joinTeam(g, "Reds", 1);
  const blue = G.joinTeam(g, "Blues", 2);
  G.startGame(g, 3);
  return { g, red, blue };
}

describe("game transitions", () => {
  it("assigns slots in order, enforces unique names and max 4", () => {
    const g = G.emptyGame();
    expect(G.joinTeam(g, "a", 1).slot).toBe("A");
    expect(G.joinTeam(g, "b", 1).slot).toBe("B");
    expect(() => G.joinTeam(g, "A", 1)).toThrow("Name already taken");
    G.joinTeam(g, "c", 1);
    G.joinTeam(g, "d", 1);
    expect(() => G.joinTeam(g, "e", 1)).toThrow("Lobby full");
  });
  it("refuses join after start unless test mode", () => {
    const { g } = setup();
    expect(() => G.joinTeam(g, "late", 5)).toThrow("already started");
    g.testMode = true;
    expect(G.joinTeam(g, "late", 5).slot).toBe("C");
  });
  it("correct answer -> searching -> wrong code stays -> right code clears stage", () => {
    const { g, red } = setup();
    expect(G.submitAnswer(g, red, "Cypher clerk", 10).result).toBe("correct");
    expect(red.state).toBe("searching");
    expect(G.submitCode(g, red, "ZZZZ", 11).correct).toBe(false);
    expect(red.state).toBe("searching");
    // another team's code (stage 1 blue) is wrong
    expect(G.submitCode(g, red, code(1, "B").code, 11).correct).toBe(false);
    expect(G.submitCode(g, red, " qzrt", 12).correct).toBe(true);
    expect(red.state).toBe("waiting_clue");
    expect(red.digits).toEqual([7]);
    expect(g.clueQueue).toHaveLength(1);
    expect(g.events.some((e) => e.type === "stage_clear")).toBe(true);
  });
  it("wrong answer -> review -> reject locks 3s -> accept", () => {
    const { g, red } = setup();
    expect(G.submitAnswer(g, red, "janitor", 100).result).toBe("review");
    expect(red.state).toBe("reviewing");
    const rid = g.reviews[0].id;
    G.decideReview(g, rid, "reject", 200);
    expect(red.state).toBe("answering");
    expect(red.lockedUntil).toBe(3200);
    expect(() => G.submitAnswer(g, red, "x", 2000)).toThrow(ApiError);
    G.submitAnswer(g, red, "janitor2", 3300);
    G.decideReview(g, g.reviews[0].id, "accept", 3400);
    expect(red.state).toBe("searching");
    // double tap is a no-op
    expect(G.decideReview(g, g.reviews.length ? g.reviews[0].id : "gone", "accept", 3500)).toBe(G.NOOP);
  });
  it("clue given advances stage; full run finishes with 7395", () => {
    const { g, red } = setup();
    for (let s = 1; s <= 4; s++) {
      const c = code(s, "A");
      G.submitAnswer(g, red, c.answers[0], 10);
      G.submitCode(g, red, c.code, 11);
      if (s < 4) {
        expect(red.state).toBe("waiting_clue");
        G.clueGiven(g, red.id);
        expect(G.clueGiven(g, red.id)).toBe(G.NOOP);
        expect(red.stage).toBe(s + 1);
      }
    }
    expect(red.state).toBe("finished");
    expect(red.digits.join("")).toBe("7395");
  });
  it("paused blocks team actions with 409", () => {
    const { g, red } = setup();
    G.pauseGame(g);
    try {
      G.submitAnswer(g, red, "x", 1);
      throw new Error("should throw");
    } catch (e) {
      expect((e as ApiError).status).toBe(409);
    }
  });
  it("skip and reset stage overrides", () => {
    const { g, red } = setup();
    G.override(g, red.id, "skip_stage", 10);
    expect(red.state).toBe("waiting_clue");
    expect(red.digits).toEqual([7]);
    G.override(g, red.id, "reset_stage", 11);
    expect(red.state).toBe("answering");
    expect(red.digits).toEqual([]);
    expect(g.clueQueue).toHaveLength(0);
  });
  it("reset clears teams but keeps host/checker tokens", () => {
    const { g } = setup();
    G.addStaffToken(g, "host", "h");
    G.addStaffToken(g, "checker", "c");
    G.resetGame(g);
    expect(g.teams).toHaveLength(0);
    expect(g.hostTokens).toEqual(["h"]);
    expect(g.checkerTokens).toEqual(["c"]);
    expect(g.status).toBe("lobby");
  });
});

describe("store + views", () => {
  beforeEach(() => _resetStoreForTests());
  it("mutate serializes concurrent writers", async () => {
    await Promise.all(["a", "b", "c", "d"].map((n) => mutate((g) => G.joinTeam(g, n, Date.now()))));
    const g = await readGame();
    expect(g.teams).toHaveLength(4);
    expect(new Set(g.teams.map((t) => t.slot)).size).toBe(4);
    expect(g.version).toBe(4);
  });
  it("team view never leaks answers/codes/spot early; host view hides progress", () => {
    const { g, red } = setup();
    const tv = JSON.stringify(buildView(g, { role: "team", teamId: red.id }, 1, 0));
    expect(tv).not.toContain("QZRT");
    expect(tv).not.toContain("cabinet");
    expect(tv).not.toContain("cipher");
    G.submitAnswer(g, red, "cipher clerk", 5);
    const tv2 = buildView(g, { role: "team", teamId: red.id }, 6, 0);
    expect(tv2.role === "team" && tv2.me.spot).toBe("Behind the cabinet lock");
    expect(JSON.stringify(tv2)).not.toContain("QZRT");
    const hv = JSON.stringify(buildView(g, { role: "host" }, 1, 0));
    expect(hv).not.toMatch(/stage|digits|QZRT/);
  });
});

describe("updated content", () => {
  it("new questions accept their answers with $/commas, checker sees first answer", () => {
    const c = (st: number, sl: string) => CLUES.find((x) => x.stage === st && x.slot === sl)!;
    expect(answerMatches("$20,000", c(3, "A").answers)).toBe(true);
    expect(answerMatches("14,000", c(2, "A").answers)).toBe(true);
    expect(c(2, "A").answers[0]).toBe("14000");
    expect(c(3, "A").code).toBe("TZGK");
    expect(c(4, "D").answers).toEqual(["435"]);
  });
});

describe("virtual vault unlock", () => {
  function finished() {
    const { g, red, blue } = setup();
    for (let s = 1; s <= 4; s++) {
      G.override(g, red.id, "skip_stage", 10);
      if (s < 4) G.clueGiven(g, red.id);
    }
    return { g, red, blue };
  }
  it("refuses a team that has not finished", () => {
    const { g, blue } = setup();
    expect(() => G.unlockVault(g, blue.id, "7395", 1)).toThrow("has not cracked");
  });
  it("wrong combination changes nothing; right one declares the winner", () => {
    const { g, red } = finished();
    expect(red.state).toBe("finished");
    expect(G.unlockVault(g, red.id, "1111", 20).correct).toBe(false);
    expect(g.status).toBe("running");
    expect(G.unlockVault(g, red.id, "7 3-9 5", 21).correct).toBe(true);
    expect(g.status).toBe("ended");
    expect(g.winnerTeamId).toBe(red.id);
    expect(g.events.some((e) => e.type === "winner")).toBe(true);
  });
  it("is blocked while paused and after the game ended", () => {
    const { g, red } = finished();
    G.pauseGame(g);
    expect(() => G.unlockVault(g, red.id, "7395", 1)).toThrow("paused");
    G.resumeGame(g);
    G.unlockVault(g, red.id, "7395", 2);
    expect(() => G.unlockVault(g, red.id, "7395", 3)).toThrow("over");
  });
  it("host view exposes the finale data only after the game ends", () => {
    const { g, red } = finished();
    expect(JSON.stringify(buildView(g, { role: "host" }, 1, 0))).not.toContain("7395");
    G.unlockVault(g, red.id, "7395", 5);
    const hv = buildView(g, { role: "host" }, 6, 0);
    expect(hv.role === "host" && hv.finale?.combination).toBe("7395");
  });
});

describe("scandal rotation", () => {
  it("each team works a different scandal per stage, keeping its own question letter", async () => {
    const { scandalFor, getClue, caseTitle } = await import("@/lib/content");
    const want: Record<string, number[]> = { A: [1, 2, 3, 4], B: [2, 3, 4, 1], C: [3, 4, 1, 2], D: [4, 1, 2, 3] };
    for (const slot of ["A", "B", "C", "D"] as const) {
      expect([1, 2, 3, 4].map((s) => scandalFor(slot, s))).toEqual(want[slot]);
      for (const s of [1, 2, 3, 4]) expect(getClue(s, slot).slot).toBe(slot);
    }
    for (const s of [1, 2, 3, 4]) expect(new Set(["A", "B", "C", "D"].map((sl) => scandalFor(sl as "A", s))).size).toBe(4); // never two teams on one scandal
    expect(caseTitle(1, "B")).toContain("Avro");
    expect(getClue(1, "D").code).toBe("PJWF"); // Team 4 stage 1 = October Crisis D
  });
  it("teams finish with 7395 regardless of rotation; answers/codes follow the rotated clue", () => {
    const g = G.emptyGame();
    const teams = ["a", "b", "c", "d"].map((n) => G.joinTeam(g, n, 1));
    G.startGame(g, 2);
    const t = teams[2]; // Team 3 = C
    for (let s = 1; s <= 4; s++) {
      const c = getClueFor(s, "C");
      expect(G.submitAnswer(g, t, c.answers[0], 10).result).toBe("correct");
      expect(G.submitCode(g, t, c.code, 11).correct).toBe(true);
      if (s < 4) G.clueGiven(g, t.id);
    }
    expect(t.digits.join("")).toBe("7395");
  });
});
import { getClue as getClueFor } from "@/lib/content";
