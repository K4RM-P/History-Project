"use client";
import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { api, useGameState } from "@/lib/client";
import { Banners, ColorBadge, Reconnecting } from "@/components/ui";
import { SLOT_META, type CheckerView } from "@/lib/types";
import { beepSound, unlockAudio } from "@/lib/sound";
import { TwistPanel } from "@/components/TwistPanel";
import { useServerNow } from "@/components/wheel";

export default function CheckerPage() {
  const { state, reconnecting, refresh, lastError, offlineSince } = useGameState("checker");
  const [sound, setSound] = useState(false);
  const seen = useRef<Set<string> | null>(null);
  const [err, setErr] = useState("");
  const [unlockOpen, setUnlockOpen] = useState(false);
  const serverNow = useServerNow(state?.now);

  // Ping for each new review / clue request (not on the first load).
  useEffect(() => {
    if (!state) return;
    const ids = [...state.reviews.map((r) => "r" + r.id), ...state.clues.map((c) => `c${c.teamId}${c.nextStage}`), ...state.teams.filter((t) => t.needsSpin === "sabotage").map((t) => `s${t.id}${t.sabotagedBy}`)];
    if (seen.current) {
      const fresh = ids.filter((i) => !seen.current!.has(i));
      if (fresh.length) {
        if (sound) beepSound();
        if (navigator.vibrate && (navigator as Navigator & { userActivation?: { hasBeenActive: boolean } }).userActivation?.hasBeenActive) navigator.vibrate(200);
      }
    }
    seen.current = new Set(ids);
  }, [state, sound]);

  async function post(path: string, payload: object) {
    setErr("");
    const r = await api(path, "POST", payload, "checker");
    if (!r.ok) setErr(r.data.error ?? "Error");
    refresh();
  }
  async function winner(teamId: string, name: string, finished: boolean) {
    if (!finished && !confirm(`${name} has not finished all 4 cases. Declare them the winner anyway?`)) return;
    if (finished && !confirm(`Declare ${name} the winner?`)) return;
    await post("/api/host/winner", { teamId });
  }

  if (!state) return <main className="flex min-h-screen items-center justify-center font-stamp text-3xl text-amber-100/70">CONNECTING…<Reconnecting show={reconnecting} error={lastError} since={offlineSince} /></main>;

  return (
    <main className="mx-auto min-h-screen max-w-2xl space-y-5 p-3 pt-8">
      <Banners testMode={state.testMode} status={state.status === "paused" ? "running" : state.status} />
      <Reconnecting show={reconnecting} error={lastError} since={offlineSince} />
      <header className="flex items-center justify-between">
        <h1 className="font-stamp text-2xl tracking-widest text-amber-100">CHECKER</h1>
        <div className="flex items-center gap-2 text-sm">
          <span className="rounded bg-black/50 px-2 py-1 uppercase">{state.status}</span>
          {!sound ? (
            <button onClick={() => { unlockAudio(); setSound(true); beepSound(); }} className="rounded bg-amber-400 px-3 py-1 font-bold text-black">Tap to enable sound</button>
          ) : <span className="text-phos">🔊 sound on</span>}
          <Link href="/print" className="underline">Print</Link>
        </div>
      </header>
      {state.status === "running" && (
        <button onClick={() => setUnlockOpen(true)} className="w-full rounded-lg border-4 border-black bg-amber-400 py-4 font-stamp text-3xl tracking-[0.3em] text-black shadow-lg active:scale-95">
          🔓 UNLOCK
        </button>
      )}
      {unlockOpen && <UnlockModal teams={state.teams} onClose={() => { setUnlockOpen(false); refresh(); }} />}
      {err && <p className="rounded bg-red-900 p-2 text-center">{err}</p>}
      {state.winner && <p className="rounded bg-green-900 p-2 text-center font-stamp text-xl">WINNER: {state.winner.name}</p>}

      <section>
        <h2 className="mb-2 font-stamp text-xl tracking-widest text-amber-100">REVIEW QUEUE ({state.reviews.length})</h2>
        {state.reviews.length === 0 && <p className="text-amber-100/50">Nothing to review.</p>}
        <div className="space-y-3">
          {state.reviews.map((r) => (
            <div key={r.id} className="paper rounded border-l-[10px] p-3 shadow" style={{ borderColor: SLOT_META[r.slot].hex }}>
              <div className="flex items-center justify-between"><b>{r.teamName}</b><span className="text-sm">{SLOT_META[r.slot].label} · Stage {r.stage}</span></div>
              <div className="mt-2 text-sm text-black/60">Their answer</div>
              <div className="rounded bg-black/10 p-2 text-xl break-words">{r.submitted}</div>
              <div className="mt-2 text-sm text-black/60">Correct answer</div>
              <div className="rounded bg-green-700/15 p-2 text-xl">{r.correct}</div>
              <div className="mt-3 grid grid-cols-2 gap-3">
                <button onClick={() => post("/api/checker/review", { reviewId: r.id, decision: "accept" })} className="rounded bg-green-700 py-3 font-stamp text-xl text-white active:scale-95">ACCEPT</button>
                <button onClick={() => post("/api/checker/review", { reviewId: r.id, decision: "reject" })} className="rounded bg-red-700 py-3 font-stamp text-xl text-white active:scale-95">REJECT</button>
              </div>
            </div>
          ))}
        </div>
      </section>

      <section>
        <h2 className="mb-2 font-stamp text-xl tracking-widest text-amber-100">🎡 WHEEL TWISTS</h2>
        {state.teams.filter((t) => t.twist || t.needsSpin === "sabotage").length === 0 && <p className="text-amber-100/50">No twists in progress.</p>}
        <div className="space-y-3">
          {state.teams.filter((t) => t.needsSpin === "sabotage").map((t) => (
            <div key={"sab" + t.id} className="rounded border-4 border-red-600 bg-red-950 p-3 text-red-50">
              <div className="font-stamp text-xl">☠ {t.name} was SABOTAGED by {t.sabotagedBy}</div>
              <p className="text-sm">Input is locked on their device. When they arrive, spin for their sabotage twist.</p>
              <button onClick={() => post("/api/checker/spin", { teamId: t.id })} className="mt-2 w-full rounded bg-red-600 py-4 font-stamp text-2xl tracking-widest text-white active:scale-95">🎡 SPIN THE WHEEL</button>
            </div>
          ))}
          {state.teams.filter((t) => t.twist).map((t) => (
            <TwistPanel key={t.id + t.twist!.spunAt} spin={t.twist!} serverNow={serverNow} act={(action, extra) => post("/api/checker/twist", { teamId: t.id, action, ...extra })} />
          ))}
        </div>
      </section>

      <section>
        <h2 className="mb-2 font-stamp text-xl tracking-widest text-amber-100">NEEDS CLUE ({state.clues.length})</h2>
        {state.clues.length === 0 && <p className="text-amber-100/50">No teams waiting.</p>}
        <div className="space-y-3">
          {state.clues.map((c) => (
            <div key={c.teamId} className="manila flex items-center justify-between gap-3 rounded border-l-[10px] p-3 shadow" style={{ borderColor: SLOT_META[c.slot].hex }}>
              <div>
                <div className="text-lg font-bold">Give {SLOT_META[c.slot].label} the Stage {c.nextStage} card</div>
                <div className="text-sm text-black/60">{c.teamName}</div>
              </div>
              {c.gate === "spin" ? (
                <button onClick={() => post("/api/checker/spin", { teamId: c.teamId })} className="rounded bg-fuchsia-700 px-4 py-4 font-stamp text-xl leading-tight text-white shadow-lg active:scale-95">🎡 SPIN THE<br />WHEEL</button>
              ) : c.gate ? (
                <span className="rounded bg-black/30 px-3 py-2 text-center text-sm font-bold">{c.gate === "twist" ? "Twist in progress…" : "Sabotage twist first"}</span>
              ) : (
                <button onClick={() => post("/api/checker/clue-given", { teamId: c.teamId })} className="rounded bg-black px-4 py-3 font-stamp text-lg text-amber-100 active:scale-95">CLUE GIVEN</button>
              )}
            </div>
          ))}
        </div>
      </section>

      <section>
        <h2 className="mb-2 font-stamp text-xl tracking-widest text-amber-100">TEAM STATUS</h2>
        <div className="grid gap-3 sm:grid-cols-2">
          {state.teams.map((t) => (
            <div key={t.id} className="terminal rounded border-2 p-3" style={{ borderColor: SLOT_META[t.slot].hex }}>
              <div className="flex items-center justify-between"><b className="truncate">{t.name}</b><ColorBadge slot={t.slot} /></div>
              <div className="mt-1">Stage {t.stage}/4 · {t.state.replace("_", " ")}{t.twist ? " · 🎡 twist" : ""}{t.sabotagedBy ? " · ☠ sabotaged" : ""}</div>
              {state.wheelEnabled && <div className="text-xs opacity-70">Sabotaged {t.sabotageCount}×</div>}
              <div className="text-sm opacity-70">Digits: {t.digits.length ? t.digits.join(" ") : "—"}</div>
              <div className="mt-2 grid grid-cols-2 gap-2 text-sm">
                <button onClick={() => confirm(`Skip stage for ${t.name}?`) && post("/api/checker/override", { teamId: t.id, action: "skip_stage" })} className="rounded border border-phos/60 py-2 active:bg-phos/20">Skip stage</button>
                <button onClick={() => confirm(`Reset current stage for ${t.name}?`) && post("/api/checker/override", { teamId: t.id, action: "reset_stage" })} className="rounded border border-phos/60 py-2 active:bg-phos/20">Reset stage</button>
              </div>
              {state.status !== "lobby" && (
                <button onClick={() => winner(t.id, t.name, t.state === "finished")} className="mt-2 w-full rounded border border-amber-400/70 py-2 text-sm text-amber-300 active:bg-amber-400/20">Declare winner</button>
              )}
            </div>
          ))}
          {state.teams.length === 0 && <p className="text-amber-100/50">No teams yet.</p>}
        </div>
      </section>
    </main>
  );
}

