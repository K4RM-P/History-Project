import "server-only";
// Pure game logic. Every function mutates the `Game` draft it is handed (inside mutate()).
import { ApiError } from "./errors";
import { COMBINATION, getClue, stageInfo } from "./content";
import { answerMatches, normalizeCode } from "./normalize";
import { SLOTS, type Game, type GameEvent, type Team } from "./types";

export const LOCKOUT_MS = 3000;
export const NOOP = { __noop: true } as const;

export function newId(): string {
  return crypto.randomUUID().replace(/-/g, "").slice(0, 16);
}
export function newToken(): string {
  return crypto.randomUUID() + crypto.randomUUID();
}

/** Max signed-in devices per staff role; the oldest session is dropped beyond this. */
export const MAX_STAFF_SESSIONS = 25;

export function addStaffToken(g: Game, role: "host" | "checker", token: string) {
  const key = role === "host" ? "hostTokens" : "checkerTokens";
  g[key] = [...g[key].filter((t) => t !== token), token].slice(-MAX_STAFF_SESSIONS);
}

export function emptyGame(): Game {
  return {
    version: 0,
    status: "lobby",
    testMode: false,
    hostTokens: [],
    checkerTokens: [],
    teams: [],
    reviews: [],
    clueQueue: [],
    winnerTeamId: null,
    events: [],
    startedAt: null,
    wheelEnabled: true,
    twistLog: [],
    banner: null,
  };
}

function pushEvent(g: Game, type: GameEvent["type"], teamId: string, now: number) {
  g.events.push({ id: newId(), type, teamId, at: now });
  if (g.events.length > 20) g.events = g.events.slice(-20);
}

export function requireRunning(g: Game) {
  if (g.status === "paused") throw new ApiError(409, "Game is paused");
  if (g.status === "lobby") throw new ApiError(409, "Game has not started yet");
  if (g.status === "ended") throw new ApiError(409, "Game is over");
}

export function findTeam(g: Game, id: string): Team {
  const t = g.teams.find((x) => x.id === id);
  if (!t) throw new ApiError(404, "Team not found");
  return t;
}

export function joinTeam(g: Game, rawName: string, now: number, joinKey?: string): Team {
  const name = (rawName ?? "").toString().trim().replace(/\s+/g, " ");
  if (name.length < 1 || name.length > 20) throw new ApiError(400, "Team name must be 1-20 characters");
  const key = joinKey ? String(joinKey).slice(0, 64) : undefined;
  const retried = key && g.teams.find((t) => t.joinKey === key && t.name.toLowerCase() === name.toLowerCase());
  if (retried) return retried;
  if (g.status !== "lobby" && !g.testMode) throw new ApiError(409, "Game already started");
  if (g.teams.some((t) => t.name.toLowerCase() === name.toLowerCase())) throw new ApiError(409, "Name already taken");
  if (g.teams.length >= 4) throw new ApiError(409, "Lobby full");
  const slot = SLOTS.find((s) => !g.teams.some((t) => t.slot === s));
  if (!slot) throw new ApiError(409, "Lobby full");
  const team: Team = {
    id: newId(),
    token: newToken(),
    name,
    slot,
    stage: 1,
    state: "answering",
    lockedUntil: null,
    digits: [],
    joinedAt: now,
    twist: null,
    sabotage: null,
    sabotageCount: 0,
    twistsSeen: [],
    spunStage: 0,
    ...(key ? { joinKey: key } : {}),
  };
  g.teams.push(team);
  pushEvent(g, "team_joined", team.id, now);
  return team;
}

export function startGame(g: Game, now: number) {
  if (g.status !== "lobby") throw new ApiError(409, "Game already started");
  if (g.teams.length === 0) throw new ApiError(409, "No teams have joined");
  g.status = "running";
  g.startedAt = now;
}
export function pauseGame(g: Game) {
  if (g.status === "paused") return NOOP;
  if (g.status !== "running") throw new ApiError(409, "Game is not running");
  g.status = "paused";
}
export function resumeGame(g: Game) {
  if (g.status === "running") return NOOP;
  if (g.status !== "paused") throw new ApiError(409, "Game is not paused");
  g.status = "running";
}
export function resetGame(g: Game) {
  g.status = "lobby";
  g.teams = [];
  g.reviews = [];
  g.clueQueue = [];
  g.events = [];
  g.winnerTeamId = null;
  g.startedAt = null;
  g.twistLog = [];
  g.banner = null;
}
export function removeTeam(g: Game, teamId: string) {
  if (g.status !== "lobby") throw new ApiError(409, "Teams can only be removed in the lobby");
  const before = g.teams.length;
  g.teams = g.teams.filter((t) => t.id !== teamId);
  if (g.teams.length === before) return NOOP;
}
export function declareWinner(g: Game, teamId: string, now: number) {
  const t = findTeam(g, teamId);
  if (g.status === "lobby") throw new ApiError(409, "Game has not started");
  if (g.winnerTeamId === t.id && g.status === "ended") return NOOP;
  g.winnerTeamId = t.id;
  g.status = "ended";
  pushEvent(g, "winner", t.id, now);
}

