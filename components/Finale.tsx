"use client";
import { useEffect, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { SLOT_META, type Slot } from "@/lib/types";
import { CASE_DUR, CASE_START, DIAL_LOCKS, END, OPEN_AT, VAULT_START } from "@/lib/finaleTimeline";
import { finaleMusic } from "@/lib/sound";

interface Props {
  winnerName: string;
  slot: Slot;
  cases: { stage: number; title: string; tagline: string; digit: number }[];
  combination: string;
  intro: boolean; // true = play the full 15 s film, false = jump straight to the final shot
}

const SCANLINES = "repeating-linear-gradient(0deg, rgba(0,0,0,0.18) 0 2px, transparent 2px 4px)";

export function Finale({ winnerName, slot, cases, combination, intro }: Props) {
  const [t, setT] = useState(intro ? 0 : END);
  const started = useRef(false);

  useEffect(() => {
    if (!intro || started.current) return;
    started.current = true;
    finaleMusic();
    const t0 = Date.now();
    const id = setInterval(() => {
      const e = Date.now() - t0;
      setT(Math.min(e, END));
      if (e >= END) clearInterval(id);
    }, 60);
    return () => clearInterval(id);
  }, [intro]);

  const playing = t < END;
  const caseIdx = t >= CASE_START && t < VAULT_START ? Math.floor((t - CASE_START) / CASE_DUR) : -1;
  const scene = t < CASE_START ? "intro" : t < VAULT_START ? "case" : t < OPEN_AT ? "vault" : "win";
  const team = SLOT_META[slot];

  return (
    <div className={`fixed inset-0 overflow-hidden bg-black ${playing ? "z-[80]" : "z-50"}`} style={{ fontFamily: "var(--font-type)" }}>
      {/* backgrounds */}
      <Backdrop scene={scene} caseIdx={caseIdx} />

      {/* vault persists from the vault scene into the win scene so the door can split open */}
      {t >= VAULT_START && <Vault open={t >= OPEN_AT} locked={t - VAULT_START} combination={combination} showDials={scene === "vault"} />}

      <AnimatePresence mode="wait">
        {scene === "intro" && <Intro key="intro" />}
        {scene === "case" && caseIdx >= 0 && <CaseScene key={"c" + caseIdx} idx={caseIdx} cases={cases} />}
        {scene === "win" && <Win key="win" name={winnerName} slot={slot} hex={team.hex} text={team.text} combination={combination} />}
      </AnimatePresence>

      {/* cinematic furniture */}
      <motion.div className="pointer-events-none absolute inset-x-0 top-0 bg-black" initial={{ height: 0 }} animate={{ height: "8vh" }} transition={{ duration: 0.8 }} />
      <motion.div className="pointer-events-none absolute inset-x-0 bottom-0 bg-black" initial={{ height: 0 }} animate={{ height: "8vh" }} transition={{ duration: 0.8 }} />
      <div className="pointer-events-none absolute inset-0" style={{ background: SCANLINES, mixBlendMode: "multiply" }} />
      <div className="pointer-events-none absolute inset-0" style={{ background: "radial-gradient(ellipse at center, transparent 55%, rgba(0,0,0,0.65) 100%)" }} />
    </div>
  );
}

function Backdrop({ scene, caseIdx }: { scene: string; caseIdx: number }) {
  const hues = ["#7a1512", "#12347a", "#14602c", "#7a5c12"]; // red, blue, green, amber: one per case
  if (scene === "win") {
    return (
      <div className="absolute inset-0" style={{ background: "radial-gradient(circle at center, #fff4b0 0%, #e0a21a 25%, #3b1a05 70%, #000 100%)" }}>
        <motion.div className="absolute left-1/2 top-1/2 h-[220vmax] w-[220vmax] -translate-x-1/2 -translate-y-1/2" animate={{ rotate: 360 }} transition={{ repeat: Infinity, duration: 24, ease: "linear" }}
          style={{ background: "repeating-conic-gradient(rgba(255,240,170,0.28) 0deg 8deg, transparent 8deg 20deg)", WebkitMaskImage: "radial-gradient(circle, #000 0%, transparent 60%)", maskImage: "radial-gradient(circle, #000 0%, transparent 60%)" }} />
      </div>
    );
  }
  if (scene === "case") {
    return <motion.div key={caseIdx} className="absolute inset-0" initial={{ opacity: 0.4 }} animate={{ opacity: 1 }}
      style={{ background: `radial-gradient(circle at 50% 40%, ${hues[Math.max(0, caseIdx)]} 0%, #0a0806 75%)` }} />;
  }
  if (scene === "vault") return <div className="absolute inset-0" style={{ background: "radial-gradient(circle at center, #1f2a33 0%, #05070a 80%)" }} />;
  return <div className="absolute inset-0 bg-[#030603]" />;
}

function Intro() {
  const text = "> ALL FOUR CASE FILES CRACKED";
  const [n, setN] = useState(0);
  useEffect(() => {
    const id = setInterval(() => setN((x) => Math.min(text.length, x + 1)), 1500 / text.length);
    return () => clearInterval(id);
  }, [text.length]);
  return (
    <motion.div className="absolute inset-0 flex flex-col items-center justify-center" exit={{ opacity: 0 }} transition={{ duration: 0.15 }}>
      <motion.div className="absolute h-[70vmin] w-[70vmin] rounded-full border-2 border-phos/40" initial={{ scale: 0.2, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} transition={{ duration: 0.8 }}
        style={{ background: "conic-gradient(from 0deg, rgba(109,255,138,0.0) 0deg, rgba(109,255,138,0.35) 60deg, transparent 61deg)" }}>
        <motion.div className="h-full w-full rounded-full" animate={{ rotate: 360 }} transition={{ repeat: Infinity, duration: 1.6, ease: "linear" }}
          style={{ background: "conic-gradient(from 0deg, transparent 0deg, rgba(109,255,138,0.5) 50deg, transparent 51deg)" }} />
      </motion.div>
      <motion.div initial={{ scale: 3, opacity: 0, rotate: -20 }} animate={{ scale: 1, opacity: 1, rotate: -6 }} transition={{ type: "spring", stiffness: 300, damping: 15 }} className="stamp-text mb-[4vh] text-[5vw]">Top Secret</motion.div>
      <div className="font-type text-[3.2vw] tracking-widest text-phos" style={{ textShadow: "0 0 14px #6dff8a" }}>
        {text.slice(0, n)}<span className="blink">█</span>
      </div>
    </motion.div>
  );
}

function CaseScene({ idx, cases }: { idx: number; cases: Props["cases"] }) {
  const c = cases[idx];
  return (
    <motion.div className="absolute inset-0" exit={{ opacity: 0 }} transition={{ duration: 0.1 }}
      animate={{ x: [0, -14, 12, -8, 5, 0], y: [0, 8, -10, 5, -2, 0] }}>
      {/* impact flash */}
      <motion.div className="absolute inset-0 bg-white" initial={{ opacity: 0.9 }} animate={{ opacity: 0 }} transition={{ duration: 0.4 }} />
      <div className="absolute inset-0 flex items-center justify-center px-[5vw]">
        <motion.div initial={{ x: "-120vw", rotate: -28, scale: 1.3 }} animate={{ x: 0, rotate: -2.5, scale: 1 }} transition={{ type: "spring", stiffness: 260, damping: 18 }}
          className="manila relative flex w-full max-w-[88vw] items-center gap-[3vw] rounded-[1vw] border-[0.4vw] border-black/70 p-[3vw] shadow-[0_2vw_6vw_rgba(0,0,0,0.8)]">
          <div className="absolute -top-[3.2vw] left-[3vw] rounded-t-[1vw] border-[0.4vw] border-b-0 border-black/70 bg-[#d3b975] px-[2vw] py-[0.4vw] font-stamp text-[2vw] tracking-widest">
            CASE FILE {c.stage} of 4
          </div>
          <div className="flex-1">
            <div className="font-stamp text-[4.6vw] leading-tight tracking-wide">{c.title}</div>
            <div className="mt-[1.2vw] font-type text-[2.2vw] italic text-black/70">{c.tagline}</div>
            <div className="mt-[1.6vw] flex gap-[0.8vw]">
              {[18, 9, 14, 7].map((w, i) => <span key={i} className="redact h-[1.3vw]" style={{ width: `${w}vw` }} />)}
            </div>
          </div>
          <motion.div initial={{ scale: 0, rotateY: 180 }} animate={{ scale: 1, rotateY: 0 }} transition={{ delay: 0.3, type: "spring", stiffness: 300, damping: 14 }}
            className="paper flex h-[16vw] w-[12vw] shrink-0 items-center justify-center rounded-[1vw] border-[0.4vw] border-black/80 font-stamp text-[10vw] shadow-xl">
            {c.digit}
          </motion.div>
          <motion.div initial={{ scale: 5, opacity: 0, rotate: -40 }} animate={{ scale: 1, opacity: 1, rotate: -14 }} transition={{ delay: 0.45, type: "spring", stiffness: 420, damping: 17 }}
            className="stamp-text absolute bottom-[2vw] right-[10vw] bg-[#e0c98a]/60 text-[4vw]">SOLVED</motion.div>
        </motion.div>
      </div>
      {/* combination being assembled */}
      <div className="absolute inset-x-0 bottom-[11vh] flex justify-center gap-[1.5vw]">
        {[0, 1, 2, 3].map((j) => (
          <div key={j} className={`flex h-[7vw] w-[5.4vw] items-center justify-center rounded-[0.6vw] border-[0.25vw] font-stamp text-[4.4vw] ${j <= idx ? "border-amber-300 bg-black/70 text-amber-300" : "border-white/20 bg-black/40 text-white/20"}`}
            style={j === idx ? { boxShadow: "0 0 3vw #fbbf24" } : undefined}>
            {j <= idx ? cases[j].digit : "?"}
          </div>
        ))}
      </div>
    </motion.div>
  );
}

function Dial({ target, locked }: { target: number; locked: boolean }) {
  const [v, setV] = useState(0);
  useEffect(() => {
    if (locked) { setV(target); return; }
    const id = setInterval(() => setV(Math.floor(Math.random() * 10)), 55);
    return () => clearInterval(id);
  }, [locked, target]);
  return (
    <motion.div animate={locked ? { scale: [1.35, 1], borderColor: "#4ade80", color: "#bbf7d0" } : { scale: 1 }} transition={{ duration: 0.25 }}
      className="flex h-[9vw] w-[6.6vw] items-center justify-center rounded-[0.7vw] border-[0.3vw] border-amber-300 bg-black font-stamp text-[6vw] text-amber-300"
      style={locked ? { boxShadow: "0 0 3vw #4ade80" } : undefined}>
      {v}
    </motion.div>
  );
}

function Vault({ open, locked, combination, showDials }: { open: boolean; locked: number; combination: string; showDials: boolean }) {
  const disc = (clip: string, dir: number) => (
    <motion.div className="absolute inset-0 rounded-full" style={{ clipPath: clip }}
      animate={open ? { x: `${dir * 70}vmin`, opacity: [1, 1, 0] } : { x: 0, opacity: 1 }} transition={{ duration: 1.3, ease: [0.7, 0, 0.9, 0.3] }}>
      <div className="absolute inset-0 rounded-full" style={{ background: "radial-gradient(circle at 35% 30%, #cfd4da 0%, #7b828a 40%, #2b2e32 100%)", border: "2.2vmin solid #1a1c1f", boxShadow: "0 0 8vmin rgba(0,0,0,0.9) inset" }} />
      <motion.div className="absolute inset-[7vmin] rounded-full border-[1vmin] border-dashed border-amber-300/70" animate={{ rotate: open ? 0 : 1080 }} transition={{ duration: 2, ease: "easeOut" }} />
      <div className="absolute inset-[3.2vmin] rounded-full" style={{ background: "repeating-conic-gradient(#111 0deg 2deg, transparent 2deg 15deg)", opacity: 0.35 }} />
      <div className="absolute inset-[16vmin] rounded-full border-[0.8vmin] border-black/60" style={{ background: "radial-gradient(circle at 40% 35%, #aab0b7, #4a4f55)" }} />
    </motion.div>
  );
  return (
    <div className="absolute inset-0 flex items-center justify-center">
      {open && <motion.div className="absolute rounded-full" initial={{ opacity: 0, scale: 0.3 }} animate={{ opacity: 1, scale: 3 }} transition={{ duration: 1.2 }}
        style={{ width: "60vmin", height: "60vmin", background: "radial-gradient(circle, #fff 0%, #fde68a 35%, transparent 70%)" }} />}
      <motion.div className="relative h-[66vmin] w-[66vmin]" initial={{ scale: 0.3, opacity: 0, rotate: -90 }} animate={{ scale: 1, opacity: 1, rotate: 0 }} transition={{ duration: 0.6, type: "spring", damping: 16 }}>
        {disc("inset(0 50% 0 0)", -1)}
        {disc("inset(0 0 0 50%)", 1)}
      </motion.div>
      {showDials && (
        <div className="absolute flex gap-[1vw] rounded-[1.2vw] border-[0.4vw] border-black bg-[#101214]/95 p-[1.4vw] shadow-2xl">
          {combination.split("").map((d, i) => <Dial key={i} target={Number(d)} locked={locked >= DIAL_LOCKS[i]} />)}
        </div>
      )}
      {open && <motion.div className="absolute inset-0 bg-white" initial={{ opacity: 1 }} animate={{ opacity: 0 }} transition={{ duration: 0.9 }} />}
    </div>
  );
}

function Win({ name, hex, text, combination }: { name: string; slot: Slot; hex: string; text: string; combination: string }) {
  return (
    <motion.div className="absolute inset-0 flex flex-col items-center justify-center text-center" exit={{ opacity: 0 }}>
      {Array.from({ length: 70 }).map((_, i) => (
        <motion.span key={i} className="absolute top-0 rounded-sm" style={{ left: `${(i * 37) % 100}%`, width: `${0.6 + (i % 3) * 0.3}vw`, height: `${1 + (i % 4) * 0.4}vw`, background: ["#dc2626", "#2563eb", "#16a34a", "#facc15", "#fff"][i % 5] }}
          initial={{ y: "-10vh", rotate: 0 }} animate={{ y: "112vh", rotate: 720 + i * 20, x: [0, (i % 2 ? 40 : -40), 0] }}
          transition={{ duration: 2.6 + (i % 6) * 0.4, repeat: Infinity, delay: 0.4 + (i % 14) * 0.15, ease: "linear" }} />
      ))}
      <motion.div initial={{ scale: 7, opacity: 0, rotate: -35 }} animate={{ scale: 1, opacity: 1, rotate: -5 }} transition={{ delay: 0.5, type: "spring", stiffness: 300, damping: 16 }}
        className="stamp-text whitespace-nowrap border-[0.45vw] bg-black/55 text-[5vw]" style={{ textShadow: "0 0 3vw rgba(255,60,40,0.8)" }}>Mission accomplished</motion.div>
      <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 1.5 }} className="mt-[6vh] font-type text-[2.2vw] tracking-[0.4em] text-white" style={{ textShadow: "0 0 1vw #000" }}>
        THE VAULT WAS OPENED BY
      </motion.div>
      <motion.div initial={{ scale: 0, rotate: 8 }} animate={{ scale: 1, rotate: -2 }} transition={{ delay: 2, type: "spring", stiffness: 220, damping: 11 }}
        className="mt-[2vh] max-w-[90vw] break-words rounded-[1.4vw] border-[0.5vw] border-black px-[4vw] py-[1.4vw] font-stamp text-[7vw] leading-tight shadow-[0_0_6vw_rgba(255,220,120,0.9)]"
        style={{ background: hex, color: text }}>
        {name}
      </motion.div>
      <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 3 }} className="mt-[2.5vh] font-stamp text-[3vw] tracking-[1.2vw] text-[#2a1203]" style={{ textShadow: "0 0 1vw #fde68a" }}>
        {combination.split("").join(" ")}
      </motion.div>
    </motion.div>
  );
}
