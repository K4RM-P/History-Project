"use client";
import { useEffect, useRef, useState } from "react";
import { motion, Reorder } from "framer-motion";
import { api } from "@/lib/client";
import { fmtTime } from "@/components/wheel";
import { buzzSound, sirenSound, unlockAudio, winTwistSound } from "@/lib/sound";
import type { Puzzle, TeamView } from "@/lib/types";

type Me = TeamView["me"];
type Post = (body: Record<string, unknown>) => Promise<{ ok: boolean; data: Record<string, unknown> & { error?: string } }>;

export function TeamTwist({ me, serverNow, refresh }: { me: Me; serverNow: number; refresh: () => void }) {
  const tw = me.twist;
  const sab = me.sabotage;
  const [msg, setMsg] = useState("");
  const sirened = useRef<number | null>(null);

  useEffect(() => {
    if (sab && sirened.current !== sab.at) {
      sirened.current = sab.at;
      unlockAudio();
      if (serverNow - sab.at < 20000) sirenSound(4);
      if (navigator.vibrate && (navigator as Navigator & { userActivation?: { hasBeenActive: boolean } }).userActivation?.hasBeenActive) navigator.vibrate([300, 150, 300, 150, 300]);
    }
  }, [sab, serverNow]);

  const post: Post = async (body) => {
    unlockAudio();
    const r = await api<Record<string, unknown>>("/api/team/twist", "POST", body, "team");
    if (!r.ok) setMsg(r.data.error ?? "Error");
    else if (r.data.correct === true) { setMsg(""); winTwistSound(); }
    else if (r.data.correct === false) { setMsg("WRONG!"); buzzSound(); }
    refresh();
    return r as never;
  };

  // Sabotaged and not yet spinning: full-screen flashing alarm.
  if (sab && !tw) {
    return (
      <div className="fixed inset-0 z-[70] flex flex-col items-center justify-center p-6 text-center">
        <motion.div className="absolute inset-0" animate={{ backgroundColor: ["#450a0a", "#dc2626", "#450a0a"] }} transition={{ repeat: Infinity, duration: 0.9 }} />
        <div className="relative">
          <div className="text-7xl">🚨</div>
          <div className="mt-3 font-stamp text-4xl tracking-wide text-white sm:text-6xl" style={{ textShadow: "0 0 20px #000" }}>SABOTAGED BY {sab.byName.toUpperCase()}!</div>
          <div className="mt-6 font-stamp text-3xl text-yellow-200 sm:text-5xl">Report to the checker NOW</div>
          <p className="mt-6 font-type text-lg text-white/80">Your device is locked until you complete your sabotage twist.</p>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {sab && (
        <motion.div animate={{ backgroundColor: ["#7f1d1d", "#dc2626", "#7f1d1d"] }} transition={{ repeat: Infinity, duration: 1.2 }} className="rounded-lg border-4 border-black p-3 text-center font-stamp text-xl text-white">
          🚨 SABOTAGED BY {sab.byName.toUpperCase()}: complete this twist to continue
        </motion.div>
      )}
      {tw && !tw.revealed && (
        <div className="terminal rounded-md border-2 border-phos/40 p-8 text-center">
          <motion.div className="text-7xl" animate={{ rotate: 360 }} transition={{ repeat: Infinity, duration: 1, ease: "linear" }}>🎡</motion.div>
          <p className="mt-3 font-stamp text-2xl tracking-widest pulse">THE WHEEL IS SPINNING…</p>
          <p className="mt-2 text-lg">Watch the projector!</p>
        </div>
      )}
      {tw && tw.revealed && (
        <>
          <div className="rounded-lg border-4 border-amber-500 bg-[#1b1408] p-4 text-center">
            <div className="text-6xl">{tw.emoji}</div>
            <div className={`font-stamp text-3xl tracking-wide ${tw.isSabotage ? "text-red-500" : "text-amber-300"}`}>{tw.label}</div>
            {tw.attempt > 0 && <div className="stamp-text mt-1 text-sm">Attempt {tw.attempt + 1}</div>}
          </div>
          <div className="paper rounded-md border-2 border-black/50 p-4 text-lg leading-snug shadow-xl">{tw.instructions}</div>
          {tw.timeLimitSec && <TeamTimer tw={tw} serverNow={serverNow} />}
          {tw.isSabotage ? (
            <div className="terminal rounded-md border-2 border-red-500 p-4 text-center font-stamp text-xl">☠ You landed SABOTAGE! Choose your victim at the checker.</div>
          ) : tw.puzzle ? (
            <Puzzle puzzle={tw.puzzle} lockedUntil={tw.lockedUntil} serverNow={serverNow} post={post} />
          ) : (
            <div className="terminal rounded-md border-2 border-phos/50 p-4 text-center font-stamp text-xl">Complete your challenge at the checker.</div>
          )}
          {msg && <p className="text-center font-stamp text-2xl text-red-400">{msg}</p>}
        </>
      )}
    </div>
  );
}

function TeamTimer({ tw, serverNow }: { tw: NonNullable<Me["twist"]>; serverNow: number }) {
  const limit = tw.timeLimitSec!;
  const el = Math.max(0, (serverNow - tw.timerStartedAt) / 1000);
  const loop = tw.puzzle?.type === "riddle" || tw.puzzle?.type === "timeline";
  const rem = loop ? limit - (el % limit) : limit - el;
  return <div className={`text-center font-stamp text-5xl tabular-nums ${rem <= 10 ? "text-red-400" : "text-amber-100"}`}>{rem <= 0 ? "TIME!" : fmtTime(rem)}</div>;
}

function Lock({ lockedUntil, serverNow }: { lockedUntil: number | null; serverNow: number }) {
  const left = lockedUntil ? Math.ceil((lockedUntil - serverNow) / 1000) : 0;
  return left > 0 ? <p className="text-center font-stamp text-xl text-red-400">LOCKED {left}s</p> : null;
}

function Puzzle({ puzzle, lockedUntil, serverNow, post }: { puzzle: Puzzle; lockedUntil: number | null; serverNow: number; post: Post }) {
  const locked = !!lockedUntil && serverNow < lockedUntil;
  switch (puzzle.type) {
    case "cipher": return <Cipher p={puzzle} locked={locked} lockedUntil={lockedUntil} serverNow={serverNow} post={post} />;
    case "riddle": return <Riddle p={puzzle} locked={locked} lockedUntil={lockedUntil} serverNow={serverNow} post={post} />;
    case "timeline": return <Timeline p={puzzle} locked={locked} lockedUntil={lockedUntil} serverNow={serverNow} post={post} />;
    case "lies": return (
      <div className="space-y-2">
        <p className="text-center font-stamp text-xl text-amber-100">Tap the LIE</p>
        {puzzle.statements.map((s, i) => (
          <button key={s} disabled={locked} onClick={() => post({ action: "lie", index: i })} className="terminal w-full rounded border-2 border-phos/50 p-4 text-left text-lg disabled:opacity-40">{i + 1}. {s}</button>
        ))}
        <Lock lockedUntil={lockedUntil} serverNow={serverNow} />
      </div>
    );
    case "memory": return <Memory p={puzzle} post={post} />;
  }
}

function Cipher({ p, locked, lockedUntil, serverNow, post }: { p: Extract<Puzzle, { type: "cipher" }>; locked: boolean; lockedUntil: number | null; serverNow: number; post: Post }) {
  const [v, setV] = useState("");
  return (
    <form onSubmit={(e) => { e.preventDefault(); if (v.trim()) { post({ action: "cipher", answer: v }); setV(""); } }} className="space-y-3">
      <div className="terminal rounded p-4 text-center">
        <div className="text-sm opacity-70">INTERCEPTED TRANSMISSION</div>
        <div className="font-stamp tracking-[0.15em]" style={{ fontSize: `min(3rem, ${Math.floor(78 / p.cipher.length)}vw)` }}>{p.cipher}</div>
        <div className="mt-2 text-sm">Hint: the real word starts with <b className="text-2xl">{p.hint}</b></div>
      </div>
      <input value={v} onChange={(e) => setV(e.target.value.toUpperCase())} disabled={locked} autoCapitalize="characters" autoComplete="off" className="terminal w-full rounded border-2 border-phos/50 px-3 py-3 text-center text-3xl tracking-widest outline-none disabled:opacity-40" placeholder="DECODED WORD" />
      <button disabled={locked || !v.trim()} className="w-full rounded bg-stamp py-3 font-stamp text-2xl text-white disabled:opacity-40">DECODE</button>
      <Lock lockedUntil={lockedUntil} serverNow={serverNow} />
    </form>
  );
}

function Riddle({ p, locked, lockedUntil, serverNow, post }: { p: Extract<Puzzle, { type: "riddle" }>; locked: boolean; lockedUntil: number | null; serverNow: number; post: Post }) {
  const [v, setV] = useState("");
  useEffect(() => setV(""), [p.q]);
  return (
    <form onSubmit={(e) => { e.preventDefault(); if (v.trim()) { post({ action: "riddle", answer: v }); setV(""); } }} className="space-y-3">
      <div className="terminal rounded p-4 text-center text-2xl leading-snug">📮 {p.q}</div>
      <input value={v} onChange={(e) => setV(e.target.value)} disabled={locked} autoComplete="off" className="terminal w-full rounded border-2 border-phos/50 px-3 py-3 text-center text-2xl outline-none disabled:opacity-40" placeholder="your guess" />
      <button disabled={locked || !v.trim()} className="w-full rounded bg-stamp py-3 font-stamp text-2xl text-white disabled:opacity-40">GUESS (1 per 15s)</button>
      <Lock lockedUntil={lockedUntil} serverNow={serverNow} />
    </form>
  );
}

function Timeline({ p, locked, lockedUntil, serverNow, post }: { p: Extract<Puzzle, { type: "timeline" }>; locked: boolean; lockedUntil: number | null; serverNow: number; post: Post }) {
  const sig = p.events.map((e) => e.id).join(",");
  const [items, setItems] = useState(p.events);
  useEffect(() => setItems(p.events), [sig]); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <div className="space-y-3">
      <p className="text-center text-sm text-amber-100/70">Drag (or use ▲▼) to order from EARLIEST (top) to LATEST (bottom)</p>
      <Reorder.Group axis="y" values={items} onReorder={setItems} className="space-y-2">
        {items.map((e, i) => (
          <Reorder.Item key={e.id} value={e} className="terminal flex touch-none items-center justify-between gap-2 rounded border-2 border-phos/50 p-3 text-lg">
            <span><b>{i + 1}.</b> {e.label}</span>
            <span className="flex gap-1">
              <button type="button" disabled={i === 0} onClick={() => { const a = [...items]; [a[i - 1], a[i]] = [a[i], a[i - 1]]; setItems(a); }} className="rounded border border-phos/60 px-2 disabled:opacity-30">▲</button>
              <button type="button" disabled={i === items.length - 1} onClick={() => { const a = [...items]; [a[i + 1], a[i]] = [a[i], a[i + 1]]; setItems(a); }} className="rounded border border-phos/60 px-2 disabled:opacity-30">▼</button>
            </span>
          </Reorder.Item>
        ))}
      </Reorder.Group>
      <button disabled={locked} onClick={() => post({ action: "timeline", order: items.map((e) => e.id) })} className="w-full rounded bg-stamp py-3 font-stamp text-2xl text-white disabled:opacity-40">LOCK IN ORDER</button>
      <Lock lockedUntil={lockedUntil} serverNow={serverNow} />
    </div>
  );
}