function UnlockModal({ teams, onClose }: { teams: CheckerView["teams"]; onClose: () => void }) {
  const [teamId, setTeamId] = useState<string | null>(null);
  const [code, setCode] = useState("");
  const [msg, setMsg] = useState("");
  const [busy, setBusy] = useState(false);
  const team = teams.find((t) => t.id === teamId);

  async function submit(c: string) {
    if (!teamId || busy) return;
    setBusy(true);
    setMsg("");
    const r = await api<{ correct?: boolean }>("/api/checker/unlock", "POST", { teamId, code: c }, "checker");
    setBusy(false);
    if (!r.ok) setMsg(r.data.error ?? "Error");
    else if (!r.data.correct) {
      setMsg("WRONG COMBINATION");
      setCode("");
    } else onClose();
  }
  function press(k: string) {
    if (k === "⌫") return setCode((c) => c.slice(0, -1));
    const n = (code + k).slice(0, 4);
    setCode(n);
    if (n.length === 4) void submit(n);
  }

  return (
    <div className="fixed inset-0 z-[80] flex items-center justify-center overflow-y-auto bg-black/90 p-3">
      <div className="terminal w-full max-w-sm rounded-xl border-4 border-amber-400 p-4">
        <div className="mb-3 flex items-center justify-between">
          <h2 className="font-stamp text-2xl tracking-widest">🔓 UNLOCK THE VAULT</h2>
          <button onClick={onClose} className="rounded border border-phos/60 px-3 py-1">✕</button>
        </div>
        {!team ? (
          <>
            <p className="mb-2">Which team is at the vault?</p>
            <div className="grid grid-cols-2 gap-2">
              {teams.map((t) => (
                <button key={t.id} onClick={() => { setTeamId(t.id); setMsg(""); }} className="rounded border-4 border-black/70 px-2 py-4 font-stamp text-lg"
                  style={{ background: SLOT_META[t.slot].hex, color: SLOT_META[t.slot].text }}>
                  {t.name}
                  <div className="text-xs opacity-80">{t.state === "finished" ? "all 4 digits ✔" : `stage ${t.stage}/4`}</div>
                </button>
              ))}
            </div>
            {msg && <p className="mt-3 text-center font-stamp text-xl text-red-500">{msg}</p>}
          </>
        ) : (
          <>
            <button onClick={() => { setTeamId(null); setCode(""); setMsg(""); }} className="mb-2 text-sm underline">← change team</button>
            <div className="mb-2 rounded p-2 text-center font-stamp text-xl" style={{ background: SLOT_META[team.slot].hex, color: SLOT_META[team.slot].text }}>{team.name}</div>
            <p className="text-center">Enter the 4-digit combination</p>
            <div className="my-2 text-center text-5xl tracking-[0.5em]">{(code + "····").slice(0, 4)}</div>
            <div className="h-8 text-center font-stamp text-xl text-red-500">{msg || (busy ? "CHECKING…" : "")}</div>
            <div className="grid grid-cols-3 gap-2">
              {["1", "2", "3", "4", "5", "6", "7", "8", "9", "", "0", "⌫"].map((k, i) => k ? (
                <button key={i} onClick={() => press(k)} disabled={busy} className="rounded border-2 border-phos/40 bg-black/40 py-3 text-2xl active:bg-phos/20">{k}</button>
              ) : <span key={i} />)}
            </div>
          </>
        )}
      </div>
    </div>
  );
}
