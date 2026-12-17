import "server-only";
// ===== TWIST CONTENT: EDIT ME =====
// One entry per wheel slice. `instructions` is shown on the host, checker and team screens.
// `passCriteria` / `answerKey` are CHECKER ONLY (never sent to host or team devices).
// Weights live in lib/wheelConfig.ts. Virtual twist data (words, riddles...) is at the bottom of this file.

export type TwistKind = "virtual" | "in_person";

export interface TwistDef {
  id: string;
  name: string;
  emoji: string;
  kind: TwistKind;
  category: string;
  instructions: string;
  /** Alternate instructions used after a FAIL (attempt >= 1). */
  retryInstructions?: string;
  timeLimitSec: number | null;
  passCriteria: string;
  answerKey: string;
}

export const TWISTS: TwistDef[] = [
  {
    id: "SPY_INTERROGATION", name: "SPY INTERROGATION", emoji: "🕵️", kind: "in_person", category: "mental", timeLimitSec: 30,
    instructions: "Without looking at the case file, state 5 DIFFERENT facts about the scandal you just solved. One teammate speaks at a time, and the speaker must rotate.",
    passCriteria: "Tap +1 for each correct, different fact. 5 facts = PASS (auto-passes). Speaker must rotate each fact.",
    answerKey: "Any 5 distinct correct facts about the scandal the team just solved.",
  },
  {
    id: "REENACTMENT", name: "10-SECOND REENACTMENT", emoji: "🎭", kind: "in_person", category: "acting", timeLimitSec: 10,
    instructions: "Silently act out a key moment from ANY of the four scandals in 10 seconds. No words, no props. The checker gets ONE guess.",
    retryInstructions: "Wrong guess! Act it out ONCE more, 10 seconds, no words, no props.",
    passCriteria: "You get one guess at which scandal AND moment. Correct = PASS. Wrong = they re-act once (tap 'WRONG GUESS').",
    answerKey: "Any key moment from Gouzenko, Avro Arrow, Rivard Affair or October Crisis.",
  },
  {
    id: "CIPHER_LOCK", name: "CIPHER LOCK", emoji: "🔐", kind: "virtual", category: "puzzle", timeLimitSec: null,
    instructions: "Crack the Caesar cipher on your device. Every letter is shifted by the same secret amount (3 to 9). The first letter is given. Unlimited tries, 10 second lockout after each wrong answer.",
    passCriteria: "Auto-passes when the team types the right word on their device. Press PASS to override.",
    answerKey: "",
  },
  {
    id: "DEAD_DROP_RIDDLE", name: "DEAD DROP RIDDLE", emoji: "📮", kind: "virtual", category: "riddle", timeLimitSec: 120,
    instructions: "Solve the riddle on your device. One guess every 15 seconds. When the 2 minutes run out you get a NEW riddle.",
    passCriteria: "Auto-passes on a correct guess (typed on their device). You can also pass them if they say the answer out loud.",
    answerKey: "",
  },
  {
    id: "TIMELINE_SCRAMBLE", name: "TIMELINE SCRAMBLE", emoji: "⏳", kind: "virtual", category: "puzzle", timeLimitSec: 90,
    instructions: "Put the 5 events on your device in chronological order (earliest at the top). A wrong submission reshuffles the events and locks you out for 15 seconds.",
    passCriteria: "Auto-passes when the order is right. Press PASS to override.",
    answerKey: "",
  },
  {
    id: "TWO_TRUTHS", name: "TWO TRUTHS AND A LIE", emoji: "🤥", kind: "virtual", category: "puzzle", timeLimitSec: null,
    instructions: "Three statements about a DIFFERENT scandal appear on your device. Tap the LIE. A wrong pick gives a new set after a 20 second lockout.",
    passCriteria: "Auto-passes when the team taps the lie. Press PASS to override.",
    answerKey: "",
  },
  {
    id: "MEMORY_GRID", name: "MEMORY GRID", emoji: "🧠", kind: "virtual", category: "memory", timeLimitSec: null,
    instructions: "A 5x5 grid flashes 7 lit cells for 4 seconds. Recreate the pattern from memory. 2 attempts per pattern, then you get a new pattern.",
    passCriteria: "Auto-passes when the pattern is recreated exactly. Press PASS to override.",
    answerKey: "",
  },
  {
    id: "FREEZE_FRAME", name: "FREEZE FRAME", emoji: "📸", kind: "in_person", category: "physical", timeLimitSec: 30,
    instructions: "The WHOLE team holds a dramatic \"spy caught in the act\" pose for 30 seconds. No movement. No laughing.",
    retryInstructions: "Movement or laughing! The 30 second timer restarted. Hold the pose again.",
    passCriteria: "Try to make them laugh (NO touching). Any movement or laugh = FAIL (timer restarts). 30 clean seconds = PASS.",
    answerKey: "30 seconds of total stillness from every teammate.",
  },
  {
    id: "AGENT_FITNESS", name: "AGENT FITNESS", emoji: "💪", kind: "in_person", category: "physical", timeLimitSec: 60,
    instructions: "Every member does 10 jumping jacks, then the whole team holds a WALL SIT together for 20 seconds. If anyone drops out, the wall sit restarts.",
    retryInstructions: "Someone dropped! Restart the 20 second wall sit, everyone together.",
    passCriteria: "Everyone completes 10 jumping jacks, then all hold the wall sit for 20 s together. Anyone drops = FAIL (restart).",
    answerKey: "10 jumping jacks each + 20 s team wall sit.",
  },
  {
    id: "SILENT_LINEUP", name: "SILENT LINE-UP", emoji: "🤫", kind: "in_person", category: "teamwork", timeLimitSec: 60,
    instructions: "With NO talking or mouthing, line up in order of BIRTHDAY, January to December. 60 seconds.",
    retryInstructions: "Wrong order or talking! New rule: line up silently in ALPHABETICAL order by MIDDLE NAME. 60 seconds.",
    passCriteria: "Verify the order against birthdays. Wrong order or ANY talking = FAIL (they redo it alphabetical by middle name).",
    answerKey: "Birthday order, January to December (retry: alphabetical by middle name).",
  },
  {
    id: "TONGUE_TWISTER", name: "TONGUE TWISTER CODE PHRASE", emoji: "👅", kind: "in_person", category: "verbal", timeLimitSec: null,
    instructions: "Every member says: \"Gouzenko's gone, the Arrow's axed, Rivard ran, Quebec's in crisis\" 3 times fast with NO stumbles. A stumble restarts that person's turn.",
    passCriteria: "Each member says the phrase 3 times fast with no stumbles. Stumble = that person restarts. When everyone has done it, PASS.",
    answerKey: "Gouzenko's gone, the Arrow's axed, Rivard ran, Quebec's in crisis.",
  },
  {
    id: "SKETCH_ARTIST", name: "SKETCH ARTIST", emoji: "✏️", kind: "in_person", category: "creative", timeLimitSec: 45,
    instructions: "One teammate secretly sees an object at the checker and DRAWS it on paper or the whiteboard. No letters or numbers! The team has 45 seconds to guess it.",
    retryInstructions: "Time's up or wrong! A NEW object goes to a NEW artist. 45 seconds.",
    passCriteria: "Show the secret object ONLY to the artist. Team guesses within 45 s = PASS. Fail = new object, new artist.",
    answerKey: "See the secret object below.",
  },
  {
    id: "HANDLER_DUEL", name: "DUEL WITH THE HANDLER", emoji: "✊", kind: "in_person", category: "game", timeLimitSec: null,
    instructions: "One teammate plays ROCK-PAPER-SCISSORS against the checker, best of 5.",
    retryInstructions: "You lost! Every member does 5 push-ups (or 10 squats), then a DIFFERENT teammate duels the handler, best of 5.",
    passCriteria: "Play best of 5 rock-paper-scissors vs the team's champion. Team wins = PASS. Team loses = FAIL (everyone does 5 push-ups or 10 squats, new champion).",
    answerKey: "Best of 5 RPS. If the team loses: 5 push-ups / 10 squats each, then a different teammate duels.",
  },
  {
    id: "SPY_BALLAD", name: "SPY BALLAD", emoji: "🎤", kind: "in_person", category: "musical", timeLimitSec: 45,
    instructions: "45 seconds to PREP, then PERFORM: write and sing a 4-line verse about the scandal you just solved, to the tune of \"Happy Birthday\". Include at least 2 real facts (a name, date or number). EVERYONE sings.",
    retryInstructions: "Not good enough! Redo it to a new tune: \"Twinkle Twinkle Little Star\". 45 seconds of prep, then PERFORM.",
    passCriteria: "PASS only if both facts are correct and nobody stops mid-song. Otherwise FAIL (redo with the Twinkle Twinkle tune).",
    answerKey: "At least 2 correct facts (name/date/number) from the scandal just solved; everyone sings; no stopping.",
  },
];
export const TWIST_BY_ID: Record<string, TwistDef> = Object.fromEntries(TWISTS.map((t) => [t.id, t]));

