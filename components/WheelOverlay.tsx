"use client";
import { useEffect, useRef } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { fmtTime, SpinningWheel } from "@/components/wheel";
import { SLOT_META, type Banner, type SpinView, type WheelSlice } from "@/lib/types";
import { dramaSound, sirenSound, stampSound } from "@/lib/sound";

const BG = "radial-gradient(circle at 50% 35%, #3a2410 0%, #120b05 70%, #000 100%)";

function Timer({ spin, serverNow }: { spin: SpinView; serverNow: number }) {
  const limit = spin.timeLimitSec;
  if (!limit) return null;
  const elapsed = Math.max(0, (serverNow - spin.timerStartedAt) / 1000);
  const looping = spin.sliceId === "DEAD_DROP_RIDDLE" || spin.sliceId === "TIMELINE_SCRAMBLE";
  const remaining = looping ? limit - (elapsed % limit) : limit - elapsed;
  if (spin.sliceId === "SPY_BALLAD" && remaining <= 0) {
    return <motion.div animate={{ scale: [1, 1.08, 1] }} transition={{ repeat: Infinity, duration: 0.7 }} className="font-stamp text-[7.5vw] leading-none text-amber-300" style={{ textShadow: "0 0 3vw #f59e0b" }}>🎤 PERFORM!</motion.div>;
  }
  const hot = remaining <= 10;
  return (
    <div className="flex items-end gap-[2vw]">
      <div className={`font-stamp text-[9vw] leading-none tabular-nums ${remaining <= 0 ? "blink text-red-500" : hot ? "text-red-400" : "text-amber-100"}`} style={{ textShadow: hot ? "0 0 3vw #ef4444" : undefined }}>
        {remaining <= 0 ? "TIME!" : fmtTime(remaining)}
      </div>
      {spin.sliceId === "SPY_BALLAD" && <div className="pb-[1vw] font-type text-[2vw] tracking-widest text-amber-100/70">PREP TIME</div>}
    </div>
  );
}