function Memory({ p, post }: { p: Extract<Puzzle, { type: "memory" }>; post: Post }) {
  const [phase, setPhase] = useState<"idle" | "show" | "input">("idle");
  const [pattern, setPattern] = useState<number[]>([]);
  const [sel, setSel] = useState<number[]>([]);
  const [flash, setFlash] = useState(4000);

  async function ready() {
    const r = await post({ action: "memory_start" });
    const d = r.data as { pattern?: number[]; flashMs?: number };
    if (r.ok && d.pattern) {
      setPattern(d.pattern); setFlash(d.flashMs ?? 4000); setSel([]); setPhase("show");
      setTimeout(() => setPhase("input"), d.flashMs ?? 4000);
    }
  }
  async function submit() {
    const r = await post({ action: "memory", cells: sel });
    if (r.ok) { setPhase("idle"); setPattern([]); setSel([]); }
  }
  const lit = phase === "show" ? pattern : sel;
  void flash;
  return (
    <div className="space-y-3">
      <p className="text-center font-stamp text-xl text-amber-100">Attempts left on this pattern: {p.triesLeft}</p>
      <div className="mx-auto grid max-w-xs grid-cols-5 gap-2">
        {Array.from({ length: 25 }, (_, i) => (
          <button key={i} disabled={phase !== "input"} onClick={() => setSel((s) => (s.includes(i) ? s.filter((x) => x !== i) : [...s, i]))}
            className={`aspect-square rounded border-2 transition ${lit.includes(i) ? "border-amber-200 bg-amber-300 shadow-[0_0_14px_#fcd34d]" : "border-phos/40 bg-black/60"}`} />
        ))}
      </div>
      {phase === "idle" && <button onClick={ready} className="w-full rounded bg-stamp py-3 font-stamp text-2xl text-white">{p.shownRecently ? "SHOW AGAIN (still in window)" : "READY: SHOW ME"}</button>}
      {phase === "show" && <p className="text-center font-stamp text-2xl pulse text-amber-200">MEMORISE! 7 cells…</p>}
      {phase === "input" && (
        <button onClick={submit} className="w-full rounded bg-stamp py-3 font-stamp text-2xl text-white">SUBMIT ({sel.length}/7 selected)</button>
      )}
    </div>
  );
}
