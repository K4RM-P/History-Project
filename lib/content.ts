import "server-only";
// SERVER-ONLY game content. Never import this from a client component.
import type { Slot } from "./types";

export const STAGES = [
  { stage: 1, title: "The Gouzenko Affair (1945)", digit: 7, tagline: "A defection that shook Ottawa" },
  { stage: 2, title: "The Avro Arrow (1959)", digit: 3, tagline: "Canada's greatest jet, gone overnight" },
  { stage: 3, title: "The Rivard Affair (1964-65)", digit: 9, tagline: "A prisoner, a scandal, a government in crisis" },
  { stage: 4, title: "The October Crisis (1970)", digit: 5, tagline: "A nation under emergency" },
] as const;

export const COMBINATION = "7395";
export const ACCESS_CODES = { team: "1234", host: "9999", checker: "4444" } as const;

export interface Clue {
  stage: number;
  slot: Slot;
  question: string;
  answers: string[]; // first = shown to the checker as "correct"
  spot: string;
  code: string;
}

export const CLUES: Clue[] = [
  { stage: 1, slot: "A", question: "What was Gouzenko's job at the Soviet embassy?", answers: ["cipher clerk", "cypher clerk", "code clerk"], spot: "Behind the cabinet lock", code: "QZRT" },
  { stage: 1, slot: "B", question: "How many suspects did the RCMP arrest after Gouzenko's defection?", answers: ["39", "thirty-nine", "thirty nine"], spot: "On the window closest to Mr. Hough", code: "MVLK" },
  { stage: 1, slot: "C", question: "Which Canadian MP was convicted of spying because of Gouzenko's documents?", answers: ["fred rose", "rose"], spot: "Under the small brown desk", code: "HXPW" },
  { stage: 1, slot: "D", question: "How many people were convicted because of Gouzenko's documents?", answers: ["18", "eighteen"], spot: "Taped on the clock", code: "JTFN" },
  { stage: 2, slot: "A", question: "About how many people lost their jobs on \"Black Friday\"?", answers: ["14000", "14,000", "over 14000", "more than 14000", "fourteen thousand"], spot: "On the back window sill", code: "BRQZ" },
  { stage: 2, slot: "B", question: "In what month and year were all the Arrows cut apart and destroyed?", answers: ["july 1959", "july of 1959"], spot: "Behind the \"3 Key Elements\" poster", code: "WKDM" },
  { stage: 2, slot: "C", question: "What was the Avro Arrow's official model number?", answers: ["cf105", "cf 105", "105"], spot: "In the whiteboard marker tray", code: "XNVH" },
  { stage: 2, slot: "D", question: "What 1957 Soviet satellite made missiles seem to replace jets like the Arrow?", answers: ["sputnik", "sputnik 1"], spot: "Taped behind the pillar in the back corner (NOT behind Mr. Hough)", code: "FPLJ" },
  { stage: 3, slot: "A", question: "How much money was lawyer Pierre Lamontagne allegedly offered to not fight Rivard's bail?", answers: ["20000", "$20,000", "20000 dollars", "twenty thousand", "twenty thousand dollars"], spot: "Underneath the chair at the front of the room", code: "TZGK" },
  { stage: 3, slot: "B", question: "What did Rivard ask to do the night he escaped?", answers: ["flood the rink", "flooding the rink", "flood the ice rink", "flood the skating rink"], spot: "On the pillar behind Mr. Hough", code: "LMXR" },
  { stage: 3, slot: "C", question: "Which Montreal jail did Rivard escape from?", answers: ["bordeaux", "bordeaux prison", "bordeaux jail"], spot: "Taped on the red shelf", code: "VQHB" },
  { stage: 3, slot: "D", question: "Which justice minister resigned because of the Rivard Affair?", answers: ["guy favreau", "favreau"], spot: "On the outer side of the door", code: "NWJP" },
  { stage: 4, slot: "A", question: "On what date did Trudeau invoke the War Measures Act?", answers: ["october 16", "october 16 1970", "oct 16", "16 october", "16 october 1970"], spot: "On Mr. Hough's globe", code: "DKZV" },
  { stage: 4, slot: "B", question: "How many people were arrested under the War Measures Act?", answers: ["497"], spot: "Under Giannina's table", code: "RHMQ" },
  { stage: 4, slot: "C", question: "What law replaced the War Measures Act in 1988?", answers: ["emergencies act", "the emergencies act"], spot: "Taped under the brown circle desk", code: "GXTL" },
  { stage: 4, slot: "D", question: "How many people arrested under the War Measures Act were released without charges?", answers: ["435"], spot: "On Ahad's water bottle", code: "PJWF" },
];

const SLOT_ORDER: Slot[] = ["A", "B", "C", "D"];
/**
 * Rotation: each team works a different scandal at the same time.
 * Team 1 (A): 1,2,3,4 · Team 2 (B): 2,3,4,1 · Team 3 (C): 3,4,1,2 · Team 4 (D): 4,1,2,3.
 * `stage` is the team's step (1-4); the result is the scandal number (1 Gouzenko ... 4 October Crisis).
 */
export function scandalFor(slot: Slot, stage: number): number {
  return ((SLOT_ORDER.indexOf(slot) + stage - 1) % 4) + 1;
}
/** The clue (question, answers, spot, code) for a team (slot letter) at its stage. CLUES[].stage is the scandal number. */
export function getClue(stage: number, slot: Slot): Clue {
  const sc = scandalFor(slot, stage);
  const c = CLUES.find((x) => x.stage === sc && x.slot === slot);
  if (!c) throw new Error(`No clue for stage ${stage} slot ${slot}`);
  return c;
}
/** Case title for a team at its stage (depends on the rotation). */
export function caseTitle(stage: number, slot: Slot): string {
  return STAGES[scandalFor(slot, stage) - 1].title;
}
/** Digit earned at a stage: by STEP, not by scandal, so every team assembles 7-3-9-5. */
export function stageInfo(stage: number) {
  return STAGES[stage - 1];
}
