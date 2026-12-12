"use client";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { api, getToken, isBadToken } from "@/lib/client";
import { SLOT_META, SLOTS, type Slot } from "@/lib/types";

interface Clue { stage: number; slot: Slot; question: string; answers: string[]; spot: string; code: string }
interface Data {
  stages: { stage: number; title: string; digit: number }[];
  clues: Clue[];
  combination: string;
  accessCodes: { team: string; host: string; checker: string };
}

export default function PrintPage() {
  const router = useRouter();
  const [d, setD] = useState<Data | null>(null);
  const [err, setErr] = useState("");
  const [attempt, setAttempt] = useState(0);

  // Works for the host or the checker; a temporary error offers a retry instead of signing out.
  useEffect(() => {
    let cancelled = false;
    (async () => {
      setErr("");
      const tokens = [getToken("host"), getToken("checker")].filter((t): t is string => !!t);
      if (!tokens.length) return router.replace("/");
      let last = null;
      for (const token of tokens) {
        last = await api<Data>("/api/printables", "GET", undefined, { token });
        if (cancelled) return;
        if (last.ok) return setD(last.data as Data);
        if (!isBadToken(last)) break;
      }
      if (last && isBadToken(last)) router.replace("/");
      else setErr(last?.data.error ?? "Could not load printables");
    })();
    return () => {
      cancelled = true;
    };
  }, [router, attempt]);

  if (!d) {
    return (
      <main className="p-8 text-center font-stamp text-2xl">
        {err ? (
          <>
            <p className="text-red-600">{err}</p>
            <button onClick={() => setAttempt((n) => n + 1)} className="mt-4 rounded bg-neutral-900 px-5 py-2 text-white">Retry</button>
          </>
        ) : "LOADING FILES…"}
      </main>
    );
  }
  const title = (s: number) => d.stages.find((x) => x.stage === s)!.title;
  const clueOf = (stage: number, slot: Slot) => d.clues.find((c) => c.stage === stage && c.slot === slot)!;

  return (
    <div className="min-h-screen bg-white text-black">
      <div className="no-print sticky top-0 z-10 flex flex-wrap items-center justify-between gap-3 bg-neutral-900 p-3 text-white">
        <div>
          <b>Printables</b> — 16 question cards, 16 code cards, 1 cheat sheet.
          <span className="ml-2 rounded bg-amber-400 px-2 py-1 text-sm font-bold text-black">In Chrome&apos;s print dialog, turn ON “Background graphics”.</span>
        </div>
        <button onClick={() => window.print()} className="rounded bg-red-700 px-5 py-2 font-bold">🖨 Print</button>
      </div>

      {/* Question cards */}
      {d.stages.map((s) => (
        <section key={"q" + s.stage} className="print-page p-[0.4in]">
          <h2 className="no-print mb-2 font-bold">Question cards — Case file {s.stage}</h2>
          <div className="grid grid-cols-2 gap-[0.2in]">
            {SLOTS.map((slot) => {
              const m = SLOT_META[slot];
              const c = clueOf(s.stage, slot);
              return (
                <div key={slot} className="flex h-[4.9in] flex-col overflow-hidden rounded-lg border-4 border-black bg-[#f4ead0]">
                  <div className="px-4 py-3 text-center font-stamp text-2xl tracking-widest" style={{ background: m.hex, color: m.text }}>
                    TEAM {m.label} · CASE FILE {s.stage} of 4
                  </div>
                  <div className="px-4 pt-3 text-center font-stamp text-xl text-red-800">{s.title}</div>
                  <div className="flex flex-1 items-center px-5 text-center font-type text-[22px] leading-snug">{c.question}</div>
                  <div className="px-4 pb-3 text-center font-type text-sm text-black/70">Enter your answer on your terminal.</div>
                  <div className="h-5" style={{ background: m.hex }} />
                </div>
              );
            })}
          </div>
        </section>
      ))}

      {/* Code cards */}
      {d.stages.map((s) => (
        <section key={"c" + s.stage} className="print-page p-[0.4in]">
          <h2 className="no-print mb-2 font-bold">Code cards — Case file {s.stage}</h2>
          <div className="grid grid-cols-2 gap-[0.2in]">
            {SLOTS.map((slot) => {
              const m = SLOT_META[slot];
              const c = clueOf(s.stage, slot);
              return (
                <div key={slot} className="relative flex h-[4.9in] flex-col overflow-hidden rounded-lg border-4 border-black bg-[#f4ead0]">
                  <div className="px-4 py-3 text-center font-stamp text-2xl tracking-widest" style={{ background: m.hex, color: m.text }}>TEAM {m.label}</div>
                  <div className="mt-2 text-center">
                    <span className="inline-block -rotate-6 border-4 border-red-700 px-3 py-1 font-stamp text-3xl tracking-widest text-red-700">CLASSIFIED</span>
                  </div>
                  <div className="flex flex-1 items-center justify-center font-stamp text-[88px] leading-none tracking-[0.12em]">{c.code}</div>
                  <div className="px-4 text-center font-type text-lg">{m.label} · CASE FILE {s.stage} of 4</div>
                  <div className="mt-2 px-3 pb-3 text-center font-type text-[11px] text-black/60">Place: {c.spot}</div>
                  <div className="h-4" style={{ background: m.hex }} />
                </div>
              );
            })}
          </div>
        </section>
      ))}

      {/* Cheat sheet */}
      <section className="print-page p-[0.4in]">
        <h1 className="font-stamp text-3xl">GAME MASTER CHEAT SHEET — <span className="text-red-700">TOP SECRET</span></h1>
        <p className="mt-1 font-type text-base">
          Access codes: Team <b>{d.accessCodes.team}</b> · Host <b>{d.accessCodes.host}</b> · Checker <b>{d.accessCodes.checker}</b> &nbsp;|&nbsp; Lock combination: <b className="text-2xl">{d.combination}</b>
        </p>
        <table className="mt-3 w-full border-collapse text-[10px] leading-tight">
          <thead>
            <tr className="bg-black text-white">
              {["Team", "Stg", "Question", "Answer", "Hiding spot", "Code", "Digit"].map((h) => <th key={h} className="border border-black px-1 py-1 text-left">{h}</th>)}
            </tr>
          </thead>
          <tbody>
            {d.clues.map((c) => {
              const m = SLOT_META[c.slot];
              return (
                <tr key={c.stage + c.slot}>
                  <td className="border border-black px-1 py-1 font-bold" style={{ background: m.hex, color: m.text }}>{m.label}</td>
                  <td className="border border-black px-1 py-1">{c.stage}</td>
                  <td className="border border-black px-1 py-1">{c.question}</td>
                  <td className="border border-black px-1 py-1">{c.answers[0]}</td>
                  <td className="border border-black px-1 py-1">{c.spot}</td>
                  <td className="border border-black px-1 py-1 font-mono text-[13px] font-bold">{c.code}</td>
                  <td className="border border-black px-1 py-1 text-center text-[13px] font-bold">{d.stages.find((x) => x.stage === c.stage)!.digit}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
        <p className="mt-3 font-type text-xs">Cases: {d.stages.map((s) => `${s.stage}. ${title(s.stage)} → ${s.digit}`).join("  ·  ")}</p>
      </section>
    </div>
  );
}
