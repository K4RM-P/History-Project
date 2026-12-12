"use client";
import Link from "next/link";
import { useEffect, useState, type ReactNode } from "react";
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

/** Shown while polls fail. The device keeps its session and retries; after 20 s it also offers a way to the sign-in screen. */
export function Reconnecting({ show, error, since }: { show: boolean; error?: string; since?: number | null }) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!show) return;
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, [show]);
  if (!show) return null;
  const long = since != null && now - since > 20000;
  return (
    <div className="fixed bottom-2 left-1/2 z-[80] max-w-[90vw] -translate-x-1/2 rounded bg-red-700 px-4 py-1 text-center font-type text-sm text-white">
      Reconnecting…{error ? ` (${error})` : ""}
      {long && <> · <Link href="/?manual=1" className="underline">sign-in screen</Link></>}
    </div>
  );
}
