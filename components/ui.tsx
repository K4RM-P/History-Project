"use client";
import type { ReactNode } from "react";
import { SLOT_META, type Slot } from "@/lib/types";

export function Stamp({ children, className = "" }: { children: ReactNode; className?: string }) {
  return <span className={`stamp-text ${className}`}>{children}</span>;
}

export function ColorBadge({ slot, big = false }: { slot: Slot; big?: boolean }) {
  const m = SLOT_META[slot];
  return (
    <div
      className={`inline-flex items-center justify-center rounded-lg border-4 border-black/70 font-stamp tracking-widest shadow-lg ${big ? "px-10 py-6 text-6xl sm:text-7xl" : "px-3 py-1 text-xl"}`}
      style={{ background: m.hex, color: m.text }}
    >
      TEAM {m.label}
    </div>
  );
}

export function Banners({ testMode, status }: { testMode: boolean; status: string }) {
  return (
    <>
      {testMode && (
        <div className="fixed left-0 right-0 top-0 z-40 bg-amber-400 py-1 text-center font-stamp text-sm tracking-[0.3em] text-black">
          ⚠ TEST MODE ⚠
        </div>
      )}
      {status === "paused" && (
        <div className="fixed inset-0 z-50 flex flex-col items-center justify-center bg-black/85 text-center">
          <div className="stamp-text text-6xl sm:text-8xl">PAUSED</div>
          <p className="mt-4 font-type text-xl text-white/80">Stand by for orders.</p>
        </div>
      )}
    </>
  );
}

export function Reconnecting({ show }: { show: boolean }) {
  if (!show) return null;
  return <div className="fixed bottom-2 left-1/2 z-[60] -translate-x-1/2 rounded bg-red-700 px-4 py-1 font-type text-sm text-white">Reconnecting…</div>;
}
