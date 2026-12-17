"use client";
import { useEffect, useRef, useState } from "react";
import { rotationAt, sliceAtRotation } from "@/lib/wheelMath";
import { tickSound } from "@/lib/sound";
import type { WheelSlice } from "@/lib/types";

/** Server-synced clock: smoothed offset from each poll's `now`, ticking locally. Every screen derives animation from this. */
export function useServerNow(stateNow: number | undefined, fast = false) {
  const skew = useRef<number | null>(null);
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (stateNow == null) return;
    const s = stateNow - Date.now();
    skew.current = skew.current == null ? s : skew.current * 0.8 + s * 0.2;
  }, [stateNow]);
  useEffect(() => {
    let raf = 0;
    let to: ReturnType<typeof setTimeout> | undefined;
    const loop = () => {
      setNow(Date.now() + (skew.current ?? 0));
      if (fast) raf = requestAnimationFrame(loop);
      else to = setTimeout(loop, 250);
    };
    loop();
    return () => { cancelAnimationFrame(raf); if (to) clearTimeout(to); };
  }, [fast]);
  return now;
}

export const fmtTime = (sec: number) => {
  const s = Math.max(0, Math.ceil(sec));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
};

const pt = (deg: number, r: number) => {
  const a = (deg * Math.PI) / 180;
  return [r * Math.sin(a), -r * Math.cos(a)] as const;
};

/** The wheel itself (SVG, viewBox 200x200). `rotation` is degrees clockwise; the pointer is fixed at the top. */
export function WheelSvg({ slices, rotation, highlightId }: { slices: WheelSlice[]; rotation: number; highlightId?: string | null }) {
  return (
    <svg viewBox="-108 -118 216 226" className="h-full w-full overflow-visible" style={{ filter: "drop-shadow(0 0 14px rgba(0,0,0,0.8))" }}>
      <circle r="106" fill="#1a1208" stroke="#caa24a" strokeWidth="3" />
      <g style={{ transform: `rotate(${rotation}deg)`, transformOrigin: "0 0" }}>
        {slices.map((s) => {
          const [x1, y1] = pt(s.startDeg, 100);
          const [x2, y2] = pt(s.startDeg + s.sweepDeg, 100);
          const mid = s.startDeg + s.sweepDeg / 2;
          const fs = Math.min(5.6, 58 / (s.label.length * 0.62));
          const dim = highlightId && highlightId !== s.id;
          return (
            <g key={s.id} opacity={dim ? 0.35 : 1}>
              <path d={`M0 0 L${x1} ${y1} A100 100 0 ${s.sweepDeg > 180 ? 1 : 0} 1 ${x2} ${y2} Z`} fill={s.color} stroke="#1a1208" strokeWidth="1.2" />
              {/* keep labels upright: slices on the left half are flipped so they read left-to-right */}
              <g transform={`rotate(${mid > 180 ? mid + 90 : mid - 90})`}>
                <text x={mid > 180 ? -93 : 93} y={fs * 0.35} textAnchor={mid > 180 ? "start" : "end"} fontSize={fs} fill={s.textColor} style={{ fontFamily: "var(--font-stamp), Impact, sans-serif", letterSpacing: "0.04em" }}>
                  {s.label}
                </text>
                <text x={mid > 180 ? -27 : 27} y="2.6" textAnchor="middle" fontSize="8">{s.emoji}</text>
              </g>
            </g>
          );
        })}
        <circle r="14" fill="#caa24a" stroke="#1a1208" strokeWidth="2" />
        <circle r="5" fill="#1a1208" />
      </g>
      {/* pointer */}
      <polygon points="-9,-112 9,-112 0,-92" fill="#f5e6b3" stroke="#1a1208" strokeWidth="2.5" />
    </svg>
  );
}

/** Animated wheel for a spin: rotation derived from server time; ticks as slices pass the pointer. */
export function SpinningWheel({ slices, spunAt, spinMs, finalRot, serverNow, sound, highlightId }: {
  slices: WheelSlice[]; spunAt: number; spinMs: number; finalRot: number; serverNow: number; sound: boolean; highlightId?: string | null;
}) {
  const rot = rotationAt(serverNow, spunAt, spinMs, finalRot);
  const idx = sliceAtRotation(slices, rot);
  const last = useRef(idx);
  useEffect(() => {
    if (last.current !== idx) {
      last.current = idx;
      if (sound && serverNow < spunAt + spinMs) tickSound();
    }
  }, [idx, sound, serverNow, spunAt, spinMs]);
  return <WheelSvg slices={slices} rotation={rot} highlightId={highlightId} />;
}
