"use client";
import { fmtTime } from "@/components/wheel";
import { SLOT_META, type CheckerSpinView } from "@/lib/types";

/** Checker-side card for one active twist: result, instructions, secret answer key, timer and PASS / FAIL / SKIP. */
export function TwistPanel({ spin, serverNow, act }: { spin: CheckerSpinView; serverNow: number; act: (action: string, extra?: object) => void }) {
  const m = SLOT_META[spin.slot];
  const revealed = serverNow >= spin.resultAt;
  const limit = spin.timeLimitSec;
  const elapsed = Math.max(0, (serverNow - spin.timerStartedAt) / 1000);
  const looping = spin.sliceId === "DEAD_DROP_RIDDLE" || spin.sliceId === "TIMELINE_SCRAMBLE";
  const remaining = limit ? (looping ? limit - (elapsed % limit) : limit - elapsed) : null;
  const failLabel = spin.sliceId === "REENACTMENT" ? "WRONG GUESS: RE-ACT" : spin.sliceId === "HANDLER_DUEL" ? "TEAM LOST: REMATCH" : "FAIL: TRY AGAIN";
  const perform = spin.sliceId === "SPY_BALLAD" && remaining !== null && remaining <= 0;

  return (
    <div className={`rounded border-l-[10px] p-3 shadow ${spin.isSabotage ? "bg-red-950 text-red-50" : "paper"}`} style={{ borderColor: m.hex }}>
      <div className="flex items-center justify-between gap-2">
        <b className="text-lg">{spin.teamName}</b>
        <span className="rounded px-2 py-0.5 text-sm font-bold" style={{ background: m.hex, color: m.text }}>{m.label}</span>
      </div>
      {!revealed ? (
        <p className="my-3 text-center font-stamp text-xl pulse">🎡 Wheel spinning on the projector… {Math.max(0, Math.ceil((spin.resultAt - serverNow) / 1000))}s</p>
      ) : (
        <>
          <div className="mt-1 flex items-center gap-2 font-stamp text-2xl">
            <span>{spin.emoji}</span><span className={spin.isSabotage ? "text-red-400" : "text-red-800"}>{spin.label}</span>
            {spin.attempt > 0 && <span className="text-sm">(attempt {spin.attempt + 1})</span>}
          </div>
          {spin.fizzled && <p className="text-sm italic">☠ SABOTAGE came up but nobody was eligible, so the wheel re-spun.</p>}
          <p className="mt-1 text-lg leading-snug">{spin.instructions}</p>
          {remaining !== null && (
            <div className={`my-2 text-center font-stamp text-5xl tabular-nums ${remaining <= 0 ? "blink text-red-600" : remaining <= 10 ? "text-red-600" : ""}`}>
              {perform ? "🎤 PERFORM!" : remaining <= 0 ? "TIME!" : fmtTime(remaining)}
            </div>
          )}
          {!spin.isSabotage && (
            <div className="mt-2 space-y-1 rounded bg-black/10 p-2 text-sm">
              <div><b>PASS WHEN:</b> {spin.passCriteria}</div>
              {spin.answerKey && <div className="rounded bg-green-700/20 p-1"><b>🔑 ANSWER KEY:</b> {spin.answerKey}</div>}
              {spin.secret && <div className="rounded bg-amber-300 p-2 text-center text-xl font-bold text-black">🤫 Show ONLY the artist: {spin.secret}</div>}
            </div>
          )}
          {spin.sliceId === "SPY_INTERROGATION" && (
            <div className="mt-2 flex items-center justify-center gap-3">
              <button onClick={() => act("counter", { delta: -1 })} className="h-12 w-12 rounded bg-black/70 text-2xl text-white">−</button>
              <div className="w-28 text-center font-stamp text-4xl">{spin.counter} / 5</div>
              <button onClick={() => act("counter", { delta: 1 })} className="h-12 rounded bg-green-700 px-5 text-xl font-bold text-white active:scale-95">+1 FACT</button>
            </div>
          )}
          {spin.isSabotage ? (
            <div className="mt-2">
              <p className="mb-2 font-bold">☠ Choose a victim for {spin.teamName}:</p>
              {spin.targets.length === 0 && <p className="text-sm">Nobody is eligible any more. Press SKIP to give the clue.</p>}
              <div className="grid grid-cols-2 gap-2">
                {spin.targets.map((t) => (
                  <button key={t.id} onClick={() => confirm(`${spin.teamName} sabotages ${t.name}?`) && act("pick_target", { targetId: t.id })}
                    className="rounded border-4 border-black py-4 font-stamp text-lg active:scale-95" style={{ background: SLOT_META[t.slot].hex, color: SLOT_META[t.slot].text }}>{t.name}</button>
                ))}
              </div>
              <button onClick={() => confirm("Skip the sabotage and release the clue?") && act("skip")} className="mt-2 w-full rounded bg-neutral-600 py-2 text-white">SKIP</button>
            </div>
          ) : (
            <div className="mt-3 grid grid-cols-2 gap-2">
              <button onClick={() => act("pass")} className="rounded bg-green-700 py-4 font-stamp text-xl text-white active:scale-95">✅ PASS</button>
              <button onClick={() => act("fail")} className="rounded bg-red-700 py-4 font-stamp text-base leading-tight text-white active:scale-95">❌ {failLabel}</button>
              <button onClick={() => confirm("Skip this twist and unlock the clue?") && act("skip")} className="col-span-2 rounded bg-neutral-600 py-2 text-sm text-white">SKIP (override)</button>
            </div>
          )}
        </>
      )}
    </div>
  );
}