// ===== Virtual twist data =====
export const CIPHER_WORDS = ["DEFECTOR", "ESPIONAGE", "SPUTNIK", "BLOWTORCH", "EXTRADITION", "BORDEAUX", "MANIFESTO", "INSURRECTION", "INTERCEPTOR", "ASYLUM"];

export const RIDDLES: { q: string; answers: string[]; display: string }[] = [
  { q: "The more you take, the more you leave behind.", answers: ["footsteps", "footstep", "steps"], display: "footsteps" },
  { q: "I have keys but open no locks.", answers: ["piano", "a piano", "keyboard", "a keyboard"], display: "piano / keyboard" },
  { q: "What has a neck but no head?", answers: ["bottle", "a bottle"], display: "a bottle" },
  { q: "I am cut apart in July, sold by the pound, yet I flew faster than sound.", answers: ["avro arrow", "the avro arrow", "arrow", "the arrow", "cf105", "cf 105"], display: "Avro Arrow" },
  { q: "I left with 109 secrets and came back with a hood.", answers: ["igor gouzenko", "gouzenko", "igor"], display: "Igor Gouzenko" },
  { q: "I came for the ice but left over the wall.", answers: ["lucien rivard", "rivard"], display: "Lucien Rivard" },
  { q: "What can you catch but not throw?", answers: ["a cold", "cold", "the cold"], display: "a cold" },
  { q: "Forward I am heavy, backward I am not.", answers: ["ton", "a ton", "one ton"], display: "ton" },
];

