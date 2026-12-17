"use client";
import { useEffect, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { api, useGameState } from "@/lib/client";
import { TeamTwist } from "@/components/TeamTwist";
import { useServerNow } from "@/components/wheel";
import { Banners, ColorBadge, Reconnecting, Stamp } from "@/components/ui";
import { SLOT_META } from "@/lib/types";
import { buzzSound, stampSound, unlockAudio } from "@/lib/sound";

export default function TeamPage() {
  const { state, reconnecting, refresh, lastError, offlineSince } = useGameState("team");
  const [input, setInput] = useState("");
  const [msg, setMsg] = useState<{ text: string; kind: "bad" | "info" } | null>(null);
  const [busy, setBusy] = useState(false);
  const [now, setNow] = useState(() => Date.now());
  const wheelNow = useServerNow(state?.now);
  const [skew, setSkew] = useState(0);

  useEffect(() => {
    if (state) setSkew(state.now - Date.now());
  }, [state]);
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 250);
    return () => clearInterval(t);
  }, []);

  const me = state?.me;
  const stateKey = me ? `${me.stage}-${me.state}` : "";
  // Clear the input and message when the team moves to a new state.
  useEffect(() => {
    setInput("");
    setMsg(null);
    if (me?.state === "waiting_clue" || me?.state === "finished") stampSound();
  }, [stateKey]); // eslint-disable-line react-hooks/exhaustive-deps
  const [lastLocked, setLastLocked] = useState<number | null>(null);
  useEffect(() => {
    if (me?.lockedUntil && me.lockedUntil !== lastLocked) {
      setLastLocked(me.lockedUntil);
      setMsg({ text: "INCORRECT", kind: "bad" });
      buzzSound();
    }
  }, [me?.lockedUntil, lastLocked]);
  useEffect(() => {
    if (me?.state === "searching") setMsg(null);
  }, [me?.state]);

  if (!state || !me) {
    return <main className="flex min-h-screen items-center justify-center font-stamp text-3xl tracking-widest text-amber-100/70">DECRYPTING…<Reconnecting show={reconnecting} error={lastError} since={offlineSince} /></main>;
  }

  const meta = SLOT_META[me.slot];
  const serverNow = now + skew;
  const lockLeft = me.lockedUntil ? Math.max(0, Math.ceil((me.lockedUntil - serverNow) / 1000)) : 0;

  async function submitAnswer(e: React.FormEvent) {
    e.preventDefault();
    unlockAudio();
    if (busy || lockLeft > 0 || !input.trim()) return;
    setBusy(true);
    setMsg(null);
    const r = await api<{ result?: string }>("/api/team/answer", "POST", { answer: input }, "team");
    setBusy(false);
    if (!r.ok) setMsg({ text: r.data.error ?? "Error", kind: "bad" });
    refresh();
  }
  async function submitCode(e: React.FormEvent) {
    e.preventDefault();
    if (busy || !input.trim()) return;
    setBusy(true);
    setMsg(null);
    const r = await api<{ correct?: boolean }>("/api/team/code", "POST", { code: input }, "team");
    setBusy(false);
    if (!r.ok) setMsg({ text: r.data.error ?? "Error", kind: "bad" });
    else if (!r.data.correct) {
      buzzSound();
      setMsg({ text: "Wrong code, try again", kind: "bad" });
      setInput("");
    }
    refresh();
  }

  let body: React.ReactNode;
  const twistMode = state.status !== "ended" && state.status !== "lobby" && (!!me.twist || !!me.sabotage);
  if (twistMode) {
    body = <TeamTwist me={me} serverNow={wheelNow} refresh={refresh} />;
  } else if (state.status === "ended") {
    const won = state.winnerName === me.name;
    body = (
      <div className="text-center">
        <Stamp className="text-5xl">{won ? "Mission accomplished" : "Mission over"}</Stamp>
        <p className="mt-6 text-3xl text-amber-100">Winner:</p>
        <p className="mt-2 font-stamp text-5xl tracking-wide" style={{ color: meta.hex }}>{state.winnerName}</p>
      </div>
    );
  } else if (state.status === "lobby") {
    body = (
      <div className="text-center">
        <p className="font-stamp text-4xl tracking-widest text-amber-100 pulse">AWAITING ORDERS</p>
        <p className="mt-4 text-lg text-amber-100/70">Your unit: <b>{me.name}</b></p>
        <p className="mt-2 text-amber-100/60">Collect your <b style={{ color: meta.hex }}>{meta.label}</b> folder when the host starts the game.</p>
      </div>
    );
  } else if (me.state === "finished") {
    body = (
      <div className="text-center">
        <p className="text-xl text-amber-100/80">ALL CASES CRACKED. LOCK COMBINATION:</p>
        <div className="my-6 flex justify-center gap-3 sm:gap-5">
          {me.digits.map((d, i) => (
            <motion.div key={i} initial={{ scale: 3, opacity: 0, rotate: -20 }} animate={{ scale: 1, opacity: 1, rotate: 0 }} transition={{ delay: i * 0.25, type: "spring", stiffness: 260, damping: 16 }}
              className="paper flex h-28 w-20 items-center justify-center rounded-lg border-4 border-black/70 font-stamp text-7xl shadow-xl sm:h-36 sm:w-28 sm:text-8xl">
              {d}
            </motion.div>
          ))}
        </div>
        <motion.p animate={{ scale: [1, 1.08, 1] }} transition={{ repeat: Infinity, duration: 0.8 }} className="font-stamp text-4xl tracking-wider text-red-500 sm:text-6xl">
          REPORT TO THE CHECKER TO UNLOCK THE VAULT!
        </motion.p>
      </div>
    );
  } else if (me.state === "waiting_clue") {
    const digit = me.digits[me.digits.length - 1];
    body = (
      <div className="text-center">
        <p className="text-xl text-amber-100/80">CASE FILE {me.stage} — CRACKED</p>
        <div className="relative mx-auto my-6 flex h-52 w-44 items-center justify-center">
          <motion.div initial={{ scale: 0.2, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} transition={{ type: "spring", stiffness: 300, damping: 14 }}
            className="paper flex h-full w-full items-center justify-center rounded-lg border-4 border-black/70 font-stamp text-9xl shadow-2xl">
            {digit}
          </motion.div>
          <motion.div initial={{ scale: 4, opacity: 0, rotate: -30 }} animate={{ scale: 1, opacity: 0.95, rotate: -14 }} transition={{ delay: 0.3, type: "spring", stiffness: 400, damping: 18 }}
            className="absolute -bottom-3 -right-10">
            <Stamp className="text-3xl">Cracked</Stamp>
          </motion.div>
        </div>
        <p className="mb-2 text-sm text-amber-100/60">Digits so far: {me.digits.join(" ")}</p>
        <p className="font-stamp text-3xl tracking-wide text-amber-100 sm:text-4xl">Report to HQ for your next file</p>
        <p className="mt-2 text-amber-100/60 pulse">Wait for the game master to hand it over…</p>
      </div>
    );
  } else if (me.state === "searching") {
    body = (
      <form onSubmit={submitCode} className="space-y-4">
        <div className="paper rounded-md border-2 border-black/50 p-4 shadow-xl">
          <div className="text-xs uppercase tracking-widest text-black/60">Intel confirmed. Hiding spot:</div>
          <div className="mt-1 text-2xl font-bold sm:text-3xl">{me.spot}</div>
        </div>
        <p className="text-amber-100/80">Find your <b style={{ color: meta.hex }}>{meta.label}</b> code card and type the 4-letter code.</p>
        <input autoFocus value={input} onChange={(e) => setInput(e.target.value.toUpperCase().slice(0, 8))} maxLength={8} autoCapitalize="characters" autoComplete="off" spellCheck={false}
          className="terminal w-full rounded border-2 border-phos/50 px-3 py-3 text-center text-5xl tracking-[0.4em] outline-none" placeholder="____" />
        <button disabled={busy || !input.trim()} className="w-full rounded bg-stamp py-3 font-stamp text-2xl tracking-widest text-white transition active:scale-95 disabled:opacity-40">SUBMIT CODE</button>
      </form>
    );
  } else if (me.state === "reviewing") {
    body = (
      <div className="terminal rounded-md border-2 border-phos/40 p-6 text-center">
        <p className="font-stamp text-3xl tracking-widest pulse">UNDER REVIEW</p>
        <p className="mt-3 text-lg">A game master is checking your answer…</p>
      </div>
    );
  } else {
    body = (
      <form onSubmit={submitAnswer} className="space-y-4">
        <div className="manila rounded-md border-2 border-black/40 p-4 shadow-xl">
          <p className="text-lg text-black/80">Read the question on your <b style={{ color: meta.hex === "#facc15" ? "#a16207" : meta.hex }}>{meta.label}</b> card, then type your answer.</p>
        </div>
        <textarea autoFocus value={input} onChange={(e) => setInput(e.target.value.slice(0, 200))} rows={2} disabled={lockLeft > 0}
          onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); void submitAnswer(e as unknown as React.FormEvent); } }}
          className="terminal w-full resize-none rounded border-2 border-phos/50 px-3 py-3 text-2xl outline-none disabled:opacity-40" placeholder="> type your answer_" />
        <button disabled={busy || lockLeft > 0 || !input.trim()} className="w-full rounded bg-stamp py-3 font-stamp text-2xl tracking-widest text-white transition active:scale-95 disabled:opacity-40">
          {lockLeft > 0 ? `LOCKED ${lockLeft}s` : "SUBMIT ANSWER"}
        </button>
      </form>
    );
  }

  const inGame = state.status !== "lobby" && state.status !== "ended" && me.state !== "finished" && me.state !== "waiting_clue";
  return (
    <main className="mx-auto min-h-screen max-w-xl p-4 pt-8">
      <Banners testMode={state.testMode} status={state.status} />
      <Reconnecting show={reconnecting} error={lastError} since={offlineSince} />
      <div className="mb-4 rounded-lg border-4 border-black/70 p-3 text-center shadow-lg" style={{ background: meta.hex, color: meta.text }}>
        <div className="font-stamp text-4xl tracking-[0.2em] sm:text-6xl">TEAM {meta.label}</div>
        <div className="text-sm opacity-80">{me.name}</div>
      </div>
      {state.status !== "lobby" && state.status !== "ended" && (
        <div className="mb-4">
          <h1 className="font-stamp text-2xl tracking-wide text-amber-100 sm:text-3xl">CASE FILE {me.stage} of 4: {me.caseTitle}</h1>
        </div>
      )}
      <AnimatePresence mode="wait">
        <motion.div key={stateKey + state.status} initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} transition={{ duration: 0.18 }}>
          {body}
        </motion.div>
      </AnimatePresence>
      {inGame && msg && (
        <motion.p key={msg.text + lastLocked} initial={{ scale: 1.4, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} className={`mt-4 text-center font-stamp text-3xl tracking-widest ${msg.kind === "bad" ? "text-red-500" : "text-phos"}`}>
          {msg.text}
        </motion.p>
      )}
      {state.status === "lobby" && <div className="mt-10 flex justify-center"><ColorBadge slot={me.slot} big /></div>}
    </main>
  );
}
