// Client-safe types and constants. Contains NO game content.
export type Slot = "A" | "B" | "C" | "D";
export type GameStatus = "lobby" | "running" | "paused" | "ended";
export type TeamState = "answering" | "reviewing" | "searching" | "waiting_clue" | "finished";

export interface Team {
  id: string;
  token: string;
  name: string;
  slot: Slot;
  stage: 1 | 2 | 3 | 4;
  state: TeamState;
  lockedUntil: number | null;
  digits: number[];
  joinedAt: number;
  /** Random key from the joining device, so a retried join (lost response) gets the same team back. */
  joinKey?: string;
}
export interface Review {
  id: string;
  teamId: string;
  stage: number;
  submitted: string;
  createdAt: number;
}
export interface GameEvent {
  id: string;
  type: "stage_clear" | "winner" | "team_joined";
  teamId: string;
  at: number;
}
export interface ClueEntry {
  teamId: string;
  nextStage: number;
  since: number;
}
export interface Game {
  version: number;
  status: GameStatus;
  testMode: boolean;
  /** Every signed-in host / checker device (newest last). Signing in adds a token; it never kicks another device. */
  hostTokens: string[];
  checkerTokens: string[];
  teams: Team[];
  reviews: Review[];
  clueQueue: ClueEntry[];
  winnerTeamId: string | null;
  events: GameEvent[];
  startedAt: number | null;
}

export const SLOTS: Slot[] = ["A", "B", "C", "D"];
export const SLOT_META: Record<Slot, { color: string; label: string; hex: string; text: string }> = {
  A: { color: "red", label: "RED", hex: "#dc2626", text: "#ffffff" },
  B: { color: "blue", label: "BLUE", hex: "#2563eb", text: "#ffffff" },
  C: { color: "green", label: "GREEN", hex: "#16a34a", text: "#ffffff" },
  D: { color: "yellow", label: "YELLOW", hex: "#facc15", text: "#1b1b1b" },
};

// ---- Role-filtered views returned by GET /api/state ----
export interface TeamView {
  role: "team";
  version: number;
  now: number;
  status: GameStatus;
  testMode: boolean;
  me: {
    name: string;
    slot: Slot;
    stage: number;
    caseTitle: string;
    state: TeamState;
    lockedUntil: number | null;
    digits: number[];
    spot: string | null;
  };
  winnerName: string | null;
}
export interface HostView {
  role: "host";
  version: number;
  now: number;
  status: GameStatus;
  testMode: boolean;
  teams: { id: string; name: string; slot: Slot; finished: boolean }[];
  checkerConnected: boolean;
  events: GameEvent[];
  winner: { teamId: string; name: string } | null;
  /** Only present once the game has ended (powers the win animation). */
  finale: { combination: string; cases: { stage: number; title: string; tagline: string; digit: number }[] } | null;
}
export interface CheckerView {
  role: "checker";
  version: number;
  now: number;
  status: GameStatus;
  testMode: boolean;
  teams: { id: string; name: string; slot: Slot; stage: number; state: TeamState; digits: number[]; lockedUntil: number | null }[];
  reviews: { id: string; teamId: string; teamName: string; slot: Slot; stage: number; submitted: string; correct: string; createdAt: number }[];
  clues: { teamId: string; teamName: string; slot: Slot; nextStage: number; since: number }[];
  winner: { teamId: string; name: string } | null;
  events: GameEvent[];
}
export type StateView = TeamView | HostView | CheckerView;