// sortKey: chronological order. Labels do NOT show the date (that is the puzzle); `when` is the checker's key.
export const TIMELINE_EVENTS: { id: string; label: string; when: string; sortKey: number }[] = [
  { id: "gouzenko", label: "Gouzenko defects", when: "Sept 1945", sortKey: 1945.7 },
  { id: "commission", label: "Royal Commission created", when: "Feb 1946", sortKey: 1946.1 },
  { id: "unveiled", label: "Arrow unveiled (same day as Sputnik)", when: "Oct 1957", sortKey: 1957.8 },
  { id: "blackfriday", label: "Black Friday: Arrow cancelled", when: "Feb 1959", sortKey: 1959.1 },
  { id: "rivard", label: "Rivard escapes from Bordeaux Jail", when: "Mar 1965", sortKey: 1965.2 },
  { id: "favreau", label: "Guy Favreau resigns", when: "June 1965", sortKey: 1965.45 },
  { id: "wma", label: "War Measures Act invoked", when: "16 Oct 1970", sortKey: 1970.79 },
  { id: "emergencies", label: "Emergencies Act replaces the War Measures Act", when: "1988", sortKey: 1988 },
];

// scandal: 1 Gouzenko, 2 Avro, 3 Rivard, 4 October. Shown only to teams currently on a DIFFERENT stage.
export const LIE_SETS: { scandal: number; truths: [string, string]; lie: string }[] = [
  { scandal: 1, truths: ["He took 109 documents.", "13 suspects were held secretly at Rockcliffe Barracks."], lie: "The RCMP welcomed him on his first night." },
  { scandal: 2, truths: ["First flight was 25 Mar 1958.", "Scrap was sold at 6.5¢ a pound."], lie: "Two Mark 2 Arrows flew before cancellation." },
  { scandal: 3, truths: ["The Dorion report was 149 pages.", "He was recaptured near Châteauguay."], lie: "He escaped in December 1964." },
  { scandal: 4, truths: ["James Cross was held 59 days.", "89% of English-speaking Canadians supported the War Measures Act."], lie: "The War Measures Act was proclaimed on 5 October." },
  { scandal: 1, truths: ["Fred Rose was an MP.", "The jury deliberated 31 minutes."], lie: "Fred Rose was sentenced to 20 years." },
  { scandal: 4, truths: ["Laporte was kidnapped in Saint-Lambert.", "Tommy Douglas opposed the Act."], lie: "The FLQ was founded in 1970." },
];

export const SKETCH_OBJECTS = ["a garden hose", "a fighter jet", "a spy's hood", "a typewriter", "a satellite", "a ransom note", "a blowtorch", "a prison wall"];