/** Award the current stage's digit. Shared by correct code + skip override. */
function clearStage(g: Game, t: Team, now: number) {
  const digit = stageInfo(t.stage).digit;
  t.digits = [...t.digits.slice(0, t.stage - 1), digit];
  t.lockedUntil = null;
  g.reviews = g.reviews.filter((r) => r.teamId !== t.id);
  pushEvent(g, "stage_clear", t.id, now);
  if (t.stage === 4) {
    t.state = "finished";
  } else {
    t.state = "waiting_clue";
    g.clueQueue = g.clueQueue.filter((c) => c.teamId !== t.id);
    g.clueQueue.push({ teamId: t.id, nextStage: t.stage + 1, since: now });
  }
}

export function submitAnswer(g: Game, t: Team, answer: string, now: number): { result: "correct" | "review" } {
  requireRunning(g);
  if (g.wheelEnabled && t.sabotage) throw new ApiError(409, "SABOTAGED! Report to the checker");
  if (t.state !== "answering") throw new ApiError(409, "Not expecting an answer right now");
  if (t.lockedUntil && now < t.lockedUntil) throw new ApiError(429, "Locked out, wait a moment");
  const text = (answer ?? "").toString().slice(0, 200);
  if (!text.trim()) throw new ApiError(400, "Type an answer first");
  const clue = getClue(t.stage, t.slot);
  t.lockedUntil = null;
  if (answerMatches(text, clue.answers)) {
    t.state = "searching";
    return { result: "correct" };
  }
  t.state = "reviewing";
  g.reviews.push({ id: newId(), teamId: t.id, stage: t.stage, submitted: text, createdAt: now });
  return { result: "review" };
}

export function submitCode(g: Game, t: Team, code: string, now: number): { correct: boolean } {
  requireRunning(g);
  if (g.wheelEnabled && t.sabotage) throw new ApiError(409, "SABOTAGED! Report to the checker");
  if (t.state !== "searching") throw new ApiError(409, "Not expecting a code right now");
  const clue = getClue(t.stage, t.slot);
  if (normalizeCode((code ?? "").toString().slice(0, 20)) !== clue.code) return { correct: false };
  clearStage(g, t, now);
  return { correct: true };
}

export function decideReview(g: Game, reviewId: string, decision: string, now: number) {
  if (decision !== "accept" && decision !== "reject") throw new ApiError(400, "Bad decision");
  const r = g.reviews.find((x) => x.id === reviewId);
  if (!r) return NOOP; // already handled
  const t = findTeam(g, r.teamId);
  g.reviews = g.reviews.filter((x) => x.id !== reviewId);
  if (t.state !== "reviewing") return;
  if (decision === "accept") {
    t.state = "searching";
  } else {
    t.state = "answering";
    t.lockedUntil = now + LOCKOUT_MS;
  }
}

export function clueGiven(g: Game, teamId: string) {
  const t = findTeam(g, teamId);
  if (t.state !== "waiting_clue") return NOOP; // already handled
  g.clueQueue = g.clueQueue.filter((c) => c.teamId !== t.id);
  t.stage = (t.stage + 1) as Team["stage"];
  t.state = "answering";
  t.lockedUntil = null;
}

export function override(g: Game, teamId: string, action: string, now: number) {
  const t = findTeam(g, teamId);
  if (g.status === "lobby") throw new ApiError(409, "Game has not started yet");
  if (action === "skip_stage") {
    if (t.state === "waiting_clue" || t.state === "finished") return NOOP;
    clearStage(g, t, now);
  } else if (action === "reset_stage") {
    t.digits = t.digits.slice(0, t.stage - 1);
    t.state = "answering";
    t.lockedUntil = null;
    g.reviews = g.reviews.filter((r) => r.teamId !== t.id);
    g.clueQueue = g.clueQueue.filter((c) => c.teamId !== t.id);
  } else {
    throw new ApiError(400, "Unknown action");
  }
}

/** Virtual lock: a finished team enters the combination at the checker. Correct = that team wins. */
export function unlockVault(g: Game, teamId: string, code: string, now: number): { correct: boolean } {
  requireRunning(g);
  const t = findTeam(g, teamId);
  if (t.state !== "finished") throw new ApiError(409, `${t.name} has not cracked all 4 cases yet`);
  const entered = (code ?? "").toString().replace(/\D/g, "");
  if (entered !== COMBINATION) return { correct: false };
  declareWinner(g, t.id, now);
  return { correct: true };
}
