"use client";
import { useEffect, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { api, clearToken, useGameState } from "@/lib/client";
import { Banners, Reconnecting, Stamp } from "@/components/ui";
import { SLOT_META } from "@/lib/types";
import { stampSound, unlockAudio } from "@/lib/sound";
import { Finale } from "@/components/Finale";
import { SabotageBanner, WheelOverlay } from "@/components/WheelOverlay";
import { fmtTime, useServerNow } from "@/components/wheel";

type Panel = null | "winner" | "remove" | "log";

export default function HostPage() {
  const { state, reconnecting, refresh, lastError, offlineSince } = useGameState("host");
  const seen = useRef<Set<string> | null>(null);
  const serverNow = useServerNow(state?.now, !!state?.spin);
  const [cracked, setCracked] = useState<Record<string, number>>({});
  const [celebrate, setCelebrate] = useState(false);
  const [introKey, setIntroKey] = useState<string | null>(null); // set when a NEW winner event arrives -> play the full film
  const [open, setOpen] = useState(true);
  const [panel, setPanel] = useState<Panel>(null);
  const [err, setErr] = useState("");

  useEffect(() => {
    const u = () => unlockAudio();
    window.addEventListener("pointerdown", u);
    window.addEventListener("keydown", u);
    return () => { window.removeEventListener("pointerdown", u); window.removeEventListener("keydown", u); };
  }, []);

  // Play animations for events we haven't seen. The first load only records them.
  useEffect(() => {
    if (!state) return;
    if (!seen.current) {
      seen.current = new Set(state.events.map((e) => e.id));
      if (state.status === "ended") setCelebrate(true);
      return;
    }
    for (const e of state.events) {
      if (seen.current.has(e.id)) continue;
      seen.current.add(e.id);
      if (e.type === "stage_clear") {
        stampSound();
        setCracked((c) => ({ ...c, [e.teamId]: Date.now() }));
        setTimeout(() => setCracked((c) => { const n = { ...c }; delete n[e.teamId]; return n; }), 2600);
      } else if (e.type === "winner") {
        setIntroKey(e.id);
        setCelebrate(true);
      }
    }
    if (state.status !== "ended") setCelebrate(false);
  }, [state]);

  async function post(path: string, payload: object = {}) {
    setErr("");
    const r = await api(path, "POST", payload, "host");
    if (!r.ok) setErr(r.data.error ?? "Error");
    refresh();
    return r;
  }

  if (!state) return <main className="flex min-h-screen items-center justify-center font-stamp text-4xl text-amber-100/70">CONNECTING…<Reconnecting show={reconnecting} error={lastError} since={offlineSince} /></main>;

  const running = state.status === "running";
  const paused = state.status === "paused";
  const lobby = state.status === "lobby";

  return (
    <main className="relative min-h-screen overflow-hidden px-6 pb-40 pt-10">
      <Banners testMode={state.testMode} status="running" />
      <Reconnecting show={reconnecting} error={lastError} since={offlineSince} />

      <header className="flex items-start justify-between">
        <div>
          <motion.div animate={{ opacity: [1, 0.5, 1] }} transition={{ repeat: Infinity, duration: 2 }}>
            <Stamp className="text-5xl sm:text-7xl">Top Secret</Stamp>
          </motion.div>
          <h1 className="mt-8 font-stamp text-3xl tracking-[0.2em] text-amber-100 sm:text-5xl">COLD WAR CASE FILES</h1>
        </div>
        <div className="flex items-center gap-2 rounded bg-black/50 px-3 py-2 text-lg">
          <span className={`inline-block h-4 w-4 rounded-full ${state.checkerConnected ? "bg-green-500 shadow-[0_0_10px_#22c55e]" : "bg-red-600"}`} />
          {state.checkerConnected ? "Checker connected" : "Checker offline"}
        </div>
      </header>

      <section className="mx-auto mt-10 grid max-w-6xl gap-6 sm:grid-cols-2">
        {state.teams.length === 0 && <p className="col-span-2 text-center font-stamp text-4xl tracking-widest text-amber-100/50 pulse">AWAITING AGENTS…</p>}
        <AnimatePresence>
          {state.teams.map((t) => {
            const m = SLOT_META[t.slot];
            return (
              <motion.div key={t.id} layout initial={{ opacity: 0, scale: 0.7, rotate: -4 }}
                animate={cracked[t.id] ? { opacity: 1, scale: [1, 1.07, 1, 1.05, 1], rotate: 0 } : { opacity: 1, scale: 1, rotate: 0 }}
                exit={{ opacity: 0, scale: 0.6 }} transition={{ duration: 0.6 }}
                className="relative flex min-h-[10rem] items-center justify-center overflow-hidden rounded-xl border-[6px] border-black/70 p-6 shadow-2xl"
                style={{ background: m.hex, color: m.text }}>
                <span className="break-words text-center font-stamp text-5xl leading-tight tracking-wide sm:text-6xl">{t.name}</span>
                {(t.twisting || t.sabotaged) && (
                  <span className="absolute right-3 top-2 flex gap-2 text-5xl drop-shadow-lg">
                    {t.twisting && <motion.span animate={{ rotate: 360 }} transition={{ repeat: Infinity, duration: 3, ease: "linear" }} title="mid-twist">🎡</motion.span>}
                    {t.sabotaged && <motion.span animate={{ scale: [1, 1.25, 1] }} transition={{ repeat: Infinity, duration: 0.8 }} title="sabotaged">☠</motion.span>}
                  </span>
                )}
                <AnimatePresence>
                  {cracked[t.id] && (
                    <motion.div key="flash" initial={{ opacity: 0 }} animate={{ opacity: [0, 0.85, 0] }} transition={{ duration: 0.7 }} className="absolute inset-0 bg-white" />
                  )}
                  {cracked[t.id] && (
                    <motion.div key="stamp" initial={{ scale: 5, opacity: 0, rotate: -35 }} animate={{ scale: 1, opacity: 1, rotate: -12 }} exit={{ opacity: 0, scale: 1.2 }}
                      transition={{ type: "spring", stiffness: 380, damping: 16 }} className="absolute inset-0 flex items-center justify-center bg-black/40">
                      <Stamp className="bg-black/30 text-5xl sm:text-7xl">Case cracked</Stamp>
                    </motion.div>
                  )}
                </AnimatePresence>
              </motion.div>
            );
          })}
        </AnimatePresence>
      </section>

      <AnimatePresence>
        {state.wheelEnabled && state.spin && state.wheel && !celebrate && (
          <WheelOverlay key={`${state.spin.teamId}-${state.spin.spunAt}`} spin={state.spin} wheel={state.wheel} serverNow={serverNow} sound />
        )}
      </AnimatePresence>
      <SabotageBanner banner={state.banner} serverNow={serverNow} sound />

      {celebrate && state.winner && state.finale && (
        <Finale
          key={introKey ?? "static"}
          winnerName={state.winner.name}
          slot={state.teams.find((t) => t.id === state.winner!.teamId)?.slot ?? "A"}
          cases={state.finale.cases}
          combination={state.finale.combination}
          intro={introKey !== null}
        />
      )}

      {/* Control bar */}
      <div className="fixed bottom-0 left-0 right-0 z-[70]">
        <button onClick={() => setOpen((o) => !o)} className="mx-auto block rounded-t bg-neutral-800 px-4 py-1 text-xs text-amber-100/80">{open ? "▼ hide controls" : "▲ controls"}</button>
        {open && (
          <div className="border-t-2 border-neutral-600 bg-neutral-900/95 p-3">
            {err && <p className="mb-2 text-center text-red-400">{err}</p>}
            <div className="flex flex-wrap items-center justify-center gap-2 text-lg">
              {lobby && <Btn color="bg-green-700" onClick={() => { unlockAudio(); stampSound(); post("/api/host/start"); }}>▶ Start Game</Btn>}
              {running && <Btn color="bg-amber-600" onClick={() => post("/api/host/pause")}>⏸ Pause</Btn>}
              {paused && <Btn color="bg-green-700" onClick={() => post("/api/host/resume")}>▶ Resume</Btn>}
              <Btn color={state.testMode ? "bg-amber-500 text-black" : "bg-neutral-700"} onClick={() => post("/api/host/test-mode", { on: !state.testMode })}>Test mode: {state.testMode ? "ON" : "OFF"}</Btn>
              <Btn color={state.wheelEnabled ? "bg-fuchsia-700" : "bg-neutral-700"} onClick={() => post("/api/host/wheel", { on: !state.wheelEnabled })}>🎡 Wheel: {state.wheelEnabled ? "ON" : "OFF"}</Btn>
              {state.wheelEnabled && <Btn color="bg-neutral-700" onClick={() => setPanel(panel === "log" ? null : "log")}>📜 Twist log</Btn>}
              {!lobby && <Btn color="bg-yellow-700" onClick={() => setPanel(panel === "winner" ? null : "winner")}>🏆 Declare Winner</Btn>}
              {lobby && state.teams.length > 0 && <Btn color="bg-neutral-700" onClick={() => setPanel(panel === "remove" ? null : "remove")}>Remove team</Btn>}
              <Btn color="bg-neutral-700" onClick={() => window.open("/print", "_blank")}>🖨 Printables (B&amp;W)</Btn>
              <Btn color="bg-indigo-700" onClick={() => window.open("/print?mode=colour", "_blank")}>🎨 Printables (Colour)</Btn>
              <Btn color="bg-red-800" onClick={() => { if (confirm("Reset the game? All teams will be removed and their devices return to the access screen.")) { setPanel(null); post("/api/host/reset"); } }}>Reset</Btn>
              <Btn color="bg-neutral-800" onClick={() => { if (confirm("Sign this device out of the host screen?")) { clearToken("host"); location.href = "/"; } }}>Sign out</Btn>
            </div>
            {panel === "log" && (
              <div className="mt-3 max-h-[38vh] overflow-y-auto rounded bg-black/60 p-3 text-sm">
                <div className="mb-2 flex flex-wrap gap-3">
                  {state.teams.map((t) => (
                    <span key={t.id} className="rounded px-3 py-1 font-bold" style={{ background: SLOT_META[t.slot].hex, color: SLOT_META[t.slot].text }}>
                      {t.name}: ☠ sabotaged {t.sabotageCount}×{t.sabotaged ? " (now)" : ""}
                    </span>
                  ))}
                </div>
                {state.activeTwists.length > 0 && (
                  <div className="mb-2 flex flex-wrap items-center gap-2">
                    <b>Active twists:</b>
                    {state.activeTwists.map((a) => (
                      <button key={a.teamId} onClick={() => confirm(`Force-PASS "${a.twistName}" for ${a.teamName}?`) && post("/api/host/twist-pass", { teamId: a.teamId })}
                        className="rounded bg-green-700 px-3 py-1 font-bold text-white">Force PASS: {a.teamName} · {a.twistName}</button>
                    ))}
                  </div>
                )}
                <table className="w-full text-left">
                  <thead><tr className="text-amber-100/60"><th>Team</th><th>Twist</th><th>Time spent</th><th>Result</th></tr></thead>
                  <tbody>
                    {[...state.twistLog].reverse().map((l) => (
                      <tr key={l.id} className="border-t border-white/10">
                        <td className="py-1">{l.teamName}</td><td>{l.twistName}</td><td>{fmtTime((l.endedAt - l.startedAt) / 1000)}</td>
                        <td>{l.result === "passed" ? "✅ passed" : l.result === "forced" ? "⚙ force-passed" : l.result === "skipped" ? "⏭ skipped" : l.result === "sabotage" ? "☠ sabotage used" : "wheel off"}</td>
                      </tr>
                    ))}
                    {state.twistLog.length === 0 && <tr><td colSpan={4} className="py-2 text-amber-100/50">No twists yet.</td></tr>}
                  </tbody>
                </table>
              </div>
            )}
            {panel && panel !== "log" && (
              <div className="mt-3 flex flex-wrap items-center justify-center gap-2">
                <span className="text-amber-100/70">{panel === "winner" ? "Winner:" : "Remove:"}</span>
                {state.teams.map((t) => (
                  <button key={t.id} className="rounded px-4 py-2 font-bold" style={{ background: SLOT_META[t.slot].hex, color: SLOT_META[t.slot].text }}
                    onClick={async () => {
                      if (panel === "winner") {
                        const msg = t.finished ? `Declare ${t.name} the winner?` : `${t.name} has not finished all 4 cases. Declare them the winner anyway?`;
                        if (!confirm(msg)) return;
                        unlockAudio();
                        await post("/api/host/winner", { teamId: t.id });
                      } else {
                        await post("/api/host/remove-team", { teamId: t.id });
                      }
                      setPanel(null);
                    }}>{t.name}</button>
                ))}
              </div>
            )}
          </div>
        )}
      </div>
    </main>
  );
}

function Btn({ children, onClick, color }: { children: React.ReactNode; onClick: () => void; color: string }) {
  return <button onClick={onClick} className={`rounded px-4 py-2 font-bold text-white transition active:scale-95 ${color}`}>{children}</button>;
}
