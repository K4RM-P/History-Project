import "server-only";
import { scandalFor, caseTitle, COMBINATION, getClue, STAGES } from "./content";
import { checkerSpin, clueGate, hostSpin, needsSpin, teamTwistView, wheelSlices } from "./wheel";
import { TWIST_BY_ID } from "./twists";
import type { CheckerView, Game, HostView, StateView, Team, TeamView } from "./types";

export type Principal =
  | { role: "host" }
  | { role: "checker" }
  | { role: "team"; teamId: string };

export function resolvePrincipal(g: Game, token: string | null): Principal | null {
  if (!token) return null;
  if (g.hostTokens.includes(token)) return { role: "host" };
  if (g.checkerTokens.includes(token)) return { role: "checker" };
  const t = g.teams.find((x) => x.token === token);
  return t ? { role: "team", teamId: t.id } : null;
}

function winnerOf(g: Game) {
  const w = g.teams.find((t) => t.id === g.winnerTeamId);
  return w ? { teamId: w.id, name: w.name } : null;
}

export function teamView(g: Game, t: Team, now: number): TeamView {
  const clue = getClue(t.stage, t.slot);
  return {
    role: "team",
    version: g.version,
    now,
    status: g.status,
    testMode: g.testMode,
    me: {
      name: t.name,
      slot: t.slot,
      stage: t.stage,
      caseTitle: caseTitle(t.stage, t.slot),
      state: t.state,
      lockedUntil: t.lockedUntil,
      digits: t.digits,
      spot: t.state === "searching" ? clue.spot : null,
      twist: teamTwistView(g, t, now),
      sabotage: g.wheelEnabled && t.sabotage ? { byName: t.sabotage.byName, at: t.sabotage.at } : null,
    },
    winnerName: g.status === "ended" ? (winnerOf(g)?.name ?? null) : null,
  };
}

export function hostView(g: Game, now: number, checkerSeen: number): HostView {
  return {
    role: "host",
    version: g.version,
    now,
    status: g.status,
    testMode: g.testMode,
    teams: g.teams.map((t) => ({
      id: t.id, name: t.name, slot: t.slot, finished: t.state === "finished",
      twisting: g.wheelEnabled && !!t.twist, sabotaged: g.wheelEnabled && !!t.sabotage, sabotageCount: t.sabotageCount,
    })),
    wheelEnabled: g.wheelEnabled,
    wheel: g.wheelEnabled ? wheelSlices() : null,
    spin: hostSpin(g),
    banner: g.wheelEnabled ? g.banner : null,
    twistLog: g.twistLog.slice(-40),
    activeTwists: g.wheelEnabled
      ? g.teams.filter((t) => t.twist).map((t) => ({ teamId: t.id, teamName: t.name, twistName: t.twist!.sliceId === "sabotage" ? "SABOTAGE!" : TWIST_BY_ID[t.twist!.sliceId]?.name ?? "" }))
      : [],
    checkerConnected: now - checkerSeen < 15000, // hidden tabs poll every 5 s
    events: g.events.slice(-20),
    winner: winnerOf(g),
    finale:
      g.status === "ended"
        ? { combination: COMBINATION, cases: STAGES.map((x) => { const slot = g.teams.find((t) => t.id === g.winnerTeamId)?.slot ?? "A"; const sc = STAGES[scandalFor(slot, x.stage) - 1]; return { stage: x.stage, title: sc.title, tagline: sc.tagline, digit: x.digit }; }) }
        : null,
  };
}

export function checkerView(g: Game, now: number): CheckerView {
  const byId = (id: string) => g.teams.find((t) => t.id === id)!;
  return {
    role: "checker",
    version: g.version,
    now,
    status: g.status,
    testMode: g.testMode,
    teams: g.teams.map((t) => ({
      id: t.id, name: t.name, slot: t.slot, stage: t.stage, state: t.state, digits: t.digits, lockedUntil: t.lockedUntil,
      twist: g.wheelEnabled ? checkerSpin(g, t, now) : null,
      sabotagedBy: g.wheelEnabled && t.sabotage ? t.sabotage.byName : null,
      sabotageCount: t.sabotageCount,
      needsSpin: needsSpin(g, t),
    })),
    wheelEnabled: g.wheelEnabled,
    wheel: g.wheelEnabled ? wheelSlices() : null,
    reviews: g.reviews
      .filter((r) => g.teams.some((t) => t.id === r.teamId))
      .map((r) => {
        const t = byId(r.teamId);
        return {
          id: r.id, teamId: t.id, teamName: t.name, slot: t.slot, stage: r.stage,
          submitted: r.submitted, correct: getClue(r.stage, t.slot).answers[0], createdAt: r.createdAt,
        };
      }),
    clues: g.clueQueue
      .filter((c) => g.teams.some((t) => t.id === c.teamId))
      .map((c) => {
        const t = byId(c.teamId);
        return { teamId: t.id, teamName: t.name, slot: t.slot, nextStage: c.nextStage, since: c.since, gate: clueGate(g, t) };
      }),
    winner: winnerOf(g),
    events: g.events.slice(-20),
  };
}

export function buildView(g: Game, p: Principal, now: number, checkerSeen: number): StateView {
  if (p.role === "host") return hostView(g, now, checkerSeen);
  if (p.role === "checker") return checkerView(g, now);
  return teamView(g, g.teams.find((t) => t.id === p.teamId)!, now);
}