export function WheelOverlay({ spin, wheel, serverNow, sound }: { spin: SpinView; wheel: WheelSlice[]; serverNow: number; sound: boolean }) {
  const revealed = serverNow >= spin.resultAt;
  const team = SLOT_META[spin.slot];
  const played = useRef<string>("");
  const key = `${spin.teamId}-${spin.spunAt}`;
  useEffect(() => {
    if (revealed && played.current !== key) {
      played.current = key;
      if (sound && serverNow - spin.resultAt < 3000) dramaSound();
    }
  }, [revealed, key, sound, serverNow, spin.resultAt]);

  return (
    <motion.div className="fixed inset-0 z-[60] overflow-hidden" style={{ background: BG }} initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
      <div className="pointer-events-none absolute inset-0" style={{ background: "repeating-linear-gradient(0deg, rgba(0,0,0,0.18) 0 2px, transparent 2px 4px)" }} />
      <div className="absolute inset-x-0 top-0 flex items-center justify-center gap-[2vw] pt-[2.5vh]">
        <div className="stamp-text text-[2.2vw]">Wheel of fortune</div>
        <div className="rounded-[0.8vw] border-[0.35vw] border-black px-[2vw] py-[0.6vw] font-stamp text-[3.2vw] tracking-wide shadow-xl" style={{ background: team.hex, color: team.text }}>
          {spin.teamName}
        </div>
        {!revealed && <div className="font-type text-[2.6vw] tracking-[0.3em] text-amber-100 pulse">SPINS THE WHEEL…</div>}
      </div>

      <AnimatePresence mode="wait">
        {!revealed ? (
          <motion.div key="spin" className="absolute inset-x-0 bottom-[19vh] top-[11vh] flex items-center justify-center" exit={{ opacity: 0, scale: 0.9 }}>
            <div className="aspect-square h-full max-h-[72vh]">
              <SpinningWheel slices={wheel} spunAt={spin.spunAt} spinMs={spin.spinMs} finalRot={spin.finalRot} serverNow={serverNow} sound={sound} />
            </div>
          </motion.div>
        ) : (
          <motion.div key="result" className="absolute inset-x-[3vw] bottom-[19vh] top-[12vh] flex items-center gap-[3vw]" initial={{ opacity: 0 }} animate={{ opacity: 1 }}>
            <motion.div className="aspect-square h-[40vh] shrink-0 max-w-[34vw]" initial={{ scale: 1.8, x: "20vw" }} animate={{ scale: 1, x: 0 }} transition={{ type: "spring", stiffness: 120, damping: 16 }}>
              <SpinningWheel slices={wheel} spunAt={spin.spunAt} spinMs={spin.spinMs} finalRot={spin.finalRot} serverNow={serverNow} sound={false} highlightId={spin.sliceId} />
            </motion.div>
            <motion.div initial={{ scale: 0.4, rotate: -6, opacity: 0 }} animate={{ scale: 1, rotate: 0, opacity: 1 }} transition={{ type: "spring", stiffness: 220, damping: 15 }}
              className={`flex flex-1 flex-col gap-[1.6vh] rounded-[1.4vw] border-[0.5vw] p-[2.4vw] shadow-[0_0_6vw_rgba(0,0,0,0.9)] ${spin.isSabotage ? "border-red-700 bg-[#2a0707]" : "border-amber-500 bg-[#1b1408]"}`}>
              <div className="flex items-center gap-[1.5vw]">
                <span className="text-[6vw] leading-none">{spin.emoji}</span>
                <span className={`font-stamp text-[4.6vw] leading-tight tracking-wide ${spin.isSabotage ? "text-red-500" : "text-amber-300"}`} style={{ textShadow: "0 0 2vw rgba(0,0,0,0.8)" }}>{spin.label}</span>
              </div>
              {spin.fizzled && <div className="font-type text-[1.6vw] text-amber-200/80">☠ SABOTAGE came up, but nobody could be targeted, so the wheel re-spun.</div>}
              {spin.attempt > 0 && <div className="stamp-text self-start text-[1.8vw]">Attempt {spin.attempt + 1}</div>}
              <p className="font-type text-[2.5vw] leading-snug text-amber-50">{spin.instructions}</p>
              {spin.isSabotage ? (
                <div className="font-stamp text-[3vw] text-red-400 pulse">{spin.teamName} is choosing a victim at the checker…</div>
              ) : (
                <Timer spin={spin} serverNow={serverNow} />
              )}
              <div className="font-type text-[1.5vw] tracking-widest text-amber-100/50">{spin.kind === "virtual" ? "PUZZLE ON THE TEAM'S DEVICE" : spin.kind === "in_person" ? "COMPLETE IT AT THE CHECKER" : ""}</div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </motion.div>
  );
}

export function SabotageBanner({ banner, serverNow, sound }: { banner: Banner | null; serverNow: number; sound: boolean }) {
  const shown = !!banner && serverNow - banner.at < banner.ms && serverNow >= banner.at - 500;
  const played = useRef("");
  useEffect(() => {
    if (banner && shown && played.current !== banner.id) {
      played.current = banner.id;
      if (sound && serverNow - banner.at < 1500) { sirenSound(4); stampSound(); }
    }
  }, [banner, shown, sound, serverNow]);
  return (
    <AnimatePresence>
      {shown && banner && (
        <motion.div key={banner.id} className="fixed inset-0 z-[90] flex items-center justify-center bg-black/80" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
          <motion.div className="absolute inset-0" animate={{ backgroundColor: ["rgba(127,0,0,0.0)", "rgba(220,20,20,0.45)", "rgba(127,0,0,0.0)"] }} transition={{ repeat: Infinity, duration: 0.8 }} />
          <motion.div initial={{ scale: 5, rotate: -14, opacity: 0 }} animate={{ scale: 1, rotate: -3, opacity: 1 }} transition={{ type: "spring", stiffness: 260, damping: 15 }}
            className="relative mx-[3vw] w-full rounded-[1.4vw] border-[0.6vw] border-red-600 bg-[#1a0404] px-[3vw] py-[4vh] text-center shadow-[0_0_10vw_rgba(255,0,0,0.8)]"
            style={{ backgroundImage: "repeating-linear-gradient(45deg, rgba(220,38,38,0.25) 0 2vw, transparent 2vw 4vw)" }}>
            <div className="font-stamp text-[2.6vw] tracking-[0.5em] text-red-400">☠ SABOTAGE ☠</div>
            <div className="mt-[1vh] font-stamp text-[6.4vw] leading-tight text-white" style={{ textShadow: "0 0 3vw #ef4444" }}>{banner.text}</div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
