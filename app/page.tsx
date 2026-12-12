"use client";
import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { motion } from "framer-motion";
import { api, clearToken, getTabToken, getToken, isBadToken, lastRole, setToken, takeLegacyToken, type Role } from "@/lib/client";
import { buzzSound, unlockAudio } from "@/lib/sound";

export default function AccessPage() {
  const router = useRouter();
  const [code, setCode] = useState("");
  const [denied, setDenied] = useState(false);
  const [busy, setBusy] = useState(false);
  const [shakeKey, setShakeKey] = useState(0);
  const [error, setError] = useState("");
  const inputRef = useRef<HTMLInputElement>(null);
  const submitting = useRef(false);
  const [resume, setResume] = useState<{ role: Role; label: string } | null>(null);

  // Returning device. Same tab (refresh / back button): go straight back to its screen.
  // Reopened tab: offer a one-tap "Resume" so a second team window in this browser can still join fresh.
  useEffect(() => {
    let cancelled = false;
    (async () => {
      const legacy = takeLegacyToken();
      if (legacy) {
        const r = await api<{ role: Role }>("/api/state", "GET", undefined, { token: legacy });
        if (cancelled) return;
        if (r.ok && r.data.role) {
          setToken(r.data.role, legacy);
          return router.replace(`/${r.data.role}`);
        }
      }
      const role = lastRole();
      if (!role) return;
      const manual = new URLSearchParams(location.search).has("manual");
      const token = getToken(role);
      if (!token) return;
      const sameTab = getTabToken(role) === token;
      const r = await api<{ role: Role; me?: { name: string } }>("/api/state", "GET", undefined, { token });
      if (cancelled) return;
      if (r.ok && r.data.role === role) {
        if (sameTab && !manual) router.replace(`/${role}`);
        else setResume({ role, label: role === "team" ? `team ${r.data.me?.name ?? ""}`.trim() : role });
      } else if (isBadToken(r)) clearToken(role, token);
      else if (sameTab && !manual) router.replace(`/${role}`); // server hiccup: the game screen keeps retrying
    })();
    return () => {
      cancelled = true;
    };
  }, [router]);

  async function submit(value: string) {
    if (submitting.current) return;
    submitting.current = true;
    setBusy(true);
    unlockAudio();
    const r = await api<{ role: Role; token?: string }>("/api/access", "POST", { code: value });
    setBusy(false);
    submitting.current = false;
    if (r.ok) {
      if (r.data.token) setToken(r.data.role, r.data.token);
      router.push(r.data.role === "team" ? "/join" : `/${r.data.role}`);
    } else if (r.status !== 401) {
      // Server or network problem, not a wrong code.
      buzzSound();
      setError(r.data.error ?? "Network error, try again");
      setCode("");
    } else {
      buzzSound();
      setDenied(true);
      setShakeKey((k) => k + 1);
      setCode("");
      setTimeout(() => setDenied(false), 1800);
      inputRef.current?.focus();
    }
  }

  function press(k: string) {
    if (denied) setDenied(false);
    setError("");
    if (k === "⌫") return setCode((c) => c.slice(0, -1));
    if (k === "↵") return code.length === 4 && submit(code);
    setCode((c) => {
      const n = (c + k).slice(0, 4);
      if (n.length === 4) setTimeout(() => submit(n), 150);
      return n;
    });
  }

  return (
    <main className="flex min-h-screen flex-col items-center justify-center p-4">
      <div className="mb-6 text-center">
        <div className="stamp-text text-3xl sm:text-5xl">Top Secret</div>
        <h1 className="mt-4 font-stamp text-3xl tracking-widest text-amber-100 sm:text-5xl">COLD WAR CASE FILES</h1>
        <p className="mt-1 text-sm text-amber-100/60">Royal Canadian Mounted Police · Security Service · 1945–1982</p>
      </div>

      <motion.div key={shakeKey} animate={denied ? { x: [0, -14, 14, -10, 10, -4, 4, 0] } : {}} transition={{ duration: 0.45 }}
        className="terminal w-full max-w-sm rounded-xl border-4 border-neutral-700 p-6">
        <p className="mb-3 text-center text-lg tracking-widest">ENTER CLEARANCE CODE</p>
        <input
          ref={inputRef}
          autoFocus
          inputMode="numeric"
          pattern="[0-9]*"
          maxLength={4}
          value={code}
          onChange={(e) => {
            const v = e.target.value.replace(/\D/g, "").slice(0, 4);
            setError("");
            setCode(v);
            if (v.length === 4) submit(v);
          }}
          onKeyDown={(e) => e.key === "Enter" && code.length === 4 && submit(code)}
          aria-label="Clearance code"
          className="w-full bg-transparent text-center font-type text-5xl tracking-[0.6em] text-phos outline-none placeholder:text-phos/20"
          placeholder="••••"
        />
        <div className="mt-2 h-8 text-center font-stamp text-2xl tracking-widest text-red-500">
          {denied ? "ACCESS DENIED" : busy ? "VERIFYING…" : <span className="blink text-phos">█</span>}
        </div>
        {error && <p className="text-center font-type text-sm text-red-400">{error}</p>}
        <div className="mt-3 grid grid-cols-3 gap-2">
          {["1", "2", "3", "4", "5", "6", "7", "8", "9", "⌫", "0", "↵"].map((k) => (
            <button key={k} onClick={() => press(k)}
              className="rounded border-2 border-phos/40 bg-black/40 py-3 text-2xl text-phos transition active:scale-95 active:bg-phos/20">
              {k}
            </button>
          ))}
        </div>
      </motion.div>
      {resume && (
        <button onClick={() => router.push(`/${resume.role}`)}
          className="mt-5 rounded border-2 border-amber-300 bg-amber-400 px-6 py-3 font-stamp text-xl tracking-widest text-black shadow-lg active:scale-95">
          ↻ RESUME AS {resume.label.toUpperCase()}
        </button>
      )}
      <p className="mt-6 text-xs text-amber-100/40">Unauthorized access is a violation of the Official Secrets Act.</p>
    </main>
  );
}
