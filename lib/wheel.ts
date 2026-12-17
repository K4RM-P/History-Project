import "server-only";
// Wheel of Fortune: weighted draw, spin/twist state machine, virtual puzzles, role-filtered views.
import { ApiError } from "./errors";
import { scandalFor } from "./content";
import { findTeam, newId, NOOP, requireRunning } from "./game";
import { answerMatches, normalize } from "./normalize";
import {
  CIPHER_LOCKOUT_S, LIES_LOCKOUT_S, MEMORY_FLASH_MS, RIDDLE_GUESS_EVERY_S, SABOTAGE_BANNER_MS, SABOTAGE_CHANCE,
  SABOTAGE_MAX_PER_TEAM, SPIN_AFTER_STAGES, SPIN_MS_MAX, SPIN_MS_MIN, TIMELINE_LOCKOUT_S, TWIST_WEIGHTS,
} from "./wheelConfig";
import { CIPHER_WORDS, LIE_SETS, RIDDLES, SKETCH_OBJECTS, TIMELINE_EVENTS, TWISTS, TWIST_BY_ID, type TwistDef } from "./twists";
import type {
  CheckerSpinView, Game, Puzzle, SpinView, Team, TeamTwist, TeamTwistView, WheelSlice,
} from "./types";

export const SABOTAGE_ID = "sabotage";
export type Rng = () => number;

