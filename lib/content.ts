import "server-only";
// SERVER-ONLY game content. Never import this from a client component.
import type { Slot } from "./types";

export const STAGES = [
  { stage: 1, title: "The Gouzenko Affair (1945)", digit: 7 },
  { stage: 2, title: "The Avro Arrow (1959)", digit: 3 },
  { stage: 3, title: "The Rivard Affair (1964-65)", digit: 9 },
  { stage: 4, title: "The October Crisis (1970)", digit: 5 },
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
  { stage: 1, slot: "B", question: "Which country's embassy in Ottawa did Gouzenko defect from?", answers: ["soviet union", "the soviet union", "ussr", "soviets"], spot: "On the window closest to Mr. Hough", code: "MVLK" },
  { stage: 1, slot: "C", question: "Which Canadian MP was convicted of spying because of Gouzenko's documents?", answers: ["fred rose", "rose"], spot: "Under the small brown desk", code: "HXPW" },
  { stage: 1, slot: "D", question: "What did Gouzenko wear over his head in TV interviews to hide his identity?", answers: ["hood", "a hood", "pillowcase", "a pillowcase"], spot: "Taped on the clock", code: "JTFN" },
  { stage: 2, slot: "A", question: "Which prime minister cancelled the Avro Arrow?", answers: ["diefenbaker", "john diefenbaker", "john g diefenbaker"], spot: "On the back window sill", code: "BRQZ" },
  { stage: 2, slot: "B", question: "What nickname was given to the day the Arrow was cancelled?", answers: ["black friday"], spot: "Behind the \"3 Key Elements\" poster", code: "WKDM" },
  { stage: 2, slot: "C", question: "What was the Avro Arrow's official model number?", answers: ["cf105", "cf 105", "105"], spot: "In the whiteboard marker tray", code: "XNVH" },
  { stage: 2, slot: "D", question: "What happened to the finished Arrow planes after the cancellation?", answers: ["destroyed", "scrapped", "dismantled", "cut up", "they were destroyed", "they were scrapped"], spot: "Taped behind the pillar in the back corner (NOT behind Mr. Hough)", code: "FPLJ" },
  { stage: 3, slot: "A", question: "What crime was Lucien Rivard jailed for?", answers: ["drug smuggling", "smuggling drugs", "drug trafficking", "heroin smuggling", "smuggling"], spot: "Underneath the chair at the front of the room", code: "TZGK" },
  { stage: 3, slot: "B", question: "What did Rivard ask to do the night he escaped?", answers: ["flood the rink", "flooding the rink", "flood the ice rink", "flood the skating rink"], spot: "On the pillar behind Mr. Hough", code: "LMXR" },
  { stage: 3, slot: "C", question: "Which Montreal jail did Rivard escape from?", answers: ["bordeaux", "bordeaux prison", "bordeaux jail"], spot: "Taped on the red shelf", code: "VQHB" },
  { stage: 3, slot: "D", question: "Which justice minister resigned because of the Rivard Affair?", answers: ["guy favreau", "favreau"], spot: "On the outer side of the door", code: "NWJP" },
  { stage: 4, slot: "A", question: "Which group carried out the 1970 kidnappings?", answers: ["flq", "front de liberation du quebec"], spot: "On Mr. Hough's globe", code: "DKZV" },
  { stage: 4, slot: "B", question: "Which Quebec cabinet minister was killed during the October Crisis?", answers: ["pierre laporte", "laporte"], spot: "Under Giannina's table", code: "RHMQ" },
  { stage: 4, slot: "C", question: "What law did Trudeau invoke during the October Crisis?", answers: ["war measures act", "the war measures act", "war measures"], spot: "Taped under the brown circle desk", code: "GXTL" },
  { stage: 4, slot: "D", question: "What was Trudeau's famous three-word reply to a reporter?", answers: ["just watch me"], spot: "On Ahad's water bottle", code: "PJWF" },
];

export function getClue(stage: number, slot: Slot): Clue {
  const c = CLUES.find((x) => x.stage === stage && x.slot === slot);
  if (!c) throw new Error(`No clue for stage ${stage} slot ${slot}`);
  return c;
}
export function stageInfo(stage: number) {
  return STAGES[stage - 1];
}
