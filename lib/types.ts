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
  // --- wheel of fortune ---
  twist: TeamTwist | null; // the spin/twist this team is currently in
  sabotage: { by: string; byName: string; at: number } | null; // owes a sabotage twist, input locked
  sabotageCount: number;
  twistsSeen: string[]; // twist ids already drawn (no repeats)
  spunStage: number; // highest stage whose post-stage spin is done
  /** Random key from the joining device, so a retried join (lost response) gets the same team back. */
  joinKey?: string;
}
export interface TeamTwist {
  id: string;
  source: "stage" | "sabotage"; // normal post-stage spin, or a spin owed because of sabotage
  sliceId: string; // "sabotage" or a twist id
  fizzled: boolean; // SABOTAGE came up but nobody was eligible, so the server re-rolled
  spunAt: number; // server ms when the wheel animation starts (all screens derive rotation from this)
  spinMs: number;
  turns: number;
  landFrac: number; // where inside the slice the pointer stops (0..1)
  timerStartedAt: number; // countdown start (resultAt, or the last FAIL/retry)
  attempt: number; // bumped on every FAIL / retry (changes puzzle + variants)
  seed: number;
  wrong: number;
  counter: number;
  lockedUntil: number | null;
  patternIdx: number;
  memTries: number;
  memShownAt: number | null;
}
export interface TwistLogEntry {
  id: string;
  teamId: string;
  teamName: string;
  twistName: string;
  startedAt: number;
  endedAt: number;
  result: "passed" | "skipped" | "forced" | "sabotage" | "wheel_off";
}
export interface Banner {
  id: string;
  text: string;
  at: number;
  fromId: string;
  toId: string;
  ms: number; // how long the host shows it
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
  wheelEnabled: boolean;
  twistLog: TwistLogEntry[];
  banner: Banner | null;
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
    twist: TeamTwistView | null;
    sabotage: { byName: string; at: number } | null;
  };
  winnerName: string | null;
}
export interface HostView {
  role: "host";
  version: number;
  now: number;
  status: GameStatus;
  testMode: boolean;
  teams: { id: string; name: string; slot: Slot; finished: boolean; twisting: boolean; sabotaged: boolean; sabotageCount: number }[];
  wheelEnabled: boolean;
  wheel: WheelSlice[] | null;
  spin: SpinView | null; // the most recent unresolved spin: drives the projector overlay
  banner: Banner | null;
  twistLog: TwistLogEntry[];
  activeTwists: { teamId: string; teamName: string; twistName: string }[];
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
  teams: { id: string; name: string; slot: Slot; stage: number; state: TeamState; digits: number[]; lockedUntil: number | null; twist: CheckerSpinView | null; sabotagedBy: string | null; sabotageCount: number; needsSpin: "stage" | "sabotage" | null }[];
  wheelEnabled: boolean;
  wheel: WheelSlice[] | null;
  reviews: { id: string; teamId: string; teamName: string; slot: Slot; stage: number; submitted: string; correct: string; createdAt: number }[];
  clues: { teamId: string; teamName: string; slot: Slot; nextStage: number; since: number; gate: "spin" | "twist" | "sabotage" | null }[];
  winner: { teamId: string; name: string } | null;
  events: GameEvent[];
}
export type StateView = TeamView | HostView | CheckerView;

// ---- Wheel of Fortune views ----
export interface WheelSlice {
  id: string; // "sabotage" or twist id
  label: string;
  emoji: string;
  startDeg: number; // clockwise from the top
  sweepDeg: number;
  color: string;
  textColor: string;
}
export interface SpinView {
  teamId: string;
  teamName: string;
  slot: Slot;
  source: "stage" | "sabotage";
  sliceId: string;
  label: string;
  emoji: string;
  isSabotage: boolean;
  fizzled: boolean;
  kind: "virtual" | "in_person" | "sabotage";
  spunAt: number;
  spinMs: number;
  resultAt: number;
  finalRot: number; // degrees the wheel ends rotated (clockwise); identical on every screen
  timerStartedAt: number;
  timeLimitSec: number | null;
  attempt: number;
  lockedUntil: number | null;
  instructions: string;
}
export interface CheckerSpinView extends SpinView {
  passCriteria: string;
  answerKey: string;
  counter: number;
  secret: string | null; // e.g. the sketch object, checker device only
  targets: { id: string; name: string; slot: Slot }[]; // sabotage victims
}
export type Puzzle =
  | { type: "cipher"; cipher: string; hint: string }
  | { type: "riddle"; q: string; round: number; roundEndsAt: number }
  | { type: "timeline"; events: { id: string; label: string }[] }
  | { type: "lies"; statements: string[] }
  | { type: "memory"; triesLeft: number; shownRecently: boolean };
export interface TeamTwistView {
  revealed: boolean; // false while the wheel is still spinning on the projector
  spunAt: number;
  resultAt: number;
  label: string;
  emoji: string;
  kind: "virtual" | "in_person" | "sabotage";
  isSabotage: boolean;
  fizzled: boolean;
  instructions: string;
  timerStartedAt: number;
  timeLimitSec: number | null;
  lockedUntil: number | null;
  attempt: number;
  puzzle: Puzzle | null;
}
