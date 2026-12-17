"use client";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { api, getToken, isBadToken } from "@/lib/client";
import { SLOT_META, SLOTS, type Slot } from "@/lib/types";

interface Clue { title: string; digit: number; stage: number; slot: Slot; question: string; answers: string[]; spot: string; code: string }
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
  const [colour, setColour] = useState(false);
  useEffect(() => { setColour(new URLSearchParams(window.location.search).get("mode") === "colour"); }, []);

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

  const chunk = <T,>(a: T[], n: number) => Array.from({ length: Math.ceil(a.length / n) }, (_, i) => a.slice(i * n, i * n + n));
  const ordered = [...d.clues].sort((a, b) => a.stage - b.stage || SLOTS.indexOf(a.slot) - SLOTS.indexOf(b.slot));
  const pages = chunk(ordered, 6); // 6 landscape cards per portrait page (2 x 3)

  return (
    <div className="min-h-screen bg-neutral-300 text-black print:bg-white">
      <div className="no-print sticky top-0 z-10 flex flex-wrap items-center justify-between gap-3 bg-neutral-900 p-3 text-white">
        <div>
          <b>Printables</b> — 16 question cards, 16 code cards (6 per page), 1 cheat sheet. {colour ? "Colour version: coloured border and band per team." : "Plain black & white version."} <a className="ml-1 underline" href={colour ? "/print" : "/print?mode=colour"}>Switch to {colour ? "black & white" : "colour"}</a>.
          <span className="ml-2 rounded bg-amber-400 px-2 py-1 text-sm font-bold text-black">Tip: Print dialog → Scale 100%, Margins “Default/None”.</span>
        </div>
        <button onClick={() => window.print()} className="rounded bg-red-700 px-5 py-2 font-bold">🖨 Print</button>
      </div>

      {(["q", "c"] as const).flatMap((kind) =>
        pages.map((cards, pi) => (
          <section key={kind + pi} className="sheet">
            <div className="card-grid">
              {cards.map((c) => {
                const m = SLOT_META[c.slot];
                const t = c.title;
                return kind === "q" ? (
                  <div key={c.stage + c.slot} className="card" style={colour ? { border: `6px solid ${m.hex}`, outline: "none", padding: "0.12in 0.16in" } : undefined}>
                    {colour && <div className="-mx-[0.16in] -mt-[0.12in] mb-2 py-1 text-center font-stamp text-[15px] tracking-widest" style={{ background: m.hex, color: m.text }}>{m.label}</div>}
                    <div className="text-center font-stamp text-[15px] tracking-wide whitespace-nowrap">TEAM {m.label} · CASE FILE {c.stage} of 4</div>
                    <div className="mt-1 text-center font-stamp text-[13px]">{t}</div>
                    <div className="flex flex-1 items-center text-center font-type text-[19px] leading-snug">{c.question}</div>
                    <div className="text-center font-type text-[11px]">Enter your answer on your terminal.</div>
                  </div>
                ) : (
                  <div key={c.stage + c.slot} className="card" style={colour ? { border: `6px solid ${m.hex}`, outline: "none", padding: "0.12in 0.16in" } : undefined}>
                    {colour && <div className="-mx-[0.16in] -mt-[0.12in] mb-2 py-1 text-center font-stamp text-[15px] tracking-widest" style={{ background: m.hex, color: m.text }}>{m.label}</div>}
                    <div className="text-center font-stamp text-[17px] tracking-widest">TEAM {m.label}</div>
                    <div className="mt-1 text-center">
                      <span className="inline-block -rotate-3 border-[3px] border-black px-2 py-0.5 font-stamp text-[20px] tracking-widest">CLASSIFIED</span>
                    </div>
                    <div className="flex flex-1 items-center justify-center font-stamp text-[60px] leading-none tracking-[0.1em]">{c.code}</div>
                    <div className="text-center font-type text-[13px]">{m.label} · CASE FILE {c.stage} of 4</div>
                    <div className="mt-1 text-center font-type text-[10px]">Place: {c.spot}</div>
                  </div>
                );
              })}
            </div>
          </section>
        )),
      )}

      {/* Cheat sheet */}
      <section className="sheet">
        <h1 className="font-stamp text-3xl">GAME MASTER CHEAT SHEET — TOP SECRET</h1>
        <p className="mt-1 font-type text-base">
          Access codes: Team <b>{d.accessCodes.team}</b> · Host <b>{d.accessCodes.host}</b> · Checker <b>{d.accessCodes.checker}</b> &nbsp;|&nbsp; Lock combination: <b className="text-2xl">{d.combination}</b>
        </p>
        <table className="mt-3 w-full border-collapse text-[10px] leading-tight">
          <thead>
            <tr className="bg-black text-white">
              {["Team", "Stg", "Case", "Question", "Answer", "Hiding spot", "Code", "Digit"].map((h) => <th key={h} className="border border-black px-1 py-1 text-left">{h}</th>)}
            </tr>
          </thead>
          <tbody>
            {d.clues.map((c) => (
              <tr key={c.stage + c.slot}>
                <td className="border border-black px-1 py-1 font-bold">{SLOT_META[c.slot].label}</td>
                <td className="border border-black px-1 py-1">{c.stage}</td>
                <td className="border border-black px-1 py-1">{c.title}</td>
                <td className="border border-black px-1 py-1">{c.question}</td>
                <td className="border border-black px-1 py-1">{c.answers[0]}</td>
                <td className="border border-black px-1 py-1">{c.spot}</td>
                <td className="border border-black px-1 py-1 font-mono text-[13px] font-bold">{c.code}</td>
                <td className="border border-black px-1 py-1 text-center text-[13px] font-bold">{c.digit}</td>
              </tr>
            ))}
          </tbody>
        </table>
        <p className="mt-3 font-type text-xs">Each team works a different scandal at the same time (rotating). Digit by step, same for every team: {d.stages.map((s) => `step ${s.stage} → ${s.digit}`).join("  ·  ")}</p>
      </section>
    </div>
  );
}
