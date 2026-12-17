import "server-only";
// ===== WHEEL OF FORTUNE: EDIT ME =====
// Everything tunable about the wheel lives here (twist text/puzzles live in lib/twists.ts).

/** Spin the wheel after these stages are solved (the team is sent to the checker for its next file). */
export const SPIN_AFTER_STAGES: number[] = [1, 2, 3];

/** Chance (0-1) of the SABOTAGE! slice. Always applies, even after twists are removed from a team's draw. Slice is drawn 20% = 72 degrees. */
export const SABOTAGE_CHANCE = 0.2;

/** A team can be sabotaged at most this many times. */
export const SABOTAGE_MAX_PER_TEAM = 2;

/**
 * Relative weight of each twist inside the remaining (1 - SABOTAGE_CHANCE) share.
 * All 1 = every twist equally likely (80% / 14 = 5.71% each).
 * Example: set CIPHER_LOCK to 2 to make it twice as likely as a weight-1 twist.
 * Missing ids default to 1. The wheel's drawn slice sizes follow these weights automatically.
 */
export const TWIST_WEIGHTS: Record<string, number> = {
  SPY_INTERROGATION: 1,
  REENACTMENT: 1,
  CIPHER_LOCK: 1,
  DEAD_DROP_RIDDLE: 1,
  TIMELINE_SCRAMBLE: 1,
  TWO_TRUTHS: 1,
  MEMORY_GRID: 1,
  FREEZE_FRAME: 1,
  AGENT_FITNESS: 1,
  SILENT_LINEUP: 1,
  TONGUE_TWISTER: 1,
  SKETCH_ARTIST: 1,
  HANDLER_DUEL: 1,
  SPY_BALLAD: 1,
};

/** Spin animation length is random in this range (ms). Chosen on the server so every screen agrees. */
export const SPIN_MS_MIN = 6000;
export const SPIN_MS_MAX = 7000;

/** How long the "[TEAM] SABOTAGED [TEAM]!" banner shows on the host. */
export const SABOTAGE_BANNER_MS = 4000;

// Lockouts for virtual twists (seconds)
export const CIPHER_LOCKOUT_S = 10;
export const RIDDLE_GUESS_EVERY_S = 15;
export const TIMELINE_LOCKOUT_S = 15;
export const LIES_LOCKOUT_S = 20;
export const MEMORY_FLASH_MS = 4000;