export function mulberry32(seed: number): Rng {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const mix = (...n: number[]) => n.reduce((h, x) => Math.imul(h ^ (x + 0x9e3779b9), 0x85ebca6b) >>> 0, 0x12345678);
function shuffled<T>(arr: T[], rng: Rng): T[] {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

// ---------- Odds ----------
const weightOf = (id: string) => Math.max(0, TWIST_WEIGHTS[id] ?? 1);

/** Normalised weights for a list of twists (all-zero falls back to equal). */
function shares(list: TwistDef[]): number[] {
  let ws = list.map((t) => weightOf(t.id));
  if (ws.every((w) => w === 0)) ws = ws.map(() => 1);
  const total = ws.reduce((n, w) => n + w, 0);
  return ws.map((w) => w / total);
}

/** Probability of each slice for a team that has already seen `seen`. SABOTAGE keeps its fixed share. */
export function sliceProbabilities(seen: string[], allowSabotage: boolean): { id: string; p: number }[] {
  let avail = TWISTS.filter((t) => !seen.includes(t.id));
  if (avail.length === 0) avail = TWISTS; // all seen: start over
  const pS = allowSabotage ? SABOTAGE_CHANCE : 0;
  const sh = shares(avail);
  const out = avail.map((t, i) => ({ id: t.id, p: (1 - pS) * sh[i] }));
  if (pS > 0) out.push({ id: SABOTAGE_ID, p: pS });
  return out;
}
export function drawSlice(rng: Rng, seen: string[], allowSabotage: boolean): string {
  const probs = sliceProbabilities(seen, allowSabotage);
  let r = rng();
  for (const x of probs) {
    if (r < x.p) return x.id;
    r -= x.p;
  }
  return probs[probs.length - 1].id;
}

// ---------- Wheel geometry (shown on host + checker) ----------
const PALETTE = ["#e0a800", "#1f8a8a", "#5b8c2a", "#2b4c9b", "#8e3b8e", "#d2691e", "#3a7ca5"];
export function wheelSlices(): WheelSlice[] {
  const sh = shares(TWISTS);
  const twistSweep = (t: TwistDef) => 360 * (1 - SABOTAGE_CHANCE) * sh[TWISTS.indexOf(t)];
  const order: (TwistDef | "sab")[] = [...TWISTS.slice(0, 7), "sab", ...TWISTS.slice(7)];
  let a = 0;
  return order.map((o, i) => {
    if (o === "sab") {
      const sw = 360 * SABOTAGE_CHANCE;
      const sl: WheelSlice = { id: SABOTAGE_ID, label: "SABOTAGE!", emoji: "☠", startDeg: a, sweepDeg: sw, color: "#b3201c", textColor: "#ffffff" };
      a += sw;
      return sl;
    }
    const sw = twistSweep(o);
    const sl: WheelSlice = { id: o.id, label: o.name, emoji: o.emoji, startDeg: a, sweepDeg: sw, color: PALETTE[i % PALETTE.length], textColor: "#ffffff" };
    a += sw;
    return sl;
  });
}

// ---------- Eligibility ----------
export function sabotageTargets(g: Game, fromId: string): Team[] {
  return g.teams.filter(
    (t) => t.id !== fromId && t.state !== "finished" && !t.twist && !t.sabotage && t.sabotageCount < SABOTAGE_MAX_PER_TEAM,
  );
}

export type Gate = "spin" | "twist" | "sabotage" | null;
export function needsSpin(g: Game, t: Team): "stage" | "sabotage" | null {
  if (!g.wheelEnabled || t.twist) return null;
  if (t.sabotage) return "sabotage";
  if (t.state === "waiting_clue" && SPIN_AFTER_STAGES.includes(t.stage) && t.spunStage < t.stage) return "stage";
  return null;
}
/** Why the next clue can't be released yet (null = free to release; also null when the wheel is off). */
export function clueGate(g: Game, t: Team): Gate {
  if (!g.wheelEnabled) return null;
  if (t.twist) return "twist";
  if (t.sabotage) return "sabotage";
  if (SPIN_AFTER_STAGES.includes(t.stage) && t.spunStage < t.stage) return "spin";
  return null;
}
export const GATE_MESSAGE: Record<Exclude<Gate, null>, string> = {
  spin: "Spin the wheel first",
  twist: "Twist in progress: PASS it first",
  sabotage: "This team was sabotaged: spin for their sabotage twist first",
};

// ---------- Actions ----------
function logEnd(g: Game, t: Team, tw: TeamTwist, result: "passed" | "skipped" | "forced" | "sabotage" | "wheel_off", now: number) {
  g.twistLog.push({
    id: newId(), teamId: t.id, teamName: t.name, twistName: tw.sliceId === SABOTAGE_ID ? "SABOTAGE!" : (TWIST_BY_ID[tw.sliceId]?.name ?? tw.sliceId),
    startedAt: tw.spunAt, endedAt: now, result,
  });
  if (g.twistLog.length > 200) g.twistLog = g.twistLog.slice(-200);
}

export function endTwist(g: Game, t: Team, result: "passed" | "skipped" | "forced" | "sabotage" | "wheel_off", now: number) {
  const tw = t.twist;
  if (!tw) return;
  logEnd(g, t, tw, result, now);
  if (tw.source === "stage") t.spunStage = Math.max(t.spunStage, t.stage);
  else t.sabotage = null;
  t.twist = null;
}

export function spinForTeam(g: Game, teamId: string, now: number, rng: Rng = Math.random) {
  requireRunning(g);
  if (!g.wheelEnabled) throw new ApiError(409, "The wheel is off");
  const t = findTeam(g, teamId);
  if (t.twist) return NOOP; // double tap
  const source = needsSpin(g, t);
  if (!source) throw new ApiError(409, "No spin is due for this team");
  // Test-only hook (never set in production): force a slice id, e.g. CWCF_TEST_FORCE_SLICE=CIPHER_LOCK or sabotage.
  const forced = process.env.CWCF_TEST_FORCE_SLICE;
  const useForced = !!forced && (forced === SABOTAGE_ID ? source === "stage" : !!TWIST_BY_ID[forced]);
  let sliceId = useForced ? forced! : drawSlice(rng, t.twistsSeen, source === "stage");
  let fizzled = false;
  if (sliceId === SABOTAGE_ID && sabotageTargets(g, t.id).length === 0) {
    sliceId = drawSlice(rng, t.twistsSeen, false); // nobody eligible: re-spin
    fizzled = true;
  }
  const spinMs = Math.round(SPIN_MS_MIN + rng() * (SPIN_MS_MAX - SPIN_MS_MIN));
  const def = TWIST_BY_ID[sliceId];
  t.twist = {
    id: newId(), source, sliceId, fizzled, spunAt: now, spinMs, turns: 5 + Math.floor(rng() * 3), landFrac: 0.15 + rng() * 0.7,
    timerStartedAt: now + spinMs, attempt: 0, seed: Math.floor(rng() * 2 ** 31), wrong: 0, counter: 0, lockedUntil: null,
    patternIdx: 0, memTries: 0, memShownAt: null,
  };
  void def;
  if (sliceId !== SABOTAGE_ID) t.twistsSeen = [...t.twistsSeen, sliceId];
  return { sliceId };
}

export function finalRotation(tw: TeamTwist): number {
  const sl = wheelSlices().find((s) => s.id === tw.sliceId)!;
  const p = sl.startDeg + tw.landFrac * sl.sweepDeg;
  return tw.turns * 360 + (360 - p);
}

function requireTwist(t: Team): TeamTwist {
  if (!t.twist) throw new ApiError(409, "No active twist");
  return t.twist;
}

export function failTwist(g: Game, teamId: string, now: number) {
  const t = findTeam(g, teamId);
  const tw = t.twist;
  if (!tw) return NOOP;
  if (tw.sliceId === SABOTAGE_ID) throw new ApiError(409, "Pick a sabotage target (or SKIP)");
  tw.attempt += 1;
  tw.timerStartedAt = now;
  tw.wrong = 0;
  tw.counter = 0;
  tw.lockedUntil = null;
  tw.patternIdx = 0;
  tw.memTries = 0;
  tw.memShownAt = null;
}

export function resolveTwist(g: Game, teamId: string, result: "passed" | "skipped" | "forced", now: number) {
  const t = findTeam(g, teamId);
  if (!t.twist) return NOOP; // already handled
  if (t.twist.sliceId === SABOTAGE_ID && result === "passed") throw new ApiError(409, "Pick a sabotage target (or SKIP)");
  endTwist(g, t, result, now);
}

export function counterTwist(g: Game, teamId: string, delta: number, now: number) {
  const t = findTeam(g, teamId);
  const tw = requireTwist(t);
  tw.counter = Math.max(0, Math.min(5, tw.counter + Math.sign(delta)));
  if (tw.sliceId === "SPY_INTERROGATION" && tw.counter >= 5) endTwist(g, t, "passed", now);
}

export function pickSabotageTarget(g: Game, fromId: string, targetId: string, now: number) {
  requireRunning(g);
  const from = findTeam(g, fromId);
  const tw = from.twist;
  if (!tw || tw.sliceId !== SABOTAGE_ID || tw.source !== "stage") return NOOP;
  const target = sabotageTargets(g, from.id).find((x) => x.id === targetId);
  if (!target) throw new ApiError(409, "That team can't be sabotaged right now");
  target.sabotage = { by: from.id, byName: from.name, at: now };
  target.sabotageCount += 1;
  g.banner = { id: newId(), text: `${from.name} SABOTAGED ${target.name}!`, at: now, fromId: from.id, toId: target.id, ms: SABOTAGE_BANNER_MS };
  endTwist(g, from, "sabotage", now);
}

export function setWheel(g: Game, on: boolean, now: number) {
  g.wheelEnabled = on;
  if (!on) {
    for (const t of g.teams) {
      if (t.twist) endTwist(g, t, "wheel_off", now);
      t.sabotage = null;
    }
    g.banner = null;
  }
}

// ---------- Puzzles (deterministic from the twist's seed, so refreshes & polls always agree) ----------
interface Built { pub: Puzzle | null; key: string; secret: string | null }
const timerRound = (tw: TeamTwist, def: TwistDef, now: number) =>
  def.timeLimitSec ? Math.max(0, Math.floor((now - tw.timerStartedAt) / (def.timeLimitSec * 1000))) : 0;

export function buildPuzzle(t: Team, now: number): Built {
  const tw = t.twist;
  if (!tw) return { pub: null, key: "", secret: null };
  const def = TWIST_BY_ID[tw.sliceId];
  if (!def) return { pub: null, key: "", secret: null };
  switch (def.id) {
    case "CIPHER_LOCK": {
      const rng = mulberry32(mix(tw.seed, tw.attempt, 1));
      const word = CIPHER_WORDS[Math.floor(rng() * CIPHER_WORDS.length)];
      const shift = 3 + Math.floor(rng() * 7);
      const cipher = word.split("").map((c) => String.fromCharCode(((c.charCodeAt(0) - 65 + shift) % 26) + 65)).join("");
      return { pub: { type: "cipher", cipher, hint: word[0] }, key: `${word} (shift +${shift})`, secret: null };
    }
    case "DEAD_DROP_RIDDLE": {
      const order = shuffled(RIDDLES.map((_, i) => i), mulberry32(mix(tw.seed, tw.attempt, 2)));
      const round = timerRound(tw, def, now);
      const r = RIDDLES[order[round % order.length]];
      return {
        pub: { type: "riddle", q: r.q, round, roundEndsAt: tw.timerStartedAt + (round + 1) * 120000 },
        key: `${r.display}`, secret: null,
      };
    }
    case "TIMELINE_SCRAMBLE": {
      const round = timerRound(tw, def, now);
      const rng = mulberry32(mix(tw.seed, tw.attempt, tw.wrong, round, 3));
      const pick = shuffled(TIMELINE_EVENTS, rng).slice(0, 5);
      let order = shuffled(pick, rng);
      const sorted = [...pick].sort((a, b) => a.sortKey - b.sortKey);
      if (order.every((e, i) => e.id === sorted[i].id)) order = [...order].reverse();
      return {
        pub: { type: "timeline", events: order.map((e) => ({ id: e.id, label: e.label })) },
        key: sorted.map((e, i) => `${i + 1}. ${e.label} (${e.when})`).join("  ·  "), secret: null,
      };
    }
    case "TWO_TRUTHS": {
      const pool = LIE_SETS.filter((s) => s.scandal !== scandalFor(t.slot, t.stage));
      const rng = mulberry32(mix(tw.seed, tw.attempt, tw.wrong, 4));
      const set = pool[Math.floor(rng() * pool.length)];
      const stm = shuffled([set.truths[0], set.truths[1], set.lie], rng);
      return { pub: { type: "lies", statements: stm }, key: `The LIE is #${stm.indexOf(set.lie) + 1}: "${set.lie}"`, secret: null };
    }
    case "MEMORY_GRID": {
      const pattern = memoryPattern(tw);
      const rows = [0, 1, 2, 3, 4].map((r) => [0, 1, 2, 3, 4].map((c) => (pattern.includes(r * 5 + c) ? "■" : "□")).join("")).join(" / ");
      return {
        pub: { type: "memory", triesLeft: 2 - tw.memTries, shownRecently: tw.memShownAt != null && now - tw.memShownAt < MEMORY_FLASH_MS + 2500 },
        key: `Pattern: ${rows}`, secret: null,
      };
    }
    case "SKETCH_ARTIST": {
      const order = shuffled(SKETCH_OBJECTS, mulberry32(mix(tw.seed, 5)));
      const obj = order[tw.attempt % order.length];
      return { pub: null, key: `Secret object: ${obj}`, secret: obj };
    }
    default:
      return { pub: null, key: def.answerKey, secret: null };
  }
}
export function memoryPattern(tw: TeamTwist): number[] {
  return shuffled(Array.from({ length: 25 }, (_, i) => i), mulberry32(mix(tw.seed, tw.patternIdx, 6))).slice(0, 7).sort((a, b) => a - b);
}

/** Team device actions for virtual twists. Returns what to tell the device. */
export function teamTwistAction(g: Game, t: Team, action: string, payload: Record<string, unknown>, now: number) {
  requireRunning(g);
  const tw = t.twist;
  if (!tw || tw.sliceId === SABOTAGE_ID) throw new ApiError(409, "No puzzle right now");
  if (now < tw.timerStartedAt || now < tw.spunAt + tw.spinMs) throw new ApiError(409, "The wheel is still spinning");
  const def = TWIST_BY_ID[tw.sliceId];
  if (def.kind !== "virtual") throw new ApiError(409, "This challenge is done at the checker");
  if (tw.lockedUntil && now < tw.lockedUntil) throw new ApiError(429, "Locked out, wait a moment");
  const pass = () => endTwist(g, t, "passed", now);
  const lock = (s: number) => { tw.lockedUntil = now + s * 1000; };
  const puzzle = buildPuzzle(t, now);

  if (action === "cipher" && def.id === "CIPHER_LOCK") {
    const word = puzzle.key.split(" ")[0];
    if (normalize(String(payload.answer ?? "")) === word.toLowerCase()) { pass(); return { correct: true }; }
    lock(CIPHER_LOCKOUT_S);
    return { correct: false };
  }
  if (action === "riddle" && def.id === "DEAD_DROP_RIDDLE") {
    const p = puzzle.pub as Extract<Puzzle, { type: "riddle" }>;
    const r = RIDDLES.find((x) => x.q === p.q)!;
    if (answerMatches(String(payload.answer ?? ""), r.answers)) { pass(); return { correct: true }; }
    lock(RIDDLE_GUESS_EVERY_S);
    return { correct: false };
  }
  if (action === "timeline" && def.id === "TIMELINE_SCRAMBLE") {
    const order = Array.isArray(payload.order) ? (payload.order as unknown[]).map(String) : [];
    const p = puzzle.pub as Extract<Puzzle, { type: "timeline" }>;
    const want = p.events.map((e) => TIMELINE_EVENTS.find((x) => x.id === e.id)!).sort((a, b) => a.sortKey - b.sortKey).map((e) => e.id);
    if (order.length === want.length && order.every((id, i) => id === want[i])) { pass(); return { correct: true }; }
    tw.wrong += 1; // reshuffles
    lock(TIMELINE_LOCKOUT_S);
    return { correct: false };
  }
  if (action === "lie" && def.id === "TWO_TRUTHS") {
    const idx = Number(payload.index);
    const lieIdx = Number(/#(\d)/.exec(puzzle.key)?.[1]) - 1;
    if (idx === lieIdx) { pass(); return { correct: true }; }
    tw.wrong += 1; // new set
    lock(LIES_LOCKOUT_S);
    return { correct: false };
  }
  if (def.id === "MEMORY_GRID" && action === "memory_start") {
    if (tw.memShownAt == null || now - tw.memShownAt < MEMORY_FLASH_MS + 2500) {
      if (tw.memShownAt == null) tw.memShownAt = now;
      return { pattern: memoryPattern(tw), flashMs: MEMORY_FLASH_MS };
    }
    throw new ApiError(409, "Pattern already shown: submit your answer");
  }
  if (def.id === "MEMORY_GRID" && action === "memory") {
    if (tw.memShownAt == null) throw new ApiError(409, "Press READY to see the pattern first");
    const cells = Array.isArray(payload.cells) ? (payload.cells as unknown[]).map(Number).sort((a, b) => a - b) : [];
    const want = memoryPattern(tw);
    if (cells.length === want.length && cells.every((c, i) => c === want[i])) { pass(); return { correct: true }; }
    tw.memShownAt = null;
    tw.memTries += 1;
    if (tw.memTries >= 2) { tw.patternIdx += 1; tw.memTries = 0; return { correct: false, newPattern: true }; }
    return { correct: false };
  }
  throw new ApiError(400, "Unknown action");
}

// ---------- Views ----------
function instructionsFor(def: TwistDef, tw: TeamTwist): string {
  return tw.attempt > 0 && def.retryInstructions ? def.retryInstructions : def.instructions;
}
function baseSpin(g: Game, t: Team): SpinView | null {
  const tw = t.twist;
  if (!tw) return null;
  const isSab = tw.sliceId === SABOTAGE_ID;
  const def = TWIST_BY_ID[tw.sliceId];
  return {
    teamId: t.id, teamName: t.name, slot: t.slot, source: tw.source, sliceId: tw.sliceId,
    label: isSab ? "SABOTAGE!" : def.name, emoji: isSab ? "☠" : def.emoji, isSabotage: isSab, fizzled: tw.fizzled,
    kind: isSab ? "sabotage" : def.kind, spunAt: tw.spunAt, spinMs: tw.spinMs, resultAt: tw.spunAt + tw.spinMs, finalRot: finalRotation(tw),
    timerStartedAt: tw.timerStartedAt, timeLimitSec: isSab ? null : def.timeLimitSec, attempt: tw.attempt, lockedUntil: tw.lockedUntil,
    instructions: isSab ? "Choose any rival team to SABOTAGE. They must come to the checker and complete a twist before they can continue." : instructionsFor(def, tw),
  };
}
export function hostSpin(g: Game): SpinView | null {
  if (!g.wheelEnabled || (g.status !== "running" && g.status !== "paused")) return null;
  const active = g.teams.filter((t) => t.twist).sort((a, b) => b.twist!.spunAt - a.twist!.spunAt);
  return active.length ? baseSpin(g, active[0]) : null;
}
export function checkerSpin(g: Game, t: Team, now: number): CheckerSpinView | null {
  const b = baseSpin(g, t);
  if (!b || !t.twist) return null;
  const def = TWIST_BY_ID[t.twist.sliceId];
  const built = buildPuzzle(t, now);
  return {
    ...b,
    passCriteria: def ? def.passCriteria : "Choose a victim below, or SKIP if nobody can be sabotaged.",
    answerKey: def ? built.key || def.answerKey : "",
    counter: t.twist.counter,
    secret: built.secret,
    targets: t.twist.sliceId === SABOTAGE_ID && t.twist.source === "stage" ? sabotageTargets(g, t.id).map((x) => ({ id: x.id, name: x.name, slot: x.slot })) : [],
  };
}
export function teamTwistView(g: Game, t: Team, now: number): TeamTwistView | null {
  const b = baseSpin(g, t);
  const tw = t.twist;
  if (!b || !tw || !g.wheelEnabled) return null;
  const revealed = now >= b.resultAt;
  const built = revealed && b.kind === "virtual" ? buildPuzzle(t, now) : null;
  return {
    revealed, spunAt: b.spunAt, resultAt: b.resultAt,
    label: revealed ? b.label : "", emoji: revealed ? b.emoji : "🎡", kind: b.kind, isSabotage: b.isSabotage, fizzled: b.fizzled,
    instructions: revealed ? b.instructions : "", timerStartedAt: b.timerStartedAt, timeLimitSec: b.timeLimitSec,
    lockedUntil: tw.lockedUntil, attempt: tw.attempt, puzzle: built?.pub ?? null,
  };
}
